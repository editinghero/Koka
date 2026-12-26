import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Bot,
  FileCode2,
  Lock,
  MessagesSquare,
  Palette,
  Radio,
  Tags,
} from "lucide-react";
import { useReveal } from "@/lib/use-reveal";

export function LandingFeaturesBento() {
  const { ref, visible } = useReveal<HTMLElement>();

  return (
    <section
      id="features"
      ref={ref}
      className={`scroll-mt-20 mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24 koka-reveal ${
        visible ? "koka-reveal-in" : ""
      }`}
    >
      <div className="max-w-2xl">
        <p className="text-xs font-medium text-muted-foreground">What Koka includes</p>
        <h2
          className="font-display mt-2 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
          style={{ textWrap: "balance" }}
        >
          Every tool for anime, manga, notes, sync, and community
        </h2>
        <p className="mt-3 text-base leading-relaxed text-muted-foreground">
          Built for serious list organizers who want clean customization, real ownership over their backups, and optional multi-provider AI.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <article className="glass-card koka-surface-radius koka-card-hover flex flex-col justify-between border border-border p-6 sm:p-8 lg:col-span-2">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              01. Multi-provider AI &amp; custom endpoints
            </p>
            <h3 className="mt-2 font-display text-xl font-semibold text-foreground sm:text-2xl">
              Gemini, Groq, or your own OpenAI-compatible AI provider
            </h3>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Chat globally or per anime title with saved conversation history, optional web search grounding (Gemini Search, Groq browser search, or Firecrawl), and a Pick For Me recommender. AI stays completely optional.
            </p>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Bot className="h-4 w-4 text-primary" />
              Gemini · Groq · Custom endpoint
            </span>
          </div>
        </article>

        <article className="glass-card koka-surface-radius koka-card-hover flex flex-col justify-between border border-border p-6 sm:p-8">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              02. Built-in AniList exporter &amp; syncer
            </p>
            <h3 className="mt-2 font-display text-xl font-semibold text-foreground">
              Two-way OAuth sync and MAL XML/CSV/JSON export
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Export any public AniList profile with decimal scores as MyAnimeList XML, CSV, or JSON. Run push, pull, or bidirectional OAuth sync with a visual diff review dialog before any update runs.
            </p>
          </div>
          <div className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
            <ArrowLeftRight className="h-4 w-4 text-primary" />
            <span>Sync Review diff · Portable backups</span>
          </div>
        </article>

        <article className="glass-card koka-surface-radius koka-card-hover flex flex-col justify-between border border-border p-6 sm:p-8">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              03. Themed HTML detail export
            </p>
            <h3 className="mt-2 font-display text-xl font-semibold text-foreground">
              Save any anime detail as a standalone HTML file
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Archive your favorite shows as beautifully themed, self-contained HTML cards featuring synopsis, progress, scores, and formatted markdown notes with clickable spoilers, tables, and inline code.
            </p>
          </div>
          <div className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
            <FileCode2 className="h-4 w-4 text-primary" />
            <span>Matches your theme · Opens offline</span>
          </div>
        </article>

        <article className="glass-card koka-surface-radius koka-card-hover flex flex-col justify-between border border-border p-6 sm:p-8 lg:col-span-2">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              04. Markdown notes, spoilers &amp; stats card
            </p>
            <h3 className="mt-2 font-display text-xl font-semibold text-foreground sm:text-2xl">
              Rich personal notes alongside shareable insights
            </h3>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Write notes with bold formatting, checklists, inline spoilers, and collapsible spoiler sections. View active watch and read hours excluding planned titles, genre and studio breakdowns, and generate shareable stats cards.
            </p>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="h-4 w-4 text-primary" />
              Spoiler syntax &amp; checklists
            </span>
            <span className="inline-flex items-center gap-1.5">
              <BarChart3 className="h-4 w-4 text-primary" />
              Shareable stats card
            </span>
          </div>
        </article>

        <article className="glass-card koka-surface-radius koka-card-hover flex flex-col justify-between border border-border p-6 sm:p-8">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              05. Community links hub
            </p>
            <h3 className="mt-2 font-display text-xl font-semibold text-foreground">
              Reddit, X &amp; custom links
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Link subreddits, X accounts, and custom community pages directly to individual titles or general categories. Pin favorites and open discussions straight from any anime card.
            </p>
          </div>
          <div className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
            <MessagesSquare className="h-4 w-4 text-primary" />
            <span>Pinned feeds · Quick card access</span>
          </div>
        </article>

        <article className="glass-card koka-surface-radius koka-card-hover flex flex-col justify-between border border-border p-6 sm:p-8">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              06. Themes &amp; custom builder
            </p>
            <h3 className="mt-2 font-display text-xl font-semibold text-foreground">
              28 built-in palettes + custom builder
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Pick from dark and light themes including Eclipse Graphite and Pearl, or build and export your own four-color theme with adjustable corner radius.
            </p>
          </div>
          <div className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
            <Palette className="h-4 w-4 text-primary" />
            <span>Dark &amp; light · JSON import/export</span>
          </div>
        </article>

        <article className="glass-card koka-surface-radius koka-card-hover flex flex-col justify-between border border-border p-6 sm:p-8">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              07. News radar &amp; creator updates
            </p>
            <h3 className="mt-2 font-display text-xl font-semibold text-foreground">
              Watchlist news &amp; author tracking
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Combine live RSS feeds with grounded news digests, release schedule tables, and creator update lookups for original manga authors and directors from your library.
            </p>
          </div>
          <div className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
            <Radio className="h-4 w-4 text-primary" />
            <span>RSS · Digests · Creator updates</span>
          </div>
        </article>

        <article className="glass-card koka-surface-radius koka-card-hover flex flex-col justify-between border border-border p-6 sm:flex-row sm:items-center sm:gap-8 sm:p-8 lg:col-span-3">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-muted-foreground">
              08. Custom tags, PIN lock &amp; encrypted storage
            </p>
            <h3 className="mt-2 font-display text-xl font-semibold text-foreground">
              Organize your way and keep everything private
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Add custom tags like #fav, #must-watch, or #comfort to search instantaneously across titles, genres, and studios. Protect your device with a built-in PIN lock, AES-256-GCM encrypted API keys, and zero habit tracking.
            </p>
          </div>
          <div className="mt-5 flex shrink-0 items-center gap-5 text-xs font-medium text-foreground sm:mt-0 sm:text-sm">
            <span className="inline-flex items-center gap-2">
              <Tags className="h-4 w-4 text-primary" />
              Instant #tags
            </span>
            <span className="inline-flex items-center gap-2">
              <Lock className="h-4 w-4 text-primary" />
              AES-256-GCM &amp; PIN
            </span>
          </div>
        </article>
      </div>
    </section>
  );
}
