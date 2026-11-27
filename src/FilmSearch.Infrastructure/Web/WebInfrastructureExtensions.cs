using FilmSearch.Core.Catalog;
using FilmSearch.Core.Content;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace FilmSearch.Infrastructure.Web;

// RemoveAllResilienceHandlers is experimental; it opts the client out of the standard handler of ServiceDefaults
// (three retries and a 30 s attempt timeout are too much for a call that must never slow an import down).
#pragma warning disable EXTEXP0001

public static class WebInfrastructureExtensions
{
    /// <summary>The revalidation of the web app's cached pages after catalog changes (I24) and collection changes (I27): <see cref="ICatalogChangeNotifier"/>, <see cref="IContentChangeNotifier"/>.</summary>
    public static IServiceCollection AddWebRevalidation(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<WebOptions>()
            .Bind(configuration.GetSection(WebOptions.SectionName))
            .Validate(o => !o.RevalidationEnabled || Uri.TryCreate(o.InternalUrl, UriKind.Absolute, out _), "Web:InternalUrl must be an absolute URL.")
            .Validate(
                o => !o.RevalidationEnabled || o.RevalidateSecret is { Length: >= 16 },
                "Web:RevalidateSecret (at least 16 characters) is required with Web:InternalUrl.")
            .Validate(o => o.RevalidateTimeoutMs is >= 100 and <= 60_000, "Web:RevalidateTimeoutMs must be between 100 and 60000.")
            .ValidateOnStart();

        services.AddHttpClient(WebRevalidationNotifier.HttpClientName, client => client.Timeout = Timeout.InfiniteTimeSpan)
            .RemoveAllResilienceHandlers();
        services.TryAddSingleton<WebMetrics>();
        services.TryAddSingleton<IWebHostResolver, DnsWebHostResolver>();
        services.TryAddScoped<ICatalogChangeNotifier, WebRevalidationNotifier>();
        services.TryAddScoped<IContentChangeNotifier, WebRevalidationNotifier>();
        return services;
    }
}
