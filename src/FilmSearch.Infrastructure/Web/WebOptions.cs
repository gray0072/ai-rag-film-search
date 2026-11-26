namespace FilmSearch.Infrastructure.Web;

/// <summary>Configuration section <c>Web</c>: how the API and the Worker reach the web app (I24, spec 11 §4).</summary>
public sealed class WebOptions
{
    public const string SectionName = "Web";

    /// <summary>Base URL of the Next.js server inside the network (<c>http://web:3000</c> in the compose stack). Empty: no revalidation calls.</summary>
    public string? InternalUrl { get; set; }

    /// <summary>Shared secret of the revalidation endpoint (<c>WEB_REVALIDATE_SECRET</c> of the web app). Required with <see cref="InternalUrl"/>.</summary>
    public string? RevalidateSecret { get; set; }

    /// <summary>Timeout of one revalidation call; a call that fails is tried once more.</summary>
    public int RevalidateTimeoutMs { get; set; } = 5000;

    /// <summary>Send the call to every address the host name of <see cref="InternalUrl"/> resolves to (I28): each replica of the web app has its own page cache. Off: one call to the name.</summary>
    public bool RevalidateEveryAddress { get; set; }

    public bool RevalidationEnabled => !string.IsNullOrWhiteSpace(InternalUrl);
}
