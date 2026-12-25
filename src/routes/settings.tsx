import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Trash2,
} from "lucide-react";
import { PageHeader } from "@/components/AppShell";
import { AppearanceControls } from "@/components/AppearanceControls";
import { KokaMark } from "@/components/KokaMark";
import {
  clearCache,
  useLibrary,
  useNotes,
  useSession,
  useSettings,
} from "@/lib/store";
import { clearAllChatHistory } from "@/lib/chat-storage";
import {
  changePassword,
  signOut,
  updateProfileName,
} from "@/lib/auth.functions";
import {
  clearLibraryAndNotes,
  listGeminiModelsServer,
  listGroqModelsServer,
} from "@/lib/data.functions";
import { clearPin, hasPin, lockNow, setPin } from "@/lib/pin";
import {
  GEMINI_MODELS,
  GROQ_MODELS,
  normalizeAiProvider,
  normalizeGroqModel,
  normalizeGroqSearchProvider,
  normalizeTags,
  type AiProvider,
} from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";

export const Route = createFileRoute("/settings")({
  validateSearch: (search: Record<string, unknown>) => ({
    section: typeof search["section"] === "string" ? search["section"] : undefined,
    highlight:
      typeof search["highlight"] === "string" ? search["highlight"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Settings — Koka Anime Dashboard" },
      {
        name: "description",
        content:
          "Add your Gemini API key, choose a model, set spoiler-free defaults, pick a theme and manage your locally stored anime data.",
      },
      { property: "og:title", content: "Settings — Koka Anime Dashboard" },
      {
        property: "og:description",
        content: "Gemini API key, model choice, theme and local data controls.",
      },
    ],
  }),
  component: SettingsPage,
});

function readSectionOpen(key: string, fallback = false): boolean {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(`koka:settings:section:${key}`);
    if (raw === null) return fallback;
    return raw === "1";
  } catch {
    return fallback;
  }
}

function writeSectionOpen(key: string, open: boolean) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`koka:settings:section:${key}`, open ? "1" : "0");
  } catch {}
}

function CollapsibleSectionHeader({
  title,
  description,
  open,
  onToggle,
}: {
  title: string;
  description: string;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex w-full flex-nowrap items-center justify-between gap-3 text-left"
    >
      <div className="min-w-0 flex-1">
        <h2 className="font-display text-sm font-semibold">{title}</h2>
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      </div>
      <span className="ml-auto inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border text-muted-foreground">
        {open ? (
          <ChevronUp className="h-4 w-4" />
        ) : (
          <ChevronDown className="h-4 w-4" />
        )}
      </span>
    </button>
  );
}

