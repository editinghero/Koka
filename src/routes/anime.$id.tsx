import {
  clearAnimeChatHistory,
  getAnimeChatHistory,
} from "@/lib/chat-storage";
import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  ExternalLink,
  Minus,
  PenTool,
  Play,
  Plus,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  Tv,
} from "lucide-react";
import { toast } from "sonner";
import { Cover, countdown } from "@/components/AnimeCard";
import { ChatPanel } from "@/components/ChatPanel";
import { openCreatorPopup } from "@/lib/creator-popup-manager";
import { filterCreatorStaff } from "@/lib/news/match";
import { CommunityPlatformIcon } from "@/components/CommunityPopup";
import { NoteEditor } from "@/components/NoteEditor";
import { exportAnimeAsHtml } from "@/lib/export-anime-html";
import { fetchByIds } from "@/lib/anilist";
import { getCommunitiesForMedia } from "@/lib/community-utils";
import {
  useCommunities,
  useCommunityPopup,
  useLibrary,
  useMediaMode,
  useNotes,
} from "@/lib/store";
import {
  MODE_COPY,
  STATUS_ORDER,
  statusLabel,
  totalUnits,
  type CustomLink,
  type LibraryEntry,
  type WatchStatus,
} from "@/lib/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const STATUS_COLORS: Record<string, string> = {
  CURRENT: "#f0788a",
  PLANNING: "#94a3b8",
  COMPLETED: "#10b981",
  DROPPED: "#ef4444",
  PAUSED: "#e5a93b",
  REPEATING: "#06b6d4",
};

