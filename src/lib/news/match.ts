import type { AnimeMedia, MediaStaff } from "@/lib/types";
import type { NewsArticle } from "./types";

export type MatchTarget = {
  id: string;
  label: string;
  terms: string[];
};

export type MatchedArticle = {
  article: NewsArticle;
  matchedLabels: string[];
};

const CJK_REGEX = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/;

const CREATOR_ROLE_INCLUDE =
  /(original\s*creator|original\s*story|original\s*author|original\s*concept|original\s*work|original\s*manga|original\s*novel|story\s*&\s*art|story\s*and\s*art|\bstory\b|\bauthor\b|\bwriter\b|\bcreator\b|\bart\b|\bartist\b|character\s*design\s*\(original\)|original\s*character\s*design|illustrator|illustration)/i;

const CREATOR_ROLE_EXCLUDE =
  /(voice|seiyuu|director|assistant|producer|editor|supervisor|key\s*animation|in-between|color|background\s*art|art\s*director|concept\s*art|layout|theme\s*song|music|composer|sound|mixing|recording|photography|compositing|editing|cgi|3d|vfx|prop|mechanical|sub-character|monster|script|series\s*composition|episode|screenplay|storyboard|planning|production|manager|publicity|promotion|licensing|translation|lettering|typesetting|chief\s*animation|animation\s*director)/i;

export function isCreatorOrArtistRole(role: string): boolean {
  const cleaned = role.trim();
  if (!cleaned) return false;
  if (CREATOR_ROLE_EXCLUDE.test(cleaned)) {
    if (/^original\s+(creator|story|author|work|character\s+design)/i.test(cleaned)) {
      return true;
    }
    if (/^story\s*(&|and)\s*art/i.test(cleaned)) {
      return true;
    }
    return false;
  }
  return CREATOR_ROLE_INCLUDE.test(cleaned);
}

export function filterCreatorStaff(staff: MediaStaff[] | undefined): MediaStaff[] {
  if (!staff?.length) return [];
  const seen = new Set<string>();
  const creators: MediaStaff[] = [];
  for (const person of staff) {
    if (!isCreatorOrArtistRole(person.role)) continue;
    const key = `${person.id}:${person.name.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    creators.push(person);
  }
  creators.sort((a, b) => {
    const score = (role: string) => {
      if (/original\s*(creator|story|author|work)/i.test(role)) return 0;
      if (/story\s*(&|and)\s*art/i.test(role)) return 1;
      if (/story|author|writer|creator/i.test(role)) return 2;
      if (/original\s*character\s*design/i.test(role)) return 3;
      return 4;
    };
    return score(a.role) - score(b.role);
  });
  return creators;
}

function normalizeText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function expandNameVariants(name: string): string[] {
  const out = new Set<string>();
  const cleaned = name.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\u3000/g, " ").trim();
  if (!cleaned) return [];
  out.add(cleaned);
  const isCjk = CJK_REGEX.test(cleaned);
  const parts = cleaned.split(/[\s\u30fb\u00b7]+/).filter(Boolean);
  if (parts.length === 2 && !isCjk) {
    out.add(`${parts[1]} ${parts[0]}`);
  }
  if (isCjk && parts.length > 1) {
    out.add(parts.join(""));
  }
  return [...out];
}

export function buildMediaMatchTarget(media: AnimeMedia): MatchTarget {
  const rawTerms = [
    media.title,
    media.englishTitle,
    media.romajiTitle,
    media.titleNative,
    ...(media.synonyms ?? []),
  ].filter((t): t is string => Boolean(t && t.trim()));

  const unique = new Set<string>();
  for (const term of rawTerms) {
    const t = term.trim();
    const isCjk = CJK_REGEX.test(t);
    if (isCjk ? t.length >= 2 : t.length >= 3) {
      unique.add(t);
    }
    const base = t.split(":")[0]?.trim();
    if (base && base !== t && (CJK_REGEX.test(base) ? base.length >= 2 : base.length >= 5)) {
      unique.add(base);
    }
  }

  return {
    id: String(media.id),
    label: media.title,
    terms: [...unique],
  };
}

export function buildCreatorMatchTarget(person: MediaStaff): MatchTarget {
  const unique = new Set<string>();
  for (const variant of expandNameVariants(person.name)) {
    if (CJK_REGEX.test(variant) ? variant.length >= 2 : variant.length >= 3) {
      unique.add(variant);
    }
  }
  if (person.native) {
    for (const variant of expandNameVariants(person.native)) {
      if (variant.length >= 2) {
        unique.add(variant);
      }
    }
  }
  return {
    id: String(person.id),
    label: person.name,
    terms: [...unique],
  };
}

export function matchesTerm(haystackRaw: string, haystackNorm: string, termRaw: string): boolean {
  const term = termRaw.trim();
  if (!term) return false;
  if (CJK_REGEX.test(term)) {
    const compactTerm = term.replace(/\s+/g, "");
    if (compactTerm.length < 2) return false;
    return haystackRaw.includes(term) || haystackRaw.replace(/\s+/g, "").includes(compactTerm);
  }
  const termNorm = normalizeText(term);
  if (termNorm.length < 3) return false;
  if (termNorm.includes(" ") || termNorm.length >= 6) {
    const pattern = new RegExp(`(^|\\s)${escapeRegex(termNorm)}(?=\\s|$)`);
    return pattern.test(haystackNorm);
  }
  const pattern = new RegExp(`\\b${escapeRegex(termNorm)}\\b`);
  return pattern.test(haystackNorm);
}

export function filterArticlesByDateAndSources(
  articles: NewsArticle[],
  opts: {
    from?: string;
    to?: string;
    sourceIds?: string[];
    query?: string;
  } = {},
): NewsArticle[] {
  const fromTs = opts.from ? new Date(`${opts.from}T00:00:00`).getTime() : null;
  const toTs = opts.to ? new Date(`${opts.to}T23:59:59.999`).getTime() : null;
  const sourceSet =
    opts.sourceIds && opts.sourceIds.length > 0 ? new Set(opts.sourceIds) : null;
  const q = opts.query?.trim().toLowerCase() ?? "";

  return articles.filter((article) => {
    if (sourceSet && !sourceSet.has(article.sourceId)) return false;
    const pubTs = new Date(article.publishedAt).getTime();
    if (fromTs !== null && !Number.isNaN(fromTs) && (Number.isNaN(pubTs) || pubTs < fromTs)) {
      return false;
    }
    if (toTs !== null && !Number.isNaN(toTs) && (Number.isNaN(pubTs) || pubTs > toTs)) {
      return false;
    }
    if (q) {
      const hay = `${article.title} ${article.description ?? ""} ${article.sourceName} ${article.category ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function matchArticlesByTargets(
  articles: NewsArticle[],
  targets: MatchTarget[],
  opts: {
    from?: string;
    to?: string;
    sourceIds?: string[];
    query?: string;
  } = {},
): MatchedArticle[] {
  if (!targets.length) return [];
  const filtered = filterArticlesByDateAndSources(articles, opts);
  const results: MatchedArticle[] = [];

  for (const article of filtered) {
    const rawHay = `${article.title} ${article.description ?? ""} ${article.category ?? ""}`;
    const normHay = normalizeText(rawHay);
    const matchedLabels: string[] = [];

    for (const target of targets) {
      if (target.terms.some((term) => matchesTerm(rawHay, normHay, term))) {
        matchedLabels.push(target.label);
      }
    }

    if (matchedLabels.length > 0) {
      results.push({ article, matchedLabels });
    }
  }

  return results;
}
