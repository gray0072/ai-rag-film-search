using System.Net;
using System.Net.Http.Json;
using FilmSearch.Core.Catalog;
using FilmSearch.Core.Content;
using FilmSearch.IntegrationTests.Infrastructure;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;

namespace FilmSearch.IntegrationTests;

/// <summary>
/// Collections (I27, FR-SEO-13): a draft from a theme (members from the hybrid search, texts from the scripted model),
/// the admin's edits, the publication checks (every locale, at least three movies, no movie outside the members), the
/// public endpoints that only show published collections, and the revalidation of the web pages. Own database per test
/// with a handful of movies, so the search results are known.
/// </summary>
public sealed class CollectionsApiTests(PostgresFixture postgres)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static readonly string[] TimeTravelTitles = ["Clockwork Paradox", "Yesterday Again", "The Loop Machine", "Future Past"];

    [Fact]
    public async Task A_draft_is_reviewed_published_shown_and_unpublished()
    {
        var web = new WebAppStub();
        await using var factory = await CreateFactoryAsync("collections_lifecycle", web);
        factory.Chat.ScriptContaining("\"theme\":\"time travel\"", Answer("Time travel without the action", "Clockwork Paradox"));
        using var admin = await factory.CreateAdminClientAsync();
        using var visitor = factory.CreateClient();

        // The draft: the movies of the theme, best first, with their scores; texts by the prompt; a slug of the title.
        var draft = await CreateAsync(admin, "time travel");
        draft.Status.ShouldBe(CollectionStatus.Draft);
        draft.Slug.ShouldBe("time-travel-without-the-action");
        draft.SlugLocked.ShouldBeFalse();
        draft.IntroPromptId.ShouldBe("collection-intro.v1");
        draft.IntroError.ShouldBeNull();
        draft.Items.Select(i => i.Movie.Title).ShouldBe(TimeTravelTitles, ignoreOrder: true);
        draft.Items.Select(i => i.Score!.Value).ShouldBeInOrder(SortDirection.Descending);
        draft.Texts.Select(t => t.Locale).ShouldBe(["en", "ru", "sv"]);
        draft.Texts.ShouldAllBe(t => t.Intro.Contains("**Clockwork Paradox**"));

        // A draft has no public page and is in no list.
        (await visitor.GetAsync($"/api/collections/{draft.Slug}", Ct)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await ListAsync(visitor, "/api/collections")).ShouldBeEmpty();

        // The admin reorders, drops a member and names a movie that is not in the collection: a draft may be saved so.
        // The intros name Clockwork Paradox: it stays, another member is dropped.
        var clockwork = draft.Items.Single(i => i.Movie.Title == "Clockwork Paradox").Movie.Id;
        var others = draft.Items.Select(i => i.Movie.Id).Where(id => id != clockwork).ToList();
        var dropped = others[^1];
        List<Guid> order = [others[1], clockwork, others[0]];
        var badRu = draft.Texts[1] with { Intro = draft.Texts[1].Intro + " Похоже на **Inception**." };
        var edited = await UpdateOkAsync(admin, draft.Id, new { texts = new[] { badRu }, movieIds = order });
        edited.Items.Select(i => i.Movie.Id).ShouldBe(order);
        edited.Items[0].Score.ShouldBe(draft.Items.Single(i => i.Movie.Id == others[1]).Score);
        edited.IntroPromptId.ShouldBeNull();

        // Publishing checks the texts: the Russian intro names a movie outside the members.
        var refused = await PostProblemAsync(admin, $"/api/admin/collections/{draft.Id}/publish");
        refused.Errors.Keys.ShouldBe(["texts.ru.intro"]);
        refused.Errors["texts.ru.intro"].ShouldHaveSingleItem().ShouldContain("Inception");
        web.Calls.ShouldBeEmpty();

        await UpdateOkAsync(admin, draft.Id, new { texts = new[] { draft.Texts[1] }, movieIds = order, slug = "time-travel-quietly" });
        var published = await PostOkAsync(admin, $"/api/admin/collections/{draft.Id}/publish");
        published.Status.ShouldBe(CollectionStatus.Published);
        published.Slug.ShouldBe("time-travel-quietly");
        published.SlugLocked.ShouldBeTrue();
        published.PublishedAt.ShouldNotBeNull();
        web.Calls.ShouldHaveSingleItem().Collections.ShouldBe(["time-travel-quietly"]);

        // The public page in the visitor's language, the members in the admin's order with prices.
        visitor.DefaultRequestHeaders.AcceptLanguage.ParseAdd("ru");
        var page = await visitor.GetFromJsonAsync<CollectionDetails>("/api/collections/time-travel-quietly", CatalogApiFixture.Json, Ct);
        page.ShouldNotBeNull().Title.ShouldBe("Time travel without the action (ru)");
        page.Intro.ShouldContain("**Clockwork Paradox**");
        page.Movies.Select(m => m.Id).ShouldBe(order);
        page.Movies.ShouldAllBe(m => m.Offers.Count > 0);

        // Lists: all published, and those of a member movie (the links of a movie page); the sitemap.
        var all = await ListAsync(visitor, "/api/collections");
        all.ShouldHaveSingleItem().Slug.ShouldBe("time-travel-quietly");
        all[0].MovieCount.ShouldBe(3);
        all[0].PosterPaths.ShouldNotBeEmpty();
        (await ListAsync(visitor, $"/api/collections?movieId={order[0]}")).ShouldHaveSingleItem();
        (await ListAsync(visitor, $"/api/collections?movieId={dropped}")).ShouldBeEmpty();
        var sitemap = await visitor.GetFromJsonAsync<CollectionsSitemap>("/api/catalog/sitemap/collections", CatalogApiFixture.Json, Ct);
        sitemap.ShouldNotBeNull().Collections.ShouldHaveSingleItem().Slug.ShouldBe("time-travel-quietly");

        // A published collection stays publishable: a bad edit is refused, the slug is fixed, the model may not rewrite it.
        var badEdit = await PutProblemAsync(admin, draft.Id, new { texts = new[] { badRu }, movieIds = order });
        badEdit.Errors.Keys.ShouldBe(["texts.ru.intro"]);
        (await PutProblemAsync(admin, draft.Id, new { texts = Array.Empty<object>(), movieIds = order, slug = "other-slug" })).Errors.Keys.ShouldBe(["slug"]);
        (await PutProblemAsync(admin, draft.Id, new { texts = Array.Empty<object>(), movieIds = order.Take(2) })).Errors.Keys.ShouldBe(["movieIds"]);
        using (var regenerate = await admin.PostAsync($"/api/admin/collections/{draft.Id}/texts", null, Ct))
        {
            regenerate.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        }

        // A good edit of a published collection refreshes its page.
        var fixedTitle = draft.Texts[0] with { Title = "Time travel, quietly" };
        (await UpdateOkAsync(admin, draft.Id, new { texts = new[] { fixedTitle }, movieIds = order })).Texts[0].Title.ShouldBe("Time travel, quietly");
        web.Calls.Count.ShouldBe(2);

        // Unpublished: 404 again, the slug stays; deleted: gone.
        var unpublished = await PostOkAsync(admin, $"/api/admin/collections/{draft.Id}/unpublish");
        unpublished.Status.ShouldBe(CollectionStatus.Draft);
        unpublished.Slug.ShouldBe("time-travel-quietly");
        (await visitor.GetAsync("/api/collections/time-travel-quietly", Ct)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        web.Calls[^1].Collections.ShouldBe(["time-travel-quietly"]);

        (await admin.DeleteAsync($"/api/admin/collections/{draft.Id}", Ct)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await admin.GetAsync($"/api/admin/collections/{draft.Id}", Ct)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        web.Calls.Count.ShouldBe(3);
    }

    [Fact]
    public async Task A_failed_model_leaves_empty_texts_that_block_publishing_until_they_are_written_again()
    {
        await using var factory = await CreateFactoryAsync("collections_fallback");
        using var admin = await factory.CreateAdminClientAsync();

        // Unscripted: the model's answer is not JSON twice, so the draft keeps empty texts and the error; the slug is the theme's.
        var draft = await CreateAsync(admin, "time travel tales");
        draft.IntroPromptId.ShouldBeNull();
        draft.IntroError.ShouldNotBeNull().ShouldContain("not valid JSON");
        draft.Slug.ShouldBe("time-travel-tales");
        draft.Texts.ShouldAllBe(t => t.Title == "" && t.Intro == "");

        var refused = await PostProblemAsync(admin, $"/api/admin/collections/{draft.Id}/publish");
        refused.Errors.Keys.Order().ShouldBe(["texts.en.intro", "texts.en.title", "texts.ru.intro", "texts.ru.title", "texts.sv.intro", "texts.sv.title"]);

        // Written again: the first answer names a movie outside the members, the second try (with the error) is valid.
        factory.Chat.ScriptContaining(
            "\"theme\":\"time travel tales\"",
            Answer("Time travel stories", "Inception"),
            Answer("Time travel stories", "Yesterday Again"));
        var rewritten = await PostOkAsync(admin, $"/api/admin/collections/{draft.Id}/texts");
        rewritten.IntroPromptId.ShouldBe("collection-intro.v1");
        rewritten.IntroError.ShouldBeNull();
        rewritten.Slug.ShouldBe("time-travel-stories");
        rewritten.Texts[2].Intro.ShouldContain("**Yesterday Again**");

        (await PostOkAsync(admin, $"/api/admin/collections/{draft.Id}/publish")).Status.ShouldBe(CollectionStatus.Published);

        // A second collection of the same title gets the next free slug.
        factory.Chat.ScriptContaining("\"theme\":\"time travel again\"", Answer("Time travel stories", "Future Past"));
        (await CreateAsync(admin, "time travel again")).Slug.ShouldBe("time-travel-stories-2");
        (await ListForAdminAsync(admin)).Select(c => c.Title).ShouldBe(["Time travel stories", "Time travel stories"]);
    }

    [Fact]
    public async Task Collection_endpoints_need_an_admin_and_validate_input()
    {
        await using var factory = await CreateFactoryAsync("collections_auth");
        using var anonymous = factory.CreateBrowser();
        (await anonymous.GetAsync("/api/admin/collections", Ct)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);

        using var user = factory.CreateBrowser();
        await AuthTestExtensions.RegisterAsync(user);
        (await user.PostAsJsonAsync("/api/admin/collections", new { theme = "time travel" }, Ct)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        using var admin = await factory.CreateAdminClientAsync();
        (await admin.PostAsJsonAsync("/api/admin/collections", new { theme = "x" }, Ct)).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await admin.GetAsync($"/api/admin/collections/{Guid.NewGuid()}", Ct)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await anonymous.GetAsync("/api/collections/Bad_Slug", Ct)).StatusCode.ShouldBe(HttpStatusCode.NotFound);

        var draft = await CreateAsync(admin, "time travel");
        var unknown = await PutProblemAsync(admin, draft.Id, new { texts = new[] { new { locale = "de", title = "Zeit" } }, movieIds = new[] { Guid.NewGuid() } });
        unknown.Errors.Keys.Order().ShouldBe(["movieIds", "texts"]);
    }

    private async Task<FilmSearchApiFactory> CreateFactoryAsync(string database, WebAppStub? web = null)
    {
        web ??= new WebAppStub();
        var factory = new FilmSearchApiFactory(
            postgres, await postgres.CreateDatabaseAsync(database), settings: WebAppStub.Settings, configureServices: web.Register);
        await using var scope = factory.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<ICatalogWriter>().UpsertMoviesAsync(
            [
                Movie(1, "Clockwork Paradox", "A watchmaker finds that his clocks let him time travel to his childhood."),
                Movie(2, "Yesterday Again", "A woman wakes up every morning on the same day: time travel by accident."),
                Movie(3, "The Loop Machine", "Two students build a time travel machine in a garage."),
                Movie(4, "Future Past", "Letters from the future arrive through time travel and change a family."),
                Movie(5, "Kitchen Heroes", "Cooks compete in a small restaurant kitchen."),
            ],
            MovieSource.Manual,
            Ct);
        return factory;
    }

    private static MovieImport Movie(int number, string title, string overview) => new()
    {
        TmdbId = 993_000 + number,
        OriginalTitle = title,
        OriginalLanguage = "en",
        ReleaseDate = new DateOnly(2000 + number, 3, 1),
        PosterPath = $"/poster-{number}.jpg",
        VoteAverage = 7,
        VoteCount = 100,
        GenreIds = [18],
        Translations = new Dictionary<string, TranslationImport> { ["en"] = new(title, overview, null) },
        Credits = [new CreditImport(null, $"Director {number}", CreditRole.Director, null, 0)],
    };

    /// <summary>A valid answer of the model: the title in every locale (marked for ru and sv) and an intro that names one movie.</summary>
    private static string Answer(string title, string movie)
    {
        string Intro(string lead) =>
            $"{lead} Stories where clocks bend and days repeat, told with patience rather than explosions.\n\nStart with **{movie}** and see where the hours lead you on a quiet evening at home.";
        var texts = new
        {
            en = new { title, intro = Intro("") },
            ru = new { title = title + " (ru)", intro = Intro("RU.") },
            sv = new { title = title + " (sv)", intro = Intro("SV.") },
        };
        return System.Text.Json.JsonSerializer.Serialize(texts);
    }

    private static async Task<AdminCollection> CreateAsync(HttpClient admin, string theme)
    {
        using var response = await admin.PostAsJsonAsync("/api/admin/collections", new { theme }, Ct);
        response.StatusCode.ShouldBe(HttpStatusCode.Created, await response.Content.ReadAsStringAsync(Ct));
        return (await response.Content.ReadFromJsonAsync<AdminCollection>(CatalogApiFixture.Json, Ct)).ShouldNotBeNull();
    }

    private static async Task<AdminCollection> UpdateOkAsync(HttpClient admin, Guid id, object body)
    {
        using var response = await admin.PutAsJsonAsync($"/api/admin/collections/{id}", body, Ct);
        response.StatusCode.ShouldBe(HttpStatusCode.OK, await response.Content.ReadAsStringAsync(Ct));
        return (await response.Content.ReadFromJsonAsync<AdminCollection>(CatalogApiFixture.Json, Ct)).ShouldNotBeNull();
    }

    private static async Task<ValidationProblemDetails> PutProblemAsync(HttpClient admin, Guid id, object body)
    {
        using var response = await admin.PutAsJsonAsync($"/api/admin/collections/{id}", body, Ct);
        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest, await response.Content.ReadAsStringAsync(Ct));
        return (await response.Content.ReadFromJsonAsync<ValidationProblemDetails>(Ct)).ShouldNotBeNull();
    }

    private static async Task<AdminCollection> PostOkAsync(HttpClient admin, string url)
    {
        using var response = await admin.PostAsync(url, null, Ct);
        response.StatusCode.ShouldBe(HttpStatusCode.OK, await response.Content.ReadAsStringAsync(Ct));
        return (await response.Content.ReadFromJsonAsync<AdminCollection>(CatalogApiFixture.Json, Ct)).ShouldNotBeNull();
    }

    private static async Task<ValidationProblemDetails> PostProblemAsync(HttpClient admin, string url)
    {
        using var response = await admin.PostAsync(url, null, Ct);
        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest, await response.Content.ReadAsStringAsync(Ct));
        return (await response.Content.ReadFromJsonAsync<ValidationProblemDetails>(Ct)).ShouldNotBeNull();
    }

    private static async Task<IReadOnlyList<CollectionSummary>> ListAsync(HttpClient client, string url) =>
        (await client.GetFromJsonAsync<IReadOnlyList<CollectionSummary>>(url, CatalogApiFixture.Json, Ct)).ShouldNotBeNull();

    private static async Task<IReadOnlyList<AdminCollectionListItem>> ListForAdminAsync(HttpClient admin) =>
        (await admin.GetFromJsonAsync<IReadOnlyList<AdminCollectionListItem>>("/api/admin/collections", CatalogApiFixture.Json, Ct)).ShouldNotBeNull();
}
