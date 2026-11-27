using System.Collections.Concurrent;
using System.Diagnostics;
using FilmSearch.AI.Assistant;
using FilmSearch.AI.Collections;
using FilmSearch.Core.Catalog;
using FilmSearch.Core.Content;
using FilmSearch.Core.Localization;
using FilmSearch.Evals.Assistant;
using FilmSearch.Evals.Datasets;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace FilmSearch.Evals.Collections;

/// <summary>One draft of a theme: the members, how many the labels confirm, the texts and their checks.</summary>
public sealed record CollectionRun
{
    public required IReadOnlyList<int> MemberTmdbIds { get; init; }

    public required IReadOnlyList<string> MemberTitles { get; init; }

    /// <summary>Members that the labels list as relevant.</summary>
    public int Hits { get; init; }

    /// <summary>Hits / members (0 without members).</summary>
    public double Precision { get; init; }

    /// <summary>The best precision the labels allow: min(relevant, draft size) / draft size.</summary>
    public double Ceiling { get; init; }

    public double Recall { get; init; }

    public bool Degraded { get; init; }

    /// <summary>Filters and text query understanding found in the theme (for reading the report).</summary>
    public string? Understood { get; init; }

    public bool Generated { get; init; }

    public int Attempts { get; init; }

    public string? Error { get; init; }

    /// <summary>The model's answers that named a movie outside the members (rejected and retried).</summary>
    public int GroundingRejections { get; init; }

    /// <summary>Names in the final texts that are not members (0 by construction: such texts are rejected).</summary>
    public int UngroundedInFinal { get; init; }

    public IReadOnlyList<CollectionText> Texts { get; init; } = [];

    /// <summary>Detected language of each intro by locale (<see cref="LanguageDetector"/>).</summary>
    public IReadOnlyDictionary<string, string> Languages { get; init; } = new Dictionary<string, string>();

    /// <summary>Bold or quoted titles per intro by locale.</summary>
    public IReadOnlyDictionary<string, int> NamedTitles { get; init; } = new Dictionary<string, int>();

    public CollectionVerdict? Verdict { get; init; }

    public string? JudgeError { get; init; }

    /// <summary>Members the judge accepts / members; null without a verdict.</summary>
    public double? JudgedPrecision { get; init; }

    public double MembersMs { get; init; }

    public double TextsMs { get; init; }
}

public sealed record CollectionCaseResult(CollectionCase Case, IReadOnlyList<CollectionRun> Runs);

/// <summary>
/// The collections suite (I27): for every theme the real <see cref="ICollectionDrafter"/> finds the members (hybrid search
/// with query understanding) and writes the texts (chat model); the suite measures member precision against the labels,
/// grounding (answers rejected for naming other movies, names left in the final texts), the language of each intro, and,
/// with a judge, the members that do not fit and the fluency and unsupported claims of the texts.
/// </summary>
public sealed class CollectionsSuite(IServiceProvider services, IReadOnlyDictionary<Guid, int> tmdbIds, CollectionJudge? judge, int parallel)
{
    private const string GroundingError = "names movies that are not in the list";

    public async Task<IReadOnlyList<CollectionCaseResult>> RunAsync(IReadOnlyList<CollectionCase> cases, int repeat, CancellationToken ct)
    {
        var runs = new ConcurrentDictionary<(int Case, int Run), CollectionRun>();
        var work = cases.SelectMany((c, index) => Enumerable.Range(0, repeat).Select(run => (index, run, c))).ToList();
        var done = 0;
        await Parallel.ForEachAsync(work, new ParallelOptions { MaxDegreeOfParallelism = parallel, CancellationToken = ct }, async (item, token) =>
        {
            runs[(item.index, item.run)] = await RunCaseAsync(item.c, token);
            Console.Error.WriteLine($"[{Interlocked.Increment(ref done)}/{work.Count}] {item.c.Id}");
        });

        return [.. cases.Select((c, index) => new CollectionCaseResult(c, [.. Enumerable.Range(0, repeat).Select(run => runs[(index, run)])]))];
    }

