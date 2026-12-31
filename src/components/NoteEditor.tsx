import { useEffect, useRef, useState } from "react";
import {
  Bold,
  Italic,
  Sparkles,
  Strikethrough,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Code,
  Code2,
  Link2,
  Table,
  Minus,
  CornerDownLeft,
  EyeOff,
  ListCollapse,
  Eye,
  Pencil,
  Trash2,
} from "lucide-react";
import { Markdown } from "./Markdown";
import { Button } from "@/components/ui/button";
import { useNotes } from "@/lib/store";
import type { MediaType } from "@/lib/types";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface ToolItem {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  wrap: [string, string];
  defaultText?: string;
}

const TOOL_GROUPS: { name: string; tools: ToolItem[] }[] = [
  {
    name: "Text style",
    tools: [
      { icon: Bold, label: "Bold (**text**)", wrap: ["**", "**"], defaultText: "bold text" },
      { icon: Italic, label: "Italic (*text*)", wrap: ["*", "*"], defaultText: "italic text" },
      { icon: Sparkles, label: "Bold & Italic (***text***)", wrap: ["***", "***"], defaultText: "bold italic" },
      { icon: Strikethrough, label: "Strikethrough (~~text~~)", wrap: ["~~", "~~"], defaultText: "strike text" },
      { icon: Code, label: "Inline code (`code`)", wrap: ["`", "`"], defaultText: "code" },
    ],
  },
  {
    name: "Headings",
    tools: [
      { icon: Heading1, label: "Heading 1 (# title)", wrap: ["\n# ", "\n"], defaultText: "Heading 1" },
      { icon: Heading2, label: "Heading 2 (## title)", wrap: ["\n## ", "\n"], defaultText: "Heading 2" },
      { icon: Heading3, label: "Heading 3 (### title)", wrap: ["\n### ", "\n"], defaultText: "Heading 3" },
      { icon: Heading4, label: "Heading 4 (#### title)", wrap: ["\n#### ", "\n"], defaultText: "Heading 4" },
    ],
  },
  {
    name: "Lists",
    tools: [
      { icon: List, label: "Bullet list (- item)", wrap: ["\n- ", ""], defaultText: "List item" },
      { icon: ListOrdered, label: "Numbered list (1. item)", wrap: ["\n1. ", ""], defaultText: "List item" },
      { icon: CheckSquare, label: "Task checklist (- [ ] task)", wrap: ["\n- [ ] ", ""], defaultText: "Task" },
    ],
  },
  {
    name: "Blocks & Structure",
    tools: [
      { icon: Quote, label: "Quote (> quote)", wrap: ["\n> ", "\n"], defaultText: "Quote text" },
      { icon: Code2, label: "Code block (```)", wrap: ["\n```\n", "\n```\n"], defaultText: "code block" },
      {
        icon: Table,
        label: "Table",
        wrap: ["\n\n| Column 1 | Column 2 |\n| :--- | :--- |\n| Item 1 | Item 2 |\n\n", ""],
      },
      { icon: Minus, label: "Divider line (---)", wrap: ["\n\n---\n\n", ""] },
      { icon: CornerDownLeft, label: "Line break (<br>)", wrap: ["<br>\n", ""] },
    ],
  },
  {
    name: "Interactive",
    tools: [
      { icon: Link2, label: "Link ([text](url))", wrap: ["[", "](https://)"], defaultText: "link text" },
      {
        icon: ListCollapse,
        label: "Spoiler block (§ title … §)",
        wrap: ["\n§ Spoiler\n", "\n§\n"],
        defaultText: "Hidden spoiler notes...",
      },
      {
        icon: EyeOff,
        label: "Inline spoiler (||text||)",
        wrap: ["||", "||"],
        defaultText: "hidden text",
      },
    ],
  },
];

