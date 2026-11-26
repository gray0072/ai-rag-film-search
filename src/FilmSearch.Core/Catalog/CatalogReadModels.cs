namespace FilmSearch.Core.Catalog;

// Read models returned by ICatalogReader. Texts are already localized (requested locale, falling back to English).

public sealed record GenreItem(int Id, string Slug, string Name);

public sealed record OfferItem(Guid Id, OfferType Type, long PriceMinor, string Currency, int? RentalHours);

public sealed record MovieSummary(
    Guid Id,
    string Slug,
    string Title,
    string OriginalTitle,
    int? Year,
    int? RuntimeMinutes,
    string? Overview,
    string? PosterPath,
    decimal VoteAverage,
    int VoteCount,
    IReadOnlyList<GenreItem> Genres,
    IReadOnlyList<OfferItem> Offers);

/// <summary>A person of a movie's credits; <see cref="Slug"/> is the URL of the person page (I26).</summary>
public sealed record PersonItem(Guid Id, string Slug, string Name);

public sealed record CastItem(Guid Id, string Slug, string Name, string? Character);

public sealed record MovieDetails(
    Guid Id,
    string Slug,
    int? TmdbId,
    string? ImdbId,
    string Title,
    string OriginalTitle,
    string OriginalLanguage,
    DateOnly? ReleaseDate,
    int? Year,
    int? RuntimeMinutes,
    string? Overview,
    string? Tagline,
    string? PosterPath,
    string? BackdropPath,
    decimal VoteAverage,
    int VoteCount,
    IReadOnlyList<string> Keywords,
    IReadOnlyList<GenreItem> Genres,
    IReadOnlyList<PersonItem> Directors,
    IReadOnlyList<PersonItem> Writers,
    IReadOnlyList<CastItem> Cast,
    IReadOnlyList<OfferItem> Offers);

/// <summary>A movie in the sitemap: its slug and when its data or prices last changed.</summary>
public sealed record SitemapMovie(string Slug, DateTimeOffset UpdatedAt);

/// <summary>A page of <c>GET /api/catalog/sitemap</c>: movies with an active offer in creation order, and the slugs of the genres that have such movies.</summary>
public sealed record CatalogSitemap(IReadOnlyList<SitemapMovie> Movies, IReadOnlyList<string> Genres, int Page, int PageSize, int Total);

/// <summary>A movie of a person page; character is set for cast credits that have one.</summary>
public sealed record PersonMovie(MovieSummary Movie, string? Character);

/// <summary>A person page (I26, FR-SEO-12): the person and their movies by role, newest first; movieCount counts each movie once, the page is indexable from two movies.</summary>
public sealed record PersonDetails(
    Guid Id,
    string Slug,
    int? TmdbId,
    string Name,
    int MovieCount,
    IReadOnlyList<PersonMovie> Directed,
    IReadOnlyList<PersonMovie> Written,
    IReadOnlyList<PersonMovie> Cast)
{
    /// <summary>Spec 11 §2: fewer movies make a thin page, which is <c>noindex</c> and not in the sitemap.</summary>
    public const int MinIndexedMovies = 2;
}

/// <summary>A person in the sitemap: the slug and when the newest data of their movies changed.</summary>
public sealed record SitemapPerson(string Slug, DateTimeOffset UpdatedAt);

/// <summary>A page of <c>GET /api/catalog/sitemap/people</c>: people with at least <see cref="PersonDetails.MinIndexedMovies"/> movies, in creation order.</summary>
public sealed record PeopleSitemap(IReadOnlyList<SitemapPerson> People, int Page, int PageSize, int Total);
