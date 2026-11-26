using System.Net;

namespace FilmSearch.Infrastructure.Web;

/// <summary>
/// Addresses of the web app's host name (I28): with replicas (<c>docker compose up --scale web=3</c>) Docker's DNS answers
/// with one address per replica. A seam for tests.
/// </summary>
internal interface IWebHostResolver
{
    Task<IPAddress[]> ResolveAsync(string host, CancellationToken cancellationToken);
}

internal sealed class DnsWebHostResolver : IWebHostResolver
{
    public Task<IPAddress[]> ResolveAsync(string host, CancellationToken cancellationToken) =>
        Dns.GetHostAddressesAsync(host, cancellationToken);
}
