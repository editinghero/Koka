import { useSyncExternalStore } from "react";
import { chatGemini, type ChatTurn } from "@/lib/gemini";
import {
  clearAnimeChatHistory,
  clearGlobalChatHistory,
  clearScopedChatHistory,
  getAnimeChatHistory,
  getGlobalChatHistory,
  getScopedChatHistory,
  saveAnimeChatHistory,
  saveGlobalChatHistory,
  saveScopedChatHistory,
} from "@/lib/chat-storage";
import type { ChatMessage } from "@/lib/types";

export type ChatMsg = ChatTurn & {
  sources?: { title: string; uri: string }[];
  searchFallback?: boolean;
};

export type ChatJobStatus = "running" | "done" | "error";

export type ChatJob = {
  key: string;
  route: string;
  label: string;
  status: ChatJobStatus;
  error: string | null;
  startedAt: number;
  finishedAt: number | null;
  version: number;
};

type Listener = () => void;

const listeners = new Set<Listener>();
let jobs: Record<string, ChatJob> = {};
let snapshot: ChatJob[] = [];
let seq = 0;

function emit() {
  snapshot = Object.values(jobs).sort((a, b) => b.startedAt - a.startedAt);
  for (const listener of listeners) {
    listener();
  }
}

export function readChatMessages(
  animeId?: number,
  storageKey?: string,
): ChatMsg[] {
  if (storageKey) {
    return getScopedChatHistory(storageKey) as unknown as ChatMsg[];
  }
  if (animeId) {
    return getAnimeChatHistory(animeId) as unknown as ChatMsg[];
  }
  return getGlobalChatHistory() as unknown as ChatMsg[];
}

export function writeChatMessages(
  messages: ChatMsg[],
  animeId?: number,
  storageKey?: string,
) {
  const payload = messages as unknown as ChatMessage[];
  if (storageKey) {
    saveScopedChatHistory(storageKey, payload);
    return;
  }
  if (animeId) {
    saveAnimeChatHistory(animeId, payload);
    return;
  }
  saveGlobalChatHistory(payload);
}

export function clearChatMessages(animeId?: number, storageKey?: string) {
  if (storageKey) {
    clearScopedChatHistory(storageKey);
    return;
  }
  if (animeId) {
    clearAnimeChatHistory(animeId);
    return;
  }
  clearGlobalChatHistory();
}

export function getChatJobKey(animeId?: number, storageKey?: string): string {
  if (storageKey) return `scope:${storageKey}`;
  if (animeId) return `anime:${animeId}`;
  return "global";
}

export function subscribeChatJobs(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getChatJobsSnapshot(): ChatJob[] {
  return snapshot;
}

export function getChatJob(key: string): ChatJob | undefined {
  return jobs[key];
}

export function dismissChatJob(key: string) {
  const existing = jobs[key];
  if (!existing || existing.status === "running") return;
  const next = { ...jobs };
  delete next[key];
  jobs = next;
  emit();
}

export function startChatJob(params: {
  key: string;
  route: string;
  label: string;
  animeId?: number | undefined;
  storageKey?: string | undefined;
  baseMessages: ChatMsg[];
  turns: ChatTurn[];
  options: {
    system?: string;
    search?: boolean;
    getAnimeNote?: (title: string) => string | undefined;
  };
}): Promise<ChatMsg[]> {
  const { key, route, label, animeId, storageKey, baseMessages, turns, options } = params;
  writeChatMessages(baseMessages, animeId, storageKey);
  seq += 1;
  jobs = {
    ...jobs,
    [key]: {
      key,
      route,
      label,
      status: "running",
      error: null,
      startedAt: Date.now(),
      finishedAt: null,
      version: seq,
    },
  };
  emit();

  return chatGemini(turns, options)
    .then((res) => {
      const newTurns: ChatMsg[] = (res.newTurns ?? []).map((t) => ({
        ...t,
        text:
          t.parts
            ?.filter((p) => p.text)
            .map((p) => p.text)
            .join("") ?? "",
      }));
      const lastTurn = newTurns[newTurns.length - 1];
      if (lastTurn && res.sources?.length) {
        lastTurn.sources = res.sources;
      }
      if (lastTurn && res.searchFallback) {
        lastTurn.searchFallback = true;
      }
      const merged = [...baseMessages, ...newTurns];
      writeChatMessages(merged, animeId, storageKey);
      seq += 1;
      jobs = {
        ...jobs,
        [key]: {
          key,
          route,
          label,
          status: "done",
          error: null,
          startedAt: jobs[key]?.startedAt ?? Date.now(),
          finishedAt: Date.now(),
          version: seq,
        },
      };
      emit();
      return merged;
    })
    .catch((err) => {
      const msg = err instanceof Error ? err.message : "Something went wrong";
      seq += 1;
      jobs = {
        ...jobs,
        [key]: {
          key,
          route,
          label,
          status: "error",
          error: msg,
          startedAt: jobs[key]?.startedAt ?? Date.now(),
          finishedAt: Date.now(),
          version: seq,
        },
      };
      emit();
      throw err;
    });
}

export function useChatJobs(): ChatJob[] {
  return useSyncExternalStore(
    subscribeChatJobs,
    getChatJobsSnapshot,
    () => [],
  );
}
