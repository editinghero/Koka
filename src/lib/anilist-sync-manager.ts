import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { fuzzyToIso, normalizeMedia } from "./anilist";
import {
  buildAniListSyncPlan,
  buildSaveMediaListVariables,
  computeRetryWaitSeconds,
  flipPlanItemDirection,
  type AniListRateLimitInfo,
  type AniListRemoteEntry,
  type AniListSyncPlan,
  type AniListSyncPlanItem,
  type AniListViewer,
  type ItemSyncDirection,
  type SyncDirection,
  type SyncExecutionItemResult,
  type SyncScope,
} from "./anilist-oauth-sync";
import { appendImportLog } from "./import-manager";
import {
  getSettings,
  getStoreLibrary,
  getStoreNotes,
  mergeLibraryMany,
  mergeNotesMany,
  recordImport,
  removeLibraryMany,
} from "./store";
import type { MediaType, WatchStatus } from "./types";

const CLIENT_ID_STORAGE_KEY = "koka:al_oauth_client_id";
const IMPLICIT_TOKEN_STORAGE_KEY = "koka:al_oauth_token";
const ANILIST_ENDPOINT = "https://graphql.anilist.co";

export type AniListSyncPhase =
  | "idle"
  | "planning"
  | "review"
  | "running"
  | "rate_limited"
  | "paused"
  | "completed"
  | "error";

export type AniListAuthMode = "server" | "implicit" | null;

type AniListSyncState = {
  authChecked: boolean;
  connecting: boolean;
  connected: boolean;
  authMode: AniListAuthMode;
  serverConfigured: boolean;
  serverClientId: string;
  redirectUri: string;
  clientId: string;
  viewer: AniListViewer | null;
  authError: string | null;
  targetUsername: string;
  direction: SyncDirection;
  scope: SyncScope;
  includeNotes: boolean;
  autoClampLimits: boolean;
  phase: AniListSyncPhase;
  statusMessage: string;
  plan: AniListSyncPlan | null;
  selectedKeys: string[];
  noteApplyKeys: string[];
  dialogOpen: boolean;
  processed: number;
  total: number;
  succeeded: number;
  failed: number;
  skipped: number;
  currentTitle: string;
  currentDirection: ItemSyncDirection | null;
  rateLimit: AniListRateLimitInfo | null;
  retryCountdownSec: number;
  results: SyncExecutionItemResult[];
};

