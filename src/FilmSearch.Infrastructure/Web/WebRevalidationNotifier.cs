using System.Diagnostics.Metrics;
using System.Globalization;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using FilmSearch.Core.Catalog;
using FilmSearch.Core.Content;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace FilmSearch.Infrastructure.Web;

/// <summary>
/// <see cref="ICatalogChangeNotifier"/> and <see cref="IContentChangeNotifier"/> over HTTP (I24, I27, spec 11 §4):
/// <c>POST {Web:InternalUrl}/internal/revalidate</c> with the shared secret as a bearer token and <c>{ "movies": [ids] }</c>,
/// <c>{ "catalog": true }</c> or <c>{ "collections": [slugs] }</c>; the web app maps them to its cache tags. A short timeout and one more try; after that the failure is logged and counted
/// (<c>web.revalidations</c>, outcome <c>failed</c>) and the caller goes on: the pages expire within an hour anyway.
/// With <see cref="WebOptions.RevalidateEveryAddress"/> every address of the host name gets the call (one per replica,
/// each counted on its own).
/// </summary>
internal sealed partial class WebRevalidationNotifier(
    IHttpClientFactory httpClientFactory,
    IOptions<WebOptions> options,
    IWebHostResolver resolver,
    WebMetrics metrics,
    ILogger<WebRevalidationNotifier> logger) : ICatalogChangeNotifier, IContentChangeNotifier
{
    public const string HttpClientName = "web-revalidation";

    /// <summary>Route handler of the web app (<c>src/web/src/app/internal/revalidate/route.ts</c>).</summary>
    public const string Path = "internal/revalidate";

    /// <summary>More changed movies than this in one call: the whole catalog is revalidated instead (one small request).</summary>
    public const int MaxMovieIds = 500;

    private const int Attempts = 2;

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public Task MoviesChangedAsync(IReadOnlyCollection<Guid> movieIds, CancellationToken cancellationToken) =>
        movieIds.Count switch
        {
            0 => Task.CompletedTask,
            > MaxMovieIds => SendAsync(RevalidateRequest.All, cancellationToken),
            _ => SendAsync(new RevalidateRequest([.. movieIds.Distinct()], Catalog: false), cancellationToken),
        };

    public Task CollectionsChangedAsync(IReadOnlyCollection<string> slugs, CancellationToken cancellationToken) =>
        slugs.Count switch
        {
            0 => Task.CompletedTask,
            > MaxMovieIds => SendAsync(RevalidateRequest.All, cancellationToken),
            _ => SendAsync(new RevalidateRequest([], Catalog: false) { Collections = [.. slugs.Distinct(StringComparer.Ordinal)] }, cancellationToken),
        };

    public Task CatalogChangedAsync(CancellationToken cancellationToken) => SendAsync(RevalidateRequest.All, cancellationToken);

    private async Task SendAsync(RevalidateRequest body, CancellationToken cancellationToken)
    {
        var web = options.Value;
        if (!web.RevalidationEnabled)
        {
            metrics.RecordRevalidation(WebMetrics.Skipped);
            LogSkipped(logger);
            return;
        }

        var url = new Uri(new Uri(web.InternalUrl!.TrimEnd('/') + "/"), Path);
        var client = httpClientFactory.CreateClient(HttpClientName);
        var targets = web.RevalidateEveryAddress ? await ResolveTargetsAsync(url, cancellationToken) : [url];
        await Task.WhenAll(targets.Select(target => SendToAsync(client, target, url.Authority, body, web, cancellationToken)));
    }

    /// <summary>One URL per address of the host (the replicas of the web app); the name itself when it does not resolve.</summary>
    private async Task<IReadOnlyList<Uri>> ResolveTargetsAsync(Uri url, CancellationToken cancellationToken)
    {
        if (url.HostNameType != UriHostNameType.Dns)
        {
            return [url];
        }

        try
        {
            var addresses = await resolver.ResolveAsync(url.DnsSafeHost, cancellationToken);
            return addresses.Length == 0
                ? [url]
                : [.. addresses.Distinct().Select(address => new UriBuilder(url) { Host = address.ToString() }.Uri)];
        }
        catch (Exception ex) when (!cancellationToken.IsCancellationRequested)
        {
            LogResolveFailed(logger, ex, url.DnsSafeHost);
            return [url];
        }
    }

    private async Task SendToAsync(HttpClient client, Uri url, string authority, RevalidateRequest body, WebOptions web, CancellationToken cancellationToken)
    {
        Exception? error = null;
        int? status = null;
        for (var attempt = 1; attempt <= Attempts; attempt++)
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeout.CancelAfter(web.RevalidateTimeoutMs);
            try
            {
                using var request = new HttpRequestMessage(HttpMethod.Post, url)
                {
                    Content = JsonContent.Create(body, options: Json),
                };
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", web.RevalidateSecret);
                // An address of one replica keeps the configured host name in the Host header.
                request.Headers.Host = authority;

                using var response = await client.SendAsync(request, timeout.Token);
                if (response.IsSuccessStatusCode)
                {
                    metrics.RecordRevalidation(WebMetrics.Ok);
                    LogRevalidated(logger, body.Catalog ? "catalog" : $"{body.Movies.Count} movies, {body.Collections.Count} collections");
                    return;
                }

                (status, error) = ((int)response.StatusCode, null);
                if (status is 400 or 401 or 403)
                {
                    // A wrong secret or body does not get better with another try.
                    break;
                }
            }
            catch (Exception ex) when (!cancellationToken.IsCancellationRequested)
            {
                (status, error) = (null, ex);
            }
        }

        metrics.RecordRevalidation(WebMetrics.Failed);
        LogFailed(logger, error, url, status?.ToString(CultureInfo.InvariantCulture) ?? "no response");
    }

    /// <summary>Body of the revalidation call; <see cref="Collections"/> are slugs of collection pages (I27).</summary>
    internal sealed record RevalidateRequest(IReadOnlyList<Guid> Movies, bool Catalog)
    {
        public IReadOnlyList<string> Collections { get; init; } = [];

        public static RevalidateRequest All { get; } = new([], Catalog: true);
    }

    [LoggerMessage(Level = LogLevel.Debug, Message = "Web pages revalidated: {What}")]
    private static partial void LogRevalidated(ILogger logger, string what);

    [LoggerMessage(Level = LogLevel.Debug, Message = "Web:InternalUrl is not set: cached web pages are not revalidated (they expire within an hour)")]
    private static partial void LogSkipped(ILogger logger);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Resolving the web app's host {Host} failed; revalidating through the name")]
    private static partial void LogResolveFailed(ILogger logger, Exception exception, string host);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Revalidating the web pages at {Url} failed ({Status}); the pages refresh within an hour")]
    private static partial void LogFailed(ILogger logger, Exception? exception, Uri url, string status);
}

/// <summary>Web app metrics (meter <c>FilmSearch</c>, spec 10 §3): revalidation calls by outcome.</summary>
public sealed class WebMetrics
{
    public const string Ok = "ok";
    public const string Failed = "failed";
    public const string Skipped = "skipped";

    private readonly Counter<long> _revalidations;

    public WebMetrics(IMeterFactory meterFactory)
    {
        var meter = meterFactory.Create("FilmSearch");
        _revalidations = meter.CreateCounter<long>(
            "web.revalidations", unit: "{call}", description: "Calls that ask the web app to refresh cached pages, by outcome (ok, failed, skipped).");
    }

    public void RecordRevalidation(string outcome) => _revalidations.Add(1, new KeyValuePair<string, object?>("outcome", outcome));
}
