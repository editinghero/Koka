import { createServerFn } from "@tanstack/react-start";
import {
  normalizeGeminiModel,
  type FontOption,
  type LibraryEntry,
  type MediaType,
  type Note,
  type Settings,
  type UserProfile,
} from "./types";
import type { CommunityItem } from "./community-utils";

export type Bootstrap = {
  user: { id: string; email: string; name: string } | null;
  settings: Settings | null;
  mode: MediaType;
  library: LibraryEntry[];
  notes: Note[];
  userProfile?: UserProfile | null;
  communities?: CommunityItem[];
};

/** Everything the client needs after sign-in, in one round trip. */
export const getBootstrap = createServerFn({ method: "GET" }).handler(
  async (): Promise<Bootstrap> => {
    const { currentUser } = await import("@/server/session.server");
    const user = await currentUser();
    if (!user) {
      return {
        user: null,
        settings: null,
        mode: "ANIME",
        library: [],
        notes: [],
        userProfile: null,
        communities: [],
      };
    }
    const { getRepo } = await import("@/server/repo.server");
    const { decryptValue } = await import("@/server/crypto.server");
    const repo = getRepo();
    const [row, library, notes, userProfile, communities] = await Promise.all([
      repo.getSettings(user.id),
      repo.listLibrary(user.id),
      repo.listNotes(user.id),
      repo.getUserProfile(user.id),
      repo.listCommunities(user.id),
    ]);
    return {
      user,
      settings: {
        geminiKey: row.gemini_key ? "••••••••" : "",
        model: normalizeGeminiModel(row.model),
        anilistUser: row.anilist_user,
        spoilerFree: row.spoiler_free === 1,
        theme: row.theme === "light" ? "light" : "dark",
        lightTheme: row.light_theme,
        darkTheme: row.dark_theme,
        font: (row.font as FontOption) || "default",
      },
      mode: row.media_mode === "MANGA" ? "MANGA" : "ANIME",
      library,
      notes,
      userProfile,
      communities,
    };
  },
);

export const saveSettings = createServerFn({ method: "POST" })
  .inputValidator((data: { settings: Settings; mode: MediaType }) => data)
  .handler(async ({ data }) => {
    const { requireUser } = await import("@/server/session.server");
    const { getRepo } = await import("@/server/repo.server");
    const { encryptValue } = await import("@/server/crypto.server");
    const user = await requireUser();
    const repo = getRepo();
    const existing = await repo.getSettings(user.id);
    let keyToSave = existing.gemini_key;
    const incomingKey = data.settings.geminiKey?.trim();
    if (incomingKey && incomingKey !== "••••••••") {
      keyToSave = await encryptValue(incomingKey);
    } else if (incomingKey === "") {
      keyToSave = "";
    }

    await repo.saveSettings(user.id, {
      gemini_key: keyToSave,
      model: normalizeGeminiModel(data.settings.model),
      anilist_user: data.settings.anilistUser ?? "",
      spoiler_free: data.settings.spoilerFree ? 1 : 0,
      theme: data.settings.theme,
      light_theme: data.settings.lightTheme,
      dark_theme: data.settings.darkTheme,
      font: data.settings.font ?? "default",
      media_mode: data.mode === "MANGA" ? "MANGA" : "ANIME",
    });
    return { ok: true };
  });

