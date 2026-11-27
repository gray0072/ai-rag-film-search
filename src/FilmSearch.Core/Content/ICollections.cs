namespace FilmSearch.Core.Content;

/// <summary>Public read side of collections (I27): only published collections, texts in the requested locale.</summary>
public interface ICollectionReader
{
    /// <summary>Published collections, most recently published first; with <paramref name="movieId"/> only those that contain the movie.</summary>
    Task<IReadOnlyList<CollectionSummary>> ListPublishedAsync(Guid? movieId, string locale, int limit, CancellationToken cancellationToken);

    /// <summary>The published collection with this slug, or null (unknown slug or a draft).</summary>
    Task<CollectionDetails?> GetPublishedAsync(string slug, string locale, CancellationToken cancellationToken);

    Task<CollectionsSitemap> GetSitemapAsync(CancellationToken cancellationToken);
}

/// <summary>
/// The admin side of collections (I27): drafts from a theme, edits, publication. Publishing (and editing a published
/// collection) checks that every locale has a title and an intro and that the intros name no movie outside the members
/// (<see cref="ICollectionDrafter.FindUngroundedTitlesAsync"/>). Changes of published collections tell the web app to
/// refresh its pages (<see cref="IContentChangeNotifier"/>).
/// </summary>
public interface ICollectionEditor
{
    Task<IReadOnlyList<AdminCollectionListItem>> ListAsync(CancellationToken cancellationToken);

    /// <summary>The collection with its members as movies of <paramref name="locale"/>, or null.</summary>
    Task<AdminCollection?> GetAsync(Guid id, string locale, CancellationToken cancellationToken);

    /// <summary>A new draft: members from the hybrid search for the theme and texts written by the model (empty when it failed).</summary>
    Task<AdminCollection> CreateDraftAsync(string theme, string locale, CancellationToken cancellationToken);

    Task<CollectionChangeResult> UpdateAsync(Guid id, CollectionUpdate update, string locale, CancellationToken cancellationToken);

    /// <summary>Writes the texts again from the current members (drafts only: a published text is changed by an edit, which is checked).</summary>
    Task<CollectionChangeResult> RegenerateTextsAsync(Guid id, string locale, CancellationToken cancellationToken);

    Task<CollectionChangeResult> PublishAsync(Guid id, string locale, CancellationToken cancellationToken);

    Task<CollectionChangeResult> UnpublishAsync(Guid id, string locale, CancellationToken cancellationToken);

    /// <summary>False when there is no such collection.</summary>
    Task<bool> DeleteAsync(Guid id, CancellationToken cancellationToken);
}

/// <summary>
/// The AI part of collections (I27, implemented in <c>FilmSearch.AI</c>): finding members for a theme with the store's
/// own hybrid search and query understanding, writing grounded texts with the chat model, and the grounding check of
/// texts. Never throws for model or provider failures.
/// </summary>
public interface ICollectionDrafter
{
    /// <summary>The best movies with an active offer for the theme (<c>Collections:DraftSize</c> of them).</summary>
    Task<CollectionMembers> FindMembersAsync(string theme, CancellationToken cancellationToken);

    /// <summary>Title and intro in every locale, from the catalog data of the members only.</summary>
    Task<CollectionTexts> WriteTextsAsync(string theme, IReadOnlyList<Guid> movieIds, CancellationToken cancellationToken);

    /// <summary>Movie titles named in the texts (bold or quoted) that are not members, per locale; empty when the texts are grounded.</summary>
    Task<IReadOnlyDictionary<string, IReadOnlyList<string>>> FindUngroundedTitlesAsync(
        IReadOnlyList<CollectionText> texts, IReadOnlyList<Guid> movieIds, CancellationToken cancellationToken);
}

/// <summary>
/// Tells the web app that published collections changed (I27, spec 11 §4): their pages, the lists that link to them
/// (catalog, movie pages) and the sitemap. Never throws, like <see cref="Catalog.ICatalogChangeNotifier"/>.
/// </summary>
public interface IContentChangeNotifier
{
    /// <summary>The pages of the collections with these slugs changed (published, edited, unpublished or deleted).</summary>
    Task CollectionsChangedAsync(IReadOnlyCollection<string> slugs, CancellationToken cancellationToken);
}
