import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { useRouterState } from "@tanstack/react-router";
import {
  ChevronDown,
  ChevronUp,
  Globe,
  Loader2,
  NotebookPen,
  Send,
  ShieldCheck,
  ShieldOff,
  Trash2,
} from "lucide-react";
import {
  getSpoilerFreeSystem,
  type ChatTurn,
} from "@/lib/gemini";
import {
  clearChatMessages,
  dismissChatJob,
  getChatJobKey,
  readChatMessages,
  startChatJob,
  useChatJobs,
  writeChatMessages,
  type ChatMsg,
} from "@/lib/chat-job-manager";
import {
  useLibrary,
  useMediaMode,
  useNotes,
  useSettings,
} from "@/lib/store";
import { Markdown } from "./Markdown";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type ChatSuggestion =
  | string
  | {
      label: string;
      prompt: string;
    };

const BASE_SYSTEM =
  "You are Koka, a calm and knowledgeable anime assistant inside a personal anime dashboard. " +
  "Answer in clean, compact markdown. Be direct and avoid filler. " +
  "When referencing any specific anime/manga title from the user's library or given context that has a known numeric ID, format it as [Title Name](/anime/ID). " +
  "When recommending or discussing titles from the wider medium or web whose numeric ID is not known, write the title in bold (e.g. **Title Name**) or with an AniList link if known, and do NOT use placeholder IDs like /anime/ID.";

const NOTES_HIDDEN = "Notes are turned off.";
const CHAT_PREFS_KEY = "koka:chat:prefs";

type ChatPrefs = {
  includeNotes: boolean;
  spoilerFree: boolean;
  search: boolean;
};

function readChatPrefs(fallbackSpoilerFree: boolean): ChatPrefs {
  const defaults: ChatPrefs = {
    includeNotes: false,
    spoilerFree: fallbackSpoilerFree,
    search: true,
  };
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem(CHAT_PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<ChatPrefs>;
    return {
      includeNotes: typeof parsed.includeNotes === "boolean" ? parsed.includeNotes : defaults.includeNotes,
      spoilerFree: typeof parsed.spoilerFree === "boolean" ? parsed.spoilerFree : defaults.spoilerFree,
      search: typeof parsed.search === "boolean" ? parsed.search : defaults.search,
    };
  } catch {
    return defaults;
  }
}

function writeChatPrefs(prefs: ChatPrefs) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CHAT_PREFS_KEY, JSON.stringify(prefs));
  } catch {}
}

function redactNotes(turn: ChatTurn): ChatTurn {
  if (turn.role !== "function") return turn;
  return {
    ...turn,
    parts: turn.parts.map((p) =>
      p.functionResponse?.name === "getAnimeNote"
        ? {
            ...p,
            functionResponse: {
              ...p.functionResponse,
              response: { content: NOTES_HIDDEN },
            },
          }
        : p,
    ),
    ...(turn.steps
      ? {
          steps: turn.steps.map((st) =>
            st.type === "function_result" && st.name === "getAnimeNote"
              ? { ...st, result: JSON.stringify({ content: NOTES_HIDDEN }) }
              : st,
          ),
        }
      : {}),
  };
}

