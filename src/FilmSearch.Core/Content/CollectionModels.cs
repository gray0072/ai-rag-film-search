using FilmSearch.Core.Catalog;
using FilmSearch.Core.Search;

namespace FilmSearch.Core.Content;

// Read models and commands of the Content module (I27). Texts are localized: the requested locale, English when that
// locale has no text. Doc comments of types in the OpenAPI document stay on one line (see SearchModels.cs).

/// <summary>A published collection in a list (I27): title and the posters of its first movies in the requested locale.</summary>
public sealed record CollectionSummary(Guid Id, string Slug, string Title, int MovieCount, IReadOnlyList<string> PosterPaths, DateTimeOffset UpdatedAt);

/// <summary>A published collection page (I27, FR-SEO-13): title, intro (paragraphs, movie titles in **bold**) and the member movies with prices, in the requested locale.</summary>
public sealed record CollectionDetails(Guid Id, string Slug, string Title, string Intro, IReadOnlyList<MovieSummary> Movies, DateTimeOffset UpdatedAt);

/// <summary>A published collection in the sitemap: its slug and when it was last published or edited.</summary>
public sealed record SitemapCollection(string Slug, DateTimeOffset UpdatedAt);

/// <summary>The published collections for the web app's sitemap (I27), in order of first publication.</summary>
public sealed record CollectionsSitemap(IReadOnlyList<SitemapCollection> Collections);

/// <summary>Title and intro of a collection in one locale (en, ru, sv); the intro is plain text with movie titles in **bold**.</summary>
public sealed record CollectionText(string Locale, string Title, string Intro);

/// <summary>A member of a collection on the admin page: the movie in the requested locale and the hybrid search score that found it (null when added by hand).</summary>
public sealed record AdminCollectionItem(MovieSummary Movie, double? Score);

/// <summary>A collection on the admin page (I27): status, theme, texts in every locale, members with scores, and how the texts were written.</summary>
/// <param name="Id">Collection id.</param>
/// <param name="Slug">URL slug of the public page.</param>
/// <param name="SlugLocked">True from the first publication: published URLs never change.</param>
/// <param name="Status">Draft or published.</param>
/// <param name="Theme">The theme the draft was made from.</param>
/// <param name="Texts">Title and intro per locale (en, ru, sv), always all three.</param>
/// <param name="Items">Members in page order.</param>
/// <param name="IntroPromptId">Prompt that wrote the texts; null when a person edited them.</param>
/// <param name="IntroError">Why the last generation failed; null after a success.</param>
/// <param name="CreatedAt">Creation time.</param>
/// <param name="UpdatedAt">Last change.</param>
/// <param name="PublishedAt">Current publication; null for a draft.</param>
public sealed record AdminCollection(
    Guid Id,
    string Slug,
    bool SlugLocked,
    CollectionStatus Status,
    string Theme,
    IReadOnlyList<CollectionText> Texts,
    IReadOnlyList<AdminCollectionItem> Items,
    string? IntroPromptId,
    string? IntroError,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt,
    DateTimeOffset? PublishedAt);

/// <summary>A collection in the admin list: English title (the theme while there is none), status and number of members.</summary>
public sealed record AdminCollectionListItem(Guid Id, string Slug, CollectionStatus Status, string Title, string Theme, int MovieCount, DateTimeOffset UpdatedAt, DateTimeOffset? PublishedAt);

/// <summary>An admin's edit: texts of every locale, the members in page order and, before the first publication, the slug.</summary>
public sealed record CollectionUpdate(string? Slug, IReadOnlyList<CollectionText> Texts, IReadOnlyList<Guid> MovieIds);

public enum CollectionChangeStatus
{
    Ok,
    NotFound,

    /// <summary>The change breaks a rule (<see cref="CollectionChangeResult.Errors"/> by field).</summary>
    Invalid,

    /// <summary>The change is not allowed in the collection's state (<see cref="CollectionChangeResult.Detail"/>).</summary>
    Conflict,
}

/// <summary>Result of a change of a collection by an admin.</summary>
public sealed record CollectionChangeResult(
    CollectionChangeStatus Status,
    AdminCollection? Collection = null,
    IReadOnlyDictionary<string, string[]>? Errors = null,
    string? Detail = null)
{
    public static CollectionChangeResult NotFound { get; } = new(CollectionChangeStatus.NotFound);

    public static CollectionChangeResult Ok(AdminCollection collection) => new(CollectionChangeStatus.Ok, collection);

    public static CollectionChangeResult Invalid(IReadOnlyDictionary<string, string[]> errors) => new(CollectionChangeStatus.Invalid, Errors: errors);

    public static CollectionChangeResult Conflict(string detail) => new(CollectionChangeStatus.Conflict, Detail: detail);
}

/// <summary>A movie the draft search found for a theme, with its fused hybrid score.</summary>
public sealed record CollectionCandidate(Guid MovieId, double Score);

/// <summary>Members found for a theme: best first, and what query understanding made of the theme.</summary>
/// <param name="Movies">Movies with an active offer, best first.</param>
/// <param name="Understood">Filters and semantic text found in the theme; null when understanding did not run.</param>
/// <param name="Degraded">The theme could not be embedded: keyword results only.</param>
public sealed record CollectionMembers(IReadOnlyList<CollectionCandidate> Movies, UnderstoodQuery? Understood, bool Degraded);

/// <summary>Texts written by the model for a collection.</summary>
/// <param name="Texts">Title and intro per locale; empty strings when the model failed.</param>
/// <param name="PromptId">Prompt that was used (<c>collection-intro.v1</c>).</param>
/// <param name="Generated">True when the texts passed validation; false for the empty fallback.</param>
/// <param name="Error">Why the model's answer was rejected, or the provider error.</param>
/// <param name="Attempts">Model calls made (1 or 2).</param>
/// <param name="RejectedAnswers">Why each rejected answer was rejected, in order (the evaluation counts grounding violations of the model with it).</param>
public sealed record CollectionTexts(
    IReadOnlyList<CollectionText> Texts, string PromptId, bool Generated, string? Error, int Attempts, IReadOnlyList<string>? RejectedAnswers = null);