function SettingsPage() {
  const { section, highlight } = Route.useSearch();
  const [appearanceOpen, setAppearanceOpen] = useState(() =>
    section === "appearance" ? true : readSectionOpen("appearance", false),
  );
  const [aiOpen, setAiOpen] = useState(() =>
    section === "gemini-ai" ? true : readSectionOpen("gemini-ai", false),
  );

  useEffect(() => {
    if (section === "appearance") {
      setAppearanceOpen(true);
      writeSectionOpen("appearance", true);
    } else if (section === "gemini-ai") {
      setAiOpen(true);
      writeSectionOpen("gemini-ai", true);
    }
  }, [section]);
  const { settings, update } = useSettings();
  const { setLibrary } = useLibrary();
  const { setNotes } = useNotes();
  const [show, setShow] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [showGroqKey, setShowGroqKey] = useState(false);
  const [showFirecrawlKey, setShowFirecrawlKey] = useState(false);
  const [showCustomKey, setShowCustomKey] = useState(false);
  const [liveModels, setLiveModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [liveGroqModels, setLiveGroqModels] = useState<string[]>([]);
  const [loadingGroqModels, setLoadingGroqModels] = useState(false);

  useEffect(() => {
    if (!section && !highlight) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const raf = requestAnimationFrame(() => {
      const target =
        (highlight
          ? document.querySelector<HTMLElement>(
              `[data-theme-card="${CSS.escape(highlight)}"]`,
            )
          : null) ??
        (section
          ? document.querySelector<HTMLElement>(
              `[data-settings-section="${CSS.escape(section)}"]`,
            )
          : null);
      if (!target) return;
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      target.classList.remove("koka-search-highlight");
      void target.offsetWidth;
      target.classList.add("koka-search-highlight");
      timer = setTimeout(() => {
        target.classList.remove("koka-search-highlight");
      }, 1600);
    });
    return () => {
      cancelAnimationFrame(raf);
      if (timer) clearTimeout(timer);
    };
  }, [section, highlight]);

  useEffect(() => {
    setLoadingModels(true);
    listGeminiModelsServer()
      .then((models) => {
        if (models && models.length > 0) {
          setLiveModels(models);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingModels(false));
  }, [settings.geminiKey]);

  useEffect(() => {
    setLoadingGroqModels(true);
    listGroqModelsServer()
      .then((models) => {
        if (models && models.length > 0) {
          setLiveGroqModels(models);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingGroqModels(false));
  }, [settings.groqKey]);

  const availableModels = useMemo(
    () => Array.from(new Set([...GEMINI_MODELS, ...liveModels])),
    [liveModels],
  );

  const availableGroqModels = useMemo(
    () => Array.from(new Set([...GROQ_MODELS, ...liveGroqModels])),
    [liveGroqModels],
  );

  const aiProvider = normalizeAiProvider(settings.aiProvider);
  const groqSearchProvider = normalizeGroqSearchProvider(
    settings.groqSearchProvider,
  );
  const groqModel = normalizeGroqModel(settings.groqModel);

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="Account, keys, appearance and data — synced to your account."
      />

      <div className="grid gap-4">
        <section
          id="appearance"
          data-settings-section="appearance"
          className="panel p-5"
        >
          <CollapsibleSectionHeader
            title="Appearance"
            description="Typography and palette presets. Light palettes follow the seasons; dark palettes stay deep and calm."
            open={appearanceOpen}
            onToggle={() =>
              setAppearanceOpen((prev) => {
                const next = !prev;
                writeSectionOpen("appearance", next);
                return next;
              })
            }
          />

          {appearanceOpen ? (
          <>
          <div
            data-testid="topbar-logo-settings-hint"
            className="mt-4 flex items-center gap-3 rounded-lg border border-border px-3 py-2.5"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border/80 glass-bottom-bar text-primary">
              <KokaMark size={18} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium">Top bar logo</p>
              <p className="text-xs text-muted-foreground">
                Tap the logo to collapse the top bar. Long-press it to switch its
                position between center and left.
              </p>
            </div>
          </div>

          <AppearanceControls />
          </>
          ) : null}
        </section>

        <section
          id="gemini-ai"
          data-settings-section="gemini-ai"
          className="panel p-5"
        >
          <CollapsibleSectionHeader
            title="AI Provider"
            description="Choose Gemini, Groq, or any OpenAI-compatible API. Keys are stored encrypted in your account and never shared."
            open={aiOpen}
            onToggle={() =>
              setAiOpen((prev) => {
                const next = !prev;
                writeSectionOpen("gemini-ai", next);
                return next;
              })
            }
          />

          {aiOpen ? (
          <div className="mt-4 space-y-4">
            <div className="space-y-2">
              <Label>Provider</Label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ["gemini", "Gemini"],
                    ["groq", "Groq"],
                    ["custom", "Custom"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => update({ aiProvider: value as AiProvider })}
                    className={
                      aiProvider === value
                        ? "rounded-lg border border-primary bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
                        : "rounded-lg border border-border bg-surface px-3 py-2 text-sm text-muted-foreground hover:border-primary/50 hover:text-foreground"
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {aiProvider === "gemini" ? (
              <>
                <div className="space-y-2">
                  <Label htmlFor="key">Gemini API key</Label>
                  <div className="flex gap-2">
                    <Input
                      id="key"
                      type={show ? "text" : "password"}
                      value={settings.geminiKey}
                      onChange={(e) => update({ geminiKey: e.target.value })}
                      placeholder="AIza…"
                      autoComplete="off"
                    />
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => setShow((s) => !s)}
                      aria-label="Toggle key visibility"
                    >
                      {show ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                  <a
                    href="https://aistudio.google.com/app/apikey"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                  >
                    Get a key from Google AI Studio{" "}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="model">Model</Label>
                    {loadingModels && (
                      <span className="text-[11px] text-muted-foreground animate-pulse">
                        Refreshing models…
                      </span>
                    )}
                  </div>
                  <select
                    id="model"
                    value={
                      availableModels.includes(settings.model)
                        ? settings.model
                        : "__custom"
                    }
                    onChange={(e) =>
                      update({
                        model:
                          e.target.value === "__custom" ? "" : e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                  >
                    {availableModels.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                    <option value="__custom">Custom model ID…</option>
                  </select>
                  {!availableModels.includes(settings.model) ? (
                    <Input
                      value={settings.model}
                      onChange={(e) => update({ model: e.target.value })}
                      placeholder="e.g. gemini-helium"
                    />
                  ) : null}
                  <p className="text-xs text-muted-foreground">
                    Free-tier text models are listed by default.
                  </p>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-border p-3">
                  <div className="pr-3">
                    <p className="text-sm font-medium">
                      Google Search grounding
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Requires a billing-enabled Gemini key. Leave off on the
                      free plan to avoid quota errors.
                    </p>
                  </div>
                  <Switch
                    checked={settings.geminiGrounding === true}
                    onCheckedChange={(v) => update({ geminiGrounding: v })}
                  />
                </div>
              </>
            ) : null}

            {aiProvider === "groq" ? (
              <>
                <div className="space-y-2">
                  <Label htmlFor="groq-key">Groq API key</Label>
                  <div className="flex gap-2">
                    <Input
                      id="groq-key"
                      type={showGroqKey ? "text" : "password"}
                      value={settings.groqKey ?? ""}
                      onChange={(e) => update({ groqKey: e.target.value })}
                      placeholder="gsk_…"
                      autoComplete="off"
                    />
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => setShowGroqKey((s) => !s)}
                      aria-label="Toggle Groq key visibility"
                    >
                      {showGroqKey ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                  <a
                    href="https://console.groq.com/keys"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                  >
                    Get a key from Groq Console{" "}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="groq-model">Groq model</Label>
                    {loadingGroqModels && (
                      <span className="text-[11px] text-muted-foreground animate-pulse">
                        Refreshing models…
                      </span>
                    )}
                  </div>
                  <select
                    id="groq-model"
                    value={
                      availableGroqModels.includes(groqModel)
                        ? groqModel
                        : "__custom"
                    }
                    onChange={(e) =>
                      update({
                        groqModel:
                          e.target.value === "__custom" ? "" : e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                  >
                    {availableGroqModels.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                    <option value="__custom">Custom model ID…</option>
                  </select>
                  {!availableGroqModels.includes(groqModel) ? (
                    <Input
                      value={settings.groqModel ?? ""}
                      onChange={(e) => update({ groqModel: e.target.value })}
                      placeholder="e.g. openai/gpt-oss-120b"
                    />
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label>Web search engine</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ["browser_search", "Groq built-in"],
                        ["firecrawl", "Firecrawl"],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => update({ groqSearchProvider: value })}
                        className={
                          groqSearchProvider === value
                            ? "rounded-lg border border-primary bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
                            : "rounded-lg border border-border bg-surface px-3 py-2 text-sm text-muted-foreground hover:border-primary/50 hover:text-foreground"
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {groqSearchProvider === "browser_search"
                      ? "Uses browser_search on GPT-OSS models alongside chat tools when supported by the model."
                      : "Runs as a tool call, so Web search and Notes work together in chat on any tool-capable model."}
                  </p>
                </div>

                {groqSearchProvider === "firecrawl" ? (
                  <div className="space-y-2">
                    <Label htmlFor="groq-firecrawl-key">
                      Firecrawl API key
                    </Label>
                    <div className="flex gap-2">
                      <Input
                        id="groq-firecrawl-key"
                        type={showFirecrawlKey ? "text" : "password"}
                        value={settings.firecrawlKey ?? ""}
                        onChange={(e) =>
                          update({ firecrawlKey: e.target.value })
                        }
                        placeholder="fc-…"
                        autoComplete="off"
                      />
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => setShowFirecrawlKey((s) => !s)}
                        aria-label="Toggle Firecrawl key visibility"
                      >
                        {showFirecrawlKey ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                    <a
                      href="https://www.firecrawl.dev/app/api-keys"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      Get a key from Firecrawl{" "}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                ) : null}
              </>
            ) : null}

            {aiProvider === "custom" ? (
              <>
                <div className="space-y-2">
                  <Label htmlFor="custom-endpoint">API endpoint</Label>
                  <Input
                    id="custom-endpoint"
                    value={settings.customEndpoint ?? ""}
                    onChange={(e) => update({ customEndpoint: e.target.value })}
                    placeholder="https://api.openai.com/v1"
                    autoComplete="off"
                  />
                  <p className="text-xs text-muted-foreground">
                    OpenAI-compatible base URL or full /chat/completions URL.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="custom-key">API key</Label>
                  <div className="flex gap-2">
                    <Input
                      id="custom-key"
                      type={showCustomKey ? "text" : "password"}
                      value={settings.customApiKey ?? ""}
                      onChange={(e) => update({ customApiKey: e.target.value })}
                      placeholder="Optional for local endpoints"
                      autoComplete="off"
                    />
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => setShowCustomKey((s) => !s)}
                      aria-label="Toggle custom key visibility"
                    >
                      {showCustomKey ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="custom-model">Model ID</Label>
                  <Input
                    id="custom-model"
                    value={settings.customModel ?? ""}
                    onChange={(e) => update({ customModel: e.target.value })}
                    placeholder="e.g. gpt-4o-mini"
                    autoComplete="off"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="custom-firecrawl-key">
                    Firecrawl API key (web search)
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="custom-firecrawl-key"
                      type={showFirecrawlKey ? "text" : "password"}
                      value={settings.firecrawlKey ?? ""}
                      onChange={(e) => update({ firecrawlKey: e.target.value })}
                      placeholder="fc-…"
                      autoComplete="off"
                    />
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => setShowFirecrawlKey((s) => !s)}
                      aria-label="Toggle Firecrawl key visibility"
                    >
                      {showFirecrawlKey ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Used when Web search is turned on. Runs as a tool alongside
                    Notes in chat.
                  </p>
                  <a
                    href="https://www.firecrawl.dev/app/api-keys"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                  >
                    Get a key from Firecrawl{" "}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </>
            ) : null}


            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <p className="text-sm font-medium">Spoiler-free by default</p>
                <p className="text-xs text-muted-foreground">
                  Summaries skip plot twists and character details.
                </p>
              </div>
              <Switch
                checked={settings.spoilerFree}
                onCheckedChange={(v) => update({ spoilerFree: v })}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <p className="text-sm font-medium">AI Chat History</p>
                <p className="text-xs text-muted-foreground">
                  Clear all saved AI conversations across all anime titles and
                  global assistant.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="text-destructive hover:bg-destructive/10"
                onClick={() => {
                  if (
                    confirm(
                      "Are you sure you want to clear all AI chat histories from all places?",
                    )
                  ) {
                    clearAllChatHistory();
                    toast.success("All AI chat histories have been cleared.");
                  }
                }}
              >
                <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Clear All Chat
              </Button>
            </div>
          </div>
          ) : null}
        </section>

        <AccountSection section={section} />
        <TagManagerSection />
        <PinSection />

        <section
          id="data"
          data-settings-section="data"
          className="panel p-5"
        >
          <h2 className="font-display text-sm font-semibold">Data</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Your library, notes, scores, dates and settings are stored securely
            in your account, and your Gemini key is encrypted at rest. Export a
            backup from the Import page before clearing.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-4 text-destructive"
            disabled={clearing}
            onClick={async () => {
              if (!confirm("Delete your library and all notes?")) return;
              setClearing(true);
              try {
                await clearLibraryAndNotes();
                setLibrary([]);
                setNotes([]);
                toast.success("Library and notes cleared");
              } catch (e) {
                toast.error(
                  e instanceof Error ? e.message : "Could not clear data",
                );
              } finally {
                setClearing(false);
              }
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />{" "}
            {clearing ? "Clearing…" : "Clear library and notes"}
          </Button>
        </section>
      </div>
    </>
  );
}

function AccountSection({ section }: { section?: string | undefined }) {
  const { user, reload } = useSession();
  const [open, setOpen] = useState(() =>
    section === "account" ? true : readSectionOpen("account", false),
  );
  useEffect(() => {
    if (section === "account") {
      setOpen(true);
      writeSectionOpen("account", true);
    }
  }, [section]);
  const [name, setName] = useState(user?.name ?? "");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user?.name) setName(user.name);
  }, [user?.name]);

  return (
    <section
      id="account"
      data-settings-section="account"
      className="panel p-5"
    >
      <CollapsibleSectionHeader
        title="Account"
        description={`Signed in as ${user?.email ?? "—"}. Email addresses can't be changed.`}
        open={open}
        onToggle={() =>
          setOpen((prev) => {
            const next = !prev;
            writeSectionOpen("account", next);
            return next;
          })
        }
      />

      {open ? (
      <>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="profile-name">Display name</Label>
          <div className="flex gap-2">
            <Input
              id="profile-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button
              variant="outline"
              disabled={busy || name.trim() === (user?.name ?? "")}
              onClick={async () => {
                setBusy(true);
                try {
                  await updateProfileName({ data: { name } });
                  await reload();
                  toast.success("Name updated");
                } catch (e) {
                  toast.error(
                    e instanceof Error ? e.message : "Could not save",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              Save
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="pw-current">Reset password</Label>
          <Input
            id="pw-current"
            type="password"
            placeholder="Current password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            autoComplete="current-password"
          />
          <Input
            type="password"
            placeholder="New password (8+ characters)"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            autoComplete="new-password"
          />
          <Input
            type="password"
            placeholder="Confirm new password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
          />
          {confirm && confirm !== next ? (
            <p className="text-xs text-destructive">Passwords don't match.</p>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            disabled={busy || !current || next.length < 8 || next !== confirm}
            onClick={async () => {
              setBusy(true);
              try {
                await changePassword({ data: { current, next } });
                setCurrent("");
                setNext("");
                setConfirm("");
                toast.success("Password updated");
              } catch (e) {
                toast.error(
                  e instanceof Error ? e.message : "Could not update",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            Update password
          </Button>
        </div>
      </div>

      <Button
        variant="outline"
        size="sm"
        className="mt-4"
        onClick={async () => {
          clearPin();
          await signOut().catch(() => undefined);
          clearCache();
          await reload();
        }}
      >
        <LogOut className="h-3.5 w-3.5" /> Sign out
      </Button>
      </>
      ) : null}
    </section>
  );
}

function PinSection() {
  const [enabled, setEnabled] = useState(false);
  const [pin, setPinValue] = useState("");

  useEffect(() => setEnabled(hasPin()), []);

  return (
    <section
      id="app-lock"
      data-settings-section="app-lock"
      className="panel p-5"
    >
      <h2 className="font-display text-sm font-semibold">App lock</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Lock Koka on this device with a 4-digit PIN. The PIN stays on this
        device only — it is never synced or backed up. Six wrong tries signs you
        out and resets it.
      </p>

      {enabled ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => lockNow()}>
            <Lock className="h-3.5 w-3.5" /> Lock now
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              clearPin();
              setEnabled(false);
              toast.success("PIN removed");
            }}
          >
            Remove PIN
          </Button>
        </div>
      ) : (
        <div className="mt-4 flex gap-2">
          <Input
            value={pin}
            inputMode="numeric"
            maxLength={4}
            placeholder="4-digit PIN"
            onChange={(e) => setPinValue(e.target.value.replace(/\D/g, ""))}
            className="max-w-[9rem]"
          />
          <Button
            variant="outline"
            disabled={pin.length !== 4}
            onClick={async () => {
              await setPin(pin);
              setPinValue("");
              setEnabled(true);
              toast.success("PIN set");
            }}
          >
            Set PIN
          </Button>
        </div>
      )}
    </section>
  );
}

function TagManagerSection() {
  const { library, patch } = useLibrary();
  const { notes, saveNote } = useNotes();
  const [editingTag, setEditingTag] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const tagCounts = useMemo(() => {
    const map = new Map<string, { libraryCount: number; notesCount: number }>();

    library.forEach((entry) => {
      entry.tags?.forEach((t) => {
        const clean = t.trim().toLowerCase();
        if (!clean) return;
        const current = map.get(clean) ?? { libraryCount: 0, notesCount: 0 };
        current.libraryCount++;
        map.set(clean, current);
      });
    });

    notes.forEach((note) => {
      note.tags?.forEach((t) => {
        const clean = t.trim().toLowerCase();
        if (!clean) return;
        const current = map.get(clean) ?? { libraryCount: 0, notesCount: 0 };
        current.notesCount++;
        map.set(clean, current);
      });
    });

    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [library, notes]);

  const deleteTagGlobally = (targetTag: string) => {
    const cleanTarget = targetTag.trim().toLowerCase();
    library.forEach((entry) => {
      if (entry.tags?.some((t) => t.trim().toLowerCase() === cleanTarget)) {
        const nextTags = entry.tags.filter(
          (t) => t.trim().toLowerCase() !== cleanTarget,
        );
        patch(entry.media.id, { tags: nextTags });
      }
    });

    notes.forEach((note) => {
      if (note.tags?.some((t) => t.trim().toLowerCase() === cleanTarget)) {
        const nextTags = note.tags.filter(
          (t) => t.trim().toLowerCase() !== cleanTarget,
        );
        saveNote({ ...note, tags: nextTags });
      }
    });
    toast.success(`Tag "#${cleanTarget}" deleted globally`);
  };

  const renameTagGlobally = (oldTag: string, newTag: string) => {
    const cleanOld = oldTag.trim().toLowerCase();
    const cleanNew = newTag.trim().toLowerCase();
    if (!cleanNew || cleanOld === cleanNew) {
      setEditingTag(null);
      return;
    }

    library.forEach((entry) => {
      if (entry.tags?.some((t) => t.trim().toLowerCase() === cleanOld)) {
        const nextTags = normalizeTags([
          ...entry.tags.filter((t) => t.trim().toLowerCase() !== cleanOld),
          cleanNew,
        ]);
        patch(entry.media.id, { tags: nextTags });
      }
    });

    notes.forEach((note) => {
      if (note.tags?.some((t) => t.trim().toLowerCase() === cleanOld)) {
        const nextTags = normalizeTags([
          ...note.tags.filter((t) => t.trim().toLowerCase() !== cleanOld),
          cleanNew,
        ]);
        saveNote({ ...note, tags: nextTags });
      }
    });

    toast.success(`Tag "#${cleanOld}" renamed to "#${cleanNew}"`);
    setEditingTag(null);
    setRenameValue("");
  };

  return (
    <section
      id="tags"
      data-settings-section="tags"
      className="panel p-5"
    >
      <h2 className="font-display text-sm font-semibold">Tag Manager</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Manage all custom tags across your library and notes. Renaming or
        deleting a tag updates all matching titles and notes globally.
      </p>

      {tagCounts.length > 0 ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {tagCounts.map(([tagName, counts]) => {
            const isEditing = editingTag === tagName;
            const total = counts.libraryCount + counts.notesCount;

            if (isEditing) {
              return (
                <div key={tagName} className="flex items-center gap-1">
                  <Input
                    autoFocus
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    className="h-7 w-28 text-xs"
                    onKeyDown={(e) => {
                      if (e.key === "Enter")
                        renameTagGlobally(tagName, renameValue);
                      if (e.key === "Escape") setEditingTag(null);
                    }}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => renameTagGlobally(tagName, renameValue)}
                  >
                    Save
                  </Button>
                </div>
              );
            }

            return (
              <div
                key={tagName}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs"
              >
                <span className="font-medium text-foreground">#{tagName}</span>
                <span className="rounded-full bg-secondary px-1.5 py-0.2 text-[10px] text-muted-foreground">
                  {total}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingTag(tagName);
                    setRenameValue(tagName);
                  }}
                  className="text-muted-foreground hover:text-primary transition-colors text-[11px]"
                  title="Rename tag"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => deleteTagGlobally(tagName)}
                  className="text-muted-foreground hover:text-destructive transition-colors text-[11px]"
                  title="Delete tag globally"
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">
          No custom tags created yet. Add custom tags on any anime detail page
          or inside your notes.
        </p>
      )}
    </section>
  );
}
