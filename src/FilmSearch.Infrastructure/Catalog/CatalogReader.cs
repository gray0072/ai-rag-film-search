using FilmSearch.Core.Catalog;
using FilmSearch.Core.Localization;
using FilmSearch.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace FilmSearch.Infrastructure.Catalog;

internal sealed class CatalogReader(AppDbContext db) : ICatalogReader
{
    public async Task<PagedResult<MovieSummary>> ListMoviesAsync(MovieListQuery query, string locale, CancellationToken cancellationToken)
    {
        locale = Locales.Normalize(locale);
        var movies = db.Set<Movie>().AsNoTracking().ApplyFilter(query.Filter);

        var total = await movies.CountAsync(cancellationToken);
        var items = total == 0
            ? []
            : await movies
                .ApplySort(query.Sort, locale)
                .Skip((query.Page - 1) * query.PageSize)
                .Take(query.PageSize)
                .Select(MovieQueryExtensions.ToSummary(locale))
                .AsSplitQuery()
                .ToListAsync(cancellationToken);

        return new PagedResult<MovieSummary>(items, query.Page, query.PageSize, total);
    }

    public async Task<IReadOnlyList<MovieSummary>> GetMoviesAsync(IReadOnlyList<Guid> ids, string locale, CancellationToken cancellationToken)
    {
        if (ids.Count == 0)
        {
            return [];
        }

        locale = Locales.Normalize(locale);
        var found = await db.Set<Movie>()
            .AsNoTracking()
            .Where(m => ids.Contains(m.Id))
            .Select(MovieQueryExtensions.ToSummary(locale))
            .AsSplitQuery()
            .ToDictionaryAsync(m => m.Id, cancellationToken);

        return [.. ids.Distinct().Where(found.ContainsKey).Select(id => found[id])];
    }

    public Task<MovieDetails?> GetMovieAsync(Guid id, string locale, CancellationToken cancellationToken)
    {
        locale = Locales.Normalize(locale);
        return db.Set<Movie>()
            .AsNoTracking()
            .Where(m => m.Id == id)
            .Select(MovieQueryExtensions.ToDetails(locale))
            .AsSplitQuery()
            .FirstOrDefaultAsync(cancellationToken);
    }

    public async Task<MovieDetails?> GetMovieBySlugAsync(string slug, string locale, CancellationToken cancellationToken)
    {
        if (!MovieSlug.IsWellFormed(slug))
        {
            return null;
        }

        locale = Locales.Normalize(locale);
        return await db.Set<Movie>()
            .AsNoTracking()
            .Where(m => m.Slug == slug)
            .Select(MovieQueryExtensions.ToDetails(locale))
            .AsSplitQuery()
            .FirstOrDefaultAsync(cancellationToken);
    }

