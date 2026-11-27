using System.Net;
using System.Text.Json;
using FilmSearch.Infrastructure.Web;
using Microsoft.Extensions.DependencyInjection;

namespace FilmSearch.IntegrationTests.Infrastructure;

/// <summary>
/// Stands in for the web app's revalidation endpoint (I24): records the calls of <see cref="WebRevalidationNotifier"/> and
/// answers 200, or fails like a web app that is down (<see cref="Down"/>). <see cref="Settings"/> point the notifier at it.
/// </summary>
public sealed class WebAppStub : HttpMessageHandler
{
    public const string Url = "http://web.stub:3000";
    public const string Secret = "integration-test-revalidate-secret";

    private readonly List<RevalidationCall> _calls = [];

    public static IReadOnlyDictionary<string, string?> Settings { get; } = new Dictionary<string, string?>
    {
        ["Web:InternalUrl"] = Url,
        ["Web:RevalidateSecret"] = Secret,
        ["Web:RevalidateTimeoutMs"] = "2000",
    };

    /// <summary>Every call is refused like a stopped web container.</summary>
    public bool Down { get; set; }

    public IReadOnlyList<RevalidationCall> Calls
    {
        get
        {
            lock (_calls)
            {
                return [.. _calls];
            }
        }
    }

    /// <summary>Routes the notifier's HTTP client to this stub.</summary>
    public void Register(IServiceCollection services) =>
        services.AddHttpClient(WebRevalidationNotifier.HttpClientName).ConfigurePrimaryHttpMessageHandler(() => this);

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        var body = request.Content is null ? "{}" : await request.Content.ReadAsStringAsync(cancellationToken);
        using var json = JsonDocument.Parse(body);
        var call = new RevalidationCall(
            request.RequestUri!,
            request.Headers.Authorization?.Parameter,
            [.. json.RootElement.GetProperty("movies").EnumerateArray().Select(e => e.GetGuid())],
            json.RootElement.GetProperty("catalog").GetBoolean(),
            Down)
        {
            Collections = json.RootElement.TryGetProperty("collections", out var collections)
                ? [.. collections.EnumerateArray().Select(e => e.GetString()!)]
                : [],
        };
        lock (_calls)
        {
            _calls.Add(call);
        }

        if (Down)
        {
            throw new HttpRequestException("Connection refused (web app stub is down)");
        }

        return new HttpResponseMessage(HttpStatusCode.OK);
    }

    /// <summary>One revalidation call; <c>Failed</c>: the stub was down for it. <see cref="Collections"/>: slugs of collection pages (I27).</summary>
    public sealed record RevalidationCall(Uri Url, string? Secret, IReadOnlyList<Guid> Movies, bool Catalog, bool Failed)
    {
        public IReadOnlyList<string> Collections { get; init; } = [];
    }
}
