using FilmSearch.Core.Catalog;
using FilmSearch.Core.Content;
using FilmSearch.Core.Localization;
using FilmSearch.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace FilmSearch.Infrastructure.Content;

/// <summary>
/// <see cref="ICollectionReader"/> over EF Core (I27). Collections are read from the module's own tables; the member movies
/// come through <see cref="ICatalogReader"/> (no cross-module table access), with current prices.
/// </summary>
internal sealed class CollectionReader(AppDbContext db, ICatalogReader catalog) : ICollectionReader
{
    /// <summary>Posters of a list entry.</summary>
    public const int PostersPerSummary = 4;

    public async Task<IReadOnlyList<CollectionSummary>> ListPublishedAsync(Guid? movieId, string locale, int limit, CancellationToken cancellationToken)
    {
        locale = Locales.Normalize(locale);
        var query = db.Set<Collection>().AsNoTracking().Where(c => c.Status == CollectionStatus.Published);
        if (movieId is { } id)
        {
            query = query.Where(c => c.Items.Any(i => i.MovieId == id));
        }

        var rows = await query
            .OrderByDescending(c => c.PublishedAt)
            .ThenBy(c => c.Id)
            .Take(limit)
            .Select(c => new
            {
                c.Id,
                c.Slug,
                c.UpdatedAt,
                Titles = c.Translations.Select(t => new { t.Locale, t.Title }).ToList(),
                Count = c.Items.Count,
                First = c.Items.OrderBy(i => i.Position).Select(i => i.MovieId).Take(PostersPerSummary).ToList(),
            })
            .AsSplitQuery()
            .ToListAsync(cancellationToken);

        var movies = (await catalog.GetMoviesAsync([.. rows.SelectMany(r => r.First).Distinct()], locale, cancellationToken))
            .ToDictionary(m => m.Id);
        return [.. rows.Select(r => new CollectionSummary(
            r.Id,
            r.Slug,
            Localized(r.Titles.Select(t => (t.Locale, t.Title)), locale),
            r.Count,
            [.. r.First.Select(m => movies.GetValueOrDefault(m)?.PosterPath).OfType<string>()],
            r.UpdatedAt))];
    }

    public async Task<CollectionDetails?> GetPublishedAsync(string slug, string locale, CancellationToken cancellationToken)
    {
        if (!MovieSlug.IsWellFormed(slug))
        {
            return null;
        }

        locale = Locales.Normalize(locale);
        var collection = await db.Set<Collection>()
            .AsNoTracking()
            .Include(c => c.Translations)
            .Include(c => c.Items)
            .AsSplitQuery()
            .FirstOrDefaultAsync(c => c.Slug == slug && c.Status == CollectionStatus.Published, cancellationToken);
        if (collection is null)
        {
            return null;
        }

        var ids = collection.Items.OrderBy(i => i.Position).Select(i => i.MovieId).ToList();
        var movies = await catalog.GetMoviesAsync(ids, locale, cancellationToken);
        var texts = collection.Translations.Select(t => (t.Locale, t.Title)).ToList();
        var intros = collection.Translations.Select(t => (t.Locale, t.Intro)).ToList();
        return new CollectionDetails(
            collection.Id,
            collection.Slug,
            Localized(texts, locale),
            Localized(intros, locale),
            movies,
            collection.UpdatedAt);
    }

    public async Task<CollectionsSitemap> GetSitemapAsync(CancellationToken cancellationToken)
    {
        var rows = await db.Set<Collection>()
            .AsNoTracking()
            .Where(c => c.Status == CollectionStatus.Published)
            .OrderBy(c => c.FirstPublishedAt)
            .ThenBy(c => c.Id)
            .Select(c => new SitemapCollection(c.Slug, c.UpdatedAt))
            .ToListAsync(cancellationToken);
        return new CollectionsSitemap(rows);
    }

    /// <summary>The text of the locale, else the English one (publishing requires all three, so this is a safety net).</summary>
    internal static string Localized(IEnumerable<(string Locale, string Text)> texts, string locale)
    {
        var list = texts.ToList();
        return list.FirstOrDefault(t => t.Locale == locale && t.Text.Length > 0).Text
            ?? list.FirstOrDefault(t => t.Locale == Locales.Default).Text
            ?? "";
    }
}