export const callGeminiServer = createServerFn({ method: "POST" })
  .inputValidator(
    (data: { model: string; body: Record<string, unknown> }) => data,
  )
  .handler(async ({ data }) => {
    const { currentUser } = await import("@/server/session.server");
    const { getRepo } = await import("@/server/repo.server");
    const { decryptValue } = await import("@/server/crypto.server");
    const { envVar } = await import("@/server/runtime.server");

    let apiKey = "";
    const user = await currentUser();
    if (user) {
      const settings = await getRepo().getSettings(user.id);
      if (settings.gemini_key) {
        apiKey = await decryptValue(settings.gemini_key);
      }
    }
    if (!apiKey) {
      apiKey = envVar("GEMINI_API_KEY") ?? "";
    }

    if (!apiKey) {
      throw new Error(
        "No Gemini API key configured. Please add one in Settings or set GEMINI_API_KEY on the server.",
      );
    }

    const payload: Record<string, unknown> = {
      ...data.body,
      model: normalizeGeminiModel(data.model),
      store: false,
    };
    const genCfg = payload["generation_config"];
    if (genCfg && typeof genCfg === "object") {
      const nextCfg = { ...(genCfg as Record<string, unknown>) };
      delete nextCfg["temperature"];
      delete nextCfg["top_p"];
      delete nextCfg["topP"];
      payload["generation_config"] = nextCfg;
    }

    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify(payload),
      },
    );

    const rawText = await res.text();
    let json: { error?: { message?: string } } = {};
    if (rawText) {
      try {
        json = JSON.parse(rawText) as { error?: { message?: string } };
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
  });

