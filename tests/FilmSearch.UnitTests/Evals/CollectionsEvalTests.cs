using FilmSearch.Evals;
using FilmSearch.Evals.Collections;
using FilmSearch.Evals.Datasets;

namespace FilmSearch.UnitTests.Evals;

/// <summary>The collections suite (I27): the committed dataset, its validation and the judge's answer parsing.</summary>
public sealed class CollectionsEvalTests
{
    private static readonly string Root = RepositoryPaths.FindRoot();

    [Fact]
    public void Collections_golden_set_is_valid()
    {
        var seed = DatasetLoader.LoadSeed(RepositoryPaths.SeedFile(Root));
        var dataset = DatasetLoader.Load<CollectionCase>(Path.Combine(RepositoryPaths.Datasets(Root), DatasetLoader.CollectionsFileName));

        DatasetLoader.ValidateCollections(dataset.Cases, seed).ShouldBeEmpty();
        dataset.Cases.Count.ShouldBeGreaterThanOrEqualTo(12);
    }

    [Fact]
    public void Validation_reports_unknown_movies_small_themes_and_missing_locales()
    {
        var seed = new SeedCatalog(
            new Dictionary<int, IReadOnlySet<string>> { [1] = new HashSet<string>(), [2] = new HashSet<string>(), [3] = new HashSet<string>() },
            new HashSet<string>());
        CollectionCase[] cases =
        [
            new("a", "time travel", "en", [1, 2, 3], "keyword time travel"),
            new("a", "zombies", "de", [1, 2, 99], "keyword zombie"),
            new("b", "space", "en", [1], ""),
        ];

        var errors = DatasetLoader.ValidateCollections(cases, seed);

        errors.ShouldContain("a: duplicate id.");
        errors.ShouldContain("a: unknown locale 'de'.");
        errors.ShouldContain("a: TMDB id 99 is not in the seed.");
        errors.ShouldContain("b: theme and rule are required.");
        errors.ShouldContain(e => e.StartsWith("b: at least 3 relevant movies", StringComparison.Ordinal));
        errors.ShouldContain(e => e.StartsWith("Only 0 collection themes in 'ru'", StringComparison.Ordinal));
    }

    [Fact]
    public void The_judge_answer_is_parsed_and_checked()
    {
        const string answer = """
            {"comment":"One movie is off.","offTopic":[3,3],"texts":[{"locale":"en","fluency":5,"unsupportedClaims":[]},
             {"locale":"ru","fluency":3,"unsupportedClaims":["won an Oscar"]}]}
            """;

        CollectionJudge.TryParse(answer, memberCount: 4, out var verdict, out var error).ShouldBeTrue(error);
        verdict!.OffTopic.ShouldBe([3]);
        verdict.Texts[1].UnsupportedClaims.ShouldBe(["won an Oscar"]);

        CollectionJudge.TryParse(answer, memberCount: 2, out _, out error).ShouldBeFalse();
        error.ShouldContain("from 1 to 2");
        CollectionJudge.TryParse("""{"comment":"x","offTopic":[],"texts":[{"locale":"en","fluency":9,"unsupportedClaims":[]}]}""", 2, out _, out error).ShouldBeFalse();
        error.ShouldContain("fluency");
        CollectionJudge.TryParse("no json", 2, out _, out error).ShouldBeFalse();
    }
}
