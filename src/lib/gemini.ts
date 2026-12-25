import { getSettings } from "./store";
import {
  DEFAULT_GROQ_MODEL,
  GROQ_BROWSER_SEARCH_MODELS,
  normalizeAiProvider,
  normalizeCustomEndpoint,
  normalizeGeminiModel,
  normalizeGroqModel,
  normalizeGroqSearchProvider,
  PAID_ONLY_GEMINI_MODELS,
} from "./types";

const INTERACTIONS_URL =
  "https://generativelanguage.googleapis.com/v1beta/interactions";

const GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";

const FIRECRAWL_SEARCH_URL = "https://api.firecrawl.dev/v2/search";

const FREE_TIER_FALLBACK_MODELS = ["gemini-helium", "gemini-3.5-flash-lite"];

export type GeminiResult = {
  text: string;
  sources: { title: string; uri: string }[];
  newTurns?: ChatTurn[];
  searchFallback?: boolean;
};

type Part = {
  text?: string;
  functionCall?: { name: string; args: Record<string, unknown>; id?: string };
  functionResponse?: {
    name: string;
    response: { content: string };
    callId?: string;
  };
};

type InteractionAnnotation = {
  type?: string;
  url?: string;
  title?: string;
};

type InteractionContentBlock = {
  type?: string;
  text?: string;
  annotations?: InteractionAnnotation[];
};

type InteractionStep = {
  type: string;
  id?: string;
  name?: string;
  arguments?: Record<string, unknown>;
  call_id?: string;
  result?: string;
  content?: InteractionContentBlock[];
  [key: string]: unknown;
};

type GeminiInteractionResponse = {
  error?: { message?: string };
  output_text?: string;
  steps?: InteractionStep[];
};

type OpenAiToolCall = {
  id?: string;
  type?: string;
  function?: { name?: string; arguments?: string };
};

type OpenAiMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content?: string | null;
  tool_calls?: OpenAiToolCall[];
  tool_call_id?: string;
  name?: string;
  executed_tools?: Array<{
    type?: string;
    search_results?: {
      results?: Array<{ title?: string; url?: string; uri?: string }>;
    };
  }>;
};

type OpenAiChatResponse = {
  error?: { message?: string } | string;
  message?: string;
  choices?: Array<{
    message?: OpenAiMessage;
  }>;
};

type FirecrawlResult = {
  title: string;
  url: string;
  description: string;
};

class GeminiRequestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function isGeminiQuotaError(err: unknown): boolean {
  if (err instanceof GeminiRequestError && err.status === 429) {
    return true;
  }
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /exceeded your current quota|resource_exhausted|quota|rate limit|limit:\s*0|gemini error 429/i.test(
    msg,
  );
}

function formatGeminiError(
  err: unknown,
  model: string,
  usedSearch: boolean,
): Error {
  const msg = err instanceof Error ? err.message : String(err ?? "Gemini error");
  if (isGeminiQuotaError(err)) {
    if (PAID_ONLY_GEMINI_MODELS.has(model)) {
      return new Error(
        `${model} requires a paid Gemini API billing plan. Switch to gemini-helium or gemini-3.5-flash-lite in Settings, or enable billing in Google AI Studio.`,
      );
    }
    if (usedSearch) {
      return new Error(
        "Google Search grounding quota is unavailable on your current API plan or key. Turn off Google Search grounding in Settings, or switch to Groq or Custom with Firecrawl.",
      );
    }
    return new Error(
      `Gemini quota limit reached for ${model} on your current plan. Check https://aistudio.google.com/rate-limit or try gemini-3.5-flash-lite in Settings.`,
    );
  }
  return err instanceof Error ? err : new Error(msg);
}

async function postGemini(
  model: string,
  body: Record<string, unknown>,
  geminiKey?: string,
): Promise<GeminiInteractionResponse> {
  const resolvedModel = normalizeGeminiModel(model);
  const payload: Record<string, unknown> = {
    ...body,
    model: resolvedModel,
    store: false,
  };

  if (geminiKey && geminiKey !== "••••••••") {
    const res = await fetch(INTERACTIONS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": geminiKey,
      },
      body: JSON.stringify(payload),
    });

    const rawText = await res.text();
    let json: GeminiInteractionResponse = {};
    if (rawText) {
      try {
        json = JSON.parse(rawText) as GeminiInteractionResponse;
      } catch {
        if (!res.ok) {
          throw new GeminiRequestError(`Gemini error ${res.status}`, res.status);
        }
        throw new Error("Gemini returned an invalid response.");
      }
    }
    if (!res.ok) {
      throw new GeminiRequestError(
        json.error?.message ?? `Gemini error ${res.status}`,
        res.status,
      );
    }
    return json;
  }

  const { callGeminiServer } = await import("./data.functions");
  return (await callGeminiServer({
    data: { model: resolvedModel, body: payload },
  })) as GeminiInteractionResponse;
}

