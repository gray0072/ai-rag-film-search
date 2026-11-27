namespace FilmSearch.AI.Collections;

/// <summary>Configuration section <c>Collections</c> (I27): how drafts of collections are made.</summary>
public sealed class CollectionOptions
{
    public const string SectionName = "Collections";

    /// <summary>Members of a new draft: the best movies with an active offer for the theme.</summary>
    public int DraftSize { get; set; } = 12;

    /// <summary>
    /// Search results read for a draft; movies without an active offer are skipped, so it is larger than
    /// <see cref="DraftSize"/>.
    /// </summary>
    public int SearchPoolSize { get; set; } = 30;

    /// <summary>Run query understanding on the theme ("Soviet comedies" → language and genre filters), as the search page does.</summary>
    public bool Understand { get; set; } = true;

    /// <summary>Prompt version of <c>collection-intro</c>; null takes the latest embedded version.</summary>
    public int? PromptVersion { get; set; }

    /// <summary>Chat profile of the texts; null uses the active chat profile.</summary>
    public string? ChatProfile { get; set; }

    /// <summary>Some variety in the wording, but the facts come from the data (low).</summary>
    public float Temperature { get; set; } = 0.3f;

    /// <summary>Output token limit of one call: three titles and intros of about 100 words.</summary>
    public int MaxOutputTokens { get; set; } = 2500;

    /// <summary>Overviews passed to the model are cut to this many characters (the prompt stays small).</summary>
    public int MaxOverviewLength { get; set; } = 400;
}