    public async Task<CatalogSitemap> GetSitemapAsync(int page, int pageSize, CancellationToken cancellationToken)
    {
        // Spec 11 §7: only movies that can be bought or rented are worth a search result; the others keep their page.
        var movies = db.Set<Movie>().AsNoTracking().Where(m => m.Offers.Any(o => o.IsActive));

        var total = await movies.CountAsync(cancellationToken);
        var items = await movies
            .OrderBy(m => m.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(m => new SitemapMovie(m.Slug, m.UpdatedAt))
            .ToListAsync(cancellationToken);

        var genres = await db.Set<Genre>()
            .AsNoTracking()
            .Where(g => g.Movies.Any(m => m.Offers.Any(o => o.IsActive)))
            .OrderBy(g => g.Slug)
            .Select(g => g.Slug)
            .ToListAsync(cancellationToken);

        return new CatalogSitemap(items, genres, page, pageSize, total);
    }

    public async Task<PersonDetails?> GetPersonBySlugAsync(string slug, string locale, CancellationToken cancellationToken)
    {
        if (!MovieSlug.IsWellFormed(slug))
        {
            return null;
        }

        locale = Locales.Normalize(locale);
        var person = await db.Set<Person>()
            .AsNoTracking()
            .Where(p => p.Slug == slug)
            .Select(p => new { p.Id, p.Slug, p.TmdbId, p.Name })
            .FirstOrDefaultAsync(cancellationToken);
        if (person is null)
        {
            return null;
        }

        var credits = await db.Set<MovieCredit>()
            .AsNoTracking()
            .Where(c => c.PersonId == person.Id)
            .Select(c => new { c.MovieId, c.Role, c.Character })
            .ToListAsync(cancellationToken);
        var movieIds = credits.Select(c => c.MovieId).Distinct().ToList();

        // Newest first (movies without a year last), like the year sort of the catalog.
        var movies = movieIds.Count == 0
            ? []
            : await db.Set<Movie>()
                .AsNoTracking()
                .Where(m => movieIds.Contains(m.Id))
                .ApplySort(MovieSort.Year, locale)
                .Select(MovieQueryExtensions.ToSummary(locale))
                .AsSplitQuery()
                .ToListAsync(cancellationToken);

        List<PersonMovie> Of(CreditRole role)
        {
            // One credit per (movie, person, role): the key of movie_credits.
            var characters = credits.Where(c => c.Role == role).ToDictionary(c => c.MovieId, c => c.Character);
            return [.. movies.Where(m => characters.ContainsKey(m.Id)).Select(m => new PersonMovie(m, characters[m.Id]))];
        }

        return new PersonDetails(
            person.Id,
            person.Slug,
            person.TmdbId,
            person.Name,
            movies.Count,
            Of(CreditRole.Director),
            Of(CreditRole.Writer),
            Of(CreditRole.Cast));
    }

    public async Task<PeopleSitemap> GetPeopleSitemapAsync(int page, int pageSize, CancellationToken cancellationToken)
    {
        // Spec 11 §7: only people whose page is indexable; lastmod is the newest change of their movies.
        var indexed = db.Set<Movie>()
            .AsNoTracking()
            .SelectMany(m => m.Credits, (m, c) => new { c.PersonId, MovieId = m.Id, m.UpdatedAt })
            .GroupBy(x => x.PersonId)
            .Where(g => g.Select(x => x.MovieId).Distinct().Count() >= PersonDetails.MinIndexedMovies)
            .Select(g => new { PersonId = g.Key, UpdatedAt = g.Max(x => x.UpdatedAt) });

        var total = await indexed.CountAsync(cancellationToken);
        var people = await indexed
            .Join(db.Set<Person>(), x => x.PersonId, p => p.Id, (x, p) => new { p.Id, p.Slug, x.UpdatedAt })
            .OrderBy(x => x.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(x => new SitemapPerson(x.Slug, x.UpdatedAt))
            .ToListAsync(cancellationToken);

        return new PeopleSitemap(people, page, pageSize, total);
    }

    public async Task<IReadOnlyList<MovieDetails>> GetMovieDetailsAsync(IReadOnlyList<Guid> ids, string locale, CancellationToken cancellationToken)
    {
        if (ids.Count == 0)
        {
            return [];
        }

        locale = Locales.Normalize(locale);
        var found = await db.Set<Movie>()
            .AsNoTracking()
            .Where(m => ids.Contains(m.Id))
            .Select(MovieQueryExtensions.ToDetails(locale))
            .AsSplitQuery()
            .ToDictionaryAsync(m => m.Id, cancellationToken);

        return [.. ids.Distinct().Where(found.ContainsKey).Select(id => found[id])];
    }

    public async Task<IReadOnlyList<Guid>> GetMovieIdsAsync(CancellationToken cancellationToken) =>
        await db.Set<Movie>().AsNoTracking().OrderBy(m => m.Id).Select(m => m.Id).ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<GenreItem>> ListGenresAsync(string locale, CancellationToken cancellationToken)
    {
        locale = Locales.Normalize(locale);
        return await db.Set<Genre>()
            .AsNoTracking()
            .Select(g => new
            {
                g.Id,
                g.Slug,
                Name = locale == Locales.Russian ? g.NameRu : locale == Locales.Swedish ? g.NameSv : g.NameEn,
            })
            .OrderBy(g => g.Name)
            .Select(g => new GenreItem(g.Id, g.Slug, g.Name))
            .ToListAsync(cancellationToken);
    }

    public Task<bool> HasMoviesAsync(CancellationToken cancellationToken) =>
        db.Set<Movie>().AnyAsync(cancellationToken);
}