async function postGeminiWithFallback(
  model: string,
  buildBody: (withSearch: boolean) => Record<string, unknown>,
  opts: {
    geminiKey?: string;
    search: boolean;
    allowSearchFallback: boolean;
  },
): Promise<{
  json: GeminiInteractionResponse;
  searchFallback: boolean;
}> {
  const primaryModel = normalizeGeminiModel(model);
  const modelsToTry = [primaryModel];
  if (!PAID_ONLY_GEMINI_MODELS.has(primaryModel)) {
    for (const candidate of FREE_TIER_FALLBACK_MODELS) {
      if (candidate !== primaryModel) {
        modelsToTry.push(candidate);
      }
    }
  }

  let lastErr: unknown;
  let usedSearchLast = opts.search;

  for (let i = 0; i < modelsToTry.length; i++) {
    const currentModel = modelsToTry[i] ?? primaryModel;
    try {
      const json = await postGemini(
        currentModel,
        buildBody(opts.search),
        opts.geminiKey,
      );
      return { json, searchFallback: false };
    } catch (err) {
      lastErr = err;
      usedSearchLast = opts.search;
      if (!isGeminiQuotaError(err)) {
        throw formatGeminiError(err, currentModel, opts.search);
      }
      if (opts.search && opts.allowSearchFallback) {
        try {
          const json = await postGemini(
            currentModel,
            buildBody(false),
            opts.geminiKey,
          );
          return { json, searchFallback: true };
        } catch (fallbackErr) {
          lastErr = fallbackErr;
          usedSearchLast = false;
          if (!isGeminiQuotaError(fallbackErr)) {
            throw formatGeminiError(fallbackErr, currentModel, false);
          }
        }
      }
    }
  }

  throw formatGeminiError(lastErr, primaryModel, usedSearchLast);
}

function isLocalUrl(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "[::1]"
    );
  } catch {
    return false;
  }
}

