using System.Globalization;
using System.Text;
using FilmSearch.Core.Localization;
using FilmSearch.Evals.Collections;
using FilmSearch.Evals.Metrics;

namespace FilmSearch.Evals.Reports;

/// <summary>Averages of a group of collection runs (all, or one locale).</summary>
public sealed record CollectionsSummary(
    int Runs,
    double Precision,
    double Ceiling,
    double Recall,
    double? JudgedPrecision,
    double GeneratedRate,
    double RetryRate,
    double GroundingViolationRate,
    int UngroundedInFinal,
    double LanguageRate,
    double? Fluency,
    double? UnsupportedClaimsPerRun,
    double MembersP50Ms,
    double TextsP50Ms)
{
    public static CollectionsSummary Of(IReadOnlyList<CollectionRun> runs, string? locale = null)
    {
        double Avg(Func<CollectionRun, double> value) => runs.Count == 0 ? 0 : runs.Average(value);
        var judged = runs.Where(r => r.JudgedPrecision is not null).ToList();
        var texts = runs.Where(r => r.Generated).ToList();
        var languageChecks = texts.SelectMany(r => r.Languages.Where(l => locale is null || l.Key == locale)).ToList();
        var verdictTexts = runs.Where(r => r.Verdict is not null)
            .SelectMany(r => r.Verdict!.Texts.Where(t => locale is null || t.Locale == locale))
            .ToList();
        var verdictRuns = runs.Count(r => r.Verdict is not null && r.Generated);

        return new CollectionsSummary(
            runs.Count,
            Avg(r => r.Precision),
            Avg(r => r.Ceiling),
            Avg(r => r.Recall),
            judged.Count == 0 ? null : judged.Average(r => r.JudgedPrecision!.Value),
            Avg(r => r.Generated ? 1 : 0),
            Avg(r => r.Attempts > 1 ? 1 : 0),
            Avg(r => r.GroundingRejections > 0 ? 1 : 0),
            runs.Sum(r => r.UngroundedInFinal),
            languageChecks.Count == 0 ? 0 : (double)languageChecks.Count(l => l.Key == l.Value) / languageChecks.Count,
            verdictTexts.Count == 0 ? null : verdictTexts.Average(t => t.Fluency),
            verdictRuns == 0 ? null : (double)verdictTexts.Sum(t => t.UnsupportedClaims.Count) / verdictRuns,
            runs.Count == 0 ? 0 : RetrievalMetrics.Percentile([.. runs.Select(r => r.MembersMs)], 50),
            texts.Count == 0 ? 0 : RetrievalMetrics.Percentile([.. texts.Select(r => r.TextsMs)], 50));
    }
}

