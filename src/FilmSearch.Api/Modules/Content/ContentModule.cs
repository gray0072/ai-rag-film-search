using System.ComponentModel.DataAnnotations;
using FilmSearch.AI.Collections;
using FilmSearch.Api.Localization;
using FilmSearch.Core.Content;
using FilmSearch.Infrastructure.Content;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;

namespace FilmSearch.Api.Modules.Content;

/// <summary>
/// Content endpoints (I27, spec 04 "Content", ADR-0015): published collections for the public pages, and the admin
/// endpoints that draft, edit and publish them (mapped into the admin group, <see cref="Admin.AdminModule"/>).
/// </summary>
public static class ContentModule
{
    public static IServiceCollection AddContentModule(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddContentInfrastructure(configuration);
        services.AddCollectionDrafting(configuration);
        return services;
    }

    public static IEndpointRouteBuilder MapContentEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/collections").WithTags("Content");

        group.MapGet("/", ListCollections)
            .WithName("ListCollections")
            .WithSummary("Published collections, most recently published first; with movieId only those that contain the movie. Texts in the Accept-Language locale.");

        group.MapGet("/{slug}", GetCollection)
            .WithName("GetCollection")
            .WithSummary("A published collection page (I27): title, intro and the member movies with prices. Drafts and unknown slugs: 404.");

        app.MapGet("/api/catalog/sitemap/collections", GetSitemap)
            .WithTags("Content")
            .WithName("GetCollectionsSitemap")
            .WithSummary("Published collections for the web app's sitemap (I27): slugs and when they last changed.");

        return app;
    }

    /// <summary>Admin endpoints of collections (I27), inside the admin group (role <c>admin</c>).</summary>
    public static RouteGroupBuilder MapAdminCollectionEndpoints(this RouteGroupBuilder admin)
    {
        var group = admin.MapGroup("/collections");

        group.MapGet("/", ListForAdmin)
            .WithName("AdminListCollections")
            .WithSummary("All collections, drafts and published, most recently changed first.");

        group.MapPost("/", CreateDraft)
            .WithName("AdminCreateCollection")
            .WithSummary("Drafts a collection from a theme: members from hybrid search with query understanding, title and intro in en, ru, sv by the chat model (empty when it failed, see introError).")
            .ProducesValidationProblem();

        group.MapGet("/{id:guid}", GetForAdmin)
            .WithName("AdminGetCollection")
            .WithSummary("A collection with its texts in every locale and its members with search scores (movies in the Accept-Language locale).");

        group.MapPut("/{id:guid}", Update)
            .WithName("AdminUpdateCollection")
            .WithSummary("Saves the texts, the members in page order and, before the first publication, the slug. A published collection must stay publishable.")
            .ProducesValidationProblem();

        group.MapPost("/{id:guid}/texts", RegenerateTexts)
            .WithName("AdminRegenerateCollectionTexts")
            .WithSummary("Writes the title and intro again from the current members (drafts only: 409 for a published collection). A failed generation keeps the texts and sets introError.")
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status409Conflict);

        group.MapPost("/{id:guid}/publish", Publish)
            .WithName("AdminPublishCollection")
            .WithSummary("Publishes the collection: needs at least 3 movies, a title and an intro in every locale, and intros that name no movie outside the members (400 with the problems).")
            .ProducesValidationProblem();

        group.MapPost("/{id:guid}/unpublish", Unpublish)
            .WithName("AdminUnpublishCollection")
            .WithSummary("Makes the collection a draft again: its page answers 404. The slug stays.");

        group.MapDelete("/{id:guid}", Delete)
            .WithName("AdminDeleteCollection")
            .WithSummary("Deletes the collection.");

        return admin;
    }

    private static async Task<Ok<IReadOnlyList<CollectionSummary>>> ListCollections(
        [AsParameters] CollectionListRequest request,
        ICollectionReader reader,
        HttpContext httpContext,
        CancellationToken cancellationToken) =>
        TypedResults.Ok(await reader.ListPublishedAsync(
            request.MovieId, httpContext.GetLocale(), request.Limit ?? CollectionListRequest.DefaultLimit, cancellationToken));

    private static async Task<Results<Ok<CollectionDetails>, NotFound>> GetCollection(
        string slug,
        ICollectionReader reader,
        HttpContext httpContext,
        CancellationToken cancellationToken)
    {
        var collection = await reader.GetPublishedAsync(slug, httpContext.GetLocale(), cancellationToken);
        return collection is null ? TypedResults.NotFound() : TypedResults.Ok(collection);
    }

    private static async Task<Ok<CollectionsSitemap>> GetSitemap(ICollectionReader reader, CancellationToken cancellationToken) =>
        TypedResults.Ok(await reader.GetSitemapAsync(cancellationToken));

    private static async Task<Ok<IReadOnlyList<AdminCollectionListItem>>> ListForAdmin(ICollectionEditor editor, CancellationToken cancellationToken) =>
        TypedResults.Ok(await editor.ListAsync(cancellationToken));

    private static async Task<Created<AdminCollection>> CreateDraft(
        CreateCollectionRequest request,
        ICollectionEditor editor,
        HttpContext httpContext,
        CancellationToken cancellationToken)
    {
        var collection = await editor.CreateDraftAsync(request.Theme, httpContext.GetLocale(), cancellationToken);
        return TypedResults.Created($"/api/admin/collections/{collection.Id}", collection);
    }

    private static async Task<Results<Ok<AdminCollection>, NotFound>> GetForAdmin(
        Guid id,
        ICollectionEditor editor,
        HttpContext httpContext,
        CancellationToken cancellationToken)
    {
        var collection = await editor.GetAsync(id, httpContext.GetLocale(), cancellationToken);
        return collection is null ? TypedResults.NotFound() : TypedResults.Ok(collection);
    }

    private static async Task<Results<Ok<AdminCollection>, NotFound, ValidationProblem, ProblemHttpResult>> Update(
        Guid id,
        UpdateCollectionRequest request,
        ICollectionEditor editor,
        HttpContext httpContext,
        CancellationToken cancellationToken) =>
        ToResult(await editor.UpdateAsync(id, request.ToUpdate(), httpContext.GetLocale(), cancellationToken));

    private static async Task<Results<Ok<AdminCollection>, NotFound, ValidationProblem, ProblemHttpResult>> RegenerateTexts(
        Guid id,
        ICollectionEditor editor,
        HttpContext httpContext,
        CancellationToken cancellationToken) =>
        ToResult(await editor.RegenerateTextsAsync(id, httpContext.GetLocale(), cancellationToken));

    private static async Task<Results<Ok<AdminCollection>, NotFound, ValidationProblem, ProblemHttpResult>> Publish(
        Guid id,
        ICollectionEditor editor,
        HttpContext httpContext,
        CancellationToken cancellationToken) =>
        ToResult(await editor.PublishAsync(id, httpContext.GetLocale(), cancellationToken));

    private static async Task<Results<Ok<AdminCollection>, NotFound, ValidationProblem, ProblemHttpResult>> Unpublish(
        Guid id,
        ICollectionEditor editor,
        HttpContext httpContext,
        CancellationToken cancellationToken) =>
        ToResult(await editor.UnpublishAsync(id, httpContext.GetLocale(), cancellationToken));

    private static async Task<Results<NoContent, NotFound>> Delete(Guid id, ICollectionEditor editor, CancellationToken cancellationToken) =>
        await editor.DeleteAsync(id, cancellationToken) ? TypedResults.NoContent() : TypedResults.NotFound();

    private static Results<Ok<AdminCollection>, NotFound, ValidationProblem, ProblemHttpResult> ToResult(CollectionChangeResult result) =>
        result.Status switch
        {
            CollectionChangeStatus.Ok => TypedResults.Ok(result.Collection!),
            CollectionChangeStatus.NotFound => TypedResults.NotFound(),
            CollectionChangeStatus.Invalid => TypedResults.ValidationProblem(
                result.Errors!.ToDictionary(e => e.Key, e => e.Value),
                title: "The collection breaks a rule."),
            _ => TypedResults.Problem(statusCode: StatusCodes.Status409Conflict, title: "Not allowed in the collection's state.", detail: result.Detail),
        };
}

