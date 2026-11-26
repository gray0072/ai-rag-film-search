// AI stub of the load tests (I28): an OpenAI-compatible server that answers like a cloud provider, with its latency,
// without a model and without cost. The API and the Worker call it through the `local` profiles
// (LMSTUDIO_URL=http://ai-stub:1234/v1), so a load test exercises the whole path of the app (query understanding,
// query embeddings, the agent loop with a tool call, streaming) while the provider's own capacity is out of the picture.
// Node 24, no packages.
//
//   GET  /v1/models              the model list (the API's health check reads it)
//   POST /v1/embeddings          deterministic unit vectors (same text → same vector), EMBED_MS per request
//   POST /v1/chat/completions    json_schema → a valid query understanding object;
//                                tools and no tool result yet → a `search_movies` call with the user's text;
//                                otherwise a text answer of ANSWER_TOKENS tokens;
//                                streamed (SSE) when `stream` is true: CHAT_TTFT_MS, then CHAT_TOKENS_PER_SEC
//
// Environment: PORT (1234), EMBED_DIMS (768, when the request has no `dimensions`), EMBED_MS (80),
// CHAT_TTFT_MS (700), CHAT_TOKENS_PER_SEC (60), ANSWER_TOKENS (120), JITTER (0.25: ± share of every delay).

import { createServer } from "node:http";

const env = (name, fallback) => Number(process.env[name] ?? fallback);
const PORT = env("PORT", 1234);
const EMBED_DIMS = env("EMBED_DIMS", 768);
const EMBED_MS = env("EMBED_MS", 80);
const CHAT_TTFT_MS = env("CHAT_TTFT_MS", 700);
const CHAT_TOKENS_PER_SEC = env("CHAT_TOKENS_PER_SEC", 60);
const ANSWER_TOKENS = env("ANSWER_TOKENS", 120);
const JITTER = env("JITTER", 0.25);

