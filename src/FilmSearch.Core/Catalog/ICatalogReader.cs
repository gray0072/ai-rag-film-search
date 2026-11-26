namespace FilmSearch.Core.Catalog;

/// <summary>Read side of the Catalog module, used by the HTTP endpoints and by other modules (spec 02 §5).</summary>
public interface ICatalogReader
{
    Task<PagedResult<MovieSummary>> ListMoviesAsync(MovieListQuery query, string locale, CancellationToken cancellationToken);

    /// <summary>Movies by id in the order of <paramref name="ids"/>; unknown ids are skipped.</summary>
    Task<IReadOnlyList<MovieSummary>> GetMoviesAsync(IReadOnlyList<Guid> ids, string locale, CancellationToken cancellationToken);

    Task<MovieDetails?> GetMovieAsync(Guid id, string locale, CancellationToken cancellationToken);

    /// <summary>The movie with this URL slug (I24, spec 11 §3), or null.</summary>
    Task<MovieDetails?> GetMovieBySlugAsync(string slug, string locale, CancellationToken cancellationToken);

    /// <summary>A page of the data for the web app's sitemaps (I24, spec 11 §7).</summary>
    Task<CatalogSitemap> GetSitemapAsync(int page, int pageSize, CancellationToken cancellationToken);

    /// <summary>The person with this URL slug and their movies (I26, FR-SEO-12), or null.</summary>
    Task<PersonDetails?> GetPersonBySlugAsync(string slug, string locale, CancellationToken cancellationToken);

    /// <summary>A page of the people for the web app's sitemaps (I26): those with indexable pages.</summary>
    Task<PeopleSitemap> GetPeopleSitemapAsync(int page, int pageSize, CancellationToken cancellationToken);

    /// <summary>Details of several movies in the order of <paramref name="ids"/>; unknown ids are skipped.</summary>
    Task<IReadOnlyList<MovieDetails>> GetMovieDetailsAsync(IReadOnlyList<Guid> ids, string locale, CancellationToken cancellationToken);

    /// <summary>Ids of all movies, in id order (Guid v7: creation order). Used by indexers that walk the whole catalog.</summary>
    Task<IReadOnlyList<Guid>> GetMovieIdsAsync(CancellationToken cancellationToken);

    Task<IReadOnlyList<GenreItem>> ListGenresAsync(string locale, CancellationToken cancellationToken);

    Task<bool> HasMoviesAsync(CancellationToken cancellationToken);
}
