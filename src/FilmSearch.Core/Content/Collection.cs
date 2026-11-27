namespace FilmSearch.Core.Content;

/// <summary>
/// A themed collection of movies (I27, FR-SEO-13, spec 03 "Content"): editorial content of the store, drafted by AI from
/// a theme and published by an admin. Only published collections have a public page (<c>/collections/{slug}</c>).
/// </summary>
public sealed class Collection
{
    public Guid Id { get; set; }

    /// <summary>URL slug (<see cref="CollectionSlug"/>); can change while the collection was never published, then it is fixed.</summary>
    public required string Slug { get; set; }

    public CollectionStatus Status { get; set; }

    /// <summary>The theme the admin typed ("time travel without action"), in any supported language.</summary>
    public required string Theme { get; set; }

    /// <summary>The prompt that wrote the current texts (<c>collection-intro.v1</c>); null when a person wrote them or the model failed.</summary>
    public string? IntroPromptId { get; set; }

    /// <summary>Why the last generation of the texts failed (the draft then has empty texts); null after a success.</summary>
    public string? IntroError { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }

    /// <summary>First publication; from then on the slug is fixed (published URLs never change).</summary>
    public DateTimeOffset? FirstPublishedAt { get; set; }

    /// <summary>The current publication; null for a draft.</summary>
    public DateTimeOffset? PublishedAt { get; set; }

    public List<CollectionTranslation> Translations { get; set; } = [];

    /// <summary>Members of the collection; the page shows them by <see cref="CollectionItem.Position"/>.</summary>
    public List<CollectionItem> Items { get; set; } = [];
}

public enum CollectionStatus
{
    Draft,
    Published,
}

/// <summary>Title and intro of a collection in one locale (<c>en</c>, <c>ru</c>, <c>sv</c>).</summary>
public sealed class CollectionTranslation
{
    public Guid CollectionId { get; set; }

    public required string Locale { get; set; }

    public string Title { get; set; } = "";

    /// <summary>A few short paragraphs separated by blank lines; movie titles in <c>**bold**</c>. Rendered without HTML.</summary>
    public string Intro { get; set; } = "";
}

/// <summary>A member movie of a collection.</summary>
public sealed class CollectionItem
{
    public Guid CollectionId { get; set; }

    public Guid MovieId { get; set; }

    /// <summary>Order on the page, starting at 1.</summary>
    public int Position { get; set; }

    /// <summary>Fused score of the hybrid search that found the movie; null for a movie an admin added.</summary>
    public double? Score { get; set; }
}

/// <summary>Limits of collections (also the database column lengths and the validation of the admin endpoints).</summary>
public static class CollectionLimits
{
    public const int ThemeMaxLength = 200;

    public const int TitleMaxLength = 100;

    public const int IntroMaxLength = 3000;

    /// <summary>Fewest members of a published collection: fewer make a thin page.</summary>
    public const int MinPublishedItems = 3;

    /// <summary>Most members of one collection.</summary>
    public const int MaxItems = 48;
}