function readStorage(key: string, session = false): string {
  if (typeof window === "undefined") return "";
  try {
    const store = session ? window.sessionStorage : window.localStorage;
    return store.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeStorage(key: string, value: string, session = false) {
  if (typeof window === "undefined") return;
  try {
    const store = session ? window.sessionStorage : window.localStorage;
    if (value) store.setItem(key, value);
    else store.removeItem(key);
  } catch {
    return;
  }
}

let implicitToken =
  readStorage(IMPLICIT_TOKEN_STORAGE_KEY, false) ||
  readStorage(IMPLICIT_TOKEN_STORAGE_KEY, true);

let syncState: AniListSyncState = {
  authChecked: false,
  connecting: false,
  connected: false,
  authMode: null,
  serverConfigured: false,
  serverClientId: "",
  redirectUri:
    typeof window !== "undefined"
      ? `${window.location.origin}/auth/anilist/callback`
      : "",
  clientId: readStorage(CLIENT_ID_STORAGE_KEY, false),
  viewer: null,
  authError: null,
  targetUsername: "",
  direction: "push",
  scope: "ALL",
  includeNotes: true,
  autoClampLimits: true,
  phase: "idle",
  statusMessage: "",
  plan: null,
  selectedKeys: [],
  noteApplyKeys: [],
  dialogOpen: false,
  processed: 0,
  total: 0,
  succeeded: 0,
  failed: 0,
  skipped: 0,
  currentTitle: "",
  currentDirection: null,
  rateLimit: null,
  retryCountdownSec: 0,
  results: [],
};

let pauseFlag = false;
let cancelFlag = false;
let popupRef: Window | null = null;
let popupPollTimer: number | null = null;
let messageBound = false;

const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const emit = () => listeners.forEach((l) => l());

function setSyncState(patch: Partial<AniListSyncState>) {
  syncState = { ...syncState, ...patch };
  emit();
}

function stopPopupPoll() {
  if (popupPollTimer !== null && typeof window !== "undefined") {
    window.clearInterval(popupPollTimer);
    popupPollTimer = null;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type GraphQLErrorItem = {
  message: string;
  status?: number;
  validation?: Record<string, string[]>;
};

type GraphQLResponse<T> = {
  status: number;
  data: T | null;
  errors: GraphQLErrorItem[] | null;
  rateLimit: AniListRateLimitInfo;
};

function formatGraphQLErrors(errors: GraphQLErrorItem[]): string {
  return errors
    .map((e) => {
      if (e.validation && typeof e.validation === "object") {
        const details = Object.entries(e.validation)
          .flatMap(([field, msgs]) =>
            Array.isArray(msgs) ? msgs.map((m) => `${field}: ${m}`) : [],
          )
          .filter(Boolean);
        if (details.length > 0) return details.join("; ");
      }
      return e.message;
    })
    .filter(Boolean)
    .join("; ");
}

async function runAuthedGraphQL<T>(
  query: string,
  variables: Record<string, unknown>,
): Promise<GraphQLResponse<T>> {
  if (syncState.authMode === "server") {
    const res = await fetch("/api/anilist/graphql", {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query, variables }),
    });
    const payload = (await res.json().catch(() => ({}))) as {
      status?: number;
      data?: T | null;
      errors?: GraphQLErrorItem[] | null;
      error?: string;
      rateLimit?: AniListRateLimitInfo;
    };
    return {
      status: payload.status ?? res.status,
      data: payload.data ?? null,
      errors:
        payload.errors ??
        (payload.error ? [{ message: payload.error, status: res.status }] : null),
      rateLimit: payload.rateLimit ?? {
        limit: null,
        remaining: null,
        resetAt: null,
        retryAfter: null,
      },
    };
  }

  if (!implicitToken) {
    throw new Error("Connect AniList OAuth first");
  }

  const res = await fetch(ANILIST_ENDPOINT, {
    method: "POST",
    cache: "no-store",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      authorization: `Bearer ${implicitToken}`,
    },
    body: JSON.stringify({ query, variables }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    data?: T | null;
    errors?: GraphQLErrorItem[] | null;
  };

  return {
    status: res.status,
    data: payload.data ?? null,
    errors: payload.errors ?? null,
    rateLimit: {
      limit: Number(res.headers.get("x-ratelimit-limit")) || null,
      remaining:
        res.headers.get("x-ratelimit-remaining") !== null
          ? Number(res.headers.get("x-ratelimit-remaining"))
          : null,
      resetAt: Number(res.headers.get("x-ratelimit-reset")) || null,
      retryAfter: Number(res.headers.get("retry-after")) || null,
    },
  };
}

async function fetchViewerByImplicitToken(
  token: string,
): Promise<AniListViewer | null> {
  const res = await fetch(ANILIST_ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      query: `query {
        Viewer {
          id
          name
          avatar { medium large }
          options { displayAdultContent }
          mediaListOptions { scoreFormat }
        }
      }`,
    }),
  });
  if (!res.ok) return null;
  const json = (await res.json().catch(() => ({}))) as {
    data?: {
      Viewer?: {
        id: number;
        name: string;
        avatar?: { medium?: string | null; large?: string | null } | null;
        options?: { displayAdultContent?: boolean | null } | null;
        mediaListOptions?: { scoreFormat?: string | null } | null;
      };
    };
  };
  const v = json.data?.Viewer;
  if (!v) return null;
  return {
    id: v.id,
    name: v.name,
    avatar: v.avatar?.large ?? v.avatar?.medium ?? null,
    displayAdultContent: Boolean(v.options?.displayAdultContent),
    scoreFormat: v.mediaListOptions?.scoreFormat ?? "POINT_10_DECIMAL",
  };
}

async function completeImplicitTokenAuth(token: string, showToast = true) {
  implicitToken = token;
  writeStorage(IMPLICIT_TOKEN_STORAGE_KEY, token, false);
  writeStorage(IMPLICIT_TOKEN_STORAGE_KEY, "", true);
  const viewer = await fetchViewerByImplicitToken(token).catch(() => null);
  if (viewer) {
    setSyncState({
      authChecked: true,
      connecting: false,
      connected: true,
      authMode: "implicit",
      viewer,
      authError: null,
      targetUsername: viewer.name,
    });
    if (showToast) toast.success(`Connected as @${viewer.name}`);
    return true;
  }
  implicitToken = "";
  writeStorage(IMPLICIT_TOKEN_STORAGE_KEY, "", false);
  writeStorage(IMPLICIT_TOKEN_STORAGE_KEY, "", true);
  setSyncState({
    authChecked: true,
    connecting: false,
    connected: false,
    authMode: null,
    viewer: null,
    authError: "Could not verify AniList token",
  });
  if (showToast) toast.error("Could not verify AniList token");
  return false;
}

