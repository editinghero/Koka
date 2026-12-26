# Koka - All-in-One Anime & Manga Dashboard

A full-stack anime and manga tracker with multi-provider AI chat and news, custom tags, airing schedule notifications, markdown notes, themes, and AniList sync/export running on Cloudflare Pages + D1.

<br/>

**[Visit Live App](https://koka.pages.dev)**  
<br/>  
Install Android App ([Release](https://github.com/editinghero/Koka/releases/))

`Signups currently enabled (ALLOW_SIGNUPS=true), maybe disabled if abuse is detected`

---

## Screenshots

| Home | Library |
|---|---|
| ![Home](assets/home.jpg) | ![Library](assets/library.jpg) |

| Discover | Search |
|---|---|
| ![Discover](assets/discover.jpg) | ![Search](assets/search.jpg) |

| Details | News |
|---|---|
| ![Details](assets/details.jpg) | ![News](assets/news.jpg) |

| Settings | PIN Lock |
|---|---|
| ![Settings](assets/settings.jpg) | ![PIN Lock](assets/lock.jpg) |

---

## Features

- **Personal Library & Progress Tracking** - Track anime and manga across Watching, Completed, Planning, On Hold, Dropped, and Rewatching with quick episode/chapter progress updates and grid or list view.
- **Custom Tagging & Search** - Add custom tags (`#fav`, `#must-watch`, `#comfort`) to any title and filter by title, genre, studio, or tags straight from the library search bar or tag pills. Deep search sheet also filters MyAnimeList/AniList results by year, season, format, status, min score, source, country, studio, and multiple genres.
- **Themes & Custom Theme Builder** - 28 built-in dark and light themes including Eclipse (Graphite and Pearl), plus a 4-color custom theme builder with corner radius controls, JSON import/export, and cached font pairings.
- **Multi-Provider AI (Optional)** - Connect Gemini, Groq, or any OpenAI-compatible custom endpoint and model ID. Chat globally or per anime title with saved history, Pick For Me recommendations, and optional web search grounding (Gemini Search, Groq built-in search, or Firecrawl).
- **News Radar & Creator Updates** - Live RSS feeds matched against your library (Library Digest), Ask AI panel for upcoming season questions, release schedule watch, and author/creator update lookups.
- **AniList Sync & Exporter** - Built-in AniList exporter for any public profile (MAL XML, CSV, JSON with decimal scores) plus two-way AniList OAuth sync with a diff preview before changes apply.
- **Themed HTML Detail Card** - Save any anime or manga detail page as a standalone styled HTML file matching your current theme along with formatted markdown notes and clickable spoilers.
- **Community Links Hub** - Attach Reddit, X, and custom links directly to title cards or organize general feeds with pinned favorites.
- **Rich Markdown Notes & Spoilers** - Bold/italic text, line spacing, task checklists, inline spoilers, and collapsible `<details><summary>` spoiler cards. See **[Markdown Formatting Guide](MARKDOWN_GUIDE.md)**.
- **Analytics & Watch Time Insights** - Active watch/read hours (excludes planned/0 progress items), genre and score distributions, top studios, and shareable stats cards.
- **Airing Schedule Notifications** - Episode countdowns (`in 2h 45m`, `Today at 8:00 PM`), urgent (<3h) alerts, browser desktop notifications, and smart reappearance when the next episode airs.
- **PIN Lock & Security** - Built-in 4-digit device PIN lock for private libraries and notes. API keys are encrypted at rest with AES-256-GCM.

---

## Getting Started

### 1. Create an Account
1. Visit [koka.pages.dev](https://koka.pages.dev) and sign in.
2. If registration is enabled, enter your email and password to create an account.
3. Start building your library.

### 2. Configure AI Features (Optional)
**Option A: Bring your own AI provider**
1. Go to Settings -> AI Provider.
2. Pick Gemini, Groq, or Custom (any OpenAI-compatible endpoint).
3. Paste your API key, pick a model (and optional web search engine like Groq built-in or Firecrawl).
4. Keys are encrypted and stored safely on Cloudflare D1.

**Option B: Skip AI**
- The app works fully without AI. Tracking, custom tags, themes, AniList sync/export, HTML cards, and community links are always available.

> **Note:** API keys are encrypted at rest using AES-256-GCM (`KOKA_ENCRYPTION_KEY`) and are never exposed to other users.

### 3. Add Custom Tags & Search
**Add via Title Details**
- Open any anime/manga detail page (`/anime/$id`).
- Under Custom Tags, click `+ Add tag` and type a tag (e.g., `fav`, `must-watch`).

**Filter in Library**
- Type `#fav` or `fav` in the library search bar, or tap any active tag pill above the filter row.

### 4. Airing Schedule Notifications
- Click the Bell icon in the top header to open the airing schedule dropdown.
- View countdowns (`in 2h 45m`, `Today at 8:00 PM`) and urgent (<3h) alerts.
- Click `Enable Browser Desktop Alerts` for native desktop notifications.
- Dismissed alerts automatically come back when the next episode is announced (`animeId:episode` keys).

### 5. Quick Tips
- **Status Tabs:** Filter by Watching, Rewatching, Planned, Completed, On Hold, or Dropped.
- **Save HTML:** Tap `Save` on any detail page to export a themed offline HTML card with your notes.
- **AniList Export/Sync:** Export any public AniList profile to XML/CSV/JSON or run two-way OAuth sync from Settings.
- **Clear AI History:** Clear chat per title, inside the global chat panel, or use "Clear All Chat" in Settings.

---

## Install as App

### Install Android App (APK)
Smooth android wrapper app  
[Check The Latest Release](https://github.com/editinghero/Koka/releases/)

*Features of apk better than pwa-*
- Status Bar Changes Colour With Theme
- Notification Work And Check Every 1.5hr and Don't Check At Night Time From 1am to 7am, (better battery) so no need to open app to get notifications
- Pin lock more secure than website
- monochrome(material you) Android icon
- Better Haptics With Different Level Of Feedback

**or**

### Install as PWA (no need to install apk)
**On Desktop:**
- Click the install icon in your browser's address bar to add Koka to your desktop/dock.

**On Mobile:**
- Tap your browser's menu and select "Add to Home Screen" or "Install App".

---

## Security & Privacy
- **Encrypted API Keys:** Gemini, Groq, and custom keys encrypted at rest with AES-256-GCM.
- **Edge Computing:** Runs on Cloudflare Pages Workers & Cloudflare D1.
- **PIN Protection:** Built-in 4-digit PIN lock secures your library and notes locally.
- **No Tracking:** Your viewing habits stay private.

---

## Need Help?
**Can't find a series?**
- Search by the full AniList title or check [anilist.co](https://anilist.co).

**AI Features not working?**
- Check your API key, endpoint URL (if using Custom), and selected model in Settings.

---

## For Developers

### Tech Stack
- **Frontend:** React 19, TanStack Router, TanStack Query, Tailwind CSS 4
- **Backend:** Cloudflare Workers, TanStack Start SSR, h3
- **Database:** Cloudflare D1 (Serverless SQLite)
- **APIs:** AniList GraphQL API, Gemini / Groq / OpenAI-compatible AI

### Quick Setup
```bash
npm install
npm run dev
```

### Database Setup
1. Create database:
```bash
npx wrangler d1 create koka
```
2. Update `wrangler.toml`:
```toml
name = "koka"
compatibility_date = "2026-02-24"
compatibility_flags = ["nodejs_compat"]
pages_build_output_dir = "dist/client"

[[d1_databases]]
binding = "DB"
database_name = "koka"
database_id = "your-database-id-here"
```
3. Push schema:
```bash
npx wrangler d1 execute koka --local --file=docs/d1-schema.sql
npx wrangler d1 execute koka --remote --file=docs/d1-schema.sql
```

### Deploy to Cloudflare Pages
```bash
npm run build
npx wrangler pages deploy
```

### Environment Variables
`.dev.vars`:
```env
SESSION_SECRET=your-32-char-random-session-secret
KOKA_ENCRYPTION_KEY=your-32-char-random-encryption-key
ALLOW_SIGNUPS=false
```

### Database Management
```bash
npx wrangler d1 execute koka --command="SELECT * FROM users" --local
npx wrangler d1 execute koka --command="SELECT * FROM users" --remote
npx wrangler d1 export koka --output=backup.sql --remote
```

### Project Structure
```text
src/
  components/            React UI components & panels
    AiPanel.tsx
    AnimeCard.tsx
    AppShell.tsx
    AuthScreen.tsx
    ChatPanel.tsx
    NotificationsDropdown.tsx
    SplashScreen.tsx
    landing/             Landing page components
  lib/                   Application logic & store
    anilist.ts           AniList GraphQL client
    auth.functions.ts    Authentication server functions
    chat-storage.ts      Persistent AI chat history helper
    data.functions.ts    Database RPC server functions
    gemini.ts            AI & Search Grounding client
    store.ts             Client state management
    types.ts             TypeScript definitions
  routes/                TanStack Router pages
    __root__.tsx
    index.tsx
    landing.tsx
    library.tsx
    news.tsx
    insights.tsx
    settings.tsx
    anime.$id.tsx
  server.ts              Cloudflare Workers SSR entry point & static asset fallback
```

---

**Built for anime and manga fans**  
[Report an Issue](https://github.com/editinghero/koka/issues) • [Request a Feature](https://github.com/editinghero/koka/issues/new)
