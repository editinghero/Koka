export type PreviewTab = "dashboard" | "library" | "news" | "notes";

export type MediaStatus =
  | "WATCHING"
  | "COMPLETED"
  | "PLANNING"
  | "ON_HOLD"
  | "REWATCHING";

export type PreviewLibraryItem = {
  id: number;
  title: string;
  format: string;
  year: number;
  status: MediaStatus;
  progress: number;
  total: number;
  score: number | null;
  genre: string;
  studio: string;
  tags: string[];
};

export type PreviewAiringItem = {
  id: number;
  title: string;
  episode: number;
  time: string;
  countdown: string;
  urgent: boolean;
  progress: string;
};

export type PreviewNewsItem = {
  id: string;
  title: string;
  source: string;
  timeAgo: string;
  match: string;
};

export type FaqItem = {
  id: string;
  question: string;
  answer: string;
};

export const PREVIEW_TAGS = ["#fav", "#must-watch", "#comfort", "#rewatch"];

export const PREVIEW_LIBRARY: PreviewLibraryItem[] = [
  {
    id: 1,
    title: "Frieren: Beyond Journey's End",
    format: "TV · Anime",
    year: 2023,
    status: "COMPLETED",
    progress: 28,
    total: 28,
    score: 9.6,
    genre: "Fantasy",
    studio: "Madhouse",
    tags: ["#fav", "#must-watch"],
  },
  {
    id: 2,
    title: "Dungeon Meshi",
    format: "TV · Anime",
    year: 2024,
    status: "WATCHING",
    progress: 18,
    total: 24,
    score: 9.0,
    genre: "Adventure",
    studio: "Trigger",
    tags: ["#comfort", "#fav"],
  },
  {
    id: 3,
    title: "The Apothecary Diaries",
    format: "TV · Anime",
    year: 2024,
    status: "WATCHING",
    progress: 12,
    total: 24,
    score: 9.1,
    genre: "Mystery",
    studio: "OLM",
    tags: ["#must-watch"],
  },
  {
    id: 4,
    title: "Vagabond",
    format: "Manga",
    year: 1998,
    status: "WATCHING",
    progress: 241,
    total: 327,
    score: 9.8,
    genre: "Historical",
    studio: "Inoue",
    tags: ["#fav", "#must-watch"],
  },
  {
    id: 5,
    title: "Pluto",
    format: "ONA · Anime",
    year: 2023,
    status: "REWATCHING",
    progress: 4,
    total: 8,
    score: 9.2,
    genre: "Sci-Fi",
    studio: "Studio M2",
    tags: ["#rewatch"],
  },
  {
    id: 6,
    title: "Witch Hat Atelier",
    format: "Manga",
    year: 2016,
    status: "PLANNING",
    progress: 0,
    total: 82,
    score: null,
    genre: "Fantasy",
    studio: "Shirahama",
    tags: ["#comfort"],
  },
];

export const PREVIEW_AIRING: PreviewAiringItem[] = [
  {
    id: 1,
    title: "Dungeon Meshi",
    episode: 19,
    time: "Today at 8:00 PM",
    countdown: "2h 45m",
    urgent: true,
    progress: "18/18",
  },
  {
    id: 2,
    title: "The Apothecary Diaries",
    episode: 13,
    time: "Sat at 11:00 PM",
    countdown: "22h 42m",
    urgent: false,
    progress: "12/12",
  },
  {
    id: 3,
    title: "Orb: On the Movements of the Earth",
    episode: 14,
    time: "Sun at 10:15 PM",
    countdown: "3d 5h",
    urgent: false,
    progress: "13/13",
  },
];