function bindOAuthWindowListener() {
  if (messageBound || typeof window === "undefined") return;
  messageBound = true;
  window.addEventListener("message", async (event: MessageEvent) => {
    if (event.origin !== window.location.origin) return;
    const data = event.data as
      | { type?: string; accessToken?: string; error?: string }
      | undefined;
    if (!data?.type) return;

    if (data.type === "ANILIST_OAUTH_SUCCESS") {
      stopPopupPoll();
      popupRef = null;
      setSyncState({ connecting: false, authError: null });
      await checkAniListAuthStatus();
      toast.success("AniList OAuth connected");
    } else if (data.type === "ANILIST_OAUTH_TOKEN" && data.accessToken) {
      stopPopupPoll();
      popupRef = null;
      await completeImplicitTokenAuth(data.accessToken, true);
    } else if (data.type === "ANILIST_OAUTH_ERROR") {
      stopPopupPoll();
      popupRef = null;
      const errMsg = data.error || "AniList authorization failed";
      setSyncState({ connecting: false, authError: errMsg });
      toast.error(errMsg);
    }
  });

  window.addEventListener("storage", (event: StorageEvent) => {
    if (event.key !== IMPLICIT_TOKEN_STORAGE_KEY || !event.newValue) return;
    if (event.newValue === implicitToken && syncState.connected) return;
    stopPopupPoll();
    popupRef = null;
    void completeImplicitTokenAuth(event.newValue, true);
  });
}

export async function checkAniListAuthStatus() {
  if (typeof window === "undefined") return;
  bindOAuthWindowListener();
  const fallbackRedirect = `${window.location.origin}/auth/anilist/callback`;
  const defaultUser = syncState.targetUsername || getSettings().anilistUser || "";
  const pendingError = readStorage("koka:al_oauth_error", true);
  if (pendingError) {
    writeStorage("koka:al_oauth_error", "", true);
  }

  try {
    const res = await fetch("/api/anilist/status", { credentials: "include" });
    if (res.ok) {
      const json = (await res.json()) as {
        connected: boolean;
        serverConfigured: boolean;
        clientId?: string | null;
        redirectUri: string;
        viewer: AniListViewer | null;
      };
      const serverClientId = (json.clientId ?? "").trim();
      const serverConfigured = Boolean(json.serverConfigured || serverClientId);
      if (json.connected && json.viewer) {
        setSyncState({
          authChecked: true,
          connected: true,
          authMode: "server",
          serverConfigured,
          serverClientId,
          redirectUri: json.redirectUri || fallbackRedirect,
          viewer: json.viewer,
          authError: null,
          targetUsername: json.viewer.name,
        });
        return;
      }
      setSyncState({
        serverConfigured,
        serverClientId,
        redirectUri: json.redirectUri || fallbackRedirect,
      });
    }
  } catch {
    setSyncState({ redirectUri: fallbackRedirect });
  }

  const storedToken =
    readStorage(IMPLICIT_TOKEN_STORAGE_KEY, false) ||
    readStorage(IMPLICIT_TOKEN_STORAGE_KEY, true);
  if (storedToken) {
    const ok = await completeImplicitTokenAuth(storedToken, false);
    if (ok) return;
  }

  setSyncState({
    authChecked: true,
    connected: false,
    authMode: null,
    viewer: null,
    authError: pendingError || syncState.authError,
    targetUsername: defaultUser,
  });
}

export function setAniListClientId(clientId: string) {
  const clean = clientId.trim();
  writeStorage(CLIENT_ID_STORAGE_KEY, clean, false);
  setSyncState({ clientId: clean, authError: null });
}

export function setSyncTargetUsername(username: string) {
  setSyncState({ targetUsername: username });
}

export function setSyncDirection(direction: SyncDirection) {
  setSyncState({ direction });
}

export function setSyncScope(scope: SyncScope) {
  setSyncState({ scope });
}

export function setSyncIncludeNotes(includeNotes: boolean) {
  setSyncState({ includeNotes });
}

export function setSyncAutoClampLimits(autoClampLimits: boolean) {
  setSyncState({ autoClampLimits });
}

export function setAniListSyncDialogOpen(open: boolean) {
  setSyncState({ dialogOpen: open });
}

export async function connectAniListOAuth() {
  if (typeof window === "undefined") return;
  bindOAuthWindowListener();
  setSyncState({ connecting: true, authError: null });

  try {
    let cid = (syncState.serverClientId || syncState.clientId).trim();
    if (!cid) {
      const res = await fetch("/api/anilist/status", { credentials: "include" }).catch(() => null);
      if (res && res.ok) {
        const json = (await res.json().catch(() => ({}))) as { clientId?: string | null };
        cid = (json.clientId ?? "").trim();
        if (cid) setSyncState({ serverClientId: cid, serverConfigured: true });
      }
    }
    if (!cid || !/^\d+$/.test(cid)) {
      throw new Error("Enter a numeric AniList OAuth Client ID first");
    }
    const params = new URLSearchParams({
      client_id: cid,
      response_type: "token",
    });
    const authUrl = `https://anilist.co/api/v2/oauth/authorize?${params.toString()}`;

    const popup = window.open(
      authUrl,
      "koka_anilist_oauth",
      "width=560,height=720",
    );
    if (!popup) {
      window.location.assign(authUrl);
      return;
    }

    popupRef = popup;
    stopPopupPoll();
    popupPollTimer = window.setInterval(async () => {
      if (!popup.closed) return;
      stopPopupPoll();
      popupRef = null;
      setSyncState({ connecting: false });
      await checkAniListAuthStatus();
    }, 500);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "OAuth launch failed";
    setSyncState({ connecting: false, authError: msg });
    toast.error(msg);
  }
}

