using System.ComponentModel;
using System.Text.Json;
using System.Text.Json.Serialization.Metadata;
using FilmSearch.AI.Assistant;
using FilmSearch.Core.Content;
using FilmSearch.Core.Localization;
using Microsoft.Extensions.AI;

namespace FilmSearch.AI.Collections;

/// <summary>
/// The JSON the model must return for a collection (I27): a title and an intro in each locale. The JSON Schema of the
/// request (structured output) is generated from this record, as for query understanding.
/// </summary>
internal sealed record CollectionTextsOutput(
    [property: Description("English texts.")]
    CollectionTextOutput En,
    [property: Description("Russian texts.")]
    CollectionTextOutput Ru,
    [property: Description("Swedish texts.")]
    CollectionTextOutput Sv)
{
    public IReadOnlyList<CollectionText> ToTexts() =>
    [
        new(Locales.English, En.Title.Trim(), En.Intro.Trim()),
        new(Locales.Russian, Ru.Title.Trim(), Ru.Intro.Trim()),
        new(Locales.Swedish, Sv.Title.Trim(), Sv.Intro.Trim()),
    ];
}

internal sealed record CollectionTextOutput(
    [property: Description("Page title: the theme in 2 to 8 words.")]
    string Title,
    [property: Description("Two short paragraphs separated by a blank line; 2 to 4 movies of the list named in **bold**.")]
    string Intro);

internal static class CollectionTextsSchema
{
    public const string Name = "collection_texts";

    public const int MinTitleLength = 3;

    /// <summary>A title longer than this does not fit the page title template (spec 11 §5).</summary>
    public const int MaxTitleLength = 70;

    public const int MinIntroLength = 120;

    public const int MaxIntroLength = 1500;

    public static JsonSerializerOptions JsonOptions { get; } = CreateJsonOptions();

    public static JsonElement Schema { get; } = AIJsonUtilities.CreateJsonSchema(
        typeof(CollectionTextsOutput),
        serializerOptions: JsonOptions,
        inferenceOptions: new AIJsonSchemaCreateOptions
        {
            TransformOptions = new AIJsonSchemaTransformOptions { RequireAllProperties = true, DisallowAdditionalProperties = true },
        });

    private static JsonSerializerOptions CreateJsonOptions()
    {
        var options = new JsonSerializerOptions(JsonSerializerDefaults.Web) { TypeInfoResolver = new DefaultJsonTypeInfoResolver() };
        options.MakeReadOnly();
        return options;
    }
}

/// <summary>
/// Validation of the model's texts (I27): valid JSON of the schema, a title and an intro of a sensible length in every
/// locale, and no movie named in an intro that is not a member (<see cref="CollectionGrounding"/>). The errors go back
/// to the model for its second try.
/// </summary>
internal static class CollectionTextsValidator
{
    public static bool TryParse(
        string answer,
        CollectionGrounding grounding,
        out IReadOnlyList<CollectionText> texts,
        out string error)
    {
        texts = [];
        CollectionTextsOutput? output;
        try
        {
            output = JsonSerializer.Deserialize<CollectionTextsOutput>(StripFence(answer), CollectionTextsSchema.JsonOptions);
        }
        catch (JsonException ex)
        {
            error = $"The answer is not valid JSON of the schema: {ex.Message}";
            return false;
        }

        if (output?.En is null || output.Ru is null || output.Sv is null)
        {
            error = "The answer must have the objects en, ru and sv.";
            return false;
        }

        var parsed = output.ToTexts();
        var errors = new List<string>();
        foreach (var text in parsed)
        {
            if (text.Title.Length is < CollectionTextsSchema.MinTitleLength or > CollectionTextsSchema.MaxTitleLength)
            {
                errors.Add($"{text.Locale}.title must have {CollectionTextsSchema.MinTitleLength} to {CollectionTextsSchema.MaxTitleLength} characters (it has {text.Title.Length}).");
            }

            if (text.Intro.Length is < CollectionTextsSchema.MinIntroLength or > CollectionTextsSchema.MaxIntroLength)
            {
                errors.Add($"{text.Locale}.intro must have {CollectionTextsSchema.MinIntroLength} to {CollectionTextsSchema.MaxIntroLength} characters (it has {text.Intro.Length}).");
            }
        }

        foreach (var (locale, titles) in grounding.FindUngrounded(parsed))
        {
            errors.Add($"{locale}.intro names movies that are not in the list: {string.Join(", ", titles)}. Name only movies of the list, with the title given for that language.");
        }

        if (errors.Count > 0)
        {
            error = string.Join(" ", errors);
            return false;
        }

        texts = parsed;
        error = "";
        return true;
    }

    /// <summary>Some models wrap JSON in a Markdown code fence even with structured output.</summary>
    private static string StripFence(string answer)
    {
        var text = answer.Trim();
        if (!text.StartsWith("```", StringComparison.Ordinal))
        {
            return text;
        }

        var start = text.IndexOf('\n', StringComparison.Ordinal);
        var end = text.LastIndexOf("```", StringComparison.Ordinal);
        return start >= 0 && end > start ? text[(start + 1)..end].Trim() : text;
    }
}

/// <summary>
/// The grounding check of collection texts (I27): a movie title named in an intro (bold or quoted, the candidates of the
/// assistant's <see cref="GroundingCheck"/>) must be one of the members, in any of its titles. The names of the members'
/// directors, writers and top cast and the collection's own titles are allowed too, since they come from the data.
/// Same heuristic and same gaps as the assistant's check: titles without markup are not seen.
/// </summary>
internal sealed class CollectionGrounding(IReadOnlyList<string> references)
{
    public IReadOnlyList<string> References { get; } = references;

    /// <summary>Unknown titles per locale; locales without any are left out.</summary>
    public IReadOnlyDictionary<string, IReadOnlyList<string>> FindUngrounded(IReadOnlyList<CollectionText> texts)
    {
        var result = new Dictionary<string, IReadOnlyList<string>>(StringComparer.Ordinal);
        foreach (var text in texts)
        {
            var references = References.Concat(texts.Select(t => t.Title));
            var unknown = GroundingCheck.Check(text.Intro, references).Unknown;
            if (unknown.Count > 0)
            {
                result[text.Locale] = unknown;
            }
        }

        return result;
    }
}
