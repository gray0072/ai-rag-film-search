using FilmSearch.Core.Content;
using FilmSearch.Infrastructure.Web;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace FilmSearch.Infrastructure.Content;

public static class ContentInfrastructureExtensions
{
    /// <summary>
    /// The Content module's storage (I27, ADR-0015): collections over EF Core and the revalidation of their web pages.
    /// The editor needs an <see cref="ICollectionDrafter"/> (<c>AddCollectionDrafting</c> of <c>FilmSearch.AI</c>).
    /// </summary>
    public static IServiceCollection AddContentInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        services.TryAddSingleton(TimeProvider.System);
        services.AddScoped<ICollectionReader, CollectionReader>();
        services.AddScoped<ICollectionEditor, CollectionEditor>();
        services.AddWebRevalidation(configuration);
        return services;
    }
}
