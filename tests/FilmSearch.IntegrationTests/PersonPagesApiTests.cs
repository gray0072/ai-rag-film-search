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
/// Person pages (I26, FR-SEO-12, spec 11 §2): person slugs assigned on insert and never changed, collisions numbered in
/// creation order, <c>GET /api/people/{slug}</c> with movies by role, the people sitemap, and the backfill of the migration
/// <c>I26_AddPersonSlugs</c> following <see cref="PersonSlug"/>. Own database per test.
/// </summary>
public sealed class PersonPagesApiTests(PostgresFixture postgres)
{
    /// <summary>The migration before I26: the backfill test fills the people table in this schema.</summary>
    private const string MigrationBeforePersonSlugs = "I24_AddMovieSlugs";

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task A_person_page_lists_the_movies_by_role_newest_first_and_slugs_never_change()
    {
        await using var factory = new FilmSearchApiFactory(postgres, await postgres.CreateDatabaseAsync("people_pages"));
        using var client = factory.CreateClient();

        CreditImport[] alpha =
        [
            new(9001, "Anna Berg", CreditRole.Director, null, 0),
            new(9001, "Anna Berg", CreditRole.Writer, null, 0),
            new(9002, "Karl Berg", CreditRole.Cast, "Hero", 0),
            new(null, "Hand Made", CreditRole.Cast, null, 1),
        ];
        CreditImport[] beta =
        [
            new(9001, "Anna Berg", CreditRole.Director, null, 0),
            // Another person with the same name: the second slug of that name.
            new(9003, "Karl Berg", CreditRole.Cast, "Sidekick", 0),
            new(null, "Hand Made", CreditRole.Cast, null, 1),
        ];
        CreditImport[] gamma = [new(9002, "Karl Berg", CreditRole.Cast, "Villain", 0)];
        await UpsertAsync(factory, Movie(1, "Alpha", 2001, alpha), Movie(2, "Beta", 2005, beta));
        await UpsertAsync(factory, Movie(3, "Gamma", null, gamma, russianTitle: "Гамма"));

        // A director who also wrote a movie: two roles, one movie. Newest first.
        var anna = await PersonAsync(client, "anna-berg");
        anna.Name.ShouldBe("Anna Berg");
        anna.TmdbId.ShouldBe(9001);
        anna.MovieCount.ShouldBe(2);
        anna.Directed.Select(m => m.Movie.Title).ShouldBe(["Beta", "Alpha"]);
        anna.Written.Select(m => m.Movie.Title).ShouldBe(["Alpha"]);
        anna.Cast.ShouldBeEmpty();

        // Characters of the cast credits; a movie without a year goes last; texts in the request's locale.
        var karl = await PersonAsync(client, "karl-berg", "ru");
        karl.TmdbId.ShouldBe(9002);
        karl.Cast.Select(m => (m.Movie.Title, m.Character)).ShouldBe([("Alpha", "Hero"), ("Гамма", "Villain")]);
        karl.Cast[0].Movie.Offers.ShouldNotBeEmpty();

        var otherKarl = await PersonAsync(client, "karl-berg-2");
        otherKarl.TmdbId.ShouldBe(9003);
        otherKarl.MovieCount.ShouldBe(1);

        // People of a hand-made seed (no TMDB id) are matched by name.
        (await PersonAsync(client, "hand-made")).MovieCount.ShouldBe(2);

        // The movie page links its credits to the person pages.
        var movie = await client.GetFromJsonAsync<MovieDetails>("/api/movies/by-slug/alpha-2001", CatalogApiFixture.Json, Ct);
        movie.ShouldNotBeNull().Directors.Single().Slug.ShouldBe("anna-berg");
        movie.Cast.Select(c => c.Slug).ShouldBe(["karl-berg", "hand-made"]);

        // A new name from TMDB changes the name, never the URL.
        CreditImport[] renamed = [.. beta.Select(c => c.PersonTmdbId == 9003 ? c with { Name = "Karl Berg Jr." } : c)];
        (await UpsertAsync(factory, Movie(2, "Beta", 2005, renamed))).Updated.ShouldBe(1);
        (await PersonAsync(client, "karl-berg-2")).Name.ShouldBe("Karl Berg Jr.");

        // Only people with two or more movies have an indexable page, so only they are in the sitemap.
        var sitemap = await client.GetFromJsonAsync<PeopleSitemap>("/api/catalog/sitemap/people", CatalogApiFixture.Json, Ct);
        sitemap.ShouldNotBeNull().People.Select(p => p.Slug).ShouldBe(["anna-berg", "karl-berg", "hand-made"], ignoreOrder: true);
        sitemap.Total.ShouldBe(3);
        sitemap.People.ShouldAllBe(p => p.UpdatedAt > DateTimeOffset.MinValue);

        var paged = await client.GetFromJsonAsync<PeopleSitemap>("/api/catalog/sitemap/people?page=2&pageSize=2", CatalogApiFixture.Json, Ct);
        paged.ShouldNotBeNull().People.Count.ShouldBe(1);
        paged.Total.ShouldBe(3);

        (await client.GetAsync("/api/people/nobody", Ct)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await client.GetAsync("/api/people/Bad_Slug", Ct)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await client.GetAsync("/api/catalog/sitemap/people?pageSize=0", Ct)).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task The_migration_backfills_existing_people_like_PersonSlug_in_order_of_creation()
    {
        var connectionString = await postgres.CreateDatabaseAsync("people_backfill");
        var options = new DbContextOptionsBuilder<AppDbContext>();
        DatabaseSetup.Configure(options, connectionString);
        await using var db = new AppDbContext(options.Options);
        var migrator = db.GetService<IMigrator>();
        await migrator.MigrateAsync(MigrationBeforePersonSlugs, Ct);

        string[] names =
        [
            "Christopher Nolan",
            "Lupita Nyong'o",
            "Pedro Almodóvar",
            "Stellan Skarsgård",
            "Андрей Тарковский",
            "Щукин Шурик Жизнь",
            "Ðorđe Łukasz Æon",
            "Straße Œuvre ŠŽČ",
            "宮崎駿",
            string.Join(' ', Enumerable.Repeat("Bartholomew", 12)),
            "Christopher Nolan",
            "Christopher Nolan",
        ];
        var start = DateTimeOffset.Parse("2026-01-01T00:00:00Z", System.Globalization.CultureInfo.InvariantCulture);
        for (var i = 0; i < names.Length; i++)
        {
            // Guid v7 ids in creation order: the backfill numbers collisions by id.
            await db.Database.ExecuteSqlAsync(
                $"INSERT INTO catalog.people (id, tmdb_id, name) VALUES ({Guid.CreateVersion7(start.AddMinutes(i))}, {i + 1}, {names[i]})",
                Ct);
        }

        await migrator.MigrateAsync(cancellationToken: Ct);

        var slugs = await db.Database
            .SqlQuery<string>($"SELECT slug AS \"Value\" FROM catalog.people ORDER BY tmdb_id")
            .ToListAsync(Ct);
        var expected = names.Select(PersonSlug.Create).ToList();
        expected[^2] = MovieSlug.WithSuffix(expected[^2], 2);
        expected[^1] = MovieSlug.WithSuffix(expected[^1], 3);
        slugs.ShouldBe(expected);
        slugs.ShouldAllBe(slug => MovieSlug.IsWellFormed(slug));
    }

    private static async Task<PersonDetails> PersonAsync(HttpClient client, string slug, string locale = "en")
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, $"/api/people/{slug}");
        request.Headers.AcceptLanguage.ParseAdd(locale);
        using var response = await client.SendAsync(request, Ct);
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var person = await response.Content.ReadFromJsonAsync<PersonDetails>(CatalogApiFixture.Json, Ct);
        person.ShouldNotBeNull().Slug.ShouldBe(slug);
        return person;
    }

    private static async Task<UpsertResult> UpsertAsync(FilmSearchApiFactory factory, params MovieImport[] movies)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<ICatalogWriter>().UpsertMoviesAsync(movies, MovieSource.Manual, Ct);
    }

    private static MovieImport Movie(int tmdbId, string title, int? year, CreditImport[] credits, string? russianTitle = null)
    {
        var translations = new Dictionary<string, TranslationImport> { ["en"] = new(title, $"Overview of {title}.", null) };
        if (russianTitle is not null)
        {
            translations["ru"] = new(russianTitle, null, null);
        }

        return new MovieImport
        {
            TmdbId = 992_000 + tmdbId,
            OriginalTitle = $"original-{tmdbId}",
            OriginalLanguage = "en",
            ReleaseDate = year is { } y ? new DateOnly(y, 6, 1) : null,
            VoteCount = 10,
            Translations = translations,
            Credits = credits,
        };
    }
}