    private async Task<CollectionRun> RunCaseAsync(CollectionCase c, CancellationToken ct)
    {
        await using var scope = services.CreateAsyncScope();
        var drafter = scope.ServiceProvider.GetRequiredService<ICollectionDrafter>();
        var catalog = scope.ServiceProvider.GetRequiredService<ICatalogReader>();
        var draftSize = scope.ServiceProvider.GetRequiredService<IOptions<CollectionOptions>>().Value.DraftSize;

        var clock = Stopwatch.StartNew();
        var members = await drafter.FindMembersAsync(c.Theme, ct);
        var membersMs = clock.Elapsed.TotalMilliseconds;
        var ids = members.Movies.Select(m => m.MovieId).ToList();
        var tmdb = ids.Select(id => tmdbIds.GetValueOrDefault(id)).ToList();
        var relevant = c.Relevant.ToHashSet();
        var hits = tmdb.Count(relevant.Contains);
        var details = await catalog.GetMovieDetailsAsync(ids, Locales.English, ct);

        clock.Restart();
        var texts = ids.Count > 0 ? await drafter.WriteTextsAsync(c.Theme, ids, ct) : null;
        var textsMs = clock.Elapsed.TotalMilliseconds;
        var generated = texts?.Generated == true;
        var finalTexts = generated ? texts!.Texts : [];
        var ungrounded = generated ? await drafter.FindUngroundedTitlesAsync(finalTexts, ids, ct) : new Dictionary<string, IReadOnlyList<string>>();

        CollectionVerdict? verdict = null;
        string? judgeError = null;
        if (judge is not null && details.Count > 0)
        {
            (verdict, judgeError) = await judge.JudgeAsync(c.Theme, details, generated ? finalTexts : null, ct);
        }

        return new CollectionRun
        {
            MemberTmdbIds = tmdb,
            MemberTitles = [.. details.Select(d => d.Title)],
            Hits = hits,
            Precision = ids.Count == 0 ? 0 : (double)hits / ids.Count,
            Ceiling = (double)Math.Min(c.Relevant.Count, draftSize) / draftSize,
            Recall = c.Relevant.Count == 0 ? 0 : (double)hits / c.Relevant.Count,
            Degraded = members.Degraded,
            Understood = members.Understood is { } u ? Describe(u) : null,
            Generated = generated,
            Attempts = texts?.Attempts ?? 0,
            Error = texts?.Error,
            GroundingRejections = texts?.RejectedAnswers?.Count(e => e.Contains(GroundingError, StringComparison.Ordinal)) ?? 0,
            UngroundedInFinal = ungrounded.Values.Sum(v => v.Count),
            Texts = finalTexts,
            Languages = finalTexts.ToDictionary(t => t.Locale, t => LanguageDetector.Detect(t.Intro)),
            NamedTitles = finalTexts.ToDictionary(t => t.Locale, t => GroundingCheck.Candidates(t.Intro).Distinct().Count()),
            Verdict = verdict,
            JudgeError = judgeError,
            JudgedPrecision = verdict is null || ids.Count == 0 ? null : (double)(ids.Count - verdict.OffTopic.Count) / ids.Count,
            MembersMs = membersMs,
            TextsMs = textsMs,
        };
    }

    private static string Describe(Core.Search.UnderstoodQuery u)
    {
        var f = u.Filters;
        var parts = new List<string> { $"\"{u.SemanticQuery}\"" };
        if (f.GenresInclude.Count > 0)
        {
            parts.Add("genres " + string.Join("/", f.GenresInclude));
        }

        if (f.GenresExclude.Count > 0)
        {
            parts.Add("not " + string.Join("/", f.GenresExclude));
        }

        if (f.Language is not null)
        {
            parts.Add("language " + f.Language);
        }

        if (f.YearFrom is not null || f.YearTo is not null)
        {
            parts.Add($"years {f.YearFrom}–{f.YearTo}");
        }

        return $"{u.Source.ToString().ToLowerInvariant()}: {string.Join(", ", parts)}";
    }
}