function formatLastEdited(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function NoteEditor({
  animeId,
  title,
  mediaType = "ANIME",
  fullPage = false,
  className,
}: {
  animeId: number;
  title: string;
  mediaType?: MediaType;
  fullPage?: boolean;
  className?: string;
}) {
  const { notes, saveNote, removeNote } = useNotes(mediaType);
  const existing = notes.find((n) => n.animeId === animeId);
  const [body, setBody] = useState(existing?.body ?? "");
  const [lastEdited, setLastEdited] = useState<number | null>(
    existing?.updatedAt ?? null,
  );
  /** Notes open in reading mode; switch to Edit to write. */
  const [preview, setPreview] = useState(true);
  const ref = useRef<HTMLTextAreaElement>(null);
  const saved = useRef(existing?.body ?? "");

  useEffect(() => {
    setBody(existing?.body ?? "");
    saved.current = existing?.body ?? "";
    setLastEdited(existing?.updatedAt ?? null);
    setPreview(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animeId, mediaType]);

  // Clear the editor when its note is deleted from outside (e.g. on removal).
  const noteKey = `${mediaType}:${animeId}`;
  const hadNote = useRef(existing ? noteKey : null);
  useEffect(() => {
    if (existing) {
      hadNote.current = noteKey;
    } else if (hadNote.current === noteKey) {
      hadNote.current = null;
      setBody("");
      saved.current = "";
      setLastEdited(null);
    }
  }, [existing, noteKey]);

  useEffect(() => {
    if (existing?.updatedAt && existing.updatedAt !== lastEdited) {
      setLastEdited(existing.updatedAt);
    }
  }, [existing?.updatedAt, lastEdited]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (body === saved.current) return;
      saved.current = body;
      const now = Date.now();
      setLastEdited(now);
      saveNote({
        animeId,
        mediaType,
        title,
        body,
        tags: [],
        updatedAt: now,
      });
    }, 700);
    return () => clearTimeout(t);
  }, [body, animeId, title, mediaType, saveNote]);

  function apply(before: string, after: string, defaultText = "") {
    if (preview) {
      setPreview(false);
      setTimeout(() => {
        const el = ref.current;
        if (!el) return;
        const s = body.length;
        const insertText = defaultText || "";
        const cleanBefore =
          s > 0 && !body.endsWith("\n") && before.startsWith("\n")
            ? (before.startsWith("\n\n") ? "\n\n" : "\n") +
              before.replace(/^\n+/, "")
            : before;
        const next = body + cleanBefore + insertText + after;
        setBody(next);
        requestAnimationFrame(() => {
          el.focus();
          el.selectionStart = s + cleanBefore.length;
          el.selectionEnd = s + cleanBefore.length + insertText.length;
        });
      }, 50);
      return;
    }

    const el = ref.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const selected = body.slice(s, e);
    const inner = selected || defaultText;

    // Clean leading newline if at start of textarea
    let effectiveBefore = before;
    if (s === 0 && effectiveBefore.startsWith("\n")) {
      effectiveBefore = effectiveBefore.replace(/^\n+/, "");
    } else if (
      s > 0 &&
      !body.slice(0, s).endsWith("\n") &&
      effectiveBefore.startsWith("\n")
    ) {
      effectiveBefore =
        (effectiveBefore.startsWith("\n\n") ? "\n\n" : "\n") +
        effectiveBefore.replace(/^\n+/, "");
    }

    const next =
      body.slice(0, s) + effectiveBefore + inner + after + body.slice(e);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      if (selected) {
        el.selectionStart = s + effectiveBefore.length;
        el.selectionEnd = s + effectiveBefore.length + inner.length;
      } else if (defaultText) {
        el.selectionStart = s + effectiveBefore.length;
        el.selectionEnd = s + effectiveBefore.length + defaultText.length;
      } else {
        el.selectionStart = s + effectiveBefore.length;
        el.selectionEnd = s + effectiveBefore.length;
      }
    });
  }

  return (
    <section className={cn("panel overflow-hidden flex flex-col", fullPage && "min-h-[calc(100vh-180px)]", className)}>
      <div className="flex flex-wrap items-center gap-1 border-b border-border p-1.5 bg-secondary/20">
        {TOOL_GROUPS.map((group, gIdx) => (
          <div key={group.name} className="flex items-center gap-0.5">
            {group.tools.map((t) => (
              <button
                key={t.label}
                type="button"
                title={t.label}
                aria-label={t.label}
                onClick={() => apply(t.wrap[0], t.wrap[1], t.defaultText)}
                className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-all duration-150 hover:bg-secondary hover:text-foreground active:scale-90"
              >
                <t.icon className="h-3.5 w-3.5" />
              </button>
            ))}
            {gIdx < TOOL_GROUPS.length - 1 && (
              <div className="mx-1 h-3.5 w-px bg-border/60" />
            )}
          </div>
        ))}
        <div className="ml-auto flex items-center gap-1">
          {existing && (existing.body.trim() || existing.tags?.length) ? (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs text-muted-foreground hover:text-destructive"
              title="Delete note"
              onClick={() => {
                if (confirm(`Delete note for "${title}"?`)) {
                  removeNote(animeId, mediaType);
                  setBody("");
                  saved.current = "";
                  setLastEdited(null);
                  toast.success("Note deleted");
                }
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => setPreview((p) => !p)}
          >
            {preview ? (
              <>
                <Pencil className="h-3.5 w-3.5" /> Edit
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" /> Preview
              </>
            )}
          </Button>
        </div>
      </div>

      {preview ? (
        <div className={cn("min-h-[220px] p-4", fullPage && "flex-1 min-h-[calc(100vh-270px)] overflow-y-auto")}>
          {body.trim() ? (
            <Markdown>{body}</Markdown>
          ) : (
            <p className="text-sm text-muted-foreground">
              Nothing written yet.
            </p>
          )}
        </div>
      ) : (
        <textarea
          ref={ref}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={
            "## Thoughts\n\n- episode 4 was the turning point\n- [ ] rewatch the OP"
          }
          className={cn("min-h-[220px] w-full resize-y bg-transparent p-4 font-mono text-[13px] leading-relaxed outline-none", fullPage && "flex-1 min-h-[calc(100vh-270px)] resize-none")}
        />
      )}

      <div className="flex items-center justify-between border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
        <span>
          {lastEdited ? (
            <>Last edited {formatLastEdited(lastEdited)}</>
          ) : (
            <>New note</>
          )}
        </span>
        <span className="flex items-center gap-1.5 text-[10px]">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Autosaved
        </span>
      </div>
    </section>
  );
}
