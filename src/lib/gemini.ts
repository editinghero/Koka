import { getSettings } from "./store";
import { normalizeGeminiModel } from "./types";

const INTERACTIONS_URL =
  "https://generativelanguage.googleapis.com/v1beta/interactions";

export type GeminiResult = {
  text: string;
  sources: { title: string; uri: string }[];
  newTurns?: ChatTurn[];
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
          throw new Error(`Gemini error ${res.status}`);
        }
        throw new Error("Gemini returned an invalid response.");
      }
    }
    if (!res.ok) {
      throw new Error(json.error?.message ?? `Gemini error ${res.status}`);
    }
    return json;
  }

  const { callGeminiServer } = await import("./data.functions");
  return (await callGeminiServer({
    data: { model: resolvedModel, body: payload },
  })) as GeminiInteractionResponse;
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
  opts: { system?: string; search?: boolean; temperature?: number } = {},
): Promise<GeminiResult> {
  const { geminiKey, model } = getSettings();

  const body: Record<string, unknown> = {
    input: prompt,
  };
  if (opts.system) {
    body["system_instruction"] = opts.system;
  }
  if (opts.search !== false) {
    body["tools"] = [{ type: "google_search" }];
  }

  const json = await postGemini(model, body, geminiKey);
  const text = extractResponseText(json);
  const sources = extractSources(json);

  if (!text) throw new Error("Gemini returned an empty response.");
  return { text, sources };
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
    temperature?: number;
    getAnimeNote?: (title: string) => string | undefined;
  } = {},
): Promise<GeminiResult> {
  const { geminiKey, model } = getSettings();

  const inputSteps = turnsToInteractionInput(turns);
  const newTurns: ChatTurn[] = [];

  const tools: Record<string, unknown>[] = [];
  if (opts.search !== false) {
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

  for (let round = 0; round < 5; round++) {
    const body: Record<string, unknown> = {
      input: inputSteps,
    };
    if (opts.system) {
      body["system_instruction"] = opts.system;
    }
    if (tools.length > 0) {
      body["tools"] = tools;
    }

    const json = await postGemini(model, body, geminiKey);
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

    return { text, sources, newTurns };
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