async function postOpenAiCompatible(
  provider: "groq" | "custom",
  body: Record<string, unknown>,
  opts: { apiKey?: string; endpoint?: string },
): Promise<OpenAiChatResponse> {
  const trimmedKey = opts.apiKey?.trim() ?? "";
  const hasDirectKey = Boolean(trimmedKey && trimmedKey !== "••••••••");
  const targetUrl =
    provider === "groq"
      ? GROQ_CHAT_URL
      : opts.endpoint
        ? normalizeCustomEndpoint(opts.endpoint)
        : "";

  const shouldCallDirect =
    (provider === "groq" && hasDirectKey) ||
    (provider === "custom" &&
      Boolean(targetUrl) &&
      (hasDirectKey || (!trimmedKey && isLocalUrl(targetUrl))));

  if (shouldCallDirect && targetUrl) {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (hasDirectKey) {
      headers["Authorization"] = `Bearer ${trimmedKey}`;
    }
    const res = await fetch(targetUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    const rawText = await res.text();
    let json: OpenAiChatResponse = {};
    if (rawText) {
      try {
        json = JSON.parse(rawText) as OpenAiChatResponse;
      } catch {
        if (!res.ok) {
          throw new GeminiRequestError(
            `AI provider error ${res.status}`,
            res.status,
          );
        }
        throw new Error("AI provider returned an invalid response.");
      }
    }
    if (!res.ok) {
      const errMsg =
        typeof json.error === "string"
          ? json.error
          : (json.error?.message ??
            json.message ??
            `AI provider error ${res.status}`);
      throw new GeminiRequestError(errMsg, res.status);
    }
    return json;
  }

  const { callOpenAiCompatibleServer } = await import("./data.functions");
  return (await callOpenAiCompatibleServer({
    data: {
      provider,
      body,
      ...(opts.endpoint ? { endpoint: opts.endpoint } : {}),
    },
  })) as OpenAiChatResponse;
}

async function runFirecrawlSearch(
  query: string,
  firecrawlKey?: string,
  limit = 5,
): Promise<FirecrawlResult[]> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return [];
  const trimmedKey = firecrawlKey?.trim() ?? "";

  if (trimmedKey && trimmedKey !== "••••••••") {
    const res = await fetch(FIRECRAWL_SEARCH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${trimmedKey}`,
      },
      body: JSON.stringify({
        query: cleanQuery,
        limit: Math.min(Math.max(limit, 1), 8),
        sources: [{ type: "web" }],
      }),
    });
    const rawText = await res.text();
    let json: {
      error?: string;
      data?:
        | Array<{
            url?: string;
            title?: string;
            description?: string;
            highlights?: string[];
          }>
        | {
            web?: Array<{
              url?: string;
              title?: string;
              description?: string;
              highlights?: string[];
            }>;
          };
    } = {};
    if (rawText) {
      try {
        json = JSON.parse(rawText) as typeof json;
      } catch {
        throw new Error(`Firecrawl error ${res.status}`);
      }
    }
    if (!res.ok) {
      throw new Error(json.error ?? `Firecrawl error ${res.status}`);
    }
    const list = Array.isArray(json.data)
      ? json.data
      : Array.isArray(json.data?.web)
        ? json.data.web
        : [];
    return list
      .filter((item) => typeof item.url === "string" && item.url.trim())
      .map((item) => ({
        url: item.url!.trim(),
        title: (item.title ?? "").trim() || item.url!.trim(),
        description: (item.highlights?.[0] ?? item.description ?? "").trim(),
      }));
  }

  const { firecrawlSearchServer } = await import("./data.functions");
  const res = await firecrawlSearchServer({ data: { query: cleanQuery, limit } });
  return res.results ?? [];
}

function appendUniqueSources(
  target: { title: string; uri: string }[],
  seen: Set<string>,
  items: { title: string; uri: string }[],
) {
  for (const item of items) {
    if (item.uri && !seen.has(item.uri)) {
      seen.add(item.uri);
      target.push(item);
    }
  }
}

function extractOpenAiSources(
  message: OpenAiMessage | undefined,
  text: string,
): { title: string; uri: string }[] {
  const out: { title: string; uri: string }[] = [];
  const seen = new Set<string>();
  for (const tool of message?.executed_tools ?? []) {
    for (const item of tool.search_results?.results ?? []) {
      const uri = (item.url ?? item.uri ?? "").trim();
      if (uri) {
        appendUniqueSources(out, seen, [
          { title: (item.title ?? "").trim() || "Source", uri },
        ]);
      }
    }
  }
  const linkRe = /\[([^\]]{1,80})\]\((https?:\/\/[^)\s]+)\)/g;
  let match: RegExpExecArray | null = linkRe.exec(text);
  while (match) {
    const title = match[1]?.trim() || "Source";
    const uri = match[2]?.trim() || "";
    if (uri) {
      appendUniqueSources(out, seen, [{ title, uri }]);
    }
    match = linkRe.exec(text);
  }
  return out;
}

function extractResponseText(json: GeminiInteractionResponse): string {
  if (typeof json.output_text === "string" && json.output_text.trim()) {
    return json.output_text.trim();
  }
  const chunks: string[] = [];
  for (const step of json.steps ?? []) {
    if (step.type === "model_output") {
      for (const block of step.content ?? []) {
        if (block.type === "text" && typeof block.text === "string") {
          chunks.push(block.text);
        }
      }
    }
  }
  return chunks.join("").trim();
}

function extractSources(
  json: GeminiInteractionResponse,
): { title: string; uri: string }[] {
  const seen = new Set<string>();
  const out: { title: string; uri: string }[] = [];
  for (const step of json.steps ?? []) {
    if (step.type !== "model_output") continue;
    for (const block of step.content ?? []) {
      if (block.type !== "text") continue;
      for (const ann of block.annotations ?? []) {
        if (ann.type === "url_citation" && ann.url && !seen.has(ann.url)) {
          seen.add(ann.url);
          out.push({ title: ann.title || "Source", uri: ann.url });
        }
      }
    }
  }
  return out;
}

function safeParseArgs(raw?: string): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function isToolsUnsupportedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /tool|function|browser_search|unsupported|not supported/i.test(msg);
}

function deriveSearchQuery(prompt: string): string {
  const quoted = prompt.match(/"([^"]{2,90})"/);
  const firstLine = prompt
    .replace(/Respond with ONLY[\s\S]*$/i, "")
    .replace(/Format instructions:[\s\S]*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (quoted?.[1]) {
    if (/reddit|x\.com|twitter|community/i.test(firstLine)) {
      return `${quoted[1]} official twitter reddit`;
    }
    if (/news|announcement|release/i.test(firstLine)) {
      return `${quoted[1]} anime news release`;
    }
    if (/watch guide|reading guide|order|filler/i.test(firstLine)) {
      return `${quoted[1]} watch reading order guide`;
    }
    return `${quoted[1]} ${firstLine.slice(0, 80)}`.trim();
  }
  return firstLine.slice(0, 160);
}

function formatFirecrawlContext(results: FirecrawlResult[]): string {
  return results
    .map(
      (r, i) =>
        `[${i + 1}] ${r.title}\nURL: ${r.url}${r.description ? `\n${r.description}` : ""}`,
    )
    .join("\n\n");
}

function turnsToInteractionInput(turns: ChatTurn[]): InteractionStep[] {
  const steps: InteractionStep[] = [];
  for (const turn of turns) {
    if (Array.isArray(turn.steps) && turn.steps.length > 0) {
      steps.push(...turn.steps);
      continue;
    }
    const parts =
      turn.parts && turn.parts.length > 0
        ? turn.parts
        : turn.text
          ? [{ text: turn.text }]
          : [];
    if (turn.role === "function") {
      for (const part of parts) {
        if (part.functionResponse) {
          steps.push({
            type: "function_result",
            call_id: part.functionResponse.callId ?? part.functionResponse.name,
            name: part.functionResponse.name,
            result: JSON.stringify(part.functionResponse.response),
          });
        }
      }
      continue;
    }
    const textContent = parts
      .map((p) => p.text ?? "")
      .join("")
      .trim();
    if (textContent) {
      steps.push({
        type: turn.role === "user" ? "user_input" : "model_output",
        content: [{ type: "text", text: textContent }],
      });
    }
    for (const part of parts) {
      if (part.functionCall) {
        steps.push({
          type: "function_call",
          id: part.functionCall.id ?? part.functionCall.name,
          name: part.functionCall.name,
          arguments: part.functionCall.args,
        });
      }
    }
  }
  return steps;
}

function turnsToOpenAiMessages(
  turns: ChatTurn[],
  system?: string,
): OpenAiMessage[] {
  const messages: OpenAiMessage[] = [];
  if (system) {
    messages.push({ role: "system", content: system });
  }
  for (const turn of turns) {
    const parts =
      turn.parts && turn.parts.length > 0
        ? turn.parts
        : turn.text
          ? [{ text: turn.text }]
          : [];
    if (turn.role === "function") {
      for (const part of parts) {
        if (part.functionResponse) {
          messages.push({
            role: "tool",
            tool_call_id:
              part.functionResponse.callId ?? part.functionResponse.name,
            name: part.functionResponse.name,
            content: JSON.stringify(part.functionResponse.response),
          });
        }
      }
      continue;
    }
    if (turn.role === "user") {
      const text = parts
        .map((p) => p.text ?? "")
        .join("")
        .trim();
      if (text) {
        messages.push({ role: "user", content: text });
      }
      continue;
    }
    const text = parts
      .map((p) => p.text ?? "")
      .join("")
      .trim();
    const calls = parts
      .filter((p) => p.functionCall)
      .map((p) => ({
        id: p.functionCall!.id ?? p.functionCall!.name,
        type: "function" as const,
        function: {
          name: p.functionCall!.name,
          arguments: JSON.stringify(p.functionCall!.args ?? {}),
        },
      }));
    if (text || calls.length > 0) {
      messages.push({
        role: "assistant",
        content: text || null,
        ...(calls.length > 0 ? { tool_calls: calls } : {}),
      });
    }
  }
  return messages;
}

function firecrawlToolDefinition(): Record<string, unknown> {
  return {
    type: "function",
    function: {
      name: "webSearch",
      description:
        "Search the live web using Firecrawl for up-to-date facts, news, release dates, watch order, and official links.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Focused search query.",
          },
        },
        required: ["query"],
      },
    },
  };
}

function getAnimeNoteToolDefinition(): Record<string, unknown> {
  return {
    type: "function",
    function: {
      name: "getAnimeNote",
      description:
        "Get the user's personal note for a specific anime or manga title.",
      parameters: {
        type: "object",
        properties: {
          title: {
            type: "string",
            description: "The title of the anime or manga.",
          },
        },
        required: ["title"],
      },
    },
  };
}

async function runOpenAiChat(
  provider: "groq" | "custom",
  initialMessages: OpenAiMessage[],
  opts: {
    model: string;
    apiKey?: string;
    endpoint?: string;
    firecrawlKey?: string;
    search: boolean;
    searchMode: "browser_search" | "firecrawl" | "none";
    allowSearchFallback: boolean;
    getAnimeNote?: (title: string) => string | undefined;
    fallbackQuery?: string;
  },
): Promise<GeminiResult> {
  const messages = [...initialMessages];
  const newTurns: ChatTurn[] = [];
  const collectedSources: { title: string; uri: string }[] = [];
  const seenSources = new Set<string>();
  let searchFallback = false;

  const isBrowserSearch =
    provider === "groq" && opts.search && opts.searchMode === "browser_search";
  const isFirecrawl = opts.search && opts.searchMode === "firecrawl";

  if (isFirecrawl && !opts.firecrawlKey?.trim()) {
    if (!opts.allowSearchFallback) {
      throw new Error(
        "No Firecrawl API key configured. Add one in Settings to use Firecrawl web search.",
      );
    }
    searchFallback = true;
  }

  const effectiveFirecrawl = isFirecrawl && Boolean(opts.firecrawlKey?.trim());
  const effectiveBrowserSearch = isBrowserSearch;
  const activeModel =
    effectiveBrowserSearch && !GROQ_BROWSER_SEARCH_MODELS.has(opts.model)
      ? DEFAULT_GROQ_MODEL
      : opts.model;

  const buildTools = (withWeb: boolean): Record<string, unknown>[] => {
    const tools: Record<string, unknown>[] = [];
    if (withWeb && effectiveBrowserSearch) {
      tools.push({ type: "browser_search" });
      return tools;
    }
    if (withWeb && effectiveFirecrawl) {
      tools.push(firecrawlToolDefinition());
    }
    if (opts.getAnimeNote) {
      tools.push(getAnimeNoteToolDefinition());
    }
    return tools;
  };

  let withWeb = effectiveBrowserSearch || effectiveFirecrawl;
  let usedDirectFirecrawl = false;

  for (let round = 0; round < 5; round++) {
    const tools = buildTools(withWeb);
    const body: Record<string, unknown> = {
      model: activeModel,
      messages,
      ...(tools.length > 0 ? { tools } : {}),
      // Browser search pulls whole pages into context; low effort keeps it from over-browsing
      ...(withWeb && effectiveBrowserSearch ? { reasoning_effort: "low" } : {}),
    };

    let json: OpenAiChatResponse;
    try {
      json = await postOpenAiCompatible(provider, body, {
        apiKey: opts.apiKey,
        endpoint: opts.endpoint,
      });
    } catch (err) {
      if (withWeb && effectiveBrowserSearch && opts.allowSearchFallback) {
        withWeb = false;
        searchFallback = true;
        continue;
      }
      if (
        effectiveFirecrawl &&
        withWeb &&
        !usedDirectFirecrawl &&
        opts.fallbackQuery &&
        isToolsUnsupportedError(err)
      ) {
        usedDirectFirecrawl = true;
        withWeb = false;
        const fcResults = await runFirecrawlSearch(
          opts.fallbackQuery,
          opts.firecrawlKey,
          5,
        );
        appendUniqueSources(
          collectedSources,
          seenSources,
          fcResults.map((r) => ({ title: r.title, uri: r.url })),
        );
        if (fcResults.length > 0) {
          messages.push({
            role: "user",
            content: `Web search results for context:\n${formatFirecrawlContext(fcResults)}\n\nUse these results to answer the original request accurately.`,
          });
          continue;
        }
        if (!opts.allowSearchFallback) {
          throw err;
        }
        searchFallback = true;
        continue;
      }
      if (tools.length > 0 && isToolsUnsupportedError(err)) {
        const retryBody: Record<string, unknown> = {
          model: activeModel,
          messages,
        };
        if (withWeb) {
          if (!opts.allowSearchFallback) throw err;
          searchFallback = true;
          withWeb = false;
        }
        json = await postOpenAiCompatible(provider, retryBody, {
          apiKey: opts.apiKey,
          endpoint: opts.endpoint,
        });
      } else {
        throw err;
      }
    }

    const msg = json.choices?.[0]?.message;
    const toolCalls = msg?.tool_calls ?? [];
    if (toolCalls.length > 0) {
      messages.push({
        role: "assistant",
        content: msg?.content ?? null,
        tool_calls: toolCalls,
      });
      newTurns.push({
        role: "model",
        parts: toolCalls.map((call) => ({
          functionCall: {
            ...(call.id ? { id: call.id } : {}),
            name: call.function?.name ?? "",
            args: safeParseArgs(call.function?.arguments),
          },
        })),
      });

      const fnParts: Part[] = [];
      for (const call of toolCalls) {
        const name = call.function?.name ?? "";
        const callId = call.id ?? name;
        const args = safeParseArgs(call.function?.arguments);
        let content = "Unsupported tool.";

        if (name === "webSearch" && effectiveFirecrawl) {
          const query = String(args["query"] ?? opts.fallbackQuery ?? "");
          const fcResults = await runFirecrawlSearch(
            query,
            opts.firecrawlKey,
            5,
          );
          appendUniqueSources(
            collectedSources,
            seenSources,
            fcResults.map((r) => ({ title: r.title, uri: r.url })),
          );
          content =
            fcResults.length > 0
              ? formatFirecrawlContext(fcResults)
              : "No web results found.";
          usedDirectFirecrawl = true;
        } else if (name === "getAnimeNote" && opts.getAnimeNote) {
          const title = String(args["title"] ?? "");
          content = opts.getAnimeNote(title) ?? "No notes found.";
        }

        messages.push({
          role: "tool",
          tool_call_id: callId,
          name,
          content: JSON.stringify({ content }),
        });
        fnParts.push({
          functionResponse: {
            callId,
            name,
            response: { content },
          },
        });
      }
      newTurns.push({ role: "function", parts: fnParts });
      continue;
    }

    const text = (msg?.content ?? "").trim();
    if (!text) {
      throw new Error("AI provider returned an empty response.");
    }

    if (
      effectiveFirecrawl &&
      withWeb &&
      !usedDirectFirecrawl &&
      !opts.allowSearchFallback &&
      opts.fallbackQuery
    ) {
      usedDirectFirecrawl = true;
      withWeb = false;
      const fcResults = await runFirecrawlSearch(
        opts.fallbackQuery,
        opts.firecrawlKey,
        5,
      );
      appendUniqueSources(
        collectedSources,
        seenSources,
        fcResults.map((r) => ({ title: r.title, uri: r.url })),
      );
      if (fcResults.length > 0) {
        messages.push({
          role: "user",
          content: `Live web search results:\n${formatFirecrawlContext(fcResults)}\n\nUpdate your answer using only verified facts from these results.`,
        });
        continue;
      }
    }

    appendUniqueSources(
      collectedSources,
      seenSources,
      extractOpenAiSources(msg, text),
    );
    newTurns.push({
      role: "model",
      parts: [{ text }],
      text,
    });
    return {
      text,
      sources: collectedSources,
      newTurns,
      ...(searchFallback ? { searchFallback: true } : {}),
    };
  }

  throw new Error("AI provider exceeded maximum tool rounds.");
}

export async function askGemini(
  prompt: string,
  opts: {
    system?: string;
    search?: boolean;
    allowSearchFallback?: boolean;
    temperature?: number;
  } = {},
): Promise<GeminiResult> {
  const settings = getSettings();
  const provider = normalizeAiProvider(settings.aiProvider);
  const wantsSearch = opts.search === true;
  const allowSearchFallback = opts.allowSearchFallback !== false;

  if (provider === "groq") {
    const model = normalizeGroqModel(settings.groqModel);
    const searchMode = normalizeGroqSearchProvider(settings.groqSearchProvider);
    const messages: OpenAiMessage[] = [];
    if (opts.system) {
      messages.push({ role: "system", content: opts.system });
    }
    messages.push({ role: "user", content: prompt });
    return runOpenAiChat("groq", messages, {
      model,
      apiKey: settings.groqKey,
      firecrawlKey: settings.firecrawlKey,
      search: wantsSearch,
      searchMode: wantsSearch ? searchMode : "none",
      allowSearchFallback,
      fallbackQuery: deriveSearchQuery(prompt),
    });
  }

  if (provider === "custom") {
    const model = (settings.customModel ?? "").trim();
    if (!model) {
      throw new Error(
        "No custom model ID configured. Add one in Settings.",
      );
    }
    const messages: OpenAiMessage[] = [];
    if (opts.system) {
      messages.push({ role: "system", content: opts.system });
    }
    messages.push({ role: "user", content: prompt });
    return runOpenAiChat("custom", messages, {
      model,
      apiKey: settings.customApiKey,
      endpoint: settings.customEndpoint,
      firecrawlKey: settings.firecrawlKey,
      search: wantsSearch,
      searchMode: wantsSearch ? "firecrawl" : "none",
      allowSearchFallback,
      fallbackQuery: deriveSearchQuery(prompt),
    });
  }

  const groundingEnabled = settings.geminiGrounding === true;
  if (wantsSearch && !groundingEnabled && !allowSearchFallback) {
    throw new Error(
      "Google Search grounding is turned off. Enable it in Settings (requires a billing-enabled Gemini key), or switch to Groq or Custom with Firecrawl.",
    );
  }
  const useSearch = wantsSearch && groundingEnabled;
  const disabledFallback = wantsSearch && !groundingEnabled;

  const { json, searchFallback } = await postGeminiWithFallback(
    settings.model,
    (withSearch) => {
      const body: Record<string, unknown> = { input: prompt };
      if (opts.system) {
        body["system_instruction"] = opts.system;
      }
      if (withSearch) {
        body["tools"] = [{ type: "google_search" }];
      }
      return body;
    },
    {
      geminiKey: settings.geminiKey,
      search: useSearch,
      allowSearchFallback,
    },
  );

  const text = extractResponseText(json);
  const sources = extractSources(json);

  if (!text) throw new Error("Gemini returned an empty response.");
  return {
    text,
    sources,
    ...(searchFallback || disabledFallback ? { searchFallback: true } : {}),
  };
}

export type ChatTurn = {
  role: "user" | "model" | "function";
  parts: Part[];
  text?: string;
  steps?: InteractionStep[];
};

export async function chatGemini(
  turns: ChatTurn[],
  opts: {
    system?: string;
    search?: boolean;
    allowSearchFallback?: boolean;
    temperature?: number;
    getAnimeNote?: (title: string) => string | undefined;
  } = {},
): Promise<GeminiResult> {
  const settings = getSettings();
  const provider = normalizeAiProvider(settings.aiProvider);
  const wantsSearch = opts.search === true;
  const allowSearchFallback = opts.allowSearchFallback !== false;

  if (provider === "groq") {
    const model = normalizeGroqModel(settings.groqModel);
    const searchMode = normalizeGroqSearchProvider(settings.groqSearchProvider);
    const lastUserText =
      [...turns]
        .reverse()
        .find((t) => t.role === "user")
        ?.parts?.map((p) => p.text ?? "")
        .join("") ?? "";
    return runOpenAiChat("groq", turnsToOpenAiMessages(turns, opts.system), {
      model,
      apiKey: settings.groqKey,
      firecrawlKey: settings.firecrawlKey,
      search: wantsSearch,
      searchMode: wantsSearch ? searchMode : "none",
      allowSearchFallback,
      getAnimeNote:
        wantsSearch && searchMode === "browser_search"
          ? undefined
          : opts.getAnimeNote,
      fallbackQuery: deriveSearchQuery(lastUserText),
    });
  }

  if (provider === "custom") {
    const model = (settings.customModel ?? "").trim();
    if (!model) {
      throw new Error(
        "No custom model ID configured. Add one in Settings.",
      );
    }
    const lastUserText =
      [...turns]
        .reverse()
        .find((t) => t.role === "user")
        ?.parts?.map((p) => p.text ?? "")
        .join("") ?? "";
    return runOpenAiChat("custom", turnsToOpenAiMessages(turns, opts.system), {
      model,
      apiKey: settings.customApiKey,
      endpoint: settings.customEndpoint,
      firecrawlKey: settings.firecrawlKey,
      search: wantsSearch,
      searchMode: wantsSearch ? "firecrawl" : "none",
      allowSearchFallback,
      getAnimeNote: opts.getAnimeNote,
      fallbackQuery: deriveSearchQuery(lastUserText),
    });
  }

  const groundingEnabled = settings.geminiGrounding === true;
  const inputSteps = turnsToInteractionInput(turns);
  const newTurns: ChatTurn[] = [];
  let searchEnabled = wantsSearch && groundingEnabled;
  let didSearchFallback = wantsSearch && !groundingEnabled;

  const buildTools = (withSearch: boolean): Record<string, unknown>[] => {
    const tools: Record<string, unknown>[] = [];
    if (withSearch) {
      tools.push({ type: "google_search" });
    }
    if (opts.getAnimeNote) {
      tools.push({
        type: "function",
        name: "getAnimeNote",
        description:
          "Get the user's personal note for a specific anime or manga title.",
        parameters: {
          type: "object",
          properties: {
            title: {
              type: "string",
              description: "The title of the anime or manga.",
            },
          },
          required: ["title"],
        },
      });
    }
    return tools;
  };

  for (let round = 0; round < 5; round++) {
    const { json, searchFallback } = await postGeminiWithFallback(
      settings.model,
      (withSearch) => {
        const body: Record<string, unknown> = { input: inputSteps };
        if (opts.system) {
          body["system_instruction"] = opts.system;
        }
        const tools = buildTools(withSearch);
        if (tools.length > 0) {
          body["tools"] = tools;
        }
        return body;
      },
      {
        geminiKey: settings.geminiKey,
        search: searchEnabled,
        allowSearchFallback,
      },
    );

    if (searchFallback) {
      searchEnabled = false;
      didSearchFallback = true;
    }

    const responseSteps = json.steps ?? [];
    const functionCalls = responseSteps.filter(
      (step) => step.type === "function_call",
    );

    if (functionCalls.length > 0 && opts.getAnimeNote) {
      inputSteps.push(...responseSteps);
      const callParts: Part[] = functionCalls.map((call) => ({
        functionCall: {
          ...(call.id ? { id: call.id } : {}),
          name: call.name ?? "",
          args: call.arguments ?? {},
        },
      }));
      newTurns.push({
        role: "model",
        parts: callParts,
        steps: responseSteps,
      });

      const resultSteps: InteractionStep[] = [];
      const responseTurnParts: Part[] = [];
      for (const call of functionCalls) {
        const name = call.name ?? "";
        const callId = call.id ?? name;
        let noteContent = "No notes found.";
        if (name === "getAnimeNote") {
          const title = String(call.arguments?.["title"] ?? "");
          noteContent = opts.getAnimeNote(title) ?? "No notes found.";
        }
        resultSteps.push({
          type: "function_result",
          call_id: callId,
          name,
          result: JSON.stringify({ content: noteContent }),
        });
        responseTurnParts.push({
          functionResponse: {
            callId,
            name,
            response: { content: noteContent },
          },
        });
      }

      inputSteps.push(...resultSteps);
      newTurns.push({
        role: "function",
        parts: responseTurnParts,
        steps: resultSteps,
      });
      continue;
    }

    const text = extractResponseText(json);
    const sources = extractSources(json);

    if (!text) {
      throw new Error("Gemini returned an empty response.");
    }

    const finalTurn: ChatTurn = {
      role: "model",
      parts: [{ text }],
      text,
      steps:
        responseSteps.length > 0
          ? responseSteps
          : [{ type: "model_output", content: [{ type: "text", text }] }],
    };
    newTurns.push(finalTurn);

    return {
      text,
      sources,
      newTurns,
      ...(didSearchFallback ? { searchFallback: true } : {}),
    };
  }

  throw new Error("Gemini exceeded maximum tool rounds.");
}

export const SPOILER_FREE_SYSTEM =
  "You are an anime research assistant. Write in clean markdown. " +
  "Never reveal plot twists, endings, deaths, or late-story developments. " +
  "Do not describe individual characters, their names, arcs, or relationships unless explicitly asked. " +
  "Focus on premise, setting, tone, themes, production and viewing context. Be concise and calm in tone.";

export const SPOILER_FREE_SYSTEM_MANGA =
  "You are a manga research and reading assistant. Write in clean markdown. " +
  "Never reveal plot twists, endings, character deaths, or late-chapter developments. " +
  "Do not describe individual characters, their names, arcs, or relationships unless explicitly asked. " +
  "Focus on premise, setting, tone, themes, art style, serialization and reading order. Be concise and calm in tone.";

export function getSpoilerFreeSystem(mode?: "ANIME" | "MANGA"): string {
  return mode === "MANGA" ? SPOILER_FREE_SYSTEM_MANGA : SPOILER_FREE_SYSTEM;
}