function formatRelationType(type: string): string {
  const map: Record<string, string> = {
    ADAPTATION: "Adaptation",
    PREQUEL: "Prequel",
    SEQUEL: "Sequel",
    PARENT: "Parent",
    SIDE_STORY: "Side Story",
    CHARACTER: "Character",
    SUMMARY: "Summary",
    ALTERNATIVE: "Alternative",
    SPIN_OFF: "Spin-Off",
    OTHER: "Other",
    SOURCE: "Source",
    COMPILATION: "Compilation",
    CONTAINS: "Contains",
  };
  return (
    map[type] ||
    type
      .replace(/_/g, " ")
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

export const Route = createFileRoute("/anime/$id")({
  head: () => ({
    meta: [
      { title: "Title details — Koka" },
      {
        name: "description",
        content:
          "Track progress, update scores, write notes and ask AI about this title.",
      },
      { property: "og:title", content: "Title details — Koka" },
      {
        property: "og:description",
        content:
          "Progress tracking, markdown notes and spoiler-free AI summaries per title.",
      },
    ],
  }),
  component: AnimeDetail,
});

function getBackDestination(): { label: string; to: string } {
  if (typeof window === "undefined") {
    return { label: "Back to library", to: "/library" };
  }
  try {
    const lastPath = sessionStorage.getItem("koka:last_browse_path") || "";
    const ref = document.referrer || "";

    if (lastPath.startsWith("/seasons") || ref.includes("/seasons")) {
      return { label: "Back to discover", to: "/seasons" };
    }
    if (lastPath === "/" || ref.endsWith("/")) {
      return { label: "Back to dashboard", to: "/" };
    }
    if (lastPath.startsWith("/notes") || ref.includes("/notes")) {
      return { label: "Back to notes", to: "/notes" };
    }
  } catch {
    /* ignore storage errors */
  }
  return { label: "Back to library", to: "/library" };
}

function AnimeDetail() {
  const { id } = Route.useParams();
  const animeId = Number(id);
  const { mode, setMode } = useMediaMode();
  const { library, upsert, patch, remove } = useLibrary();
  const { notes, removeNote } = useNotes();
  const { communities, markCommunityOpened, deleteCommunity } =
    useCommunities();
  const { openPopup } = useCommunityPopup();
  const note = notes.find((n) => n.animeId === animeId);
  const entry = library.find((e) => e.media.id === animeId);
  const [isEditing, setIsEditing] = useState(false);
  const [recsOpen, setRecsOpen] = useState(() => {
    if (typeof window === "undefined") return true;
    try {
      const saved = window.localStorage.getItem("koka:ui:recommendations-open");
      return saved === null ? true : saved === "1";
    } catch {
      return true;
    }
  });
  const [backNav, setBackNav] = useState({
    label: "Back to library",
    to: "/library",
  });

  useEffect(() => {
    setBackNav(getBackDestination());
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [animeId]);

  const { data, isLoading } = useQuery({
    queryKey: ["media", animeId],
    queryFn: async () => (await fetchByIds([animeId]))[0] ?? null,
    staleTime: 1000 * 60 * 30,
  });

  const media = data
    ? { ...(entry?.media ?? {}), ...data }
    : (entry?.media ?? null);

  const effectiveMode = media?.type ?? entry?.media?.type ?? mode;
  const copy = MODE_COPY[effectiveMode];

  useEffect(() => {
    const targetType = data?.type || entry?.media?.type;
    if (targetType && targetType !== mode) {
      setMode(targetType);
    }
  }, [data?.type, entry?.media?.type, mode, setMode]);

  const totalStatusAmount = (media?.statusDistribution || []).reduce(
    (sum, item) => sum + (item.amount || 0),
    0,
  );

  if (!media) {
    return (
      <p className="panel p-8 text-center text-sm text-muted-foreground">
        {isLoading ? "Loading title…" : `Couldn't find that ${copy.noun}.`}
      </p>
    );
  }

  function removeFromLibrary() {
    if (!media) return;
    const type = entry?.media.type === "MANGA" ? "MANGA" : "ANIME";
    remove(media.id, type);
    const hasData =
      !!note?.body.trim() || getAnimeChatHistory(media.id).length > 0;
    if (
      hasData &&
      confirm(
        `Removed from library. Also delete the note and AI chat for "${media.title}"?\n\nCancel keeps them, and they stay in full backups.`,
      )
    ) {
      removeNote(media.id, type);
      clearAnimeChatHistory(media.id);
    }
  }

  const progress = entry?.progress ?? 0;
  const total = totalUnits(media);

  function ensureEntry(): LibraryEntry {
    if (entry) return entry;
    const newEntry: LibraryEntry = {
      media: { ...media!, type: effectiveMode },
      status: "PLANNING",
      progress: 0,
      score: null,
      startedAt: null,
      completedAt: null,
      repeat: 0,
      isRewatching: false,
      customLinks: [],
      tags: [],
      updatedAt: Date.now(),
      addedAt: Date.now(),
    };
    upsert(newEntry);
    return newEntry;
  }

  function updateField<K extends keyof LibraryEntry>(
    key: K,
    val: LibraryEntry[K],
  ) {
    if (!media) return;
    if (!entry) {
      const fresh = ensureEntry();
      upsert({ ...fresh, [key]: val, updatedAt: Date.now() });
    } else {
      patch(media.id, { [key]: val });
    }
  }

  function setStatus(status: WatchStatus) {
    if (!media) return;
    if (entry) patch(media.id, { status });
    else
      upsert({
        media: { ...media, type: mode },
        status,
        progress: 0,
        score: null,
        startedAt: null,
        completedAt: null,
        repeat: 0,
        isRewatching: false,
        customLinks: [],
        tags: [],
        updatedAt: Date.now(),
        addedAt: Date.now(),
      });
  }

  function bump(delta: number) {
    if (!media) return;
    const next = Math.max(0, progress + delta);
    if (entry) patch(media.id, { progress: next });
    else
      upsert({
        media: { ...media, type: mode },
        status: "CURRENT",
        progress: next,
        score: null,
        startedAt: null,
        completedAt: null,
        repeat: 0,
        isRewatching: false,
        customLinks: [],
        tags: [],
        updatedAt: Date.now(),
        addedAt: Date.now(),
      });
  }

  function addLink() {
    const current = entry?.customLinks ?? [];
    const isFirst = current.length === 0;
    const next: CustomLink[] = [
      ...current,
      { label: "", url: "", isPrimary: isFirst },
    ];
    updateField("customLinks", next);
  }

  function updateLink(index: number, patchData: Partial<CustomLink>) {
    const current = [...(entry?.customLinks ?? [])];
    if (!current[index]) return;
    current[index] = { ...current[index], ...patchData };
    updateField("customLinks", current);
  }

  function togglePrimaryLink(index: number) {
    const current = [...(entry?.customLinks ?? [])];
    if (!current[index]) return;
    const targetNewPrimary = !current[index].isPrimary;
    const next = current.map((l, i) => ({
      ...l,
      isPrimary: i === index ? targetNewPrimary : false,
    }));
    updateField("customLinks", next);
  }

  function removeLink(index: number) {
    const current = [...(entry?.customLinks ?? [])];
    const wasPrimary = current[index]?.isPrimary;
    current.splice(index, 1);
    if (wasPrimary && current[0]) {
      current[0].isPrimary = true;
    }
    updateField("customLinks", current);
  }

  const rawLinks = (entry?.customLinks ?? []).filter((l) => l.url.trim());
  const validLinks = [...rawLinks].sort(
    (a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0),
  );
  const primaryLink = validLinks[0] ?? null;

  async function handleShareAnilist() {
    if (!media) return;
    const anilistUrl = `https://anilist.co/${mode === "MANGA" ? "manga" : "anime"}/${media.id}`;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: media.title,
          text: `Check out ${media.title} on AniList`,
          url: anilistUrl,
        });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(anilistUrl);
      toast.success("AniList link copied to clipboard!");
    } else {
      window.open(anilistUrl, "_blank", "noopener,noreferrer");
    }
  }

  return (
    <div className="animate-in duration-150 fade-in-0">
      <Link
        to={backNav.to}
        onClick={(e) => {
          if (typeof window !== "undefined" && window.history.length > 1) {
            e.preventDefault();
            window.history.back();
          }
        }}
        className="pill-pressable mb-4 inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-all duration-150 hover:text-foreground active:scale-95"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> {backNav.label}
      </Link>

      <div className="panel relative overflow-hidden">
        {/* Banner with top-right Save, Share, and Edit buttons */}
        <div className="relative h-32 w-full bg-surface-2 md:h-44">
          {media.banner ? (
            <img
              src={media.banner}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="h-full w-full bg-surface" />
          )}
          <div className="pointer-events-none absolute inset-0 bg-background/60" />

          {/* Top-right Save, Share, and Edit/Done toggle buttons */}
          <div className="absolute right-3 top-3 z-10 flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportAnimeAsHtml({ media, entry, note })}
              title="Save HTML card"
              className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-surface/90 px-3 py-1.5 text-xs font-semibold text-foreground shadow-md backdrop-blur-md transition-all duration-150 hover:bg-surface hover:text-primary active:scale-95"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Save</span>
            </button>
            <button
              type="button"
              onClick={handleShareAnilist}
              title="Share AniList link"
              className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-surface/90 px-3 py-1.5 text-xs font-semibold text-foreground shadow-md backdrop-blur-md transition-all duration-150 hover:bg-surface hover:text-primary active:scale-95"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Share</span>
            </button>
            <button
              type="button"
              onClick={() => setIsEditing((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold shadow-md backdrop-blur-md transition-all duration-150 active:scale-95 ${
                isEditing
                  ? "border border-primary/40 bg-primary text-primary-foreground hover:bg-primary/90"
                  : "border border-border/80 bg-surface/90 text-foreground hover:bg-surface"
              }`}
            >
              {isEditing ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Done</span>
                </>
              ) : (
                <>
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-5 p-5 sm:flex-row">
          <Cover media={media} className="h-44 w-32 shrink-0" />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-xl font-semibold md:text-2xl">
              {media.englishTitle || media.title}
            </h1>
            {media.titleNative ||
            (media.romajiTitle &&
              media.romajiTitle !== (media.englishTitle || media.title)) ? (
              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                {media.titleNative ? (
                  <span className="font-medium text-foreground/80">
                    {media.titleNative}
                  </span>
                ) : null}
                {media.titleNative &&
                media.romajiTitle &&
                media.romajiTitle !== (media.englishTitle || media.title) ? (
                  <span className="text-border">·</span>
                ) : null}
                {media.romajiTitle &&
                media.romajiTitle !== (media.englishTitle || media.title) ? (
                  <span className="italic">{media.romajiTitle}</span>
                ) : null}
              </p>
            ) : null}

            <div className="my-2.5 border-t border-border" />

            <p className="text-xs text-muted-foreground">
              {[
                media.format,
                media.seasonYear ? `${media.season} ${media.seasonYear}` : null,
                total ? `${total} ${copy.unit}` : null,
                media.volumes ? `${media.volumes} volumes` : null,
                media.studios?.[0],
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {media.genres?.slice(0, 6).map((g) => (
                <span
                  key={g}
                  className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground"
                >
                  {g}
                </span>
              ))}
            </div>

            {media.nextEpisode ? (
              <p className="mt-3 text-xs text-primary">
                Episode {media.nextEpisode.episode} in{" "}
                {countdown(media.nextEpisode.airingAt)}
              </p>
            ) : null}

            {/* PREVIEW MODE (Default) */}
            {!isEditing ? (
              <div className="mt-4 space-y-4">
                {/* Status pill & rewatching badge */}
                <div className="flex flex-wrap items-center gap-2">
                  {entry?.status ? (
                    <span className="inline-flex items-center rounded-full border border-primary/40 bg-primary/10 px-3 py-0.5 text-xs font-semibold text-primary">
                      {statusLabel(entry.status, mode)}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        ensureEntry();
                        setIsEditing(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-border px-3 py-0.5 text-xs text-muted-foreground transition-colors hover:border-primary hover:text-foreground active:scale-95"
                    >
                      + Add to library
                    </button>
                  )}
                  {entry?.isRewatching ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-500">
                      <RefreshCw className="h-3 w-3" />
                      {mode === "MANGA" ? "Rereading" : "Rewatching"}
                    </span>
                  ) : null}
                </div>

                {/* Progress & Play Button: Progress is the only editable control in preview mode */}
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="icon"
                      variant="outline"
                      className="h-7 w-7 active:scale-95"
                      onClick={() => bump(-1)}
                      aria-label="Decrease progress"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </Button>
                    <span className="text-sm font-semibold tabular-nums">
                      {progress}/{total ?? "?"}
                    </span>
                    <Button
                      size="icon"
                      variant="outline"
                      className="h-7 w-7 active:scale-95"
                      onClick={() => bump(1)}
                      aria-label="Increase progress"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  {/* Play Buttons: shows all added custom links as buttons (primary first, unhighlighted consistent design) */}
                  {validLinks.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {validLinks.map((link, idx) => {
                        const label =
                          link.label.trim() ||
                          (mode === "MANGA" ? `Read ${idx + 1}` : `Play ${idx + 1}`);
                        return (
                          <a
                            key={idx}
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition-all duration-150 hover:bg-surface-2 active:scale-95"
                            title={`Open ${link.url}`}
                          >
                            <Play className="h-3.5 w-3.5 text-muted-foreground" />
                            <span>{label}</span>
                          </a>
                        );
                      })}
                    </div>
                  ) : null}

                  {/* Read-only Score */}
                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                    <span>Score:</span>
                    <span className="font-semibold text-primary">
                      {entry?.score != null ? `${entry.score}/10` : "—"}
                    </span>
                  </div>

                  {media.siteUrl ? (
                    <a
                      href={media.siteUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      AniList <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}

                  {/* Quick Community Chips in Header */}
                  {getCommunitiesForMedia(communities, media.id, media.title).map(
                    (comm) => (
                      <a
                        key={comm.id}
                        href={comm.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => markCommunityOpened(comm.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1 font-mono text-xs font-medium text-foreground transition-colors hover:border-primary hover:text-primary"
                        title={comm.handle}
                      >
                        <CommunityPlatformIcon
                          platform={comm.platform}
                          className="h-3.5 w-3.5"
                        />
                        <span>{comm.handle}</span>
                        <ExternalLink className="h-2.5 w-2.5 text-muted-foreground" />
                      </a>
                    ),
                  )}
                </div>

                {/* Read-only details list */}
                <dl className="flex flex-wrap gap-x-6 gap-y-2 text-xs">
                  <div>
                    <dt className="text-muted-foreground">Public score</dt>
                    <dd className="font-medium">
                      {media.averageScore ? `${media.averageScore}%` : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Started</dt>
                    <dd className="font-medium">{entry?.startedAt || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Finished</dt>
                    <dd className="font-medium">{entry?.completedAt || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">
                      {mode === "MANGA" ? "Rereads" : "Rewatches"}
                    </dt>
                    <dd className="font-medium">{entry?.repeat ?? 0}</dd>
                  </div>
                </dl>

                {/* Read-only custom tags */}
                {entry?.tags && entry.tags.length > 0 ? (
                  <div className="border-t border-border pt-3">
                    <span className="text-xs font-medium text-muted-foreground">
                      Tags:
                    </span>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {entry.tags.map((t) => {
                        const tagLower = t.trim().toLowerCase();
                        return (
                          <Link
                            key={tagLower}
                            to="/library"
                            search={(prev: Record<string, unknown>) => ({
                              ...prev,
                              search: `#${tagLower}`,
                            })}
                            className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-xs text-primary transition-colors hover:bg-primary/20 active:scale-95"
                          >
                            #{tagLower}
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              /* EDIT MODE */
              <div className="mt-4 space-y-4 rounded-xl border border-border/80 bg-surface/50 p-4">
                {/* Status selector */}
                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Status
                  </label>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {STATUS_ORDER.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setStatus(s)}
                        className={`rounded-full border px-3 py-1 text-xs transition-all duration-200 active:scale-95 ${
                          entry?.status === s
                            ? "border-primary bg-primary font-semibold text-primary-foreground"
                            : "border-border text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {statusLabel(s, mode)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Progress, Score, and Remove */}
                <div className="flex flex-wrap items-center gap-4">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">
                      Progress
                    </label>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <Button
                        size="icon"
                        variant="outline"
                        className="h-8 w-8 active:scale-95"
                        onClick={() => bump(-1)}
                        aria-label="Decrease progress"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </Button>
                      <input
                        type="number"
                        min={0}
                        max={total ?? 9999}
                        value={progress}
                        onChange={(e) => {
                          const val = Math.max(
                            0,
                            parseInt(e.target.value, 10) || 0,
                          );
                          updateField("progress", val);
                        }}
                        className="h-8 w-16 rounded-md border border-border bg-surface px-2 text-center text-xs font-semibold tabular-nums focus:border-primary focus:outline-none"
                      />
                      <span className="text-xs text-muted-foreground">
                        / {total ?? "?"}
                      </span>
                      <Button
                        size="icon"
                        variant="outline"
                        className="h-8 w-8 active:scale-95"
                        onClick={() => bump(1)}
                        aria-label="Increase progress"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-muted-foreground">
                      Score
                    </label>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={10}
                        step={0.1}
                        value={entry?.score ?? ""}
                        placeholder="—"
                        onChange={(e) => {
                          const v = e.target.value;
                          updateField(
                            "score",
                            v === ""
                              ? null
                              : Math.min(10, Math.max(0, Number(v))),
                          );
                        }}
                        className="h-8 w-16 rounded-md border border-border bg-surface px-2 text-center text-xs font-semibold focus:border-primary focus:outline-none"
                      />
                      <span className="text-xs text-muted-foreground">/ 10</span>
                    </div>
                  </div>

                  {entry ? (
                    <div className="self-end pb-1">
                      <button
                        type="button"
                        onClick={() => {
                          removeFromLibrary();
                          setIsEditing(false);
                        }}
                        className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-destructive active:scale-95"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove from library
                      </button>
                    </div>
                  ) : null}
                </div>

                {/* Dates & Rewatching */}
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">
                      Start Date
                    </label>
                    <input
                      type="date"
                      value={entry?.startedAt?.slice(0, 10) ?? ""}
                      onChange={(e) =>
                        updateField("startedAt", e.target.value || null)
                      }
                      className="mt-1.5 block h-8 w-full rounded-md border border-border bg-surface px-2 text-xs focus:border-primary focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">
                      Finish Date
                    </label>
                    <input
                      type="date"
                      value={entry?.completedAt?.slice(0, 10) ?? ""}
                      onChange={(e) =>
                        updateField("completedAt", e.target.value || null)
                      }
                      className="mt-1.5 block h-8 w-full rounded-md border border-border bg-surface px-2 text-xs focus:border-primary focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">
                      {mode === "MANGA" ? "Rereads" : "Rewatches"}
                    </label>
                    <div className="mt-1.5 flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        value={entry?.repeat ?? 0}
                        onChange={(e) =>
                          updateField(
                            "repeat",
                            Math.max(0, parseInt(e.target.value, 10) || 0),
                          )
                        }
                        className="h-8 w-16 rounded-md border border-border bg-surface px-2 text-center text-xs focus:border-primary focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateField("isRewatching", !entry?.isRewatching)
                        }
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-all active:scale-95 ${
                          entry?.isRewatching
                            ? "border-amber-500/40 bg-amber-500/20 font-semibold text-amber-500"
                            : "border-border bg-surface text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <RefreshCw className="h-3 w-3" />
                        {entry?.isRewatching
                          ? mode === "MANGA"
                            ? "Rereading"
                            : "Rewatching"
                          : `Mark ${mode === "MANGA" ? "Rereading" : "Rewatching"}`}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Custom Links Section (Feature 3) */}
                <div className="border-t border-border/80 pt-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-semibold text-foreground">
                        Custom Links
                      </span>
                      <p className="text-[11px] text-muted-foreground">
                        Add streaming or platform links. The starred link is used
                        for the Play button on the Home screen schedule.
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={addLink}
                      className="h-7 text-xs active:scale-95"
                    >
                      <Plus className="mr-1 h-3 w-3" /> Add link
                    </Button>
                  </div>

                  <div className="mt-2 space-y-2">
                    {(entry?.customLinks ?? []).length === 0 ? (
                      <p className="py-2 text-xs italic text-muted-foreground">
                        No custom links added yet. Click &quot;Add link&quot; above.
                      </p>
                    ) : (
                      (entry?.customLinks ?? []).map((link, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-2 rounded-lg border border-border bg-surface p-2"
                        >
                          <input
                            type="text"
                            value={link.label}
                            placeholder="Label (e.g. S1, Dub)"
                            onChange={(e) =>
                              updateLink(idx, { label: e.target.value })
                            }
                            className="h-7 w-28 shrink-0 rounded border border-border bg-background px-2 text-xs focus:border-primary focus:outline-none"
                          />
                          <input
                            type="url"
                            value={link.url}
                            placeholder="https://..."
                            onChange={(e) =>
                              updateLink(idx, { url: e.target.value })
                            }
                            className="h-7 min-w-0 flex-1 rounded border border-border bg-background px-2 text-xs focus:border-primary focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => togglePrimaryLink(idx)}
                            className={`rounded p-1.5 transition-all active:scale-95 ${
                              link.isPrimary
                                ? "bg-amber-500/20 text-amber-500"
                                : "text-muted-foreground hover:text-amber-500"
                            }`}
                            title={
                              link.isPrimary
                                ? "Primary link (starred)"
                                : "Mark as primary link"
                            }
                          >
                            <Star
                              className={`h-4 w-4 ${
                                link.isPrimary
                                  ? "fill-amber-400 text-amber-400"
                                  : ""
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeLink(idx)}
                            className="rounded p-1.5 text-muted-foreground transition-colors hover:text-destructive active:scale-95"
                            title="Remove link"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Custom Tags Section */}
                <div className="border-t border-border/80 pt-3">
                  <span className="text-xs font-medium text-muted-foreground">
                    Custom Tags:
                  </span>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {(entry?.tags ?? []).map((t) => {
                      const tagLower = t.trim().toLowerCase();
                      return (
                        <span
                          key={tagLower}
                          className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-xs text-primary"
                        >
                          #{tagLower}
                          <button
                            type="button"
                            onClick={() => {
                              const nextTags = (entry?.tags ?? []).filter(
                                (tag) => tag.trim().toLowerCase() !== tagLower,
                              );
                              updateField("tags", nextTags);
                            }}
                            className="ml-0.5 text-primary/70 transition-colors hover:text-destructive active:scale-95"
                            title="Remove tag"
                          >
                            ×
                          </button>
                        </span>
                      );
                    })}
                    <TagAdder
                      allTags={Array.from(
                        new Set(
                          library
                            .flatMap((e) => e.tags ?? [])
                            .map((t) => t.trim().toLowerCase()),
                        ),
                      )}
                      onAdd={(newTag) => {
                        const clean = newTag
                          .trim()
                          .toLowerCase()
                          .replace(/^#/, "");
                        if (!clean) return;
                        const current = (entry?.tags ?? []).map((t) =>
                          t.trim().toLowerCase(),
                        );
                        if (!current.includes(clean)) {
                          updateField("tags", [...current, clean]);
                        }
                      }}
                    />
                  </div>
                </div>

                {/* Done Button */}
                <div className="pt-2">
                  <Button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="h-8 w-full text-xs font-semibold active:scale-95"
                  >
                    <Check className="mr-1.5 h-3.5 w-3.5" /> Done Editing
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Synopsis Section (Moved to top before AI Chat) */}
      {media.description ? (
        <section className="panel mt-6 p-5">
          <h2 className="font-display text-sm font-semibold">Synopsis</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground whitespace-pre-line">
            {media.description}
          </p>
        </section>
      ) : null}

      {/* Stats Distribution & Rankings (From anistash, styled with Koka design system) */}
      {((media.statusDistribution && media.statusDistribution.length > 0) ||
        (media.rankings && media.rankings.length > 0)) && (
        <div
          className={cn(
            "mt-6 grid gap-4",
            media.statusDistribution?.length && media.rankings?.length
              ? "lg:grid-cols-2"
              : "grid-cols-1",
          )}
        >
          {/* Status Distribution */}
          {media.statusDistribution && media.statusDistribution.length > 0 ? (
            <div className="panel space-y-3 p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <BarChart3 className="h-3.5 w-3.5 text-primary" />
                  <span>Status Distribution</span>
                </div>
                {totalStatusAmount > 0 && (
                  <span className="text-[11px] text-muted-foreground">
                    {totalStatusAmount.toLocaleString()} total members
                  </span>
                )}
              </div>

              {/* Progress Bar */}
              {totalStatusAmount > 0 && (
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-secondary">
                  {media.statusDistribution.map((item) => {
                    const pct = (item.amount / totalStatusAmount) * 100;
                    return (
                      <div
                        key={item.status}
                        style={{
                          width: `${pct}%`,
                          backgroundColor:
                            STATUS_COLORS[item.status] ||
                            "var(--muted-foreground)",
                        }}
                        title={`${item.status}: ${item.amount.toLocaleString()} (${pct.toFixed(1)}%)`}
                        className="transition-all duration-300"
                      />
                    );
                  })}
                </div>
              )}

              {/* Status Pills */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-xs">
                {media.statusDistribution.map((item) => (
                  <div
                    key={item.status}
                    className="flex items-center justify-between rounded-xl border border-border/60 bg-surface/60 px-3 py-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{
                          backgroundColor:
                            STATUS_COLORS[item.status] ||
                            "var(--muted-foreground)",
                        }}
                      />
                      <span className="truncate text-[11px] font-medium capitalize text-muted-foreground">
                        {item.status.toLowerCase()}
                      </span>
                    </div>
                    <span className="ml-1.5 shrink-0 tabular-nums text-[11px] font-semibold text-foreground">
                      {item.amount.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Rankings & Achievements */}
          {media.rankings && media.rankings.length > 0 ? (
            <div className="panel space-y-3 p-5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Trophy className="h-3.5 w-3.5 text-amber-500" />
                <span>Rankings & Achievements</span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {media.rankings.slice(0, 6).map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center gap-2.5 rounded-xl border border-border/60 bg-surface/60 px-3 py-2 text-xs"
                  >
                    <span className="shrink-0 tabular-nums font-bold text-primary">
                      #{r.rank}
                    </span>
                    <span className="truncate text-muted-foreground">
                      {r.context} {r.season ? `${r.season} ` : ""}
                      {r.year ? r.year : ""}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Media Relations & Links (Section with no name header) */}
      {media.relations && media.relations.length > 0 ? (
        <div className="panel mt-6 p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {media.relations.map((rel) => {
              const isManga = rel.type === "MANGA";
              return (
                <Link
                  key={`${rel.id}-${rel.relationType}`}
                  to="/anime/$id"
                  params={{ id: String(rel.id) }}
                  data-card-press
                  onClick={() => {
                    if (isManga) {
                      setMode("MANGA");
                    } else if (rel.type === "ANIME") {
                      setMode("ANIME");
                    }
                  }}
                  className="group card-pressable flex items-center gap-3 rounded-xl border border-border/60 bg-surface/60 p-2.5 transition-all duration-150 hover:border-primary/40 hover:bg-surface-elevated/80 active:scale-[0.97] active:opacity-85 cursor-pointer"
                >
                  <div className="relative h-20 w-14 shrink-0 overflow-hidden rounded-lg bg-secondary">
                    {rel.cover ? (
                      <img
                        src={rel.cover}
                        alt={rel.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <Tv className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                  <div className="flex flex-1 min-w-0 flex-col justify-between self-stretch py-0.5">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="rounded-md bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary border border-primary/25">
                          {formatRelationType(rel.relationType)}
                        </span>
                        {isManga && (
                          <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                            Manga
                          </span>
                        )}
                      </div>
                      <h4 className="line-clamp-2 text-xs sm:text-sm font-semibold text-foreground group-hover:text-primary transition-colors leading-snug">
                        {rel.title}
                      </h4>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      {rel.format && <span>{rel.format.replace(/_/g, " ")}</span>}
                      {rel.status && (
                        <>
                          <span>•</span>
                          <span className="capitalize">
                            {rel.status.toLowerCase().replace(/_/g, " ")}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Recommendations Section */}
      {media.recommendations && media.recommendations.length > 0 ? (
        <div className="panel mt-6 p-4 sm:p-5">
          <button
            type="button"
            onClick={() =>
              setRecsOpen((prev) => {
                const next = !prev;
                try {
                  window.localStorage.setItem("koka:ui:recommendations-open", next ? "1" : "0");
                } catch {}
                return next;
              })
            }
            className="flex w-full items-center justify-between gap-2 text-left text-sm font-semibold text-foreground"
          >
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <span>Recommendations</span>
              <span className="text-xs font-normal text-muted-foreground">
                ({media.recommendations.length})
              </span>
            </div>
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border text-muted-foreground">
              {recsOpen ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </span>
          </button>
          {recsOpen ? (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {media.recommendations.map((rec) => {
              const isManga = rec.type === "MANGA";
              return (
                <Link
                  key={rec.id}
                  to="/anime/$id"
                  params={{ id: String(rec.id) }}
                  data-card-press
                  onClick={() => {
                    if (isManga) {
                      setMode("MANGA");
                    } else if (rec.type === "ANIME") {
                      setMode("ANIME");
                    }
                  }}
                  className="group card-pressable flex flex-col overflow-hidden rounded-xl border border-border/60 bg-surface/60 transition-all duration-150 hover:border-primary/40 hover:bg-surface-elevated/80 hover:-translate-y-0.5 active:scale-[0.97] active:opacity-85 cursor-pointer"
                >
                  <div className="relative aspect-[3/4] w-full overflow-hidden bg-secondary">
                    {rec.cover ? (
                      <img
                        src={rec.cover}
                        alt={rec.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <Tv className="h-6 w-6" />
                      </div>
                    )}
                    {rec.averageScore ? (
                      <div className="absolute top-2 right-2 flex items-center gap-1 rounded-md bg-background/85 px-1.5 py-0.5 text-[11px] font-bold text-foreground backdrop-blur-md shadow-xs">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        <span>{rec.averageScore}%</span>
                      </div>
                    ) : null}
                    {rec.format ? (
                      <div className="absolute bottom-2 left-2 rounded bg-background/85 px-1.5 py-0.5 text-[10px] font-semibold text-foreground/90 backdrop-blur-md">
                        {rec.format.replace(/_/g, " ")}
                      </div>
                    ) : null}
                  </div>
                  <div className="p-2.5">
                    <h4 className="line-clamp-2 text-xs font-semibold text-foreground group-hover:text-primary transition-colors leading-snug">
                      {rec.title}
                    </h4>
                  </div>
                </Link>
              );
            })}
          </div>
          ) : null}
        </div>
      ) : null}

      {(() => {
        const creators = filterCreatorStaff(media.staff);
        if (!creators.length) return null;
        return (
          <div className="panel mt-6 space-y-4 p-4 sm:p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <PenTool className="h-4 w-4 text-primary" />
              <span>Staff</span>
              <span className="text-xs font-normal text-muted-foreground">
                ({creators.length})
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {creators.map((person) => (
                <div
                  key={`${person.id}:${person.role}`}
                  className="flex min-w-0 items-center justify-between gap-2.5 rounded-xl border border-border/60 bg-surface/60 p-2.5 transition-colors hover:border-primary/40"
                >
                  <a
                    href={person.id > 0 ? `https://anilist.co/staff/${person.id}` : undefined}
                    target="_blank"
                    rel="noreferrer"
                    className="flex min-w-0 flex-1 items-center gap-3"
                  >
                    {person.image ? (
                      <img
                        src={person.image}
                        alt={person.name}
                        loading="lazy"
                        className="h-12 w-10 shrink-0 rounded-md bg-secondary object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-10 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground">
                        <PenTool className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {person.name}
                      </p>
                      {person.native ? (
                        <p className="truncate text-[11px] text-muted-foreground">
                          {person.native}
                        </p>
                      ) : null}
                      <p className="truncate text-[11px] text-primary">
                        {person.role}
                      </p>
                    </div>
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      openCreatorPopup({
                        mediaId: media.id,
                        mediaTitle: media.title,
                        mediaYear: media.seasonYear ?? null,
                        creator: person,
                      })
                    }
                    aria-label={`Check content for ${person.name}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-[11px] font-medium text-foreground transition-colors hover:border-primary hover:text-primary"
                  >
                    <Search className="h-3 w-3" />
                    <span>Check</span>
                  </button>
                </div>
              ))}
            </div>

          </div>
        );
      })()}

      {/* Community Panel on Anime Detail Page */}
      {(() => {
        const mediaCommunities = getCommunitiesForMedia(
          communities,
          media.id,
          media.title,
        );
        return (
          <div className="panel mt-6 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-foreground">
                Community
              </h2>

              <button
                type="button"
                onClick={() =>
                  openPopup({
                    view: mediaCommunities.length > 0 ? "opener" : "add-ai",
                    media: {
                      id: media.id,
                      title: media.title,
                      type: mode,
                      cover: media.cover ?? null,
                    },
                  })
                }
                aria-label="Open Community"
                title="Add or manage communities"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-foreground transition-colors hover:border-primary hover:text-primary active:scale-95"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            {mediaCommunities.length > 0 ? (
              <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {mediaCommunities.map((comm) => (
                  <div
                    key={comm.id}
                    data-card-press
                    className="group card-pressable flex items-center justify-between gap-3 rounded-xl border border-border bg-surface/60 px-3.5 py-3 transition-all duration-150 hover:-translate-y-0.5 hover:border-primary/50 active:scale-[0.97] active:opacity-85"
                  >
                    <a
                      href={comm.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => markCommunityOpened(comm.id)}
                      className="flex min-w-0 flex-1 items-center gap-3 transition-transform duration-150 active:scale-[0.98]"
                    >
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-foreground transition-transform duration-150 group-hover:scale-105">
                        <CommunityPlatformIcon
                          platform={comm.platform}
                          className="h-4 w-4"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-mono text-xs font-semibold text-foreground transition-colors group-hover:text-primary">
                            {comm.handle}
                          </span>
                          <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground opacity-60 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                        </div>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {comm.platform === "reddit"
                            ? "Reddit"
                            : comm.platform === "x"
                              ? "X.com"
                              : "Link"}
                        </p>
                      </div>
                    </a>

                    <button
                      type="button"
                      onClick={() => deleteCommunity(comm.id)}
                      aria-label={`Remove ${comm.handle}`}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-3 flex items-center justify-between rounded-xl border border-dashed border-border bg-background/40 px-3.5 py-2.5 text-xs text-muted-foreground">
                <span>No community added yet</span>
                <button
                  type="button"
                  onClick={() =>
                    openPopup({
                      view: "add-ai",
                      media: {
                        id: media.id,
                        title: media.title,
                        type: mode,
                        cover: media.cover ?? null,
                      },
                    })
                  }
                  className="inline-flex items-center gap-1 font-medium text-primary transition-all duration-150 hover:underline active:scale-95"
                >
                  <Search className="h-3 w-3" />
                  <span>Find community</span>
                </button>
              </div>
            )}
          </div>
        );
      })()}

      <div className="mt-6">
        <ChatPanel
          animeId={media.id}
          routePath={`/anime/${media.id}`}
          jobLabel={media.title}
          title={`Ask about ${media.title}`}
          description="Click prompts below to add them to the message box, combine them, and click Send."
          compact
          allowNoteFetching
          notesContext={note?.body}
          context={`Title: "${media.title}" (${media.format || "TV"}${
            media.seasonYear ? `, ${media.season} ${media.seasonYear}` : ""
          }, ${media.airingStatus || media.status || "Unknown"}).
AniList Public Score: ${media.averageScore ? `${media.averageScore}%` : "Unrated"}. Studio: ${media.studios?.[0] || "Unknown"}.
Genres: ${media.genres?.join(", ") || "Unknown"}.
${
  media.description
    ? `Synopsis: ${media.description
        .replace(/<[^>]*>/g, "")
        .replace(/\s+/g, " ")
        .slice(0, 260)
        .trim()}...`
    : ""
}
User Status: ${entry?.status || "Not in library"}.
User Progress: ${progress}/${total ?? "?"} ${copy.unit}.
User Rating: ${entry?.score ? `${entry.score}/10` : "Unrated"}.
User Repeat/Rewatch: ${entry?.repeat ?? 0}.
User Started: ${entry?.startedAt || "Not set"}. User Completed: ${
            entry?.completedAt || "Not set"
          }.
User Tags: ${entry?.tags?.length ? entry.tags.join(", ") : "None"}.`}
          suggestions={[
            "Is it worth finishing?",
            mode === "MANGA"
              ? "How does the anime adaptation compare?"
              : "How faithful is it to the source?",
            `What should I ${copy.verb} after this?`,
            {
              label: "Similar titles",
              prompt: `What to ${copy.verb} if you liked "${media.title}" (from across all ${copy.nounPlural} & web)?`,
            },
            {
              label: mode === "MANGA" ? "Reading guide" : "Watch guide",
              prompt:
                mode === "MANGA"
                  ? `Reading guide for "${media.title}": reading order, arcs, volumes, and where the anime catches up.`
                  : `Watch guide for "${media.title}": order, adaptations, filler, and where the season ends.`,
            },
            {
              label: "Latest news",
              prompt: `Latest news and recent announcements about "${media.title}".`,
            },
            {
              label: "Spoiler-free plot summary",
              prompt: `Spoiler-free plot summary of "${media.title}" (premise, tone, and setting only).`,
            },
            {
              label: "Story recap",
              prompt: `Spoiler-free story recap of "${media.title}" up to ${copy.unit} ${progress}/${total ?? "?"}.`,
            },
          ]}
        />
      </div>

      <div className="mt-6">
        <h2 className="mb-3 font-display text-lg font-semibold">Your notes</h2>
        <NoteEditor animeId={media.id} title={media.title} mediaType={mode} />
      </div>
    </div>
  );
}

function TagAdder({
  onAdd,
  allTags = [],
}: {
  onAdd: (tag: string) => void;
  allTags?: string[];
}) {
  const [adding, setAdding] = useState(false);
  const [tag, setTag] = useState("");

  function submit() {
    const trimmed = tag.trim().toLowerCase().replace(/^#/, "");
    if (trimmed) {
      onAdd(trimmed);
      setTag("");
    }
    setAdding(false);
  }

  if (!adding) {
    return (
      <button
        type="button"
        onClick={() => setAdding(true)}
        className="rounded-full border border-dashed border-border px-2.5 py-0.5 text-xs text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
      >
        + Add tag
      </button>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex items-center gap-1"
    >
      <input
        autoFocus
        list="tag-suggestions"
        value={tag}
        onChange={(e) => setTag(e.target.value.toLowerCase())}
        placeholder="e.g. ecchi, fav"
        className="h-6 w-28 rounded-full border border-border bg-surface px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
        onBlur={submit}
      />
      {allTags.length > 0 ? (
        <datalist id="tag-suggestions">
          {allTags.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
      ) : null}
    </form>
  );
}