export function ChatPanel({
  title = "Ask Koka AI",
  description,
  context,
  notesContext,
  suggestions = [],
  defaultSpoilerFree = true,
  className,
  compact = false,
  animeId,
  storageKey,
  routePath,
  jobLabel,
  initialInput,
  collapsible = false,
  defaultCollapsed = false,
  allowNoteFetching = false,
}: {
  title?: string;
  description?: string;
  context?: string | undefined;
  notesContext?: string | undefined;
  suggestions?: ChatSuggestion[];
  defaultSpoilerFree?: boolean;
  className?: string;
  compact?: boolean;
  animeId?: number;
  storageKey?: string;
  routePath?: string;
  jobLabel?: string;
  initialInput?: string;
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  allowNoteFetching?: boolean;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const effectiveRoute = routePath ?? pathname;
  const jobKey = getChatJobKey(animeId, storageKey);
  const allJobs = useChatJobs();
  const activeJob = allJobs.find((j) => j.key === jobKey);
  const loading = activeJob?.status === "running";

  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [input, setInput] = useState(initialInput ?? "");
  const [collapsed, setCollapsed] = useState(collapsible ? defaultCollapsed : false);
  const [localError, setLocalError] = useState<string | null>(null);
  const { settings } = useSettings();
  const { mode } = useMediaMode();
  const { library } = useLibrary();
  const { notes } = useNotes();
  const [spoilerFree, setSpoilerFree] = useState(
    () => readChatPrefs(defaultSpoilerFree && settings.spoilerFree).spoilerFree,
  );
  const [search, setSearch] = useState(
    () => readChatPrefs(defaultSpoilerFree && settings.spoilerFree).search,
  );
  const [includeNotes, setIncludeNotes] = useState(() => {
    const prefs = readChatPrefs(defaultSpoilerFree && settings.spoilerFree);
    const geminiOnly =
      (settings.aiProvider ?? "gemini") === "gemini" &&
      settings.geminiGrounding === true;
    return geminiOnly && prefs.search ? false : prefs.includeNotes;
  });
  const scroller = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const appliedInitialRef = useRef<string | undefined>(initialInput);

  const error =
    activeJob?.status === "error" ? (activeJob.error ?? localError) : localError;

  const geminiGroundingOnly =
    (settings.aiProvider ?? "gemini") === "gemini" &&
    settings.geminiGrounding === true;

  useEffect(() => {
    writeChatPrefs({ includeNotes, spoilerFree, search });
  }, [includeNotes, spoilerFree, search]);

  const toggleNotes = useCallback(() => {
    setIncludeNotes((prev) => {
      const next = !prev;
      if (next && geminiGroundingOnly) setSearch(false);
      return next;
    });
  }, [geminiGroundingOnly]);

  const toggleSearch = useCallback(() => {
    setSearch((prev) => {
      const next = !prev;
      if (next && geminiGroundingOnly) setIncludeNotes(false);
      return next;
    });
  }, [geminiGroundingOnly]);

  useEffect(() => {
    if (initialInput !== undefined && initialInput !== appliedInitialRef.current) {
      appliedInitialRef.current = initialInput;
      setInput(initialInput);
    }
  }, [initialInput]);

  useEffect(() => {
    const initial = readChatMessages(animeId, storageKey);
    setMessages(initial);
    setHydrated(true);
  }, [animeId, storageKey]);

  useEffect(() => {
    if (!hydrated || !activeJob) return;
    if (activeJob.status === "done") {
      setMessages(readChatMessages(animeId, storageKey));
      setLocalError(null);
      if (effectiveRoute === pathname && !collapsed) {
        dismissChatJob(jobKey);
      }
      requestAnimationFrame(() =>
        scroller.current?.scrollTo({ top: scroller.current.scrollHeight }),
      );
    }
  }, [activeJob?.version, activeJob?.status, animeId, storageKey, hydrated, effectiveRoute, pathname, collapsed, jobKey]);

  useEffect(() => {
    if (!hydrated) return;
    writeChatMessages(messages, animeId, storageKey);
  }, [messages, animeId, storageKey, hydrated]);

  function handleClear() {
    setMessages([]);
    setLocalError(null);
    dismissChatJob(jobKey);
    clearChatMessages(animeId, storageKey);
  }

  function appendSuggestion(item: ChatSuggestion) {
    const prompt = typeof item === "string" ? item : item.prompt;
    setInput((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return prompt;
      if (trimmed.includes(prompt)) return prev;
      return `${trimmed}\n${prompt}`;
    });
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }

  const userInsights = useMemo(() => {
    if (!library.length) return "";
    const genreCounts = new Map<string, number>();
    const tagCounts = new Map<string, number>();

    for (const e of library) {
      e.media.genres?.forEach((g) => {
        if (g) genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
      });
      e.tags?.forEach((t) => {
        if (t && t.toLowerCase() !== "anilist") {
          tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
        }
      });
    }

    const topGenres = [...genreCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([g]) => g)
      .join(", ");

    const topTags = [...tagCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([t]) => `#${t}`)
      .join(" ");

    const completed = library.filter((e) => e.status === "COMPLETED").length;
    const current = library.filter((e) => e.status === "CURRENT").length;

    return `User Taste Insights:
- Top Genres: ${topGenres || "Diverse"}
${topTags ? `- Favorite Tags: ${topTags}\n` : ""}- Library: ${completed} completed, ${current} in progress.`;
  }, [library]);

  const getAnimeNote = useCallback(
    (targetTitle: string) => {
      const query = targetTitle.trim().toLowerCase();
      if (
        animeId &&
        (!query ||
          query === "this" ||
          query === "this title" ||
          query === "current" ||
          query === "current title")
      ) {
        const own = notes.find((n) => n.animeId === animeId);
        if (own) return `Note for ${own.title}:\n\n${own.body}`;
        if (notesContext) return `Note for this title:\n\n${notesContext}`;
      }
      const note = query
        ? (notes.find((n) => n.title.toLowerCase() === query) ??
          notes.find((n) => n.title.toLowerCase().includes(query)) ??
          notes.find((n) => query.includes(n.title.toLowerCase())))
        : undefined;
      if (note) {
        return `Note for ${note.title}:\n\n${note.body}`;
      }
      return `No notes found for ${targetTitle}.`;
    },
    [notes, animeId, notesContext],
  );

  async function send(text: string) {
    const q = text.trim();
    if (!q || loading) return;
    const next: ChatMsg[] = [
      ...messages,
      { role: "user", parts: [{ text: q }], text: q },
    ];
    setMessages(next);
    setInput("");
    setLocalError(null);

    const isManga = mode === "MANGA";
    const baseSystem = isManga
      ? "You are Koka, a calm and knowledgeable manga reading assistant inside a personal manga reading dashboard. " +
        "Help the user explore manga, manhwa, manhua, and light novels, answer questions about chapters, volumes, publication status, suggest reading order, and keep track of what they read. " +
        "Answer in clean, compact markdown. Be direct and avoid filler. " +
        "When referencing any specific title from the user's library or given context that has a known numeric ID, format it as [Title Name](/anime/ID). " +
        "When recommending or discussing titles whose numeric ID is not known, write the title in bold (e.g. **Title Name**)."
      : BASE_SYSTEM;

    let notesBlock = "";
    if (includeNotes && notesContext) {
      notesBlock = `User's Personal Note for this title:\n${notesContext}`;
    }

    const canFetchNotes =
      includeNotes && allowNoteFetching && !(geminiGroundingOnly && search);
    const notesInstruction = canFetchNotes
      ? "The `getAnimeNote` tool is active. You can call `getAnimeNote(title)` to retrieve the user's personal notes (if any) for this specific title or any other title in their library whenever relevant."
      : "";

    const spoilerBlock = spoilerFree
      ? getSpoilerFreeSystem(mode)
      : "SPOILERS ARE ALLOWED: The user explicitly turned spoilers ON. Feel free to openly discuss full endings, major plot twists, character deaths, and final outcomes.";

    const system = [
      baseSystem,
      userInsights,
      context ? `Title Details:\n${context}` : "",
      notesBlock,
      notesInstruction,
      spoilerBlock,
    ]
      .filter(Boolean)
      .join("\n\n");

    const history: ChatTurn[] = next.map((m) => ({
      role: m.role,
      parts: m.parts ?? [{ text: m.text ?? "" }],
      ...(m.steps ? { steps: m.steps } : {}),
    }));

    try {
      const merged = await startChatJob({
        key: jobKey,
        route: effectiveRoute,
        label: jobLabel ?? title,
        animeId,
        storageKey,
        baseMessages: next,
        turns: includeNotes ? history : history.map(redactNotes),
        options: {
          system,
          search,
          ...(canFetchNotes ? { getAnimeNote } : {}),
        },
      });
      setMessages(merged);
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      requestAnimationFrame(() =>
        scroller.current?.scrollTo({ top: scroller.current.scrollHeight }),
      );
    }
  }

  return (
    <section className={cn("panel flex flex-col p-4", className)}>
      {collapsible ? (
        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          className="flex w-full flex-nowrap items-center justify-between gap-3 text-left"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="font-display text-sm font-semibold">{title}</h3>
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-primary" />
              ) : null}
            </div>
            {description ? (
              <p className="mt-0.5 text-xs text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
          <span className="ml-auto inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border text-muted-foreground">
            {collapsed ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronUp className="h-4 w-4" />
            )}
          </span>
        </button>
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold">{title}</h3>
            {description ? (
              <p className="mt-0.5 text-xs text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {notesContext || (allowNoteFetching && notes.length > 0) ? (
              <Toggle
                active={includeNotes}
                onClick={toggleNotes}
                label={includeNotes ? "Notes on" : "Notes off"}
                icon={NotebookPen}
              />
            ) : null}
            <Toggle
              active={spoilerFree}
              onClick={() => setSpoilerFree((s) => !s)}
              label={spoilerFree ? "Spoiler-free" : "Spoilers on"}
              icon={spoilerFree ? ShieldCheck : ShieldOff}
            />
            <Toggle
              active={search}
              onClick={toggleSearch}
              label="Web"
              icon={Globe}
            />
            {messages.length ? (
              <Toggle
                active={false}
                onClick={handleClear}
                label="Clear chat"
                icon={Trash2}
              />
            ) : null}
          </div>
        </div>
      )}

      {collapsible && !collapsed ? (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-3">
          {notesContext || (allowNoteFetching && notes.length > 0) ? (
            <Toggle
              active={includeNotes}
              onClick={toggleNotes}
              label={includeNotes ? "Notes on" : "Notes off"}
              icon={NotebookPen}
            />
          ) : null}
          <Toggle
            active={spoilerFree}
            onClick={() => setSpoilerFree((s) => !s)}
            label={spoilerFree ? "Spoiler-free" : "Spoilers on"}
            icon={spoilerFree ? ShieldCheck : ShieldOff}
          />
          <Toggle
            active={search}
            onClick={toggleSearch}
            label="Web"
            icon={Globe}
          />
          {messages.length ? (
            <Toggle
              active={false}
              onClick={handleClear}
              label="Clear chat"
              icon={Trash2}
            />
          ) : null}
        </div>
      ) : null}

      {!collapsed ? (
        <>
          <div
            ref={scroller}
            className={cn(
              "mt-3 flex-1 space-y-3 overflow-y-auto scrollbar-thin transition-all duration-200",
              compact
                ? "max-h-[320px] min-h-[120px]"
                : "max-h-[460px] min-h-[160px]",
              messages.length ? "border-t border-border pt-3" : "",
            )}
          >
            {messages
              .filter((m) => m.role === "user" || (m.role === "model" && m.text))
              .map((m, i) =>
                m.role === "user" ? (
                  <p
                    key={i}
                    className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-primary px-3 py-1.5 text-[13px] text-primary-foreground"
                  >
                    {m.text}
                  </p>
                ) : (
                  <div key={i} className="max-w-full text-[13px]">
                    {m.searchFallback ? (
                      <p className="mb-1.5 text-[11px] text-muted-foreground">
                        Web search is unavailable with the current settings — answered without live web results.
                      </p>
                    ) : null}
                    <Markdown copyAnimeTitles>{m.text ?? ""}</Markdown>
                    {m.sources?.length ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {m.sources.slice(0, 6).map((s, j) => (
                          <a
                            key={j}
                            href={s.uri}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:text-primary"
                          >
                            {s.title.slice(0, 34)}
                          </a>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ),
              )}
            {loading ? (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Thinking...
              </p>
            ) : null}
            {error ? (
              <p className="rounded-lg bg-destructive/10 p-2.5 text-xs text-destructive">
                {error}
              </p>
            ) : null}
          </div>

          {!messages.length && suggestions.length ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {suggestions.map((item) => {
                const label = typeof item === "string" ? item : item.label;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => appendSuggestion(item)}
                    className="rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary hover:text-primary"
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          ) : null}

          <form
            className="mt-3 flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void send(input);
            }}
          >
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask anything..."
              className={cn(
                "flex-1 resize-y rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none transition-all duration-150 placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] max-h-60",
                input.trim().length > 0
                  ? "min-h-[108px] md:min-h-[72px]"
                  : "min-h-[44px]",
              )}
            />
            <Button
              type="submit"
              size="icon"
              className="h-9 w-9 shrink-0"
              disabled={loading || !input.trim()}
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </>
      ) : null}
    </section>
  );
}

function Toggle({
  active,
  onClick,
  label,
  icon: Icon,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  icon: typeof Globe;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] transition-colors",
        active
          ? "border-primary bg-primary/10 text-primary"
          : "border-border text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon className="h-3 w-3" /> {label}
    </button>
  );
}