export async function disconnectAniListOAuth() {
  if (syncState.authMode === "server") {
    await fetch("/api/anilist/logout", {
      method: "POST",
      credentials: "include",
    }).catch(() => undefined);
  }
  implicitToken = "";
  writeStorage(IMPLICIT_TOKEN_STORAGE_KEY, "", false);
  writeStorage(IMPLICIT_TOKEN_STORAGE_KEY, "", true);
  writeStorage("koka:al_oauth_error", "", true);
  setSyncState({
    connected: false,
    authMode: null,
    viewer: null,
    authError: null,
    plan: null,
    phase: "idle",
    statusMessage: "",
  });
  toast("AniList OAuth disconnected");
}

const REMOTE_LIST_QUERY = `
query ($user: String, $userId: Int, $type: MediaType) {
  MediaListCollection(userName: $user, userId: $userId, type: $type) {
    lists {
      name
      isCustomList
      entries {
        id
        status
        progress
        score(format: POINT_10_DECIMAL)
        repeat
        notes
        updatedAt
        startedAt { year month day }
        completedAt { year month day }
        media {
          id
          idMal
          type
          title { userPreferred romaji english native }
          coverImage { large extraLarge }
          format
          episodes
          chapters
          volumes
          status
          isAdult
          averageScore
          season
          seasonYear
          genres
          siteUrl
        }
      }
    }
  }
}`;

type RawCollectionPayload = {
  MediaListCollection?: {
    lists?: {
      name: string;
      isCustomList?: boolean;
      entries: {
        id: number;
        status: WatchStatus;
        progress: number;
        score: number;
        repeat?: number | null;
        notes?: string | null;
        updatedAt: number;
        startedAt?: { year?: number | null; month?: number | null; day?: number | null } | null;
        completedAt?: { year?: number | null; month?: number | null; day?: number | null } | null;
        media: Parameters<typeof normalizeMedia>[0];
      }[];
    }[];
  };
};

async function fetchRemoteCollection(
  username: string,
  type: MediaType,
): Promise<AniListRemoteEntry[]> {
  let payload: RawCollectionPayload | null = null;
  const isViewerSelf =
    Boolean(syncState.viewer?.id) &&
    syncState.viewer!.name.toLowerCase() === username.trim().toLowerCase();
  const queryVars: Record<string, unknown> = isViewerSelf
    ? { userId: syncState.viewer!.id, type }
    : { user: username, type };

  if (syncState.connected) {
    const res = await runAuthedGraphQL<RawCollectionPayload>(
      REMOTE_LIST_QUERY,
      queryVars,
    );
    if (res.rateLimit) setSyncState({ rateLimit: res.rateLimit });
    if (res.status === 429) {
      throw new Error("AniList rate limit reached while fetching list. Try again in a minute.");
    }
    if (res.errors?.length) {
      throw new Error(formatGraphQLErrors(res.errors) || `Failed to load ${type} list`);
    }
    payload = res.data;
  } else {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: "POST",
      cache: "no-store",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        query: REMOTE_LIST_QUERY,
        variables: { user: username, type },
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      data?: RawCollectionPayload;
      errors?: GraphQLErrorItem[];
    };
    if (!res.ok || json.errors?.length) {
      throw new Error(
        (json.errors?.length ? formatGraphQLErrors(json.errors) : "") ||
          `AniList error ${res.status}`,
      );
    }
    payload = json.data ?? null;
  }

  const now = Date.now();
  const dedup = new Map<number, AniListRemoteEntry>();
  for (const list of payload?.MediaListCollection?.lists ?? []) {
    const listNameLower = list.name.trim().toLowerCase();
    const isCustom = Boolean(list.isCustomList);
    for (const e of list.entries) {
      const media = normalizeMedia(e.media);
      const existing = dedup.get(media.id);
      const customLists = isCustom
        ? Array.from(
            new Set([...(existing?.entry.customLists ?? []), listNameLower]),
          )
        : (existing?.entry.customLists ?? []);
      const parsedScore = Number(e.score);
      const normalizedScore =
        Number.isFinite(parsedScore) && parsedScore > 0
          ? Math.round(parsedScore * 10) / 10
          : (existing?.entry.score ?? null);
      const entry = {
        media,
        status: e.status ?? existing?.entry.status ?? "PLANNING",
        progress: e.progress ?? existing?.entry.progress ?? 0,
        score: normalizedScore,
        repeat: e.repeat ?? existing?.entry.repeat ?? 0,
        startedAt: fuzzyToIso(e.startedAt) ?? existing?.entry.startedAt ?? null,
        completedAt:
          fuzzyToIso(e.completedAt) ?? existing?.entry.completedAt ?? null,
        customLists,
        updatedAt: e.updatedAt ? e.updatedAt * 1000 : now,
        addedAt: existing?.entry.addedAt ?? now,
      };
      const note = e.notes?.trim()
        ? {
            animeId: media.id,
            mediaType: type,
            title: media.title,
            body: e.notes.trim(),
            tags: [],
            updatedAt: e.updatedAt ? e.updatedAt * 1000 : now,
          }
        : existing?.note;
      dedup.set(media.id, {
        listEntryId: e.id,
        entry,
        note,
      });
    }
  }
  return Array.from(dedup.values());
}

