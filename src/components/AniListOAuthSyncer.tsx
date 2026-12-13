import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  checkAniListAuthStatus,
  connectAniListOAuth,
  disconnectAniListOAuth,
  prepareAniListSyncPlan,
  setAniListClientId,
  setAniListSyncDialogOpen,
  setSyncDirection,
  setSyncScope,
  setSyncTargetUsername,
  useAniListSync,
} from "@/lib/anilist-sync-manager";
import type { SyncDirection, SyncScope } from "@/lib/anilist-oauth-sync";
import { useSettings } from "@/lib/store";
import { cn } from "@/lib/utils";

const DIRECTIONS: {
  value: SyncDirection;
  label: string;
  icon: typeof ArrowRight;
}[] = [
  {
    value: "push",
    label: "Koka to AniList",
    icon: ArrowRight,
  },
  {
    value: "pull",
    label: "AniList to Koka",
    icon: ArrowLeft,
  },
  {
    value: "bidirectional",
    label: "Two-way",
    icon: ArrowLeftRight,
  },
];

const SCOPES: { value: SyncScope; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "ANIME", label: "Anime" },
  { value: "MANGA", label: "Manga" },
];

export function AniListOAuthSyncer() {
  const { settings } = useSettings();
  const sync = useAniListSync();
  const [copiedUri, setCopiedUri] = useState(false);

  useEffect(() => {
    if (!sync.authChecked) {
      void checkAniListAuthStatus();
    }
  }, [sync.authChecked]);

  useEffect(() => {
    if (sync.viewer?.name && !sync.targetUsername) {
      setSyncTargetUsername(sync.viewer.name);
    } else if (sync.direction === "pull" && !sync.targetUsername && settings.anilistUser) {
      setSyncTargetUsername(settings.anilistUser);
    }
  }, [settings.anilistUser, sync.direction, sync.targetUsername, sync.viewer?.name]);

  const isActiveRun =
    sync.phase === "running" ||
    sync.phase === "rate_limited" ||
    sync.phase === "paused" ||
    sync.phase === "planning";

  const requiresOAuth = sync.direction !== "pull";
  const canStartSync =
    !isActiveRun &&
    (requiresOAuth
      ? Boolean(sync.connected && sync.viewer)
      : Boolean(sync.targetUsername.trim() || sync.viewer?.name));

  const copyCallbackUri = async () => {
    if (!sync.redirectUri) return;
    try {
      await navigator.clipboard.writeText(sync.redirectUri);
      setCopiedUri(true);
      toast.success("Callback URL copied");
      setTimeout(() => setCopiedUri(false), 1800);
    } catch {
      toast.error("Could not copy URL");
    }
  };

  return (
    <section
      className="panel p-5 lg:col-span-2"
      aria-label="AniList OAuth Sync"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-semibold">
            AniList OAuth sync
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Sign in with AniList OAuth to push, pull, or two-way sync directly
            with your connected account with limit checks and background sync.
          </p>
        </div>

        {sync.connected && sync.viewer ? (
          <div className="flex items-center gap-2 rounded-full border border-border bg-secondary/40 py-1 pl-1.5 pr-2">
            {sync.viewer.avatar ? (
              <img
                src={sync.viewer.avatar}
                alt={sync.viewer.name}
                className="h-6 w-6 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/15 text-primary">
                <ShieldCheck className="h-3.5 w-3.5" />
              </span>
            )}
            <span className="text-xs font-medium">@{sync.viewer.name}</span>
            <span className="hidden rounded-full bg-background/70 px-2 py-0.5 text-[10px] text-muted-foreground sm:inline">
              {sync.viewer.scoreFormat.replace(/_/g, " ")}
            </span>
            <button
              type="button"
              onClick={() => void disconnectAniListOAuth()}
              aria-label="Disconnect AniList OAuth"
              title="Disconnect"
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <Button
            size="sm"
            variant={sync.serverConfigured ? "default" : "outline"}
            onClick={() => void connectAniListOAuth()}
            disabled={sync.connecting || (!sync.serverConfigured && !sync.clientId.trim())}
          >
            {sync.connecting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Link2 className="h-3.5 w-3.5" />
            )}
            Connect AniList
          </Button>
        )}
      </div>

      {!sync.connected && !sync.serverConfigured ? (
        <div className="mt-4 space-y-3 rounded-xl border border-border bg-secondary/30 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-foreground">
              AniList OAuth Client Setup
            </p>
            <a
              href="https://anilist.co/settings/developer"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
            >
              Developer settings
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="al-oauth-client-id" className="text-xs">
                AniList Client ID
              </Label>
              <Input
                id="al-oauth-client-id"
                value={sync.clientId}
                onChange={(e) => setAniListClientId(e.target.value)}
                placeholder="e.g. 12345"
                inputMode="numeric"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="al-oauth-redirect" className="text-xs">
                Redirect URL
              </Label>
              <div className="flex gap-1.5">
                <Input
                  id="al-oauth-redirect"
                  value={sync.redirectUri}
                  readOnly
                  className="font-mono text-[11px]"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void copyCallbackUri()}
                  aria-label="Copy callback URL"
                >
                  {copiedUri ? (
                    <Check className="h-3.5 w-3.5 text-primary" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {sync.authError ? (
        <div
          role="alert"
          className="mt-3 flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{sync.authError}</span>
        </div>
      ) : null}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label>Sync direction</Label>
          <div
            role="radiogroup"
            aria-label="Sync direction"
            className="grid grid-cols-1 gap-1 rounded-xl border border-border bg-secondary/40 p-1 sm:grid-cols-3 sm:rounded-full"
          >
            {DIRECTIONS.map((d) => {
              const Icon = d.icon;
              const active = sync.direction === d.value;
              return (
                <button
                  key={d.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSyncDirection(d.value)}
                  className={cn(
                    "flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all sm:rounded-full",
                    active
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="whitespace-nowrap">{d.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          {requiresOAuth ? (
            <>
              <Label>Target AniList account</Label>
              <div
                data-testid="oauth-target-account"
                className="flex h-9 items-center justify-between gap-2 rounded-lg border border-border bg-secondary/30 px-3 text-xs"
              >
                {sync.connected && sync.viewer ? (
                  <>
                    <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                      <UserCheck className="h-3.5 w-3.5 shrink-0 text-primary" />
                      <span className="truncate">@{sync.viewer.name}</span>
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      Signed-in account
                    </span>
                  </>
                ) : (
                  <span className="truncate text-muted-foreground">
                    Connect AniList OAuth above to push to your account
                  </span>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="oauth-sync-username">
                  AniList username to pull
                </Label>
                {sync.viewer &&
                sync.targetUsername.trim().toLowerCase() !==
                  sync.viewer.name.toLowerCase() ? (
                  <button
                    type="button"
                    onClick={() => setSyncTargetUsername(sync.viewer!.name)}
                    className="cursor-pointer text-[11px] font-medium text-primary hover:underline"
                  >
                    Use @{sync.viewer.name}
                  </button>
                ) : null}
              </div>
              <Input
                id="oauth-sync-username"
                value={sync.targetUsername}
                onChange={(e) => setSyncTargetUsername(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && canStartSync) {
                    void prepareAniListSyncPlan();
                  }
                }}
                placeholder={sync.viewer?.name || "e.g. kokaneko"}
                autoCapitalize="none"
                spellCheck={false}
              />
            </>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div
          role="radiogroup"
          aria-label="Media scope"
          className="inline-flex w-fit rounded-full border border-border bg-secondary/40 p-0.5"
        >
          {SCOPES.map((s) => (
            <button
              key={s.value}
              type="button"
              role="radio"
              aria-checked={sync.scope === s.value}
              onClick={() => setSyncScope(s.value)}
              className={cn(
                "cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-all",
                sync.scope === s.value
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sync.plan || isActiveRun ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="flex-1 sm:flex-none"
              onClick={() => setAniListSyncDialogOpen(true)}
            >
              Open sync details
            </Button>
          ) : null}
          <Button
            type="button"
            className="flex-1 sm:flex-none"
            onClick={() => void prepareAniListSyncPlan()}
            disabled={!canStartSync}
          >
            {sync.phase === "planning" ||
            sync.phase === "running" ||
            sync.phase === "rate_limited" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            {isActiveRun ? "Sync active" : "Check & preview sync"}
          </Button>
        </div>
      </div>

      {sync.statusMessage ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/30 px-3 py-2 text-xs">
          <span className="text-muted-foreground">{sync.statusMessage}</span>
          {sync.total > 0 ? (
            <span className="font-mono text-[11px] font-medium text-foreground tabular-nums">
              {sync.processed}/{sync.total}
            </span>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
