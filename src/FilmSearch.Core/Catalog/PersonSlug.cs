namespace FilmSearch.Core.Catalog;

/// <summary>
/// URL slugs of people (I26, spec 11 §3, FR-SEO-12): the name with the <see cref="MovieSlug"/> rules and no year
/// (<c>christopher-nolan</c>, <c>andrey-tarkovskiy</c>). Assigned once, when the person is created, and never changed; a
/// collision gets <c>-2</c>, <c>-3</c> in order of creation (<see cref="MovieSlug.WithSuffix"/>). The migration
/// <c>I26_AddPersonSlugs</c> backfills existing people with the same rules in SQL; an integration test keeps the two in step.
/// </summary>
public static class PersonSlug
{
    /// <summary>Slug of a name without any Latin letters or digits after transliteration (a Japanese name).</summary>
    public const string Fallback = "person";

    /// <summary>The slug of a name without a collision suffix: <c>"Christopher Nolan"</c> → <c>christopher-nolan</c>.</summary>
    public static string Create(string name)
    {
        var slug = MovieSlug.Words(name);
        return slug.Length == 0 ? Fallback : slug;
    }
}
