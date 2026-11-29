/**
 * Koka's two spoiler syntaxes (pure parsing, no React):
 *
 *  1. Block:   a line starting with "§" (optionally followed by a title), then
 *              any markdown, closed by a line that is just "§".
 *                §                       §  Season 2 ending
 *                hidden text      or     hidden text
 *                §                       §
 *              The title defaults to "Spoiler". A closing "§" may also end the
 *              last content line, and "§ one line §" works too. Blocks nest
 *              (inner openers need a title). A "§" that never closes is just text.
 *
 *  2. Inline:  ||hidden text|| inside a line. Formatting inside is allowed.
 *              One space is allowed inside the bars ("|| text ||"); two or more
 *              spaces are not a spoiler. Code is left alone.
 */

export type SectionSegment =
  | { type: "text"; content: string }
  | { type: "spoiler"; summary: string; body: string };

const DEFAULT_SUMMARY = "Spoiler";
const FENCE = /^[ \t]{0,3}(```|~~~)/;
const OPENER = /^[ \t]{0,3}§/;

type Block = { end: number; summary: string; body: string };

function findBlock(lines: string[], start: number): Block | null {
  const head = (lines[start] ?? "").replace(OPENER, "").trim();

  // "§ one line §"
  if (head.length > 1 && head.endsWith("§")) {
    const inner = head.slice(0, -1).trim();
    if (inner) return { end: start, summary: DEFAULT_SUMMARY, body: inner };
  }

  const summary = head.replace(/§+$/, "").trim() || DEFAULT_SUMMARY;
  let depth = 1;
  let inFence = false;
  for (let j = start + 1; j < lines.length; j++) {
    const line = lines[j] ?? "";
    if (FENCE.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const t = line.trim();
    if (t === "§") {
      depth--;
      if (depth === 0) {
        return { end: j, summary, body: lines.slice(start + 1, j).join("\n") };
      }
    } else if (t.startsWith("§")) {
      // nested "§ title" opens a level; "§ one line §" does not
      if (!(t.length > 1 && t.endsWith("§"))) depth++;
    } else if (t.endsWith("§")) {
      depth--;
      if (depth === 0) {
        const last = line.replace(/\s*§\s*$/, "");
        const body = [...lines.slice(start + 1, j), last].join("\n").replace(/\n$/, "");
        return { end: j, summary, body };
      }
    }
  }
  return null; // never closed: leave the text alone
}

/** Split text into plain text and top-level § spoiler blocks (code fences are skipped). */
export function parseSectionSpoilers(text: string): SectionSegment[] {
  if (!text.includes("§")) return [{ type: "text", content: text }];
  const lines = text.split("\n");
  const out: SectionSegment[] = [];
  let buf: string[] = [];
  let inFence = false;
  const flush = () => {
    if (buf.length) out.push({ type: "text", content: buf.join("\n") });
    buf = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (FENCE.test(line)) {
      inFence = !inFence;
      buf.push(line);
      continue;
    }
    if (!inFence && OPENER.test(line)) {
      const block = findBlock(lines, i);
      if (block) {
        flush();
        out.push({ type: "spoiler", summary: block.summary, body: block.body });
        i = block.end;
        continue;
      }
    }
    buf.push(line);
  }
  flush();
  return out.length ? out : [{ type: "text", content: text }];
}

/** For the HTML export: turn top-level § blocks into <details> blocks. */
export function sectionSpoilersToDetails(text: string): string {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return parseSectionSpoilers(text)
    .map((s) =>
      s.type === "text"
        ? s.content
        : `<details><summary>${esc(s.summary)}</summary>\n\n${s.body}\n\n</details>`,
    )
    .join("\n");
}

/* ------------------------------ inline ||spoilers|| ------------------------------ */

type MdNode = {
  type: string;
  value?: string;
  children?: MdNode[];
  data?: Record<string, unknown>;
};

const MARK = "__spoilerMark";

/** Most spaces allowed right inside the bars: "|| text ||" works, "||  text  ||" does not. */
const MAX_EDGE_SPACES = 1;

function leadingSpaces(n: MdNode | undefined): number {
  return n?.type === "text" ? ((n.value ?? "").match(/^\s*/)?.[0].length ?? 0) : 0;
}
function trailingSpaces(n: MdNode | undefined): number {
  return n?.type === "text" ? ((n.value ?? "").match(/\s*$/)?.[0].length ?? 0) : 0;
}
/** True if something visible sits between the bars (not just blanks). */
function hasContent(nodes: MdNode[]): boolean {
  return nodes.some((n) => (n.type === "text" ? /\S/.test(n.value ?? "") : n.type !== MARK));
}
/** Drop the single edge space (and any empty text left over) from a spoiler's content. */
function trimEdges(nodes: MdNode[]): MdNode[] {
  const out = nodes.map((n) => ({ ...n }));
  const first = out[0];
  if (first?.type === "text") first.value = (first.value ?? "").trimStart();
  const last = out[out.length - 1];
  if (last?.type === "text") last.value = (last.value ?? "").trimEnd();
  return out.filter((n) => n.type !== "text" || (n.value ?? "") !== "");
}

function applySpoilers(children: MdNode[]): MdNode[] {
  if (!children.some((c) => c.type === "text" && c.value?.includes("||"))) {
    return children;
  }
  // 1) split text nodes at every "||"
  const tokens: MdNode[] = [];
  for (const c of children) {
    if (c.type === "text" && c.value?.includes("||")) {
      const parts = c.value.split("||");
      parts.forEach((p, i) => {
        if (p) tokens.push({ type: "text", value: p });
        if (i < parts.length - 1) tokens.push({ type: MARK });
      });
    } else {
      tokens.push(c);
    }
  }
  const literal = (n: MdNode): MdNode =>
    n.type === MARK ? { type: "text", value: "||" } : n;

  // 2) pair an opener (followed by content) with the next valid closer
  const out: MdNode[] = [];
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i] as MdNode;
    const next = tokens[i + 1];
    if (
      tok.type === MARK &&
      next &&
      next.type !== MARK &&
      leadingSpaces(next) <= MAX_EDGE_SPACES
    ) {
      let close = -1;
      for (let j = i + 2; j < tokens.length; j++) {
        const prev = tokens[j - 1];
        if (
          tokens[j]?.type === MARK &&
          prev &&
          prev.type !== MARK &&
          trailingSpaces(prev) <= MAX_EDGE_SPACES &&
          hasContent(tokens.slice(i + 1, j))
        ) {
          close = j;
          break;
        }
      }
      if (close !== -1) {
        out.push({
          type: "spoiler",
          children: trimEdges(tokens.slice(i + 1, close).map(literal)),
          data: { hName: "mdspoiler" },
        });
        i = close + 1;
        continue;
      }
    }
    out.push(literal(tok));
    i++;
  }

  // 3) merge neighbouring text nodes
  const merged: MdNode[] = [];
  for (const n of out) {
    const last = merged[merged.length - 1];
    if (n.type === "text" && last?.type === "text") {
      last.value = (last.value ?? "") + (n.value ?? "");
    } else {
      merged.push(n);
    }
  }
  return merged;
}

function visit(node: MdNode) {
  if (!node.children || node.type === "code" || node.type === "inlineCode") return;
  node.children.forEach(visit);
  node.children = applySpoilers(node.children);
}

/** remark plugin: ||text|| becomes a spoiler element (rendered by the Markdown component). */
export function remarkInlineSpoiler() {
  return (tree: MdNode) => visit(tree);
}
