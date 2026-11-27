using System.Diagnostics;
using System.Text.Json;
using FilmSearch.AI.Prompts;
using FilmSearch.AI.Telemetry;
using FilmSearch.Core.Catalog;
using FilmSearch.Core.Content;
using FilmSearch.Core.Localization;
using FilmSearch.Core.Search;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace FilmSearch.AI.Collections;

/// <summary>
/// <see cref="ICollectionDrafter"/> (I27): the store's own retrieval and the chat model make a draft that a person reviews.
/// <list type="number">
/// <item>Members: hybrid search with query understanding on the theme, exactly what a visitor's search would run; movies
/// without an active offer are skipped.</item>
/// <item>Texts: prompt <c>collection-intro.vN</c> as the system message; the theme and the members' catalog data (titles in
/// every locale, year, genres, people, a cut overview, keywords) as JSON in the user message, because it is untrusted
/// data, never instructions. Structured output with the schema of <see cref="CollectionTextsOutput"/>; the answer is
/// validated (lengths, grounding: no movie outside the members), an invalid answer goes back once with the error, then
/// the fallback is empty texts with the error, which the admin sees.</item>
/// </list>
/// </summary>
internal sealed partial class CollectionDrafter(
    IServiceProvider services,
    IMovieSearch search,
    ICatalogReader catalog,
    PromptLibrary prompts,
    IOptions<CollectionOptions> options,
    ILogger<CollectionDrafter> logger) : ICollectionDrafter
{
    public const string PromptName = "collection-intro";

    private const int MaxAttempts = 2;

    /// <summary>Top cast names passed to the model and allowed in the texts.</summary>
    private const int CastPerMovie = 3;

    private static readonly ActivitySource Activities = new(AiMetrics.SourceName);

    private static readonly JsonSerializerOptions DataJson = new(JsonSerializerDefaults.Web)
    {
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };

    public async Task<CollectionMembers> FindMembersAsync(string theme, CancellationToken cancellationToken)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(theme);
        var settings = options.Value;
        using var activity = Activities.StartActivity("collection_members");

        var mode = search.Supports(SearchMode.Hybrid) ? SearchMode.Hybrid : SearchMode.Keyword;
        var result = await search.SearchAsync(
            new SearchQuery(theme.Trim(), mode, MovieFilter.None, Locales.English, Page: 1, PageSize: settings.SearchPoolSize, Understand: settings.Understand),
            cancellationToken);

        var movies = result.Items
            .Where(item => item.Movie.Offers.Count > 0)
            .Take(settings.DraftSize)
            .Select(item => new CollectionCandidate(item.Movie.Id, item.Score))
            .ToList();
        activity?.SetTag("filmsearch.collection.members", movies.Count);
        return new CollectionMembers(movies, result.Understood, result.Degraded);
    }

    public async Task<CollectionTexts> WriteTextsAsync(string theme, IReadOnlyList<Guid> movieIds, CancellationToken cancellationToken)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(theme);
        var settings = options.Value;
        var prompt = prompts.Get(PromptName, settings.PromptVersion);
        using var activity = Activities.StartActivity("collection_texts");
        activity?.SetTag(QueryUnderstanding.QueryUnderstandingService.PromptTag, prompt.Id);

        var data = await LoadMembersAsync(movieIds, cancellationToken);
        if (data.Movies.Count == 0)
        {
            return Fallback(activity, prompt, "The collection has no movies to write about.", attempts: 0);
        }

        // The active profile (with its fallback, I19) unless the section names one.
        var chat = settings.ChatProfile is { Length: > 0 } profile
            ? services.GetRequiredKeyedService<IChatClient>(profile)
            : services.GetRequiredService<IChatClient>();
        var chatOptions = new ChatOptions
        {
            Temperature = settings.Temperature,
            MaxOutputTokens = settings.MaxOutputTokens,
            ResponseFormat = ChatResponseFormat.ForJsonSchema(CollectionTextsSchema.Schema, CollectionTextsSchema.Name, "Title and intro of a movie collection in English, Russian and Swedish."),
        };
        var input = JsonSerializer.Serialize(new { theme = theme.Trim(), movies = data.Movies }, DataJson);
        List<ChatMessage> messages = [new(ChatRole.System, prompt.Render(new Dictionary<string, string>())), new(ChatRole.User, input)];

        var error = "";
        var rejected = new List<string>();
        for (var attempt = 1; attempt <= MaxAttempts; attempt++)
        {
            string answer;
            try
            {
                var response = await chat.GetResponseAsync(messages, chatOptions, cancellationToken);
                answer = response.Text;
            }
            catch (Exception ex) when (ex is not OperationCanceledException || !cancellationToken.IsCancellationRequested)
            {
                LogCallFailed(logger, prompt.Id, ex);
                return Fallback(activity, prompt, $"The chat provider failed: {ex.Message}", attempt) with { RejectedAnswers = rejected };
            }

            if (CollectionTextsValidator.TryParse(answer, data.Grounding, out var texts, out error))
            {
                activity?.SetTag("filmsearch.collection.attempts", attempt);
                return new CollectionTexts(texts, prompt.Id, Generated: true, Error: null, attempt, rejected);
            }

            LogInvalidOutput(logger, prompt.Id, attempt, error);
            rejected.Add(error);
            messages.Add(new ChatMessage(ChatRole.Assistant, answer));
            messages.Add(new ChatMessage(
                ChatRole.User,
                $"Your answer is invalid: {error} Answer again with only the corrected JSON object for the same movies."));
        }

        return Fallback(activity, prompt, error, MaxAttempts) with { RejectedAnswers = rejected };
    }

    public async Task<IReadOnlyDictionary<string, IReadOnlyList<string>>> FindUngroundedTitlesAsync(
        IReadOnlyList<CollectionText> texts, IReadOnlyList<Guid> movieIds, CancellationToken cancellationToken)
    {
        var data = await LoadMembersAsync(movieIds, cancellationToken);
        return data.Grounding.FindUngrounded(texts);
    }

    /// <summary>The members as the model sees them, and the names the texts may use.</summary>
    private async Task<MembersData> LoadMembersAsync(IReadOnlyList<Guid> movieIds, CancellationToken cancellationToken)
    {
        var details = await catalog.GetMovieDetailsAsync(movieIds, Locales.English, cancellationToken);
        var russian = (await catalog.GetMoviesAsync(movieIds, Locales.Russian, cancellationToken)).ToDictionary(m => m.Id);
        var swedish = (await catalog.GetMoviesAsync(movieIds, Locales.Swedish, cancellationToken)).ToDictionary(m => m.Id);
        var maxOverview = options.Value.MaxOverviewLength;

        var movies = new List<MemberData>(details.Count);
        var references = new List<string>();
        foreach (var movie in details)
        {
            var ru = russian.GetValueOrDefault(movie.Id)?.Title ?? movie.Title;
            var sv = swedish.GetValueOrDefault(movie.Id)?.Title ?? movie.Title;
            var people = movie.Directors.Select(p => p.Name).ToList();
            var cast = movie.Cast.Take(CastPerMovie).Select(c => c.Name).ToList();
            movies.Add(new MemberData(
                new MemberTitles(movie.Title, ru, sv),
                movie.OriginalTitle,
                movie.Year,
                [.. movie.Genres.Select(g => g.Name)],
                people,
                cast,
                Cut(movie.Overview, maxOverview),
                [.. movie.Keywords.Take(10)]));
            references.AddRange([movie.Title, ru, sv, movie.OriginalTitle, .. people, .. cast, .. movie.Writers.Select(p => p.Name)]);
        }

        return new MembersData(movies, new CollectionGrounding(references));
    }

    private static string? Cut(string? text, int maxLength)
    {
        if (text is null || text.Length <= maxLength)
        {
            return text;
        }

        var cut = text[..maxLength];
        var space = cut.LastIndexOf(' ');
        return (space > maxLength / 2 ? cut[..space] : cut) + "…";
    }

    private static CollectionTexts Fallback(Activity? activity, PromptTemplate prompt, string error, int attempts)
    {
        activity?.SetStatus(ActivityStatusCode.Error, error);
        IReadOnlyList<CollectionText> empty = [.. Locales.All.Select(locale => new CollectionText(locale, "", ""))];
        return new CollectionTexts(empty, prompt.Id, Generated: false, error, attempts);
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Collection texts with prompt {PromptId}: invalid output on attempt {Attempt}: {Error}")]
    private static partial void LogInvalidOutput(ILogger logger, string promptId, int attempt, string error);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Collection texts with prompt {PromptId} failed; the draft keeps empty texts")]
    private static partial void LogCallFailed(ILogger logger, string promptId, Exception exception);

    private sealed record MembersData(IReadOnlyList<MemberData> Movies, CollectionGrounding Grounding);

    /// <summary>One member in the user message (camelCase JSON).</summary>
    private sealed record MemberData(
        MemberTitles Titles,
        string OriginalTitle,
        int? Year,
        IReadOnlyList<string> Genres,
        IReadOnlyList<string> Directors,
        IReadOnlyList<string> Cast,
        string? Overview,
        IReadOnlyList<string> Keywords);

    private sealed record MemberTitles(string En, string Ru, string Sv);
}
