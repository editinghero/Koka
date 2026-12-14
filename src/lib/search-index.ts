export type SearchSectionHit = {
  id: string;
  title: string;
  subtitle?: string | undefined;
  badge: string;
  to: string;
  section?: string | undefined;
  keywords: string;
};

type StaticSectionDef = Omit<SearchSectionHit, "keywords"> & {
  aliases: string[];
};

const APP_SECTION_DEFS: StaticSectionDef[] = [
  {
    id: "settings-appearance",
    title: "Settings: Appearance",
    subtitle: "Themes, palettes, fonts and shuffle",
    badge: "Settings",
    to: "/settings",
    section: "appearance",
    aliases: [
      "appearance",
      "theme",
      "themes",
      "palette",
      "palettes",
      "color",
      "colors",
      "font",
      "fonts",
      "typography",
      "dark mode",
      "light mode",
      "shuffle",
      "force font",
      "custom theme",
      "overhaul",
    ],
  },
  {
    id: "settings-gemini",
    title: "Settings: Gemini AI",
    subtitle: "API key, model, spoiler-free and chat history",
    badge: "Settings",
    to: "/settings",
    section: "gemini-ai",
    aliases: [
      "gemini",
      "ai",
      "api key",
      "key",
      "model",
      "models",
      "spoiler",
      "spoiler-free",
      "chat history",
      "clear chat",
    ],
  },
  {
    id: "settings-account",
    title: "Settings: Account",
    subtitle: "Display name, password and sign out",
    badge: "Settings",
    to: "/settings",
    section: "account",
    aliases: [
      "account",
      "user",
      "profile",
      "display name",
      "name",
      "email",
      "password",
      "reset password",
      "sign out",
      "logout",
    ],
  },
  {
    id: "settings-tags",
    title: "Settings: Tag Manager",
    subtitle: "Rename or delete custom tags",
    badge: "Settings",
    to: "/settings",
    section: "tags",
    aliases: ["tag", "tags", "tag manager", "rename tag", "delete tag"],
  },
  {
    id: "settings-pin",
    title: "Settings: App lock",
    subtitle: "4-digit device PIN lock",
    badge: "Settings",
    to: "/settings",
    section: "app-lock",
    aliases: ["pin", "lock", "app lock", "passcode", "security"],
  },
  {
    id: "settings-data",
    title: "Settings: Data",
    subtitle: "Clear library and notes",
    badge: "Settings",
    to: "/settings",
    section: "data",
    aliases: ["data", "storage", "clear library", "clear notes", "delete data", "reset"],
  },
  {
    id: "import-sync",
    title: "Import: AniList & MAL Sync",
    subtitle: "Import list, sync account or export backup",
    badge: "Import",
    to: "/import",
    aliases: ["import", "export", "backup", "sync", "anilist", "mal", "myanimelist", "json", "xml"],
  },
  {
    id: "discover-seasons",
    title: "Discover: Seasonal Charts",
    subtitle: "Browse seasons, genres and trending titles",
    badge: "Discover",
    to: "/seasons",
    aliases: ["discover", "season", "seasonal", "charts", "trending", "categories", "genres"],
  },
  {
    id: "insights-stats",
    title: "Insights: Stats & Analytics",
    subtitle: "Watch time, scores, genres and AniList stats",
    badge: "Insights",
    to: "/insights",
    aliases: ["insights", "stats", "statistics", "analytics", "charts", "taste"],
  },
];

export function buildSearchSections(): SearchSectionHit[] {
  return APP_SECTION_DEFS.map((s) => ({
    id: s.id,
    title: s.title,
    subtitle: s.subtitle,
    badge: s.badge,
    to: s.to,
    section: s.section,
    keywords: [s.title, s.subtitle ?? "", s.badge, ...s.aliases]
      .join(" ")
      .toLowerCase(),
  }));
}

export function filterSearchSections(
  query: string,
  limit = 10,
): SearchSectionHit[] {
  const clean = query.toLowerCase().trim();
  if (!clean) return [];
  const tokens = clean.split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];

  const all = buildSearchSections();
  const scored: { hit: SearchSectionHit; score: number }[] = [];

  for (const hit of all) {
    const titleLower = hit.title.toLowerCase();
    const hay = `${titleLower} ${hit.keywords}`;
    if (!tokens.every((tok) => hay.includes(tok))) continue;

    let score = 0;
    if (titleLower.includes(clean)) score += 30;
    if (hit.section && hit.section.toLowerCase().includes(clean)) score += 20;
    for (const tok of tokens) {
      if (titleLower.includes(tok)) score += 10;
      else score += 4;
    }
    scored.push({ hit, score });
  }

  scored.sort((a, b) => b.score - a.score || a.hit.title.localeCompare(b.hit.title));
  return scored.slice(0, limit).map((s) => s.hit);
}