export const listGeminiModelsServer = createServerFn({ method: "GET" }).handler(
  async (): Promise<string[]> => {
    const { currentUser } = await import("@/server/session.server");
    const { getRepo } = await import("@/server/repo.server");
    const { decryptValue } = await import("@/server/crypto.server");
    const { envVar } = await import("@/server/runtime.server");

    let apiKey = "";
    const user = await currentUser();
    if (user) {
      const settings = await getRepo().getSettings(user.id);
      if (settings.gemini_key) {
        apiKey = await decryptValue(settings.gemini_key);
      }
    }
    if (!apiKey) {
      apiKey = envVar("GEMINI_API_KEY") ?? "";
    }

    if (!apiKey) {
      return [];
    }

    try {
      const res = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models",
        { headers: { "x-goog-api-key": apiKey } },
      );
      if (!res.ok) return [];
      const rawText = await res.text();
      if (!rawText) return [];
      const data = JSON.parse(rawText) as {
        models?: Array<{
          name: string;
          supportedGenerationMethods?: string[];
        }>;
      };
      const excludedPatterns =
        /(tts|speech|voice|robotics|rt-|live|audio|realtime|embedding|aqa|imagen|veo|image|video|diffusion|media|computer-use|vision-image)/i;
      const deprecatedPatterns =
        /^gemini-(1\.5|2\.0|pro($|-)|2\.5-(flash|flash-lite|pro)$)/i;
      return (data.models || [])
        .filter((m) => {
          const methods = m.supportedGenerationMethods;
          if (!methods || methods.length === 0) return true;
          return (
            methods.includes("generateContent") || methods.includes("interact")
          );
        })
        .map((m) => m.name.replace(/^models\//, ""))
        .filter(
          (name) =>
            name.startsWith("gemini") &&
            !deprecatedPatterns.test(name) &&
            !excludedPatterns.test(name) &&
            !name.includes("image") &&
            !name.includes("video"),
        );
    } catch {
      return [];
    }
  },
);

export const saveEntries = createServerFn({ method: "POST" })
  .inputValidator((data: { entries: LibraryEntry[] }) => data)
  .handler(async ({ data }) => {
    const { requireUser } = await import("@/server/session.server");
    const { getRepo } = await import("@/server/repo.server");
    const user = await requireUser();
    await getRepo().upsertEntries(user.id, data.entries);
    return { ok: true };
  });

export const removeEntry = createServerFn({ method: "POST" })
  .inputValidator((data: { mediaId: number; mediaType: MediaType }) => data)
  .handler(async ({ data }) => {
    const { requireUser } = await import("@/server/session.server");
    const { getRepo } = await import("@/server/repo.server");
    const user = await requireUser();
    await getRepo().deleteEntry(user.id, data.mediaType, data.mediaId);
    return { ok: true };
  });

export const removeEntries = createServerFn({ method: "POST" })
  .inputValidator(
    (data: { entries: { mediaId: number; mediaType: MediaType }[] }) => data,
  )
  .handler(async ({ data }) => {
    const { requireUser } = await import("@/server/session.server");
    const { getRepo } = await import("@/server/repo.server");
    const user = await requireUser();
    await getRepo().deleteEntries(user.id, data.entries);
    return { ok: true };
  });

export const replaceLibrary = createServerFn({ method: "POST" })
  .inputValidator(
    (data: { entries: LibraryEntry[]; types: MediaType[] }) => data,
  )
  .handler(async ({ data }) => {
    const { requireUser } = await import("@/server/session.server");
    const { getRepo } = await import("@/server/repo.server");
    const user = await requireUser();
    await getRepo().replaceLibrary(user.id, data.entries, data.types);
    return { ok: true };
  });

export const saveNotes = createServerFn({ method: "POST" })
  .inputValidator((data: { notes: Note[] }) => data)
  .handler(async ({ data }) => {
    const { requireUser } = await import("@/server/session.server");
    const { getRepo } = await import("@/server/repo.server");
    const user = await requireUser();
    await getRepo().saveNotes(user.id, data.notes);
    return { ok: true };
  });

export const removeNote = createServerFn({ method: "POST" })
  .inputValidator((data: { mediaId: number; mediaType: MediaType }) => data)
  .handler(async ({ data }) => {
    const { requireUser } = await import("@/server/session.server");
    const { getRepo } = await import("@/server/repo.server");
    const user = await requireUser();
    await getRepo().deleteNote(user.id, data.mediaType, data.mediaId);
    return { ok: true };
  });

export const replaceNotes = createServerFn({ method: "POST" })
  .inputValidator((data: { notes: Note[]; types: MediaType[] }) => data)
  .handler(async ({ data }) => {
    const { requireUser } = await import("@/server/session.server");
    const { getRepo } = await import("@/server/repo.server");
    const user = await requireUser();
    await getRepo().replaceNotes(user.id, data.notes, data.types);
    return { ok: true };
  });

export const saveCommunities = createServerFn({ method: "POST" })
  .inputValidator((data: { communities: CommunityItem[] }) => data)
  .handler(async ({ data }) => {
    const { requireUser } = await import("@/server/session.server");
    const { getRepo } = await import("@/server/repo.server");
    const user = await requireUser();
    await getRepo().upsertCommunities(user.id, data.communities);
    return { ok: true };
  });

export const removeCommunity = createServerFn({ method: "POST" })
  .inputValidator((data: { id: string }) => data)
  .handler(async ({ data }) => {
    const { requireUser } = await import("@/server/session.server");
    const { getRepo } = await import("@/server/repo.server");
    const user = await requireUser();
    await getRepo().deleteCommunity(user.id, data.id);
    return { ok: true };
  });

export const logImport = createServerFn({ method: "POST" })
  .inputValidator(
    (data: { source: string; mode: string; count: number }) => data,
  )
  .handler(async ({ data }) => {
    const { requireUser } = await import("@/server/session.server");
    const { getRepo } = await import("@/server/repo.server");
    const user = await requireUser();
    await getRepo().logImport(user.id, data);
    return { ok: true };
  });

export const clearLibraryAndNotes = createServerFn({ method: "POST" }).handler(
  async () => {
    const { currentUser } = await import("@/server/session.server");
    const { getRepo } = await import("@/server/repo.server");
    const user = await currentUser();
    if (!user) return { ok: true };
    await getRepo().clearLibraryAndNotes(user.id);
    return { ok: true };
  },
);

export const saveUserProfileFn = createServerFn({ method: "POST" })
  .inputValidator((data: { profile: UserProfile }) => data)
  .handler(async ({ data }) => {
    const { requireUser } = await import("@/server/session.server");
    const { getRepo } = await import("@/server/repo.server");
    const user = await requireUser();
    await getRepo().saveUserProfile(user.id, data.profile);
    return { ok: true };
  });
