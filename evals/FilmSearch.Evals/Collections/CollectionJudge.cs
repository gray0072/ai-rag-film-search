using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization.Metadata;
using FilmSearch.AI.Prompts;
using FilmSearch.Core.Catalog;
using FilmSearch.Core.Content;
using Microsoft.Extensions.AI;

namespace FilmSearch.Evals.Collections;

/// <summary>Structured output of the collection judge; <c>comment</c> first, so the model gives its reasons before the scores.</summary>
internal sealed record CollectionJudgeOutput(string Comment, IReadOnlyList<int> OffTopic, IReadOnlyList<CollectionTextJudgement> Texts);

/// <summary>The judge's view of the texts of one locale.</summary>
public sealed record CollectionTextJudgement(string Locale, int Fluency, IReadOnlyList<string> UnsupportedClaims);

/// <summary>The judge's verdict on one draft: the members that do not fit the theme (1-based) and the texts per locale.</summary>
public sealed record CollectionVerdict(string Comment, IReadOnlyList<int> OffTopic, IReadOnlyList<CollectionTextJudgement> Texts);

/// <summary>
/// LLM-as-judge of a collection draft (I27, spec 09): prompt <c>collection-judge.vN</c>, the theme, the members' catalog
/// data and the texts as the user message, structured output, temperature 0, one retry with the error. It measures what
/// the labels cannot: whether a member fits a theme like "feel-good", fluency per language, and facts the data does not
/// contain. The same biases as the assistant judge apply (<see cref="Assistant.AssistantJudge"/>): use another model
/// than the writer.
/// </summary>
public sealed class CollectionJudge
{
    public const string PromptName = "collection-judge";
    private const int MaxAttempts = 2;

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { TypeInfoResolver = new DefaultJsonTypeInfoResolver() };

    private readonly IChatClient _chat;
    private readonly PromptTemplate _prompt;
    private readonly JsonElement _schema;

    public CollectionJudge(IChatClient chat, int? promptVersion = null)
    {
        _chat = chat;
        _prompt = new PromptLibrary(typeof(CollectionJudge).Assembly).Get(PromptName, promptVersion);
        _schema = AIJsonUtilities.CreateJsonSchema(
            typeof(CollectionJudgeOutput),
            serializerOptions: Json,
            inferenceOptions: new AIJsonSchemaCreateOptions
            {
                TransformOptions = new AIJsonSchemaTransformOptions { RequireAllProperties = true, DisallowAdditionalProperties = true },
            });
    }

    public string PromptId => _prompt.Id;

    public async Task<(CollectionVerdict? Verdict, string? Error)> JudgeAsync(
        string theme, IReadOnlyList<MovieDetails> members, IReadOnlyList<CollectionText>? texts, CancellationToken cancellationToken)
    {
        List<ChatMessage> messages = [new(ChatRole.System, _prompt.Text), new(ChatRole.User, Input(theme, members, texts))];
        var options = new ChatOptions
        {
            Temperature = 0,
            MaxOutputTokens = 1200,
            ResponseFormat = ChatResponseFormat.ForJsonSchema(_schema, "collection_verdict", "The editor's verdict on a collection draft."),
        };

        var error = "";
        for (var attempt = 1; attempt <= MaxAttempts; attempt++)
        {
            var response = await _chat.GetResponseAsync(messages, options, cancellationToken);
            if (TryParse(response.Text, members.Count, out var verdict, out error))
            {
                return (verdict, null);
            }

            messages.Add(new ChatMessage(ChatRole.Assistant, response.Text));
            messages.Add(new ChatMessage(ChatRole.User, $"Your answer is invalid: {error} Answer again with only the corrected JSON object."));
        }

        return (null, error);
    }

    internal static bool TryParse(string text, int memberCount, out CollectionVerdict? verdict, out string error)
    {
        verdict = null;
        CollectionJudgeOutput? output;
        try
        {
            var json = text.Trim();
            if (json.StartsWith("```", StringComparison.Ordinal))
            {
                json = json[(json.IndexOf('\n', StringComparison.Ordinal) + 1)..json.LastIndexOf("```", StringComparison.Ordinal)];
            }

            output = JsonSerializer.Deserialize<CollectionJudgeOutput>(json, Json);
        }
        catch (Exception ex) when (ex is JsonException or ArgumentOutOfRangeException)
        {
            error = $"not valid JSON: {ex.Message}";
            return false;
        }

        if (output is null)
        {
            error = "the answer is empty.";
            return false;
        }

        if (output.OffTopic.Any(n => n < 1 || n > memberCount))
        {
            error = $"offTopic must hold movie numbers from 1 to {memberCount}.";
            return false;
        }

        if (output.Texts.Any(t => t.Fluency is < 1 or > 5))
        {
            error = "fluency must be from 1 to 5.";
            return false;
        }

        verdict = new CollectionVerdict(output.Comment, [.. output.OffTopic.Distinct().Order()], output.Texts);
        error = "";
        return true;
    }

    private static string Input(string theme, IReadOnlyList<MovieDetails> members, IReadOnlyList<CollectionText>? texts)
    {
        var text = new StringBuilder();
        text.AppendLine(CultureInfo.InvariantCulture, $"Theme: {theme}");
        text.AppendLine();
        text.AppendLine("Movies (catalog data):");
        for (var i = 0; i < members.Count; i++)
        {
            var m = members[i];
            text.AppendLine(CultureInfo.InvariantCulture,
                $"{i + 1}. {m.Title} ({m.Year?.ToString(CultureInfo.InvariantCulture) ?? "?"}); original title: {m.OriginalTitle}; genres: {string.Join(", ", m.Genres.Select(g => g.Name))}; director: {string.Join(", ", m.Directors.Select(p => p.Name))}; cast: {string.Join(", ", m.Cast.Take(3).Select(c => c.Name))}; keywords: {string.Join(", ", m.Keywords.Take(10))}");
            text.AppendLine(CultureInfo.InvariantCulture, $"   Overview: {m.Overview}");
        }

        text.AppendLine();
        if (texts is null)
        {
            text.AppendLine("Texts: no texts (the model failed).");
            return text.ToString();
        }

        text.AppendLine("Texts:");
        foreach (var t in texts)
        {
            text.AppendLine(CultureInfo.InvariantCulture, $"[{t.Locale}] title: {t.Title}");
            text.AppendLine(CultureInfo.InvariantCulture, $"[{t.Locale}] intro: {t.Intro}");
        }

        return text.ToString();
    }
}
