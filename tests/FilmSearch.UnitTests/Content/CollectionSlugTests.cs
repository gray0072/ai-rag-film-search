using FilmSearch.Core.Content;

namespace FilmSearch.UnitTests.Content;

public sealed class CollectionSlugTests
{
    [Theory]
    [InlineData("Time travel without the action", "time-travel-without-the-action")]
    [InlineData("Swedish dramas: Bergman's winters", "swedish-dramas-bergmans-winters")]
    [InlineData("Советское кино", "sovetskoe-kino")]
    [InlineData("Uppväxtskildringar", "uppvaxtskildringar")]
    [InlineData("日本のアニメ", CollectionSlug.Fallback)]
    public void A_slug_is_the_words_of_the_title(string title, string expected) =>
        CollectionSlug.Create(title).ShouldBe(expected);
}
