using FilmSearch.Core.Catalog;

namespace FilmSearch.UnitTests.Catalog;

/// <summary>Person slugs (I26, spec 11 §3, FR-SEO-12): the name with the movie slug rules, no year.</summary>
public sealed class PersonSlugTests
{
    [Theory]
    [InlineData("Christopher Nolan", "christopher-nolan")]
    [InlineData("Lupita Nyong'o", "lupita-nyongo")]
    [InlineData("Pedro Almodóvar", "pedro-almodovar")]
    [InlineData("Alicia Vikander", "alicia-vikander")]
    [InlineData("Ingmar Bergman", "ingmar-bergman")]
    [InlineData("Max von Sydow", "max-von-sydow")]
    [InlineData("Stellan Skarsgård", "stellan-skarsgard")]
    [InlineData("Noomi Rapace", "noomi-rapace")]
    [InlineData("Андрей Тарковский", "andrey-tarkovskiy")]
    [InlineData("Мерил Стрип", "meril-strip")]
    [InlineData("Joseph Gordon-Levitt", "joseph-gordon-levitt")]
    [InlineData("50 Cent", "50-cent")]
    [InlineData("  Jean-Luc   Godard ", "jean-luc-godard")]
    public void Names_become_words(string name, string expected) =>
        PersonSlug.Create(name).ShouldBe(expected);

    [Fact]
    public void A_name_without_latin_letters_after_transliteration_gets_the_fallback() =>
        PersonSlug.Create("宮崎駿").ShouldBe(PersonSlug.Fallback);

    [Fact]
    public void A_long_name_is_cut_at_a_word_and_stays_well_formed()
    {
        var slug = PersonSlug.Create(string.Join(' ', Enumerable.Repeat("Bartholomew", 12)));

        slug.Length.ShouldBeLessThanOrEqualTo(MovieSlug.MaxTitleLength);
        slug.ShouldEndWith("bartholomew");
        MovieSlug.IsWellFormed(MovieSlug.WithSuffix(slug, 12)).ShouldBeTrue();
    }

    [Fact]
    public void A_person_slug_is_the_movie_slug_of_the_name_without_a_year() =>
        PersonSlug.Create("Ðorđe & Łukasz — Æon").ShouldBe(MovieSlug.Create("Ðorđe & Łukasz — Æon", null));
}
