import type { ChatMessage } from "./types";

const GLOBAL_CHAT_KEY = "koka:chat:global";
const ANIME_CHAT_PREFIX = "koka:chat:anime:";
const SCOPED_CHAT_PREFIX = "koka:chat:scope:";

export function getGlobalChatHistory(): ChatMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(GLOBAL_CHAT_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveGlobalChatHistory(messages: ChatMessage[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(GLOBAL_CHAT_KEY, JSON.stringify(messages));
  } catch {}
}

export function clearGlobalChatHistory() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(GLOBAL_CHAT_KEY);
  } catch {}
}

export function getAnimeChatHistory(animeId: number): ChatMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(`${ANIME_CHAT_PREFIX}${animeId}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveAnimeChatHistory(animeId: number, messages: ChatMessage[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      `${ANIME_CHAT_PREFIX}${animeId}`,
      JSON.stringify(messages),
    );
  } catch {}
}

export function clearAnimeChatHistory(animeId: number) {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(`${ANIME_CHAT_PREFIX}${animeId}`);
  } catch {}
}

export function getScopedChatHistory(scopeKey: string): ChatMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(`${SCOPED_CHAT_PREFIX}${scopeKey}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveScopedChatHistory(
  scopeKey: string,
  messages: ChatMessage[],
) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      `${SCOPED_CHAT_PREFIX}${scopeKey}`,
      JSON.stringify(messages),
    );
  } catch {}
}

export function clearScopedChatHistory(scopeKey: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(`${SCOPED_CHAT_PREFIX}${scopeKey}`);
  } catch {}
}

export function clearAllChatHistory() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(GLOBAL_CHAT_KEY);
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (
        key &&
        (key.startsWith(ANIME_CHAT_PREFIX) ||
          key.startsWith(SCOPED_CHAT_PREFIX))
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {}
}

export function exportAllChats(): Record<string, ChatMessage[]> {
  const out: Record<string, ChatMessage[]> = {};
  if (typeof window === "undefined") return out;
  try {
    const global = getGlobalChatHistory();
    if (global.length) out["global"] = global;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (key.startsWith(ANIME_CHAT_PREFIX)) {
        const raw = localStorage.getItem(key);
        const parsed = raw ? (JSON.parse(raw) as unknown) : null;
        if (Array.isArray(parsed) && parsed.length) {
          out[`anime:${key.slice(ANIME_CHAT_PREFIX.length)}`] =
            parsed as ChatMessage[];
        }
      } else if (key.startsWith(SCOPED_CHAT_PREFIX)) {
        const raw = localStorage.getItem(key);
        const parsed = raw ? (JSON.parse(raw) as unknown) : null;
        if (Array.isArray(parsed) && parsed.length) {
          out[`scope:${key.slice(SCOPED_CHAT_PREFIX.length)}`] =
            parsed as ChatMessage[];
        }
      }
    }
  } catch {}
  return out;
}

export function restoreChatsIfMissing(
  chats: Record<string, ChatMessage[]>,
): number {
  if (typeof window === "undefined") return 0;
  let restored = 0;
  for (const [name, messages] of Object.entries(chats)) {
    if (!Array.isArray(messages) || !messages.length) continue;
    const key =
      name === "global"
        ? GLOBAL_CHAT_KEY
        : /^anime:\d+$/.test(name)
          ? `${ANIME_CHAT_PREFIX}${name.slice("anime:".length)}`
          : /^scope:[a-zA-Z0-9:_-]+$/.test(name)
            ? `${SCOPED_CHAT_PREFIX}${name.slice("scope:".length)}`
            : null;
    if (!key) continue;
    try {
      if (localStorage.getItem(key)) continue;
      localStorage.setItem(key, JSON.stringify(messages));
      restored++;
    } catch {}
  }
  return restored;
}
