using System.Text.Json;
using FilmSearch.AI.Collections;
using FilmSearch.Core.Content;

namespace FilmSearch.UnitTests.Content;

/// <summary>The checks of the model's collection texts (I27): schema, lengths per locale, and grounding in the members.</summary>
public sealed class CollectionTextsValidatorTests
{
    /// <summary>Members as the drafter passes them: titles in every locale, original titles and people.</summary>
    private static readonly CollectionGrounding Members = new(
        ["The Matrix", "Матрица", "Matrix", "Stalker", "Сталкер", "Сталкер", "Andrei Tarkovsky", "Lana Wachowski"]);

    private const string Paragraph = "Movies that ask what is real and what is a dream, told with patience and a cold eye for the machines and rooms around us.";

    [Fact]
    public void A_valid_answer_gives_three_texts()
    {
        var answer = Answer(
            en: ("Worlds that are not what they seem", $"{Paragraph}\n\nStart with **The Matrix** (1999), then **Stalker** by Andrei Tarkovsky."),
            ru: ("Миры, которые не то, чем кажутся", $"{Paragraph}\n\nНачните с «Матрицы» и **Сталкера** Андрея Тарковского."),
            sv: ("Världar som inte är vad de verkar", $"{Paragraph}\n\nBörja med **Matrix** och sedan **Stalker**."));

        CollectionTextsValidator.TryParse(answer, Members, out var texts, out var error).ShouldBeTrue(error);

        texts.Select(t => t.Locale).ShouldBe(["en", "ru", "sv"]);
        texts[0].Title.ShouldBe("Worlds that are not what they seem");
        texts[1].Intro.ShouldContain("**Сталкера**");
    }

    [Fact]
    public void A_movie_outside_the_members_is_an_error_for_the_model()
    {
        var answer = Answer(
            en: ("Worlds that are not what they seem", $"{Paragraph}\n\nLike **Inception**, **The Matrix** bends what we see."),
            ru: ("Миры, которые не то, чем кажутся", $"{Paragraph}\n\n**Матрица** и «Начало» о снах."),
            sv: ("Världar som inte är vad de verkar", $"{Paragraph}\n\nBörja med **Matrix**."));

        CollectionTextsValidator.TryParse(answer, Members, out var texts, out var error).ShouldBeFalse();

        texts.ShouldBeEmpty();
        error.ShouldContain("en.intro names movies that are not in the list: Inception.");
        error.ShouldContain("ru.intro names movies that are not in the list: Начало.");
        error.ShouldNotContain("sv.intro");
    }

    [Theory]
    [InlineData("not json", "not valid JSON")]
    [InlineData("""{"en":{"title":"x","intro":"y"}}""", "must have the objects en, ru and sv")]
    public void Malformed_answers_are_rejected(string answer, string expected)
    {
        CollectionTextsValidator.TryParse(answer, Members, out _, out var error).ShouldBeFalse();
        error.ShouldContain(expected);
    }

    [Fact]
    public void Too_short_or_too_long_texts_are_named_per_locale()
    {
        var answer = Answer(
            en: ("Ok", Paragraph + Paragraph),
            ru: ("Миры, которые не то, чем кажутся", "Коротко."),
            sv: (new string('x', 80), Paragraph + Paragraph));

        CollectionTextsValidator.TryParse(answer, Members, out _, out var error).ShouldBeFalse();

        error.ShouldContain("en.title must have 3 to 70 characters (it has 2).");
        error.ShouldContain("ru.intro must have 120 to 1500 characters");
        error.ShouldContain("sv.title must have 3 to 70 characters (it has 80).");
    }

    [Fact]
    public void A_code_fence_is_accepted()
    {
        var answer = "```json\n" + Answer(
            en: ("Worlds that are not what they seem", Paragraph + Paragraph),
            ru: ("Миры, которые не то, чем кажутся", Paragraph + Paragraph),
            sv: ("Världar som inte är vad de verkar", Paragraph + Paragraph)) + "\n```";

        CollectionTextsValidator.TryParse(answer, Members, out _, out var error).ShouldBeTrue(error);
    }

    [Fact]
    public void Grounding_allows_the_collections_own_titles_and_people_of_the_members()
    {
        IReadOnlyList<CollectionText> texts =
        [
            new("en", "Machine Dreams", "**Machine Dreams** opens with **The Matrix** by **Lana Wachowski**."),
            new("ru", "Машинные сны", "В подборке «Машинные сны» есть **Сталкер**, а не «Солярис»."),
        ];

        var ungrounded = Members.FindUngrounded(texts);

        ungrounded.Keys.ShouldBe(["ru"]);
        ungrounded["ru"].ShouldBe(["Солярис"]);
    }

    [Fact]
    public void The_schema_requires_every_locale_with_a_title_and_an_intro()
    {
        var schema = CollectionTextsSchema.Schema;

        schema.GetProperty("required").EnumerateArray().Select(e => e.GetString()).ShouldBe(["en", "ru", "sv"], ignoreOrder: true);
        schema.GetProperty("additionalProperties").GetBoolean().ShouldBeFalse();
        var en = schema.GetProperty("properties").GetProperty("en");
        en.GetProperty("required").EnumerateArray().Select(e => e.GetString()).ShouldBe(["title", "intro"], ignoreOrder: true);
    }

    private static string Answer((string Title, string Intro) en, (string Title, string Intro) ru, (string Title, string Intro) sv) =>
        JsonSerializer.Serialize(new
        {
            en = new { title = en.Title, intro = en.Intro },
            ru = new { title = ru.Title, intro = ru.Intro },
            sv = new { title = sv.Title, intro = sv.Intro },
        });
}
