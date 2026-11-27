using System.Diagnostics.CodeAnalysis;
using FilmSearch.Core.Catalog;
using FilmSearch.Core.Content;
using FilmSearch.Core.Localization;
using FilmSearch.Infrastructure.Commerce;
using FilmSearch.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace FilmSearch.Infrastructure.Content;

/// <summary>
/// <see cref="ICollectionEditor"/> over EF Core (I27). The AI work (members, texts, grounding check) is done by
/// <see cref="ICollectionDrafter"/>; this class keeps the rules of the collection's life:
/// <list type="bullet">
/// <item>a draft gets the members found for its theme and the model's texts (or empty texts and the error);</item>
/// <item>the slug comes from the English title (the theme while there is none) and follows newly written texts until the
/// first publication; an admin may edit it until then; from the first publication it is fixed;</item>
/// <item>publishing needs at least <see cref="CollectionLimits.MinPublishedItems"/> members, a title and an intro in
/// every locale and intros that name no movie outside the members; an edit of a published collection must keep these
/// rules, so a published text is always checked;</item>
/// <item>texts of a published collection are not written again by the model (unpublish first);</item>
/// <item>every change of a published collection (edit, unpublish, delete, publish) refreshes the web pages.</item>
/// </list>
/// </summary>
internal sealed partial class CollectionEditor(
    AppDbContext db,
    ICatalogReader catalog,
    ICollectionDrafter drafter,
    IContentChangeNotifier notifier,
    TimeProvider timeProvider,
    ILogger<CollectionEditor> logger) : ICollectionEditor
{
    private const int SlugAttempts = 3;

    public async Task<IReadOnlyList<AdminCollectionListItem>> ListAsync(CancellationToken cancellationToken)
    {
        var rows = await db.Set<Collection>()
            .AsNoTracking()
            .OrderByDescending(c => c.UpdatedAt)
            .Select(c => new
            {
                c.Id,
                c.Slug,
                c.Status,
                c.Theme,
                Title = c.Translations.Where(t => t.Locale == Locales.Default).Select(t => t.Title).FirstOrDefault(),
                Count = c.Items.Count,
                c.UpdatedAt,
                c.PublishedAt,
            })
            .ToListAsync(cancellationToken);
        return [.. rows.Select(r => new AdminCollectionListItem(
            r.Id, r.Slug, r.Status, string.IsNullOrWhiteSpace(r.Title) ? r.Theme : r.Title, r.Theme, r.Count, r.UpdatedAt, r.PublishedAt))];
    }

    public async Task<AdminCollection?> GetAsync(Guid id, string locale, CancellationToken cancellationToken)
    {
        var collection = await LoadAsync(id, tracking: false, cancellationToken);
        return collection is null ? null : await ToAdminAsync(collection, locale, cancellationToken);
    }

    public async Task<AdminCollection> CreateDraftAsync(string theme, string locale, CancellationToken cancellationToken)
    {
        theme = theme.Trim();
        var members = await drafter.FindMembersAsync(theme, cancellationToken);
        var ids = members.Movies.Select(m => m.MovieId).ToList();
        var texts = ids.Count > 0 ? await drafter.WriteTextsAsync(theme, ids, cancellationToken) : null;

        var now = timeProvider.GetUtcNow();
        var collection = new Collection
        {
            Id = Guid.CreateVersion7(now),
            Slug = "",
            Status = CollectionStatus.Draft,
            Theme = theme,
            IntroPromptId = texts is { Generated: true } ? texts.PromptId : null,
            IntroError = texts is null ? "The search found no movies with an active offer for the theme." : texts.Error,
            CreatedAt = now,
            UpdatedAt = now,
            Translations = [.. Locales.All.Select(l => new CollectionTranslation
            {
                Locale = l,
                Title = Truncate(texts?.Texts.FirstOrDefault(t => t.Locale == l)?.Title ?? "", CollectionLimits.TitleMaxLength),
                Intro = Truncate(texts?.Texts.FirstOrDefault(t => t.Locale == l)?.Intro ?? "", CollectionLimits.IntroMaxLength),
            })],
            Items = [.. members.Movies.Select((m, index) => new CollectionItem { MovieId = m.MovieId, Position = index + 1, Score = m.Score })],
        };
        collection.IntroError = Truncate(collection.IntroError, 2000);

        db.Add(collection);
        await SaveWithFreeSlugAsync(collection, SlugSource(collection), cancellationToken);
        LogDrafted(logger, collection.Id, collection.Slug, ids.Count, collection.IntroPromptId ?? "none");
        return await ToAdminAsync(collection, locale, cancellationToken);
    }

    public async Task<CollectionChangeResult> UpdateAsync(Guid id, CollectionUpdate update, string locale, CancellationToken cancellationToken)
    {
        var collection = await LoadAsync(id, tracking: true, cancellationToken);
        if (collection is null)
        {
            return CollectionChangeResult.NotFound;
        }

        var errors = new Dictionary<string, List<string>>(StringComparer.Ordinal);
        var texts = MergeTexts(collection, update.Texts, errors);
        var movieIds = update.MovieIds.Distinct().ToList();
        if (movieIds.Count != update.MovieIds.Count)
        {
            Add(errors, "movieIds", "A movie can be in a collection only once.");
        }

        if (movieIds.Count > CollectionLimits.MaxItems)
        {
            Add(errors, "movieIds", $"A collection has at most {CollectionLimits.MaxItems} movies.");
        }

        var known = await catalog.GetMoviesAsync(movieIds, Locales.Default, cancellationToken);
        if (known.Count != movieIds.Count)
        {
            Add(errors, "movieIds", "Unknown movie ids: " + string.Join(", ", movieIds.Except(known.Select(m => m.Id))) + ".");
        }

        var slug = update.Slug?.Trim();
        if (slug is not null && slug != collection.Slug)
        {
            if (collection.FirstPublishedAt is not null)
            {
                Add(errors, "slug", "The slug is fixed since the first publication: published URLs never change.");
            }
            else if (!MovieSlug.IsWellFormed(slug))
            {
                Add(errors, "slug", "Lower-case letters a-z, digits and single dashes, at most 100 characters.");
            }
            else if (await db.Set<Collection>().AnyAsync(c => c.Slug == slug && c.Id != id, cancellationToken))
            {
                Add(errors, "slug", "Another collection has this slug.");
            }
        }

        if (errors.Count == 0 && collection.Status == CollectionStatus.Published)
        {
            await CheckPublishableAsync(texts, movieIds, errors, cancellationToken);
        }

        if (errors.Count > 0)
        {
            return CollectionChangeResult.Invalid(Freeze(errors));
        }

        var textsChanged = ApplyTexts(collection, texts);
        if (textsChanged)
        {
            collection.IntroPromptId = null;
        }

        SetItems(collection, movieIds);

        var oldSlug = collection.Slug;
        if (slug is not null)
        {
            collection.Slug = slug;
        }

        collection.UpdatedAt = timeProvider.GetUtcNow();
        await db.SaveChangesAsync(cancellationToken);
        if (collection.Status == CollectionStatus.Published)
        {
            await notifier.CollectionsChangedAsync([oldSlug, collection.Slug], cancellationToken);
        }

        return CollectionChangeResult.Ok(await ToAdminAsync(collection, locale, cancellationToken));
    }

    public async Task<CollectionChangeResult> RegenerateTextsAsync(Guid id, string locale, CancellationToken cancellationToken)
    {
        var collection = await LoadAsync(id, tracking: true, cancellationToken);
        if (collection is null)
        {
            return CollectionChangeResult.NotFound;
        }

        if (collection.Status == CollectionStatus.Published)
        {
            return CollectionChangeResult.Conflict("Unpublish the collection before its texts are written again: published texts change only by an edit, which is checked.");
        }

        var ids = collection.Items.OrderBy(i => i.Position).Select(i => i.MovieId).ToList();
        if (ids.Count == 0)
        {
            return CollectionChangeResult.Invalid(new Dictionary<string, string[]> { ["movieIds"] = ["The collection has no movies to write about."] });
        }

        var texts = await drafter.WriteTextsAsync(collection.Theme, ids, cancellationToken);
        collection.IntroError = Truncate(texts.Error, 2000);
        if (texts.Generated)
        {
            // A failed generation keeps the texts the admin already has.
            ApplyTexts(collection, texts.Texts);
            collection.IntroPromptId = texts.PromptId;
        }

        collection.UpdatedAt = timeProvider.GetUtcNow();
        if (collection.FirstPublishedAt is null && texts.Generated)
        {
            await SaveWithFreeSlugAsync(collection, SlugSource(collection), cancellationToken);
        }
        else
        {
            await db.SaveChangesAsync(cancellationToken);
        }

        return CollectionChangeResult.Ok(await ToAdminAsync(collection, locale, cancellationToken));
    }

    public async Task<CollectionChangeResult> PublishAsync(Guid id, string locale, CancellationToken cancellationToken)
    {
        var collection = await LoadAsync(id, tracking: true, cancellationToken);
        if (collection is null)
        {
            return CollectionChangeResult.NotFound;
        }

        var errors = new Dictionary<string, List<string>>(StringComparer.Ordinal);
        var texts = Locales.All.Select(l => TextOf(collection, l)).ToList();
        var ids = collection.Items.OrderBy(i => i.Position).Select(i => i.MovieId).ToList();
        await CheckPublishableAsync(texts, ids, errors, cancellationToken);
        if (errors.Count > 0)
        {
            return CollectionChangeResult.Invalid(Freeze(errors));
        }

        var now = timeProvider.GetUtcNow();
        collection.Status = CollectionStatus.Published;
        collection.PublishedAt = now;
        collection.FirstPublishedAt ??= now;
        collection.UpdatedAt = now;
        await db.SaveChangesAsync(cancellationToken);
        LogPublished(logger, collection.Id, collection.Slug);
        await notifier.CollectionsChangedAsync([collection.Slug], cancellationToken);
        return CollectionChangeResult.Ok(await ToAdminAsync(collection, locale, cancellationToken));
    }

    public async Task<CollectionChangeResult> UnpublishAsync(Guid id, string locale, CancellationToken cancellationToken)
    {
        var collection = await LoadAsync(id, tracking: true, cancellationToken);
        if (collection is null)
        {
            return CollectionChangeResult.NotFound;
        }

        if (collection.Status == CollectionStatus.Published)
        {
            collection.Status = CollectionStatus.Draft;
            collection.PublishedAt = null;
            collection.UpdatedAt = timeProvider.GetUtcNow();
            await db.SaveChangesAsync(cancellationToken);
            await notifier.CollectionsChangedAsync([collection.Slug], cancellationToken);
        }

        return CollectionChangeResult.Ok(await ToAdminAsync(collection, locale, cancellationToken));
    }

    public async Task<bool> DeleteAsync(Guid id, CancellationToken cancellationToken)
    {
        var collection = await db.Set<Collection>().FirstOrDefaultAsync(c => c.Id == id, cancellationToken);
        if (collection is null)
        {
            return false;
        }

        db.Remove(collection);
        await db.SaveChangesAsync(cancellationToken);
        if (collection.Status == CollectionStatus.Published)
        {
            await notifier.CollectionsChangedAsync([collection.Slug], cancellationToken);
        }

        return true;
    }

    /// <summary>The rules of a published collection; errors by field (<c>movieIds</c>, <c>texts.{locale}.title</c>, <c>texts.{locale}.intro</c>).</summary>
    private async Task CheckPublishableAsync(
        List<CollectionText> texts, List<Guid> movieIds, Dictionary<string, List<string>> errors, CancellationToken cancellationToken)
    {
        if (movieIds.Count < CollectionLimits.MinPublishedItems)
        {
            Add(errors, "movieIds", $"A published collection needs at least {CollectionLimits.MinPublishedItems} movies.");
        }

        foreach (var text in texts)
        {
            if (string.IsNullOrWhiteSpace(text.Title))
            {
                Add(errors, $"texts.{text.Locale}.title", "A title is required before publishing.");
            }

            if (string.IsNullOrWhiteSpace(text.Intro))
            {
                Add(errors, $"texts.{text.Locale}.intro", "An intro is required before publishing.");
            }
        }

        foreach (var (locale, titles) in await drafter.FindUngroundedTitlesAsync(texts, movieIds, cancellationToken))
        {
            Add(errors, $"texts.{locale}.intro", $"Names movies that are not in the collection: {string.Join(", ", titles)}. Remove them or add the movies.");
        }
    }

    /// <summary>The stored texts with the edited ones applied; unknown locales and too long texts are errors.</summary>
    private static List<CollectionText> MergeTexts(Collection collection, IReadOnlyList<CollectionText> edits, Dictionary<string, List<string>> errors)
    {
        var result = Locales.All.Select(l => TextOf(collection, l)).ToList();
        foreach (var group in edits.GroupBy(t => t.Locale, StringComparer.Ordinal))
        {
            var index = result.FindIndex(t => t.Locale == group.Key);
            if (index < 0 || group.Count() > 1)
            {
                Add(errors, "texts", $"Locale '{group.Key}' is unknown or given twice; use en, ru and sv once each.");
                continue;
            }

            var edit = group.Single();
            var text = new CollectionText(group.Key, (edit.Title ?? "").Trim(), (edit.Intro ?? "").Trim().ReplaceLineEndings("\n"));
            if (text.Title.Length > CollectionLimits.TitleMaxLength)
            {
                Add(errors, $"texts.{text.Locale}.title", $"At most {CollectionLimits.TitleMaxLength} characters.");
            }

            if (text.Intro.Length > CollectionLimits.IntroMaxLength)
            {
                Add(errors, $"texts.{text.Locale}.intro", $"At most {CollectionLimits.IntroMaxLength} characters.");
            }

            result[index] = text;
        }

        return result;
    }

    /// <summary>Writes the texts into the translations; true when anything changed.</summary>
    private static bool ApplyTexts(Collection collection, IReadOnlyList<CollectionText> texts)
    {
        var changed = false;
        foreach (var text in texts)
        {
            var translation = collection.Translations.FirstOrDefault(t => t.Locale == text.Locale);
            if (translation is null)
            {
                translation = new CollectionTranslation { CollectionId = collection.Id, Locale = text.Locale };
                collection.Translations.Add(translation);
            }

            var title = Truncate(text.Title, CollectionLimits.TitleMaxLength);
            var intro = Truncate(text.Intro, CollectionLimits.IntroMaxLength);
            changed |= translation.Title != title || translation.Intro != intro;
            translation.Title = title;
            translation.Intro = intro;
        }

        return changed;
    }

    private static CollectionText TextOf(Collection collection, string locale)
    {
        var translation = collection.Translations.FirstOrDefault(t => t.Locale == locale);
        return new CollectionText(locale, translation?.Title ?? "", translation?.Intro ?? "");
    }

    /// <summary>The English title, or the theme when the model wrote none.</summary>
    private static string SlugSource(Collection collection) =>
        TextOf(collection, Locales.Default).Title is { Length: > 0 } title ? title : collection.Theme;

    /// <summary>
    /// Saves with the first free slug of <paramref name="source"/> (<c>-2</c>, <c>-3</c> on collisions). Another admin may take
    /// the same slug between the check and the save: the unique index refuses it, and the next attempt counts again.
    /// </summary>
    private async Task SaveWithFreeSlugAsync(Collection collection, string source, CancellationToken cancellationToken)
    {
        var slug = CollectionSlug.Create(source);
        for (var attempt = 1; ; attempt++)
        {
            var taken = await db.Set<Collection>()
                .Where(c => c.Id != collection.Id && (c.Slug == slug || c.Slug.StartsWith(slug + "-")))
                .Select(c => c.Slug)
                .ToListAsync(cancellationToken);
            var number = 1;
            while (taken.Contains(MovieSlug.WithSuffix(slug, number), StringComparer.Ordinal))
            {
                number++;
            }

            collection.Slug = MovieSlug.WithSuffix(slug, number);
            try
            {
                await db.SaveChangesAsync(cancellationToken);
                return;
            }
            catch (DbUpdateException ex) when (ex.IsUniqueViolation() && attempt < SlugAttempts)
            {
                // Retry with a fresh list of taken slugs.
            }
        }
    }

    /// <summary>
    /// The members in the given order: kept rows get their new position (and keep their score), removed ones are deleted
    /// (orphans of the collection), new ones are added without a score.
    /// </summary>
    private static void SetItems(Collection collection, List<Guid> movieIds)
    {
        var positions = movieIds.Select((movieId, index) => (movieId, index)).ToDictionary(p => p.movieId, p => p.index + 1);
        collection.Items.RemoveAll(i => !positions.ContainsKey(i.MovieId));
        foreach (var item in collection.Items)
        {
            item.Position = positions[item.MovieId];
        }

        var present = collection.Items.Select(i => i.MovieId).ToHashSet();
        collection.Items.AddRange(movieIds.Where(m => !present.Contains(m)).Select(m => new CollectionItem
        {
            CollectionId = collection.Id,
            MovieId = m,
            Position = positions[m],
        }));
    }

    private Task<Collection?> LoadAsync(Guid id, bool tracking, CancellationToken cancellationToken)
    {
        var query = db.Set<Collection>().Include(c => c.Translations).Include(c => c.Items).AsSplitQuery();
        return (tracking ? query : query.AsNoTracking()).FirstOrDefaultAsync(c => c.Id == id, cancellationToken);
    }

    private async Task<AdminCollection> ToAdminAsync(Collection collection, string locale, CancellationToken cancellationToken)
    {
        var items = collection.Items.OrderBy(i => i.Position).ToList();
        var movies = (await catalog.GetMoviesAsync([.. items.Select(i => i.MovieId)], locale, cancellationToken)).ToDictionary(m => m.Id);
        return new AdminCollection(
            collection.Id,
            collection.Slug,
            collection.FirstPublishedAt is not null,
            collection.Status,
            collection.Theme,
            [.. Locales.All.Select(l => TextOf(collection, l))],
            [.. items.Where(i => movies.ContainsKey(i.MovieId)).Select(i => new AdminCollectionItem(movies[i.MovieId], i.Score))],
            collection.IntroPromptId,
            collection.IntroError,
            collection.CreatedAt,
            collection.UpdatedAt,
            collection.PublishedAt);
    }

    private static void Add(Dictionary<string, List<string>> errors, string key, string message)
    {
        if (!errors.TryGetValue(key, out var list))
        {
            list = [];
            errors[key] = list;
        }

        list.Add(message);
    }

    private static Dictionary<string, string[]> Freeze(Dictionary<string, List<string>> errors) =>
        errors.ToDictionary(e => e.Key, e => e.Value.ToArray(), StringComparer.Ordinal);

    [return: NotNullIfNotNull(nameof(value))]
    private static string? Truncate(string? value, int maxLength) =>
        value is null || value.Length <= maxLength ? value : value[..maxLength];

    [LoggerMessage(Level = LogLevel.Information, Message = "Collection {CollectionId} drafted as {Slug} with {Movies} movies, texts by {PromptId}")]
    private static partial void LogDrafted(ILogger logger, Guid collectionId, string slug, int movies, string promptId);

    [LoggerMessage(Level = LogLevel.Information, Message = "Collection {CollectionId} published at {Slug}")]
    private static partial void LogPublished(ILogger logger, Guid collectionId, string slug);
}
