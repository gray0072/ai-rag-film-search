using System.Globalization;
using System.Text;

namespace FilmSearch.Core.Catalog;

/// <summary>
/// URL slugs of movies (spec 11 §3, FR-SEO-3): lower-case ASCII words joined by <c>-</c>, from the English title and the
/// year (<c>the-godfather-1972</c>, <c>amelie-2001</c>). Cyrillic letters are transliterated, other letters lose their
/// accents, apostrophes are dropped (<c>schindlers-list-1993</c>), anything else separates words. A slug is assigned
/// once, when the movie is created, and never changes; a collision gets <c>-2</c>, <c>-3</c> in order of creation
/// (<see cref="WithSuffix"/>). The migration <c>I24_AddMovieSlugs</c> backfills existing movies with the same rules in
/// SQL; an integration test keeps the two in step.
/// </summary>
public static class MovieSlug
{
    /// <summary>Column length: the title part, the year and a collision suffix.</summary>
    public const int MaxLength = 100;

    /// <summary>Longest title part; a longer title is cut at a word boundary.</summary>
    public const int MaxTitleLength = 80;

    /// <summary>Title part of a title without any Latin letters or digits after transliteration (a Japanese title).</summary>
    public const string Fallback = "movie";

    /// <summary>Letters that are not plain accented Latin letters. The SQL backfill of the migration has a copy (frozen with it).</summary>
    private static readonly Dictionary<char, string> Transliteration = new Dictionary<char, string>
    {
        // Russian (a simplified BGN/PCGN scheme, as in passports since 2013 but with "kh" and "ts").
        ['а'] = "a",
        ['б'] = "b",
        ['в'] = "v",
        ['г'] = "g",
        ['д'] = "d",
        ['е'] = "e",
        ['ё'] = "e",
        ['ж'] = "zh",
        ['з'] = "z",
        ['и'] = "i",
        ['й'] = "y",
        ['к'] = "k",
        ['л'] = "l",
        ['м'] = "m",
        ['н'] = "n",
        ['о'] = "o",
        ['п'] = "p",
        ['р'] = "r",
        ['с'] = "s",
        ['т'] = "t",
        ['у'] = "u",
        ['ф'] = "f",
        ['х'] = "kh",
        ['ц'] = "ts",
        ['ч'] = "ch",
        ['ш'] = "sh",
        ['щ'] = "shch",
        ['ъ'] = "",
        ['ы'] = "y",
        ['ь'] = "",
        ['э'] = "e",
        ['ю'] = "yu",
        ['я'] = "ya",
        // Ukrainian letters that Russian does not have.
        ['і'] = "i",
        ['ї'] = "yi",
        ['є'] = "ye",
        ['ґ'] = "g",
        // Latin letters without a canonical decomposition. Swedish å, ä, ö decompose (a, a, o).
        ['ß'] = "ss",
        ['æ'] = "ae",
        ['œ'] = "oe",
        ['ø'] = "o",
        ['đ'] = "d",
        ['ð'] = "d",
        ['þ'] = "th",
        ['ł'] = "l",
        ['ı'] = "i",
    };

    /// <summary>The slug of a title and year without a collision suffix: <c>("The Godfather", 1972)</c> → <c>the-godfather-1972</c>.</summary>
    public static string Create(string title, int? year)
    {
        var slug = Words(title);
        if (slug.Length == 0)
        {
            slug = Fallback;
        }

        return year is { } y ? $"{slug}-{y.ToString(CultureInfo.InvariantCulture)}" : slug;
    }

    /// <summary>
    /// The words of a text as a slug, without a year or fallback: lower-case ASCII joined by <c>-</c>, at most
    /// <see cref="MaxTitleLength"/> characters; empty when nothing is left (also used by <see cref="PersonSlug"/>).
    /// </summary>
    internal static string Words(string text)
    {
        ArgumentNullException.ThrowIfNull(text);

        var words = new StringBuilder(text.Length + 8);
        foreach (var ch in text.Normalize(NormalizationForm.FormC).ToLowerInvariant())
        {
            if (ch is '\'' or '’' or 'ʼ')
            {
                continue;
            }

            if (ch is (>= 'a' and <= 'z') or (>= '0' and <= '9'))
            {
                words.Append(ch);
            }
            else if (Transliteration.TryGetValue(ch, out var latin))
            {
                words.Append(latin);
            }
            else
            {
                AppendDecomposed(words, ch);
            }
        }

        return Shorten(Collapse(words.ToString()));
    }

    /// <summary>The <paramref name="number"/>-th movie (or person) with the same slug: 1 → <c>slug</c>, 2 → <c>slug-2</c>.</summary>
    public static string WithSuffix(string slug, int number) =>
        number <= 1 ? slug : $"{slug}-{number.ToString(CultureInfo.InvariantCulture)}";

    /// <summary>Whether a string has the shape of a slug (the by-slug endpoint rejects anything else as unknown).</summary>
    public static bool IsWellFormed(string? value)
    {
        if (string.IsNullOrEmpty(value) || value.Length > MaxLength || value[0] == '-' || value[^1] == '-')
        {
            return false;
        }

        var previousDash = false;
        foreach (var ch in value)
        {
            var dash = ch == '-';
            if ((dash && previousDash) || !(dash || ch is (>= 'a' and <= 'z') or (>= '0' and <= '9')))
            {
                return false;
            }

            previousDash = dash;
        }

        return true;
    }

    /// <summary>An accented Latin letter keeps its base letter (é → e, å → a); anything else separates words.</summary>
    private static void AppendDecomposed(StringBuilder words, char ch)
    {
        var appended = false;
        foreach (var part in ch.ToString().Normalize(NormalizationForm.FormD))
        {
            if (part is >= 'a' and <= 'z')
            {
                words.Append(part);
                appended = true;
            }
        }

        if (!appended && CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark)
        {
            words.Append('-');
        }
    }

    /// <summary>Everything that is not a letter or digit became <c>-</c>: one dash between words, none at the ends.</summary>
    private static string Collapse(string value)
    {
        var result = new StringBuilder(value.Length);
        foreach (var ch in value)
        {
            if (ch != '-' || (result.Length > 0 && result[^1] != '-'))
            {
                result.Append(ch);
            }
        }

        return result.ToString().TrimEnd('-');
    }

    /// <summary>At most <see cref="MaxTitleLength"/> characters, cut after a whole word when there is one.</summary>
    private static string Shorten(string slug)
    {
        if (slug.Length <= MaxTitleLength)
        {
            return slug;
        }

        var cut = slug[..MaxTitleLength];
        if (slug[MaxTitleLength] != '-')
        {
            var lastDash = cut.LastIndexOf('-');
            if (lastDash > 0)
            {
                cut = cut[..lastDash];
            }
        }

        return cut.TrimEnd('-');
    }
}