export const PREVIEW_NEWS: PreviewNewsItem[] = [
  {
    id: "n1",
    title: "Frieren: Beyond Journey's End season two broadcast window confirmed",
    source: "Anime News Network",
    timeAgo: "2h ago",
    match: "Frieren",
  },
  {
    id: "n2",
    title: "Witch Hat Atelier adaptation reveals new key visual and staff list",
    source: "MyAnimeList",
    timeAgo: "6h ago",
    match: "Witch Hat Atelier",
  },
  {
    id: "n3",
    title: "Dungeon Meshi artbook edition opens preorders across Japan",
    source: "Anime Corner",
    timeAgo: "1d ago",
    match: "Dungeon Meshi",
  },
  {
    id: "n4",
    title: "New short series announced by Pluto creator Naoki Urasawa",
    source: "Crunchyroll News",
    timeAgo: "2d ago",
    match: "Creator update",
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: "ai-providers",
    question: "Which AI providers does Koka support?",
    answer:
      "You can pick Google Gemini, Groq, or any custom OpenAI-compatible provider with your own endpoint URL, API key, and model ID. Web search grounding works via Gemini Search, Groq browser search, or Firecrawl—and every tracking feature works completely without AI.",
  },
  {
    id: "sync-export",
    question: "How do the built-in AniList exporter and OAuth syncer work?",
    answer:
      "The built-in AniList exporter downloads any public profile with decimal scores as MyAnimeList XML, CSV, or JSON. For two-way updates, connect AniList OAuth to push, pull, or sync bidirectionally with a visual Sync Review diff dialog before applying changes.",
  },
  {
    id: "html-export",
    question: "Can I save an anime detail page with my notes offline?",
    answer:
      "Yes. Export any anime or manga title as a standalone themed HTML card matching your active Koka palette. It bundles synopsis, scores, episode progress, formatted markdown notes, tables, inline code, images, and clickable spoiler blocks.",
  },
  {
    id: "themes",
    question: "What themes are available and can I make my own?",
    answer:
      "Koka includes 28 built-in themes across dark and light modes, including Graphite and Pearl under Eclipse. You can also build a custom theme using four colors and a corner radius, saved locally with JSON import and export.",
  },
  {
    id: "community",
    question: "How does the Community feature organize discussions?",
    answer:
      "Save Reddit, X, or custom links directly under anime and manga titles or general categories like Anime Series, Manga Series, and News & Industry. Pin favorites and jump into discussions right from any anime card or the community popup.",
  },
  {
    id: "privacy",
    question: "How private are my API keys, notes, and library?",
    answer:
      "Koka does not track your viewing habits. API keys are encrypted at rest with AES-256-GCM, custom themes stay in local storage, and an optional device PIN lock guards your library and notes across web, PWA, and the Android companion app.",
  },
];

export function filterPreviewLibrary(
  items: PreviewLibraryItem[],
  status: "ALL" | MediaStatus,
  query: string,
  tag?: string | null,
): PreviewLibraryItem[] {
  const q = query.trim().toLowerCase();
  const normalizedTag = tag?.trim().toLowerCase() ?? "";
  return items.filter((item) => {
    const matchesStatus = status === "ALL" || item.status === status;
    if (!matchesStatus) return false;
    if (normalizedTag && !item.tags.some((t) => t.toLowerCase() === normalizedTag)) {
      return false;
    }
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.genre.toLowerCase().includes(q) ||
      item.studio.toLowerCase().includes(q) ||
      item.format.toLowerCase().includes(q) ||
      item.tags.some((t) => t.toLowerCase().includes(q))
    );
  });
}

export function filterPreviewNews(
  items: PreviewNewsItem[],
  source: string,
  query: string,
): PreviewNewsItem[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    const matchesSource = source === "ALL" || item.source === source;
    if (!matchesSource) return false;
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.match.toLowerCase().includes(q) ||
      item.source.toLowerCase().includes(q)
    );
  });
}

export function validateAuthForm(input: {
  mode: "signin" | "signup";
  name: string;
  email: string;
  password: string;
}): string | null {
  if (input.mode === "signup" && input.name.trim().length < 2) {
    return "Please enter your name.";
  }
  const email = input.email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return "Please enter a valid email address.";
  }
  if (input.password.length < 8) {
    return "Password must be at least 8 characters.";
  }
  return null;
}
