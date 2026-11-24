using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Mvc;

namespace FilmSearch.Api.Modules.Catalog;

/// <summary>Query string of <c>GET /api/catalog/sitemap</c> (spec 04). One page is one movie sitemap file of the web app.</summary>
public sealed class SitemapRequest
{
    /// <summary>Spec 11 §7: at most 10 000 URLs per sitemap file (the protocol allows 50 000).</summary>
    public const int MaxPageSize = 10_000;

    [Range(1, 10_000)]
    [FromQuery(Name = "page")]
    public int? Page { get; init; }

    [Range(1, MaxPageSize)]
    [FromQuery(Name = "pageSize")]
    public int? PageSize { get; init; }
}
