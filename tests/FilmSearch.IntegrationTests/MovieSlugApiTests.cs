using System.Net;
using System.Net.Http.Json;
using FilmSearch.Core.Catalog;
using FilmSearch.Infrastructure.Persistence;
using FilmSearch.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;

namespace FilmSearch.IntegrationTests;

/// <summary>
/// Movie slugs (I24, FR-SEO-3, spec 11 §3): assigned on insert, never changed, collisions numbered in creation order, and
/// the backfill of the migration <c>I24_AddMovieSlugs</c> follows the rules of <see cref="MovieSlug"/>. Own database per test.
/// </summary>
public sealed class MovieSlugApiTests(PostgresFixture postgres)
{
    /// <summary>The migration before I24: the backfill test fills the movies table in this schema.</summary>
    private const string MigrationBeforeSlugs = "I19_AddMessageFallback";

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task New_movies_get_a_slug_that_survives_a_title_change_and_collisions_are_numbered()
    {
        await using var factory = new FilmSearchApiFactory(postgres, await postgres.CreateDatabaseAsync("slugs_insert"));
        using var client = factory.CreateClient();

        // Two movies with the same title and year in one batch, a third in a later batch.
        await UpsertAsync(factory, Movie(1, "Solaris", 1972), Movie(2, "Solaris", 1972));
        await UpsertAsync(factory, Movie(3, "Solaris", 1972), Movie(4, "Solaris", null), Movie(5, "Сталкер", 1979));

        (await SlugAsync(client, 1)).ShouldBe("solaris-1972");
        (await SlugAsync(client, 2)).ShouldBe("solaris-1972-2");
        (await SlugAsync(client, 3)).ShouldBe("solaris-1972-3");
        (await SlugAsync(client, 4)).ShouldBe("solaris");
        (await SlugAsync(client, 5)).ShouldBe("stalker-1979");

        // A new English title (TMDB renamed it) changes the title, never the URL.
        (await UpsertAsync(factory, Movie(1, "Solaris (Restored)", 1972))).Updated.ShouldBe(1);
        var renamed = await client.GetFromJsonAsync<MovieDetails>("/api/movies/by-slug/solaris-1972", CatalogApiFixture.Json, Ct);
        renamed.ShouldNotBeNull().Title.ShouldBe("Solaris (Restored)");
        renamed.Slug.ShouldBe("solaris-1972");
    }

    [Fact]
    public async Task The_migration_backfills_existing_movies_like_MovieSlug_in_order_of_creation()
    {
        var connectionString = await postgres.CreateDatabaseAsync("slugs_backfill");
        var options = new DbContextOptionsBuilder<AppDbContext>();
        DatabaseSetup.Configure(options, connectionString);
        await using var db = new AppDbContext(options.Options);
        var migrator = db.GetService<IMigrator>();
        await migrator.MigrateAsync(MigrationBeforeSlugs, Ct);

        (string Title, int? Year)[] movies =
        [
            ("The Godfather", 1972),
            ("Amélie", 2001),
            ("Schindler's List", 1993),
            ("Léon: The Professional", 1994),
            ("WALL·E", 2008),
            ("Ирония судьбы, или С лёгким паром!", 1976),
            ("Щукин и Шурик: Жизнь в Харькове", null),
            ("Объект «Ъ»", 2000),
            ("Їжак у тумані", 1975),
            ("Män som hatar kvinnor", 2009),
            ("Så som i himmelen", 2004),
            ("Ðorđe & Łukasz — Æon", 2020),
            ("Straße der Sehnsucht: Œuvre ŠŽČ", 1999),
            ("千と千尋の神隠し", 2001),
            (string.Join(' ', Enumerable.Repeat("night", 30)), 1999),
            (string.Join(' ', Enumerable.Repeat("abcdefghij", 9)), null),
            ("The Godfather", 1972),
        ];
        var created = DateTimeOffset.Parse("2026-01-01T00:00:00Z", System.Globalization.CultureInfo.InvariantCulture);
        for (var i = 0; i < movies.Length; i++)
        {
            await db.Database.ExecuteSqlAsync(
                $"""
                INSERT INTO catalog.movies (id, tmdb_id, title, original_title, original_language, year, vote_average,
                    vote_count, popularity, keywords, source, created_at, updated_at)
                VALUES ({Guid.CreateVersion7()}, {i + 1}, {movies[i].Title}, {movies[i].Title}, 'en', {movies[i].Year}, 7.0,
                    10, 1.0, ARRAY[]::text[], 'Seed', {created.AddMinutes(i)}, {created.AddMinutes(i)})
                """,
                Ct);
        }

        await migrator.MigrateAsync(cancellationToken: Ct);

        var slugs = await db.Database
            .SqlQuery<string>($"SELECT slug AS \"Value\" FROM catalog.movies ORDER BY tmdb_id")
            .ToListAsync(Ct);
        var expected = movies.Select(m => MovieSlug.Create(m.Title, m.Year)).ToList();
        expected[^1] = MovieSlug.WithSuffix(expected[^1], 2);
        slugs.ShouldBe(expected);
        slugs.ShouldAllBe(slug => MovieSlug.IsWellFormed(slug));
    }

    private static async Task<string> SlugAsync(HttpClient client, int tmdbId)
    {
        var page = await client.GetFromJsonAsync<PagedResult<MovieSummary>>("/api/movies?pageSize=50", CatalogApiFixture.Json, Ct);
        var summary = page.ShouldNotBeNull().Items.Single(m => m.OriginalTitle == $"original-{tmdbId}");

        // The slug finds the same movie as its id.
        using var response = await client.GetAsync($"/api/movies/by-slug/{summary.Slug}", Ct);
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await response.Content.ReadFromJsonAsync<MovieDetails>(CatalogApiFixture.Json, Ct)).ShouldNotBeNull().Id.ShouldBe(summary.Id);
        return summary.Slug;
    }

    private static async Task<UpsertResult> UpsertAsync(FilmSearchApiFactory factory, params MovieImport[] movies)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<ICatalogWriter>().UpsertMoviesAsync(movies, MovieSource.Manual, Ct);
    }

    private static MovieImport Movie(int tmdbId, string title, int? year) => new()
    {
        TmdbId = 991_000 + tmdbId,
        OriginalTitle = $"original-{tmdbId}",
        OriginalLanguage = "en",
        ReleaseDate = year is { } y ? new DateOnly(y, 6, 1) : null,
        VoteCount = 10,
        Translations = new Dictionary<string, TranslationImport> { ["en"] = new(title, $"Overview of {title}.", null) },
    };
}