const stats = { embeddings: 0, embeddedTexts: 0, chat: 0, chatStream: 0, toolCalls: 0, structured: 0, inFlight: 0 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const jitter = (ms) => Math.max(0, ms * (1 + (Math.random() * 2 - 1) * JITTER));
const now = () => Math.floor(Date.now() / 1000);
const approxTokens = (text) => Math.max(1, Math.ceil(text.length / 4));

const WORDS = (
  "this catalog has a few movies that fit what you describe well and they are available to rent or buy right now " +
  "each one has a different mood so pick the one that matches your evening and add it to the cart when ready"
).split(" ");

function answerWords(count) {
  const words = [];
  for (let i = 0; i < count; i++) words.push(WORDS[i % WORDS.length]);
  return words;
}

// FNV-1a hash → xorshift32: a deterministic pseudo-random unit vector per text.
function vectorOf(text, dims) {
  let seed = 2166136261;
  for (let i = 0; i < text.length; i++) {
    seed ^= text.charCodeAt(i);
    seed = Math.imul(seed, 16777619) >>> 0;
  }
  if (seed === 0) seed = 1;
  const vector = new Array(dims);
  let norm = 0;
  for (let i = 0; i < dims; i++) {
    seed ^= seed << 13;
    seed >>>= 0;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    seed >>>= 0;
    const value = seed / 4294967296 - 0.5;
    vector[i] = value;
    norm += value * value;
  }
  norm = Math.sqrt(norm);
  return vector.map((value) => Number((value / norm).toFixed(6)));
}

function textOf(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((part) => part?.text ?? "").join(" ");
  return "";
}

function lastUserIndex(messages) {
  for (let i = messages.length - 1; i >= 0; i--) if (messages[i].role === "user") return i;
  return -1;
}

function queryUnderstanding(query) {
  return JSON.stringify({
    semanticQuery: query.slice(0, 200),
    filters: {
      genresInclude: [],
      genresExclude: [],
      yearFrom: null,
      yearTo: null,
      minRating: null,
      maxPriceMinor: null,
      language: null,
    },
    similarToTitles: [],
    detectedLocale: "en",
  });
}

async function readJson(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8");
  return { text, json: text ? JSON.parse(text) : {} };
}

function sendJson(response, status, body) {
  const payload = JSON.stringify(body);
  response.writeHead(status, { "content-type": "application/json", "content-length": Buffer.byteLength(payload) });
  response.end(payload);
}

async function embeddings(body, response) {
  const inputs = Array.isArray(body.input) ? body.input : [body.input ?? ""];
  const dims = Number(body.dimensions ?? EMBED_DIMS);
  stats.embeddings++;
  stats.embeddedTexts += inputs.length;
  await sleep(jitter(EMBED_MS + inputs.length * 2));
  const tokens = inputs.reduce((sum, text) => sum + approxTokens(String(text)), 0);
  sendJson(response, 200, {
    object: "list",
    model: body.model,
    data: inputs.map((text, index) => ({ object: "embedding", index, embedding: vectorOf(String(text), dims) })),
    usage: { prompt_tokens: tokens, total_tokens: tokens },
  });
}

async function chat(body, rawText, response) {
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const userIndex = lastUserIndex(messages);
  const userText = userIndex >= 0 ? textOf(messages[userIndex].content) : "";
  const hasToolResult = messages.slice(userIndex + 1).some((message) => message.role === "tool");
  const promptTokens = approxTokens(rawText);
  const id = `chatcmpl-${Math.random().toString(36).slice(2)}`;
  const base = { id, created: now(), model: body.model };

  let content = null;
  let toolCall = null;
  if (body.response_format?.type === "json_schema") {
    stats.structured++;
    content = queryUnderstanding(userText);
  } else if (Array.isArray(body.tools) && body.tools.length > 0 && !hasToolResult) {
    stats.toolCalls++;
    toolCall = {
      id: `call_${Math.random().toString(36).slice(2)}`,
      type: "function",
      function: { name: "search_movies", arguments: JSON.stringify({ query: userText.slice(0, 200) }) },
    };
  } else {
    content = answerWords(ANSWER_TOKENS).join(" ");
  }
  const completionTokens = toolCall ? approxTokens(toolCall.function.arguments) + 10 : approxTokens(content);
  const usage = { prompt_tokens: promptTokens, completion_tokens: completionTokens, total_tokens: promptTokens + completionTokens };
  const finishReason = toolCall ? "tool_calls" : "stop";
  const tokenMs = 1000 / CHAT_TOKENS_PER_SEC;

  if (!body.stream) {
    stats.chat++;
    await sleep(jitter(CHAT_TTFT_MS + completionTokens * tokenMs));
    const message = toolCall ? { role: "assistant", content: null, tool_calls: [toolCall] } : { role: "assistant", content };
    sendJson(response, 200, { ...base, object: "chat.completion", choices: [{ index: 0, message, finish_reason: finishReason }], usage });
    return;
  }

  stats.chatStream++;
  response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
  const send = (choices, extra = {}) =>
    response.write(`data: ${JSON.stringify({ ...base, object: "chat.completion.chunk", choices, ...extra })}\n\n`);

  await sleep(jitter(CHAT_TTFT_MS));
  if (toolCall) {
    send([{ index: 0, delta: { role: "assistant", tool_calls: [{ index: 0, ...toolCall }] }, finish_reason: null }]);
    await sleep(jitter(completionTokens * tokenMs));
  } else {
    send([{ index: 0, delta: { role: "assistant", content: "" }, finish_reason: null }]);
    const words = content.split(" ");
    for (let i = 0; i < words.length; i += 4) {
      // ~1 token per word: four words per chunk.
      await sleep(jitter(4 * tokenMs));
      send([{ index: 0, delta: { content: (i === 0 ? "" : " ") + words.slice(i, i + 4).join(" ") }, finish_reason: null }]);
    }
  }
  send([{ index: 0, delta: {}, finish_reason: finishReason }]);
  // stream_options.include_usage: the last chunk has no choices and the usage.
  send([], { usage });
  response.end("data: [DONE]\n\n");
}

const server = createServer(async (request, response) => {
  stats.inFlight++;
  try {
    const path = new URL(request.url, "http://stub").pathname.replace(/\/+$/, "");
    if (request.method === "GET" && path.endsWith("/models")) {
      sendJson(response, 200, {
        object: "list",
        data: ["google/gemma-4-e4b", "text-embedding-embeddinggemma-300m"].map((id) => ({ id, object: "model", owned_by: "stub" })),
      });
    } else if (request.method === "GET" && path === "/stats") {
      sendJson(response, 200, stats);
    } else if (request.method === "POST" && path.endsWith("/embeddings")) {
      const { json } = await readJson(request);
      await embeddings(json, response);
    } else if (request.method === "POST" && path.endsWith("/chat/completions")) {
      const { json, text } = await readJson(request);
      await chat(json, text, response);
    } else {
      sendJson(response, 404, { error: { message: `No route ${request.method} ${path}` } });
    }
  } catch (error) {
    if (!response.headersSent) sendJson(response, 500, { error: { message: String(error) } });
    else response.end();
  } finally {
    stats.inFlight--;
  }
});

server.keepAliveTimeout = 65_000;
server.listen(PORT, () => console.log(`AI stub on :${PORT} (ttft ${CHAT_TTFT_MS} ms, ${CHAT_TOKENS_PER_SEC} tok/s, embed ${EMBED_MS} ms)`));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.close(() => process.exit(0)));
