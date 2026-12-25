import { createServerFn } from "@tanstack/react-start";
import type { NewsArticle, NewsFetchResponse } from "./types";
import { getSourceById, NEWS_SOURCES } from "./sources";
import { parseRssFeed } from "./parser";
import { deduplicateArticles } from "./dedupe";
import { filterAndSortArticles } from "./filter";

const DEFAULT_HEADERS = {
  "User-Agent": "KokaRSSReader/1.0",
  "Accept":
    "application/rss+xml, application/xml, text/xml, application/atom+xml, */*",
};

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Accept":
    "application/rss+xml, application/xml, text/xml, application/atom+xml, text/html, */*",
  "Cache-Control": "no-cache",
};

async function fetchXml(url: string, headers: Record<string, string>) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 7500);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers,
    });
    if (!res.ok) {
      return { ok: false as const, status: res.status, text: "" };
    }
    return { ok: true as const, status: res.status, text: await res.text() };
  } finally {
    clearTimeout(timeoutId);
  }
}

export const fetchNewsFeed = createServerFn({ method: "POST" })
  .inputValidator(
    (data: { sourceIds?: string[]; maxAgeDays?: number }) => data,
  )
  .handler(async ({ data }): Promise<NewsFetchResponse> => {
    const requestedIds =
      data?.sourceIds && data.sourceIds.length > 0
        ? data.sourceIds
        : NEWS_SOURCES.filter((s) => s.defaultEnabled).map((s) => s.id);
    const maxAgeDays =
      typeof data?.maxAgeDays === "number" && data.maxAgeDays > 0
        ? Math.min(data.maxAgeDays, 365)
        : 14;
    const sources = requestedIds
      .map((id) => getSourceById(id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));

    const successfulSources: string[] = [];
    const failedSources: string[] = [];
    const allArticles: NewsArticle[] = [];

    const results = await Promise.allSettled(
      sources.map(async (source) => {
        let fetched = await fetchXml(source.url, DEFAULT_HEADERS);
        if (!fetched.ok && (fetched.status === 403 || fetched.status === 406)) {
          fetched = await fetchXml(source.url, BROWSER_HEADERS);
        }
        if (!fetched.ok) {
          throw { sourceId: source.id, error: new Error(`HTTP ${fetched.status}`) };
        }
        const parsed = parseRssFeed(fetched.text, source.id, source.name);
        return { sourceId: source.id, articles: parsed };
      }),
    );

    for (let i = 0; i < results.length; i++) {
      const result = results[i];
      const source = sources[i];
      if (!result || !source) continue;
      if (result.status === "fulfilled") {
        successfulSources.push(result.value.sourceId);
        allArticles.push(...result.value.articles);
      } else {
        failedSources.push(source.id);
      }
    }

    const freshArticles = filterAndSortArticles(
      allArticles,
      maxAgeDays * 24 * 60 * 60 * 1000,
    );
    const deduplicated = deduplicateArticles(freshArticles);

    return {
      articles: deduplicated,
      successfulSources,
      failedSources,
    };
  });