/// <summary>Markdown and JSON report of the collections suite (I27).</summary>
public static class CollectionsReport
{
    public static string ToMarkdown(RunHeader header, IReadOnlyList<CollectionCaseResult> results)
    {
        var all = results.SelectMany(r => r.Runs).ToList();
        var md = new StringBuilder();
        md.AppendLine(CultureInfo.InvariantCulture, $"# Collections evaluation: {header.Label} — {header.StartedAt:yyyy-MM-dd}");
        md.AppendLine();
        md.Append(header.ToMarkdown());
        md.AppendLine();
        md.AppendLine("Per run (theme × repeat) the drafter finds the members (hybrid search with query understanding, movies with an");
        md.AppendLine("offer) and writes the texts. **Precision** = members in the labels / members; the labels come from a rule over the");
        md.AppendLine("seed (keywords, genres, language) and miss fitting movies without the keyword, so it is a lower bound; **ceiling** is");
        md.AppendLine("the best precision the labels allow. **Judged precision** = members the LLM judge accepts. **Texts**: the model gave");
        md.AppendLine("valid texts (else the draft has empty texts). **Grounding violations**: runs where an answer of the model named a");
        md.AppendLine("movie outside the members (rejected and retried); **left in final texts** must be 0. **Language**: intros detected in");
        md.AppendLine("their locale's language. **Fluency** 1–5 and **unsupported claims** per run are the judge's.");
        md.AppendLine();

        md.AppendLine("## Summary");
        md.AppendLine();
        md.AppendLine("| Group | Runs | Precision | Ceiling | Recall | Judged precision | Texts | Retry | Grounding violations | Left in final texts | Language | Fluency | Unsupported claims / run | Members p50 ms | Texts p50 ms |");
        md.AppendLine("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
        Row(md, "all", CollectionsSummary.Of(all));
        foreach (var locale in Locales.All)
        {
            Row(md, $"theme in {locale}", CollectionsSummary.Of([.. results.Where(r => r.Case.Locale == locale).SelectMany(r => r.Runs)]));
        }

        md.AppendLine();
        md.AppendLine("Texts by language (all themes): language detected right and the judge's fluency.");
        md.AppendLine();
        md.AppendLine("| Text locale | Language | Fluency | Unsupported claims |");
        md.AppendLine("|---|---|---|---|");
        foreach (var locale in Locales.All)
        {
            var s = CollectionsSummary.Of(all, locale);
            var claims = all.Where(r => r.Verdict is not null).Sum(r => r.Verdict!.Texts.Where(t => t.Locale == locale).Sum(t => t.UnsupportedClaims.Count));
            md.AppendLine(CultureInfo.InvariantCulture, $"| {locale} | {P(s.LanguageRate)} | {F(s.Fluency)} | {claims} |");
        }

        md.AppendLine();
        md.AppendLine("## Themes");
        md.AppendLine();
        md.AppendLine("| Case | Theme | Relevant | Members | Precision | Judged | Understood | English title | Attempts | Off-topic (judge) |");
        md.AppendLine("|---|---|---|---|---|---|---|---|---|---|");
        foreach (var result in results)
        {
            foreach (var run in result.Runs)
            {
                var offTopic = run.Verdict is null ? "–" : string.Join(", ", run.Verdict.OffTopic.Select(n => n <= run.MemberTitles.Count ? run.MemberTitles[n - 1] : $"#{n}"));
                md.AppendLine(CultureInfo.InvariantCulture,
                    $"| {result.Case.Id} | {Cell(result.Case.Theme)} | {result.Case.Relevant.Count} | {run.MemberTmdbIds.Count} | {P(run.Precision)} | {(run.JudgedPrecision is { } j ? P(j) : "–")} | {Cell(run.Understood ?? "–")} | {Cell(run.Texts.FirstOrDefault(t => t.Locale == Locales.English)?.Title ?? (run.Error is null ? "–" : "(failed)"))} | {run.Attempts} | {Cell(offTopic)} |");
            }
        }

        md.AppendLine();
        md.AppendLine("## Problems");
        md.AppendLine();
        var problems = results.SelectMany(r => r.Runs.Select(run => (r.Case, run)))
            .Where(x => x.run.Error is not null || x.run.Verdict?.Texts.Any(t => t.UnsupportedClaims.Count > 0) == true || x.run.JudgeError is not null)
            .ToList();
        if (problems.Count == 0)
        {
            md.AppendLine("None.");
        }

        foreach (var (c, run) in problems)
        {
            md.AppendLine(CultureInfo.InvariantCulture, $"- **{c.Id}**");
            if (run.Error is not null)
            {
                md.AppendLine(CultureInfo.InvariantCulture, $"  - texts failed: {Cell(run.Error)}");
            }

            if (run.JudgeError is not null)
            {
                md.AppendLine(CultureInfo.InvariantCulture, $"  - judge failed: {Cell(run.JudgeError)}");
            }

            foreach (var t in run.Verdict?.Texts ?? [])
            {
                foreach (var claim in t.UnsupportedClaims)
                {
                    md.AppendLine(CultureInfo.InvariantCulture, $"  - unsupported ({t.Locale}): {Cell(claim)}");
                }
            }
        }

        md.AppendLine();
        md.AppendLine("Full texts, members and the judge's comments are in the JSON report.");
        md.AppendLine();
        md.AppendLine("## Conclusion");
        md.AppendLine();
        md.AppendLine("_Write after reading the numbers: what changed, why, and what to try next._");
        return md.ToString();
    }

    public static object ToJson(RunHeader header, IReadOnlyList<CollectionCaseResult> results) => new
    {
        header,
        summary = CollectionsSummary.Of([.. results.SelectMany(r => r.Runs)]),
        cases = results,
    };

    private static void Row(StringBuilder md, string group, CollectionsSummary s) =>
        md.AppendLine(CultureInfo.InvariantCulture,
            $"| {group} | {s.Runs} | {P(s.Precision)} | {P(s.Ceiling)} | {P(s.Recall)} | {(s.JudgedPrecision is { } j ? P(j) : "–")} | {P(s.GeneratedRate)} | {P(s.RetryRate)} | {P(s.GroundingViolationRate)} | {s.UngroundedInFinal} | {P(s.LanguageRate)} | {F(s.Fluency)} | {F(s.UnsupportedClaimsPerRun)} | {s.MembersP50Ms:0} | {s.TextsP50Ms:0} |");

    private static string P(double value) => value.ToString("P0", CultureInfo.InvariantCulture).Replace(" ", "", StringComparison.Ordinal);

    private static string F(double? value) => value is { } v ? v.ToString("0.00", CultureInfo.InvariantCulture) : "–";

    private static string Cell(string text) => text.Replace("|", "\\|", StringComparison.Ordinal).ReplaceLineEndings(" ");
}