export async function prepareAniListSyncPlan() {
  if (syncState.phase === "running" || syncState.phase === "rate_limited") {
    setSyncState({ dialogOpen: true });
    return;
  }

  if (syncState.direction !== "pull" && (!syncState.connected || !syncState.viewer)) {
    toast.error("Connect AniList OAuth before syncing to your AniList account");
    return;
  }

  const target =
    syncState.direction !== "pull"
      ? syncState.viewer!.name
      : syncState.targetUsername.trim() || syncState.viewer?.name || "";

  if (!target) {
    toast.error("Enter the AniList username to pull from");
    return;
  }

  setSyncState({
    phase: "planning",
    dialogOpen: true,
    targetUsername: target,
    statusMessage: `Fetching @${target}'s AniList entries...`,
    plan: null,
    results: [],
    processed: 0,
    total: 0,
    succeeded: 0,
    failed: 0,
    skipped: 0,
  });

  try {
    const typesToFetch: MediaType[] =
      syncState.scope === "ALL" ? ["ANIME", "MANGA"] : [syncState.scope];

    const remoteEntries: AniListRemoteEntry[] = [];
    for (const type of typesToFetch) {
      setSyncState({
        statusMessage: `Fetching @${target}'s ${type.toLowerCase()} list from AniList...`,
      });
      try {
        const list = await fetchRemoteCollection(target, type);
        remoteEntries.push(...list);
      } catch (err) {
        if (typesToFetch.length === 1) throw err;
        const msg = err instanceof Error ? err.message : "";
        if (/not found|private|rate limit/i.test(msg)) throw err;
      }
    }

    const plan = buildAniListSyncPlan({
      localEntries: getStoreLibrary(),
      localNotes: getStoreNotes(),
      remoteEntries,
      direction: syncState.direction,
      scope: syncState.scope,
      targetUsername: target,
      viewer: syncState.viewer,
    });

    const selectedKeys = plan.items
      .filter((i) => i.defaultIncluded)
      .map((i) => i.key);

    const noteApplyKeys = plan.items
      .filter((i) => i.noteDiff?.hasDiff)
      .map((i) => i.key);

    setSyncState({
      phase: "review",
      plan,
      selectedKeys,
      noteApplyKeys,
      statusMessage:
        plan.items.length === 0
          ? `Everything matches @${target} — no differences found.`
          : `Ready to sync ${selectedKeys.length} of ${plan.items.length} differences.`,
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to inspect AniList lists";
    setSyncState({
      phase: "error",
      statusMessage: msg,
    });
    toast.error(msg);
  }
}

export function toggleSyncPlanSelection(key: string) {
  const set = new Set(syncState.selectedKeys);
  if (set.has(key)) set.delete(key);
  else set.add(key);
  setSyncState({ selectedKeys: Array.from(set) });
}

export function toggleSyncPlanNoteApply(key: string) {
  const set = new Set(syncState.noteApplyKeys);
  if (set.has(key)) set.delete(key);
  else set.add(key);
  setSyncState({ noteApplyKeys: Array.from(set) });
}

export function selectAllValidPlanItems(includeDeletions = false) {
  if (!syncState.plan) return;
  const keys = syncState.plan.items
    .filter(
      (item) =>
        !item.hasBlockingError &&
        (includeDeletions || item.changeType !== "deleted"),
    )
    .map((item) => item.key);
  setSyncState({ selectedKeys: keys });
}

export function selectAllPlanDeletions() {
  if (!syncState.plan) return;
  const set = new Set(syncState.selectedKeys);
  for (const item of syncState.plan.items) {
    if (item.changeType === "deleted" && !item.hasBlockingError) {
      set.add(item.key);
    }
  }
  setSyncState({ selectedKeys: Array.from(set) });
}

export function clearAllPlanDeletions() {
  if (!syncState.plan) return;
  const set = new Set(syncState.selectedKeys);
  for (const item of syncState.plan.items) {
    if (item.changeType === "deleted") {
      set.delete(item.key);
    }
  }
  setSyncState({ selectedKeys: Array.from(set) });
}

export function clearPlanSelection() {
  setSyncState({ selectedKeys: [] });
}

export function flipSyncPlanItem(key: string) {
  if (!syncState.plan) return;
  const updatedPlan = flipPlanItemDirection(
    syncState.plan,
    key,
    syncState.viewer,
  );
  const selected = new Set(syncState.selectedKeys);
  const targetItem = updatedPlan.items.find((i) => i.key === key);
  if (targetItem?.hasBlockingError) {
    selected.delete(key);
  }
  setSyncState({
    plan: updatedPlan,
    selectedKeys: Array.from(selected),
  });
}

const SAVE_ENTRY_MUTATION = `
mutation (
  $mediaId: Int,
  $status: MediaListStatus,
  $scoreRaw: Int,
  $progress: Int,
  $repeat: Int,
  $notes: String,
  $startedAt: FuzzyDateInput,
  $completedAt: FuzzyDateInput
) {
  SaveMediaListEntry(
    mediaId: $mediaId,
    status: $status,
    scoreRaw: $scoreRaw,
    progress: $progress,
    repeat: $repeat,
    notes: $notes,
    startedAt: $startedAt,
    completedAt: $completedAt
  ) {
    id
    status
    progress
    score(format: POINT_10_DECIMAL)
    repeat
    notes
    startedAt { year month day }
    completedAt { year month day }
    updatedAt
  }
}`;

const DELETE_ENTRY_MUTATION = `
mutation ($id: Int) {
  DeleteMediaListEntry(id: $id) {
    deleted
  }
}`;

type SavedMediaListPayload = {
  SaveMediaListEntry?: {
    id: number;
    status?: WatchStatus | null;
    progress?: number | null;
    score?: number | null;
    repeat?: number | null;
    notes?: string | null;
    startedAt?: { year?: number | null; month?: number | null; day?: number | null } | null;
    completedAt?: { year?: number | null; month?: number | null; day?: number | null } | null;
    updatedAt?: number | null;
  } | null;
};

async function waitWhilePaused(): Promise<boolean> {
  while (pauseFlag && !cancelFlag) {
    await sleep(250);
  }
  return !cancelFlag;
}

async function runRateLimitCountdown(seconds: number): Promise<boolean> {
  setSyncState({
    phase: "rate_limited",
    retryCountdownSec: seconds,
    statusMessage: `AniList rate limit reached — resuming in ${seconds}s`,
  });
  for (let remaining = seconds; remaining > 0; remaining--) {
    if (cancelFlag) return false;
    setSyncState({
      retryCountdownSec: remaining,
      statusMessage: `AniList rate limit reached — resuming in ${remaining}s`,
    });
    await sleep(1000);
  }
  if (cancelFlag) return false;
  setSyncState({
    phase: pauseFlag ? "paused" : "running",
    retryCountdownSec: 0,
  });
  return true;
}

async function executePushItem(
  item: AniListSyncPlanItem,
  applyNote: boolean,
): Promise<{
  ok: boolean;
  message?: string;
  rateLimited?: boolean;
}> {
  if (item.hasBlockingError) {
    return {
      ok: false,
      message: item.issues.find((i) => i.severity === "error")?.message || "Blocked by validation error",
    };
  }

  let attempt = 0;
  let sawRateLimit = false;
  let clearNotesAsNull = false;

  const includeNotes = syncState.includeNotes && applyNote;
  const clearEmptyNotes = Boolean(item.remoteNote?.body?.trim());
  const clearEmptyStartedAt = Boolean(item.remoteEntry?.startedAt);
  const clearEmptyCompletedAt = Boolean(item.remoteEntry?.completedAt);
  const remoteKnownTotal =
    item.mediaType === "MANGA"
      ? (item.remoteEntry?.media.chapters ?? null)
      : (item.remoteEntry?.media.episodes ?? null);

  while (attempt < 3) {
    attempt++;
    if (!(await waitWhilePaused())) {
      return { ok: false, message: "Cancelled" };
    }

    let res: GraphQLResponse<
      SavedMediaListPayload & { DeleteMediaListEntry?: { deleted: boolean } | null }
    >;

    const saveVars =
      item.changeType === "deleted"
        ? null
        : buildSaveMediaListVariables(item.localEntry!, item.localNote?.body, {
            includeNotes,
            autoClampLimits: syncState.autoClampLimits,
            knownTotal: remoteKnownTotal,
            clearEmptyNotes,
            clearEmptyStartedAt,
            clearEmptyCompletedAt,
            clearNotesAsNull,
          });

    try {
      res =
        item.changeType === "deleted"
          ? await runAuthedGraphQL<{ DeleteMediaListEntry?: { deleted: boolean } | null }>(
              DELETE_ENTRY_MUTATION,
              { id: item.remoteListEntryId },
            )
          : await runAuthedGraphQL<SavedMediaListPayload>(
              SAVE_ENTRY_MUTATION,
              saveVars!,
            );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error contacting AniList";
      if (attempt < 3) {
        await sleep(1500);
        continue;
      }
      return { ok: false, message: msg, rateLimited: sawRateLimit };
    }

    if (res.rateLimit) {
      setSyncState({ rateLimit: res.rateLimit });
    }

    if (res.status === 429) {
      sawRateLimit = true;
      const waitSec = computeRetryWaitSeconds(res.rateLimit, attempt);
      const resumed = await runRateLimitCountdown(waitSec);
      if (!resumed) return { ok: false, message: "Cancelled during cooldown", rateLimited: true };
      continue;
    }

    if (res.errors && res.errors.length > 0) {
      const msg = formatGraphQLErrors(res.errors) || "AniList GraphQL error";
      if (/too many requests|rate limit/i.test(msg)) {
        sawRateLimit = true;
        const waitSec = computeRetryWaitSeconds(res.rateLimit, attempt);
        const resumed = await runRateLimitCountdown(waitSec);
        if (!resumed) return { ok: false, message: "Cancelled during cooldown", rateLimited: true };
        continue;
      }
      return { ok: false, message: msg, rateLimited: sawRateLimit };
    }

    if (res.status >= 400) {
      return {
        ok: false,
        message: `AniList HTTP ${res.status}`,
        rateLimited: sawRateLimit,
      };
    }

    if (item.changeType === "deleted") {
      if (res.data?.DeleteMediaListEntry?.deleted !== true) {
        return {
          ok: false,
          message: "AniList did not confirm entry deletion",
          rateLimited: sawRateLimit,
        };
      }
      return { ok: true, rateLimited: sawRateLimit };
    }

    const saved = res.data?.SaveMediaListEntry;
    if (!saved?.id) {
      return {
        ok: false,
        message: "AniList did not return a saved list entry",
        rateLimited: sawRateLimit,
      };
    }

    const wantedClearNote =
      includeNotes &&
      clearEmptyNotes &&
      !(item.localNote?.body?.trim());
    if (wantedClearNote && saved.notes?.trim() && !clearNotesAsNull && attempt < 3) {
      clearNotesAsNull = true;
      continue;
    }

    const notes: string[] = [];
    if (
      typeof saveVars?.["progress"] === "number" &&
      typeof saved.progress === "number" &&
      saved.progress !== saveVars["progress"]
    ) {
      notes.push(`AniList kept progress at ${saved.progress}`);
    }
    if (wantedClearNote && saved.notes?.trim()) {
      notes.push("AniList did not clear existing note");
    }

    return {
      ok: true,
      ...(notes.length > 0 ? { message: notes.join("; ") } : {}),
      rateLimited: sawRateLimit,
    };
  }

  return {
    ok: false,
    message: "Exceeded retry limit after AniList rate limiting",
    rateLimited: true,
  };
}

export async function runAniListSync(overrideItems?: AniListSyncPlanItem[]) {
  if (!syncState.plan) return;
  if (syncState.phase === "running" || syncState.phase === "rate_limited") {
    return;
  }

  const selectedSet = new Set(syncState.selectedKeys);
  const queue =
    overrideItems ??
    syncState.plan.items.filter((item) => selectedSet.has(item.key));

  if (queue.length === 0) {
    toast.info("Select at least one entry to sync");
    return;
  }

  const hasPush = queue.some((i) => i.direction === "koka_to_anilist");
  if (hasPush && !syncState.connected) {
    toast.error("Connect AniList OAuth before syncing to AniList");
    return;
  }

  pauseFlag = false;
  cancelFlag = false;

  setSyncState({
    phase: "running",
    processed: 0,
    total: queue.length,
    succeeded: 0,
    failed: 0,
    skipped: 0,
    currentTitle: "",
    currentDirection: null,
    retryCountdownSec: 0,
    results: [],
    statusMessage: `Syncing 0 / ${queue.length} entries...`,
  });

  const noteApplySet = new Set(syncState.noteApplyKeys);
  const pulledEntries = [];
  const pulledNotes = [];
  const localDeletes: { id: number; mediaType: MediaType }[] = [];

  for (let i = 0; i < queue.length; i++) {
    const item = queue[i]!;
    if (!(await waitWhilePaused())) {
      break;
    }

    setSyncState({
      currentTitle: item.title,
      currentDirection: item.direction,
      statusMessage:
        item.direction === "koka_to_anilist"
          ? `Pushing ${item.title} (${i + 1}/${queue.length})`
          : `Pulling ${item.title} (${i + 1}/${queue.length})`,
    });

    const shouldApplyNote = !item.noteDiff?.hasDiff || noteApplySet.has(item.key);

    if (item.direction === "anilist_to_koka") {
      if (item.changeType === "deleted") {
        localDeletes.push({ id: item.mediaId, mediaType: item.mediaType });
      } else if (item.remoteEntry) {
        pulledEntries.push(item.remoteEntry);
        if (syncState.includeNotes && shouldApplyNote && item.remoteNote) {
          pulledNotes.push(item.remoteNote);
        }
      }
      const resEntry: SyncExecutionItemResult = {
        key: item.key,
        mediaId: item.mediaId,
        mediaType: item.mediaType,
        title: item.title,
        direction: item.direction,
        changeType: item.changeType,
        status: "success",
        timestamp: Date.now(),
      };
      setSyncState({
        processed: syncState.processed + 1,
        succeeded: syncState.succeeded + 1,
        results: [resEntry, ...syncState.results],
      });
      continue;
    }

    if (
      item.changeType === "updated" &&
      item.fieldChanges.length === 0 &&
      !(syncState.includeNotes && shouldApplyNote)
    ) {
      const skippedEntry: SyncExecutionItemResult = {
        key: item.key,
        mediaId: item.mediaId,
        mediaType: item.mediaType,
        title: item.title,
        direction: item.direction,
        changeType: item.changeType,
        status: "skipped",
        message: "Skipped — note sync is off for this entry",
        timestamp: Date.now(),
      };
      setSyncState({
        processed: syncState.processed + 1,
        skipped: syncState.skipped + 1,
        results: [skippedEntry, ...syncState.results],
      });
      continue;
    }

    const pushRes = await executePushItem(item, shouldApplyNote);
    const resEntry: SyncExecutionItemResult = {
      key: item.key,
      mediaId: item.mediaId,
      mediaType: item.mediaType,
      title: item.title,
      direction: item.direction,
      changeType: item.changeType,
      status: pushRes.ok ? "success" : "failed",
      message: pushRes.message,
      rateLimited: pushRes.rateLimited,
      timestamp: Date.now(),
    };

    setSyncState({
      processed: syncState.processed + 1,
      succeeded: syncState.succeeded + (pushRes.ok ? 1 : 0),
      failed: syncState.failed + (pushRes.ok ? 0 : 1),
      results: [resEntry, ...syncState.results],
    });

    if (cancelFlag) break;

    if (i + 1 < queue.length) {
      const rem = syncState.rateLimit?.remaining;
      const delayMs = rem !== null && rem !== undefined && rem <= 5 ? 3200 : 1900;
      await sleep(delayMs);
    }
  }

  if (pulledEntries.length > 0) {
    mergeLibraryMany(pulledEntries);
  }
  if (pulledNotes.length > 0) {
    mergeNotesMany(pulledNotes);
  }
  if (localDeletes.length > 0) {
    removeLibraryMany(localDeletes);
  }

  const cancelled = cancelFlag;
  const summary = cancelled
    ? `Sync stopped (${syncState.succeeded} synced, ${syncState.failed} failed)`
    : `AniList OAuth sync finished: ${syncState.succeeded} synced${
        syncState.failed ? `, ${syncState.failed} failed` : ""
      }`;

  appendImportLog(summary);
  if (syncState.succeeded > 0) {
    recordImport({
      source: `AniList OAuth (${syncState.plan.targetUsername})`,
      mode: syncState.plan.direction,
      count: syncState.succeeded,
    });
  }

  setSyncState({
    phase: "completed",
    currentTitle: "",
    currentDirection: null,
    retryCountdownSec: 0,
    statusMessage: summary,
  });

  if (syncState.failed > 0) {
    toast.warning(summary);
  } else {
    toast.success(summary);
  }
}

export function pauseAniListSync() {
  if (syncState.phase !== "running" && syncState.phase !== "rate_limited") return;
  pauseFlag = true;
  setSyncState({
    phase: "paused",
    statusMessage: `Paused at ${syncState.processed} / ${syncState.total}`,
  });
}

export function resumeAniListSync() {
  if (syncState.phase !== "paused") return;
  pauseFlag = false;
  setSyncState({
    phase: "running",
    statusMessage: `Resuming (${syncState.processed} / ${syncState.total})...`,
  });
}

export function cancelAniListSync() {
  cancelFlag = true;
  pauseFlag = false;
}

export async function retryFailedAniListItems() {
  if (!syncState.plan) return;
  const failedKeys = new Set(
    syncState.results.filter((r) => r.status === "failed").map((r) => r.key),
  );
  const retryItems = syncState.plan.items.filter((i) => failedKeys.has(i.key));
  if (!retryItems.length) return;
  await runAniListSync(retryItems);
}

export function resetAniListSyncPlan() {
  if (syncState.phase === "running" || syncState.phase === "rate_limited") {
    cancelAniListSync();
  }
  setSyncState({
    phase: "idle",
    plan: null,
    selectedKeys: [],
    noteApplyKeys: [],
    results: [],
    statusMessage: "",
    dialogOpen: false,
  });
}

export function useAniListSync() {
  return useSyncExternalStore(
    subscribe,
    () => syncState,
    () => syncState,
  );
}