/// <summary>Query string of <c>GET /api/collections</c>.</summary>
public sealed class CollectionListRequest
{
    public const int DefaultLimit = 20;

    /// <summary>Only collections that contain this movie (the links of a movie page).</summary>
    [FromQuery(Name = "movieId")]
    public Guid? MovieId { get; init; }

    [Range(1, 50)]
    [FromQuery(Name = "limit")]
    public int? Limit { get; init; }
}

/// <summary>Body of <c>POST /api/admin/collections</c>.</summary>
public sealed class CreateCollectionRequest
{
    /// <summary>What the collection is about, in any supported language ("time travel without action").</summary>
    [Required]
    [StringLength(CollectionLimits.ThemeMaxLength, MinimumLength = 3)]
    public string Theme { get; init; } = "";
}

/// <summary>Body of <c>PUT /api/admin/collections/{id}</c>: the whole editable state.</summary>
public sealed class UpdateCollectionRequest
{
    /// <summary>New slug; null keeps it. Fixed since the first publication.</summary>
    [StringLength(CollectionSlug.MaxLength)]
    public string? Slug { get; init; }

    /// <summary>Title and intro per locale; a locale left out keeps its texts.</summary>
    [Required]
    [MaxLength(3)]
    public IReadOnlyList<CollectionTextRequest> Texts { get; init; } = [];

    /// <summary>Member movies in page order.</summary>
    [Required]
    [MaxLength(CollectionLimits.MaxItems)]
    public IReadOnlyList<Guid> MovieIds { get; init; } = [];

    public CollectionUpdate ToUpdate() =>
        new(Slug, [.. Texts.Select(t => new CollectionText(t.Locale, t.Title ?? "", t.Intro ?? ""))], MovieIds);
}

/// <summary>Title and intro of one locale in an edit.</summary>
public sealed class CollectionTextRequest
{
    /// <summary><c>en</c>, <c>ru</c> or <c>sv</c>.</summary>
    [Required]
    [StringLength(8)]
    public string Locale { get; init; } = "";

    [StringLength(CollectionLimits.TitleMaxLength)]
    public string? Title { get; init; }

    [StringLength(CollectionLimits.IntroMaxLength)]
    public string? Intro { get; init; }
}
