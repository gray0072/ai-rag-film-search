using FilmSearch.Core.Catalog;

namespace FilmSearch.Core.Content;

/// <summary>
/// URL slugs of collections (I27, spec 11 §3): the words of the English title with the rules of <see cref="MovieSlug"/>
/// (<c>time-travel-without-the-action</c>), without a year; a title without Latin letters becomes <c>collection</c>.
/// Collisions get <c>-2</c>, <c>-3</c> (<see cref="MovieSlug.WithSuffix"/>). The slug is made when the draft is made and
/// again when the model writes its texts again; an admin may edit it; from the first publication it is fixed.
/// </summary>
public static class CollectionSlug
{
    public const int MaxLength = MovieSlug.MaxLength;

    public const string Fallback = "collection";

    /// <summary>The slug of a title without a collision suffix.</summary>
    public static string Create(string title)
    {
        var slug = MovieSlug.Words(title);
        return slug.Length == 0 ? Fallback : slug;
    }
}
