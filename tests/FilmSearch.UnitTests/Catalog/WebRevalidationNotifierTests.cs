using System.Diagnostics.Metrics;
using System.Net;
using System.Text.Json;
using FilmSearch.Core.Catalog;
using FilmSearch.Infrastructure.Web;
using FilmSearch.UnitTests.AI;
using FilmSearch.UnitTests.Assistant;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace FilmSearch.UnitTests.Catalog;

/// <summary>The revalidation call to the web app (I24, spec 11 §4): secret, body, one more try, and never an exception.</summary>
public sealed class WebRevalidationNotifierTests : IDisposable
{
    private const string Secret = "a-revalidation-secret-for-tests";

    private readonly TestMeterFactory _meters = new();
    private readonly RecordingHandler _handler = new();

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Changed_movies_are_posted_with_the_secret()
    {
        using var services = Create();
        using var outcomes = new OwnedMeasurements(_meters, "web.revalidations");
        var ids = new[] { Guid.CreateVersion7(), Guid.CreateVersion7() };

        await Notifier(services).MoviesChangedAsync(ids, Ct);

        var request = _handler.Requests.ShouldHaveSingleItem();
        request.Method.ShouldBe(HttpMethod.Post);
        request.Uri.ShouldBe(new Uri("http://web.test:3000/internal/revalidate"));
        request.Authorization.ShouldBe($"Bearer {Secret}");
        using var body = JsonDocument.Parse(request.Body);
        body.RootElement.GetProperty("movies").EnumerateArray().Select(e => e.GetGuid()).ShouldBe(ids);
        body.RootElement.GetProperty("catalog").GetBoolean().ShouldBeFalse();
        outcomes.Values.ShouldHaveSingleItem().Tags["outcome"].ShouldBe(WebMetrics.Ok);
    }

    [Fact]
    public async Task Many_movies_or_a_catalog_change_revalidate_everything()
    {
        using var services = Create();
        var notifier = Notifier(services);

        await notifier.MoviesChangedAsync([.. Enumerable.Range(0, WebRevalidationNotifier.MaxMovieIds + 1).Select(_ => Guid.CreateVersion7())], Ct);
        await notifier.CatalogChangedAsync(Ct);
        await notifier.MoviesChangedAsync([], Ct);

        _handler.Requests.Count.ShouldBe(2);
        _handler.Requests.ShouldAllBe(r => r.Body.Contains("\"catalog\":true") && r.Body.Contains("\"movies\":[]"));
    }

    [Fact]
    public async Task A_failing_web_app_is_tried_twice_then_counted_without_an_exception()
    {
        using var services = Create();
        using var outcomes = new OwnedMeasurements(_meters, "web.revalidations");
        _handler.Answer = () => throw new HttpRequestException("Connection refused");

        await Should.NotThrowAsync(() => Notifier(services).CatalogChangedAsync(Ct));

        _handler.Requests.Count.ShouldBe(2);
        outcomes.Values.ShouldHaveSingleItem().Tags["outcome"].ShouldBe(WebMetrics.Failed);
    }

    [Fact]
    public async Task A_slow_web_app_times_out()
    {
        using var services = Create(timeoutMs: 100);
        using var outcomes = new OwnedMeasurements(_meters, "web.revalidations");
        _handler.Delay = TimeSpan.FromSeconds(30);

        await Should.NotThrowAsync(() => Notifier(services).CatalogChangedAsync(Ct));

        outcomes.Values.ShouldHaveSingleItem().Tags["outcome"].ShouldBe(WebMetrics.Failed);
    }

    [Fact]
    public async Task A_rejected_secret_is_not_tried_again()
    {
        using var services = Create();
        _handler.Answer = () => new HttpResponseMessage(HttpStatusCode.Unauthorized);

        await Notifier(services).CatalogChangedAsync(Ct);

        _handler.Requests.ShouldHaveSingleItem();
    }

    [Fact]
    public async Task Without_a_web_url_nothing_is_sent()
    {
        using var services = Create(url: null);
        using var outcomes = new OwnedMeasurements(_meters, "web.revalidations");

        await Notifier(services).CatalogChangedAsync(Ct);

        _handler.Requests.ShouldBeEmpty();
        outcomes.Values.ShouldHaveSingleItem().Tags["outcome"].ShouldBe(WebMetrics.Skipped);
    }

    public void Dispose() => _meters.Dispose();

    private static ICatalogChangeNotifier Notifier(ServiceProvider services) =>
        services.CreateScope().ServiceProvider.GetRequiredService<ICatalogChangeNotifier>();

    private ServiceProvider Create(string? url = "http://web.test:3000", int timeoutMs = 5000)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Web:InternalUrl"] = url,
                ["Web:RevalidateSecret"] = Secret,
                ["Web:RevalidateTimeoutMs"] = timeoutMs.ToString(System.Globalization.CultureInfo.InvariantCulture),
            })
            .Build();

        var services = new ServiceCollection();
        services.AddLogging();
        services.AddSingleton<IMeterFactory>(_meters);
        services.AddWebRevalidation(configuration);
        services.ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler(() => _handler));
        return services.BuildServiceProvider(validateScopes: true);
    }

    private sealed record RecordedRequest(HttpMethod Method, Uri? Uri, string? Authorization, string Body);

    private sealed class RecordingHandler : HttpMessageHandler
    {
        private readonly List<RecordedRequest> _requests = [];

        public Func<HttpResponseMessage> Answer { get; set; } = () => new HttpResponseMessage(HttpStatusCode.OK);

        public TimeSpan Delay { get; set; }

        public List<RecordedRequest> Requests
        {
            get
            {
                lock (_requests)
                {
                    return [.. _requests];
                }
            }
        }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var body = request.Content is null ? "" : await request.Content.ReadAsStringAsync(cancellationToken);
            lock (_requests)
            {
                _requests.Add(new RecordedRequest(request.Method, request.RequestUri, request.Headers.Authorization?.ToString(), body));
            }

            if (Delay > TimeSpan.Zero)
            {
                await Task.Delay(Delay, cancellationToken);
            }

            return Answer();
        }
    }
}
