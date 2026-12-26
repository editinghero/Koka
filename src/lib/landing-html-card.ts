export type SampleCardInput = {
  title: string;
  format: string;
  episodes: string;
  score: string;
  status: string;
  genres: string;
  synopsis: string;
  noteSummary: string;
  spoilerTitle: string;
  spoilerBody: string;
  bg: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  border: string;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildThemedHtmlCard(input: SampleCardInput): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(input.title)} — Koka Card</title>
  <style>
    :root {
      --bg: ${input.bg};
      --surface: ${input.surface};
      --text: ${input.text};
      --muted: ${input.muted};
      --accent: ${input.accent};
      --border: ${input.border};
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      padding: 36px 20px;
      background: var(--bg);
      color: var(--text);
      font-family: system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
      display: flex;
      justify-content: center;
      align-items: flex-start;
    }
    .card {
      width: 100%;
      max-width: 720px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 24px;
      padding: 32px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.25);
    }
    .kicker {
      font-size: 12px;
      color: var(--muted);
      letter-spacing: 0.02em;
    }
    h1 {
      margin: 8px 0 12px;
      font-size: 30px;
      line-height: 1.15;
    }
    .stats {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      padding: 14px 0;
      border-top: 1px solid var(--border);
      border-bottom: 1px solid var(--border);
      font-size: 13px;
      color: var(--muted);
    }
    .stats strong { color: var(--accent); }
    .section { margin-top: 24px; }
    .section h2 {
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
      margin: 0 0 10px;
    }
    p { line-height: 1.65; margin: 0; color: var(--text); font-size: 15px; }
    .notes {
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 20px;
    }
    details {
      margin-top: 14px;
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 12px 14px;
      background: var(--surface);
    }
    summary {
      cursor: pointer;
      font-weight: 600;
      font-size: 14px;
      color: var(--accent);
    }
    details p { margin-top: 8px; font-size: 14px; color: var(--muted); }
    footer {
      margin-top: 28px;
      padding-top: 16px;
      border-top: 1px solid var(--border);
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      color: var(--muted);
    }
  </style>
</head>
<body>
  <article class="card">
    <div class="kicker">${escapeHtml(input.format)} · ${escapeHtml(input.genres)}</div>
    <h1>${escapeHtml(input.title)}</h1>
    <div class="stats">
      <span>Score: <strong>${escapeHtml(input.score)}</strong></span>
      <span>Progress: <strong>${escapeHtml(input.episodes)}</strong></span>
      <span>Status: <strong>${escapeHtml(input.status)}</strong></span>
    </div>
    <div class="section">
      <h2>Synopsis</h2>
      <p>${escapeHtml(input.synopsis)}</p>
    </div>
    <div class="section notes">
      <h2>Your Personal Notes</h2>
      <p>${escapeHtml(input.noteSummary)}</p>
      <details>
        <summary>${escapeHtml(input.spoilerTitle)}</summary>
        <p>${escapeHtml(input.spoilerBody)}</p>
      </details>
    </div>
    <footer>
      <span>koka.pages.dev</span>
      <span>Exported with active theme</span>
    </footer>
  </article>
</body>
</html>`;
}

export function downloadSampleHtmlCard(input: SampleCardInput) {
  const html = buildThemedHtmlCard(input);
  const slug = input.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${slug || "anime"}-koka-card.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
