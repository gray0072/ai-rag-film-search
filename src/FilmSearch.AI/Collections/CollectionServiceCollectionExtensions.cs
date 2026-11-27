using FilmSearch.AI.Prompts;
using FilmSearch.Core.Content;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace FilmSearch.AI.Collections;

public static class CollectionServiceCollectionExtensions
{
    /// <summary>
    /// The AI part of collections (I27): <see cref="ICollectionDrafter"/>. Needs <c>AddAiProviders</c> (chat client,
    /// prompts, query understanding), the search (<c>IMovieSearch</c>) and the catalog reader.
    /// </summary>
    public static IServiceCollection AddCollectionDrafting(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<CollectionOptions>()
            .Bind(configuration.GetSection(CollectionOptions.SectionName))
            .Validate(o => o.DraftSize is >= 1 and <= CollectionLimits.MaxItems, $"Collections:DraftSize must be between 1 and {CollectionLimits.MaxItems}.")
            .Validate(o => o.SearchPoolSize >= o.DraftSize && o.SearchPoolSize <= 100, "Collections:SearchPoolSize must be between Collections:DraftSize and 100.")
            .Validate(o => o.Temperature is >= 0 and <= 2, "Collections:Temperature must be between 0 and 2.")
            .Validate(o => o.MaxOutputTokens is >= 500 and <= 8000, "Collections:MaxOutputTokens must be between 500 and 8000.")
            .Validate(o => o.MaxOverviewLength is >= 50 and <= 2000, "Collections:MaxOverviewLength must be between 50 and 2000.")
            .ValidateOnStart();

        services.TryAddSingleton<PromptLibrary>();
        services.AddScoped<ICollectionDrafter, CollectionDrafter>();
        return services;
    }
}
