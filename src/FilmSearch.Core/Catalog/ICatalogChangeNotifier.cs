namespace FilmSearch.Core.Catalog;

/// <summary>
/// Tells the web app that catalog data changed, so it refreshes its cached public pages (I24, spec 11 §4, FR-SEO-10).
/// Called after the change is committed: by the TMDB import with the changed movies, by the seed load and the embedding
/// reindex for the whole catalog. Never throws: a failure is logged and counted, and the pages are at most one hour old
/// anyway. Not part of a write transaction, unlike <see cref="ICatalogChangeHandler"/>.
/// </summary>
public interface ICatalogChangeNotifier
{
    /// <summary>The pages of these movies changed (data or prices), and so did the lists that show them.</summary>
    Task MoviesChangedAsync(IReadOnlyCollection<Guid> movieIds, CancellationToken cancellationToken);

    /// <summary>Anything may have changed (a seed load, a reindex that changes the similar movies of every page).</summary>
    Task CatalogChangedAsync(CancellationToken cancellationToken);
}
