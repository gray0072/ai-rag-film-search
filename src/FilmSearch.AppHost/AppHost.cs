var builder = DistributedApplication.CreateBuilder(args);

// PostgreSQL 17 with the pgvector extension available (ADR-0001).
// Persistent lifetime: the container keeps running between AppHost runs, so restarts are fast.
var postgres = builder.AddPostgres("postgres")
    .WithImage("pgvector/pgvector", "pg17")
    .WithContainerName("filmsearch-postgres")
    .WithDataVolume("filmsearch-postgres-data")
    .WithLifetime(ContainerLifetime.Persistent);

var database = postgres.AddDatabase("filmsearch");

var api = builder.AddProject<Projects.FilmSearch_Api>("api")
    .WithReference(database)
    .WaitFor(database)
    .WithHttpHealthCheck("/health");

// Background jobs (I16): TMDB import, embedding reindex, order expiry. It applies migrations itself in Development
// (advisory lock), so it does not wait for the API; jobs queued by the API are picked up from the job table.
var worker = builder.AddProject<Projects.FilmSearch_Worker>("worker")
    .WithReference(database)
    .WaitFor(database);

// Web app (I23, ADR-0014): the Next.js dev server. `npm install` runs before the start. The API URL is injected as
// service discovery variables: the dev server rewrites the browser's /api calls to it (src/web/next.config.ts), and
// server rendering calls it directly (API_INTERNAL_URL). The API and the dashboard use the ASP.NET Core development
// certificate, which Node does not trust on its own (not even with the OS store); WithDeveloperCertificateTrust hands
// it to the process (NODE_EXTRA_CA_CERTS) in local runs only. Traces go to the dashboard over OTLP/HTTP, which is
// what the Node exporter speaks (@vercel/otel).
// AddJavaScriptApp runs `npm run dev` (`next dev`, which listens on PORT); AddNextJsApp exists but is experimental and
// adds only publishing, which the project does with its own Dockerfile (deploy/docker/web.Dockerfile).
// Shared secret of the web app's revalidation endpoint (I24): generated once and kept in the AppHost user secrets.
var revalidateSecret = builder.AddParameter(
    "web-revalidate-secret", new GenerateParameterDefault { MinLength = 32, Special = false }, secret: true, persist: true);

var web = builder.AddJavaScriptApp("web", "../web", "dev")
    .WithNpm(install: true)
    .WithHttpEndpoint(env: "PORT")
    .WithReference(api)
    .WaitFor(api)
    .WithEnvironment("API_INTERNAL_URL", api.GetEndpoint("https"))
    .WithEnvironment("WEB_REVALIDATE_SECRET", revalidateSecret)
    .WithDeveloperCertificateTrust(true)
    .WithOtlpExporter(OtlpProtocol.HttpProtobuf)
    .WithExternalHttpEndpoints();

// Canonical URLs, alternates and sitemaps use the public origin (I24, spec 11 §8): here the dev server's own address.
web.WithEnvironment("SEO_PUBLIC_BASE_URL", web.GetEndpoint("http"));

// Stripe (I15) sends the browser back to absolute URLs: the API resolves its success / cancel paths against the web app.
// The Worker gets it too: it runs the same Commerce options validation (Stripe needs absolute URLs).
api.WithEnvironment("Commerce__WebBaseUrl", web.GetEndpoint("http"));
worker.WithEnvironment("Commerce__WebBaseUrl", web.GetEndpoint("http"));

// After a TMDB import, a seed load or a reindex the cached public pages are revalidated (I24, spec 11 §4). The dev
// server renders every request anyway; the calls are wired so the path is the same as in the deployment.
foreach (var service in new[] { api, worker })
{
    service.WithEnvironment("Web__InternalUrl", web.GetEndpoint("http"))
        .WithEnvironment("Web__RevalidateSecret", revalidateSecret);
}

// Optional LLM trace viewer (I18): `dotnet user-secrets set Langfuse:Enabled true --project src/FilmSearch.AppHost`.
// The API sends its AI traces and the users' answer ratings there; the Aspire dashboard keeps getting everything.
if (bool.TryParse(builder.Configuration["Langfuse:Enabled"], out var langfuseEnabled) && langfuseEnabled)
{
    var langfuse = builder.AddLangfuse();
    api.WithLangfuse(langfuse);
}

await builder.Build().RunAsync();
