import { memo, useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { Globe, Star, Tv, UserRound } from "lucide-react";
import { RedditIcon, XLogoIcon } from "@/components/CommunityPopup";
import { getCommunitiesForMedia } from "@/lib/community-utils";
import { useCommunities, useCommunityPopup } from "@/lib/store";
import type { AnimeMedia, LibraryEntry } from "@/lib/types";
import { mediaTypeOf, totalUnits } from "@/lib/types";
import { cn } from "@/lib/utils";

export function countdown(airingAt: number) {
  const diff = airingAt * 1000 - Date.now();
  if (diff <= 0) return "airing now";
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export const AnimeCommunityCornerButton = memo(
  function AnimeCommunityCornerButton({
    media,
    className,
  }: {
    media: AnimeMedia;
    className?: string;
  }) {
    const { communities } = useCommunities();
    const { openPopup } = useCommunityPopup();
    const mediaCommunities = useMemo(
      () => getCommunitiesForMedia(communities, media.id, media.title),
      [communities, media.id, media.title],
    );

    if (mediaCommunities.length === 0) return null;

    const hasReddit = mediaCommunities.some((c) => c.platform === "reddit");
    const hasX = mediaCommunities.some((c) => c.platform === "x");
    const hasCustom = mediaCommunities.some((c) => c.platform === "custom");

    return (
      <button
        type="button"
        data-pill-press
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          openPopup({
            view: "opener",
            media: {
              id: media.id,
              title: media.title,
              type: mediaTypeOf(media),
              cover: media.cover ?? null,
            },
          });
        }}
        aria-label={`Open ${media.title} community`}
        title={`${media.title} community`}
        className={cn(
          "pill-pressable inline-flex items-center gap-1 rounded-full border border-border/80 bg-background/85 px-2 py-1 text-foreground shadow-sm backdrop-blur-md transition-all duration-150 hover:-translate-y-0.5 hover:border-primary/50 hover:bg-background active:scale-95",
          className,
        )}
      >
        {hasReddit ? <RedditIcon className="h-3 w-3 text-current" /> : null}
        {hasX ? <XLogoIcon className="h-2.5 w-2.5 text-current" /> : null}
        {hasCustom ? <Globe className="h-3 w-3 text-current" /> : null}
      </button>
    );
  },
);

// ⚡ Bolt: Memoized Cover component to prevent unnecessary re-renders in large grids/lists
export const Cover = memo(function Cover({
  media,
  className,
}: {
  media: AnimeMedia;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-lg bg-secondary",
        className,
      )}
    >
      {media.cover ? (
        <img
          src={media.cover}
          alt={`${media.title} cover art`}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-muted-foreground">
          <Tv className="h-5 w-5" />
        </div>
      )}
    </div>
  );
});

export const AnimeCard = memo(function AnimeCard({
  media,
  entry,
  footer,
}: {
  media: AnimeMedia;
  entry?: LibraryEntry | undefined;
  footer?: React.ReactNode;
}) {
  const total = totalUnits(media);
  const unit = mediaTypeOf(media) === "MANGA" ? "ch" : "eps";
  const pct =
    entry && total
      ? Math.min(100, Math.round((entry.progress / total) * 100))
      : 0;

  return (
    <div
      data-card-press
      className="group panel card-pressable koka-cv-card overflow-hidden transition-[transform,opacity,border-color,box-shadow] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-primary/40 hover:shadow-[var(--shadow-lift)] active:scale-[0.97] active:opacity-80"
    >
      <div className="relative">
        <Link
          to="/anime/$id"
          params={{ id: String(media.id) }}
          className="block overflow-hidden transition-opacity duration-150 active:opacity-80"
          aria-label={media.title}
        >
          <Cover
            media={media}
            className="aspect-[3/4] rounded-none transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
          />
        </Link>
        <AnimeCommunityCornerButton
          media={media}
          className="absolute top-2 right-2 z-10"
        />
      </div>
      <div className="space-y-1.5 p-2.5">
        <Link
          to="/anime/$id"
          params={{ id: String(media.id) }}
          className="line-clamp-2 text-[13px] leading-snug font-medium transition-colors hover:text-primary active:opacity-80"
        >
          {media.title}
        </Link>
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <span>{media.format ?? (unit === "ch" ? "MANGA" : "TV")}</span>
          {media.averageScore ? (
            <span
              className="inline-flex items-center gap-0.5"
              title="Public score (AniList / MAL)"
            >
              <Star className="h-3 w-3" /> {media.averageScore}
            </span>
          ) : null}
          {entry?.score ? (
            <span
              className="inline-flex items-center gap-0.5 rounded-full bg-primary/10 px-1.5 py-px font-medium text-primary"
              title="Your score"
            >
              <UserRound className="h-2.5 w-2.5" /> {entry.score}
            </span>
          ) : null}
          {media.nextEpisode ? (
            <span className="text-primary">
              EP{media.nextEpisode.episode} ·{" "}
              {countdown(media.nextEpisode.airingAt)}
            </span>
          ) : null}
        </div>
        {entry ? (
          <div className="space-y-1">
            <div className="h-1 overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              {entry.progress}/{total ?? "?"} {unit}
            </p>
          </div>
        ) : null}
        {entry?.tags?.length ? (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {entry.tags.map((t) => (
              <span
                key={t}
                className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary"
              >
                #{t.trim().toLowerCase()}
              </span>
            ))}
          </div>
        ) : null}
        {footer}
      </div>
    </div>
  );
});

export function GridSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="panel overflow-hidden">
          <div className="aspect-[3/4] animate-pulse bg-secondary" />
          <div className="space-y-2 p-2.5">
            <div className="h-3 w-4/5 animate-pulse rounded bg-secondary" />
            <div className="h-2.5 w-1/2 animate-pulse rounded bg-secondary" />
          </div>
        </div>
      ))}
    </div>
  );
}
