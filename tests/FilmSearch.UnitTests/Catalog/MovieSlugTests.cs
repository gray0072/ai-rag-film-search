using FilmSearch.Core.Catalog;

namespace FilmSearch.UnitTests.Catalog;

/// <summary>Movie slugs (I24, spec 11 §3, FR-SEO-3): readable lower-case ASCII from the English title and the year.</summary>
public sealed class MovieSlugTests
{
    [Theory]
    [InlineData("The Godfather", 1972, "the-godfather-1972")]
    [InlineData("Amélie", 2001, "amelie-2001")]
    [InlineData("Schindler's List", 1993, "schindlers-list-1993")]
    [InlineData("Léon: The Professional", 1994, "leon-the-professional-1994")]
    [InlineData("  Spider-Man: Into the Spider-Verse  ", 2018, "spider-man-into-the-spider-verse-2018")]
    [InlineData("WALL·E", 2008, "wall-e-2008")]
    [InlineData("2001: A Space Odyssey", 1968, "2001-a-space-odyssey-1968")]
    [InlineData("Se7en", 1995, "se7en-1995")]
    [InlineData("Ðorđe & Łukasz — Æon", 2020, "dorde-lukasz-aeon-2020")]
    public void Latin_titles_keep_their_words(string title, int year, string expected) =>
        MovieSlug.Create(title, year).ShouldBe(expected);

    [Theory]
    [InlineData("Сталкер", 1979, "stalker-1979")]
    [InlineData("Ирония судьбы, или С лёгким паром!", 1976, "ironiya-sudby-ili-s-legkim-parom-1976")]
    [InlineData("Щукин и Шурик: Жизнь в Харькове", null, "shchukin-i-shurik-zhizn-v-kharkove")]
    [InlineData("Объект «Ъ»", 2000, "obekt-2000")]
    [InlineData("Їжак у тумані", 1975, "yizhak-u-tumani-1975")]
    public void Cyrillic_titles_are_transliterated(string title, int? year, string expected) =>
        MovieSlug.Create(title, year).ShouldBe(expected);

    [Theory]
    [InlineData("Så som i himmelen", 2004, "sa-som-i-himmelen-2004")]
    [InlineData("Män som hatar kvinnor", 2009, "man-som-hatar-kvinnor-2009")]
    [InlineData("Jägarna", 1996, "jagarna-1996")]
    [InlineData("Ödets ö", null, "odets-o")]
    public void Swedish_letters_lose_their_dots_and_rings(string title, int? year, string expected) =>
        MovieSlug.Create(title, year).ShouldBe(expected);

    [Fact]
    public void A_movie_without_a_year_has_the_title_only() =>
        MovieSlug.Create("Untitled Project", null).ShouldBe("untitled-project");

    [Theory]
    [InlineData("千と千尋の神隠し", 2001, "movie-2001")]
    [InlineData("!!!", null, "movie")]
    public void A_title_without_latin_letters_after_transliteration_falls_back(string title, int? year, string expected) =>
        MovieSlug.Create(title, year).ShouldBe(expected);

    [Fact]
    public void A_long_title_is_cut_after_a_whole_word()
    {
        var title = string.Join(' ', Enumerable.Repeat("night", 30));

        var slug = MovieSlug.Create(title, 1999);

        slug.ShouldEndWith("-1999");
        var words = slug[..^"-1999".Length];
        words.Length.ShouldBeLessThanOrEqualTo(MovieSlug.MaxTitleLength);
        words.Split('-').ShouldAllBe(word => word == "night");
        slug.Length.ShouldBeLessThanOrEqualTo(MovieSlug.MaxLength);
    }

    [Fact]
    public void Collisions_get_a_number_from_two_on()
    {
        MovieSlug.WithSuffix("solaris-1972", 1).ShouldBe("solaris-1972");
        MovieSlug.WithSuffix("solaris-1972", 2).ShouldBe("solaris-1972-2");
        MovieSlug.WithSuffix("solaris-1972", 3).ShouldBe("solaris-1972-3");
    }

    [Theory]
    [InlineData("the-godfather-1972", true)]
    [InlineData("movie", true)]
    [InlineData("The-Godfather", false)]
    [InlineData("-godfather", false)]
    [InlineData("godfather-", false)]
    [InlineData("god--father", false)]
    [InlineData("god father", false)]
    [InlineData("01a1eaf7-47dc-7022-b15b-d662d0575590", true)]
    [InlineData("", false)]
    public void Well_formed_slugs_are_recognized(string value, bool expected) =>
        MovieSlug.IsWellFormed(value).ShouldBe(expected);
}
