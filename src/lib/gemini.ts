import { getSettings } from "./store";
import { normalizeGeminiModel, PAID_ONLY_GEMINI_MODELS } from "./types";

const INTERACTIONS_URL =
  "https://generativelanguage.googleapis.com/v1beta/interactions";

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
  return /exceeded your current quota|resource_exhausted|quota|rate limit|limit:s*0|gemini error 429/i.test(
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
        "Google Search grounding quota is unavailable on your current API plan or key. Turn off Web search or check billing and limits at https://aistudio.google.com/rate-limit.",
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

export async function askGemini(
  prompt: string,
  opts: {
    system?: string;
    search?: boolean;
    allowSearchFallback?: boolean;
    temperature?: number;
  } = {},
): Promise<GeminiResult> {
  const { geminiKey, model } = getSettings();
  const useSearch = opts.search === true;
  const allowSearchFallback = opts.allowSearchFallback !== false;

  const { json, searchFallback } = await postGeminiWithFallback(
    model,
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
    { geminiKey, search: useSearch, allowSearchFallback },
  );

  const text = extractResponseText(json);
  const sources = extractSources(json);

  if (!text) throw new Error("Gemini returned an empty response.");
  return {
    text,
    sources,
    ...(searchFallback ? { searchFallback: true } : {}),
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
  const { geminiKey, model } = getSettings();

  const inputSteps = turnsToInteractionInput(turns);
  const newTurns: ChatTurn[] = [];
  const allowSearchFallback = opts.allowSearchFallback !== false;
  let searchEnabled = opts.search === true;
  let didSearchFallback = false;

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
      model,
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
      { geminiKey, search: searchEnabled, allowSearchFallback },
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
