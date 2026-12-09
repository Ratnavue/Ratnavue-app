"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode, type TextareaHTMLAttributes } from "react";
import { Bold, Heading2, Italic, Link2, List, ListOrdered, Minus, Quote, Strikethrough } from "lucide-react";
import { Textarea } from "@/components/ui/Field";
import { RichText } from "@/components/ui/RichText";
import { cn } from "@/lib/utils";

/** Replaces the selection, keeping the browser's undo, and lets React's
 * onChange hear it like typing. */
function replaceSelection(el: HTMLTextAreaElement, start: number, end: number, text: string, selectFrom: number, selectTo: number) {
  el.focus();
  el.setSelectionRange(start, end);
  let done = false;
  try {
    done = document.execCommand?.("insertText", false, text) ?? false;
  } catch {
    done = false;
  }
  if (!done) {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    setter?.call(el, el.value.slice(0, start) + text + el.value.slice(end));
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }
  el.setSelectionRange(selectFrom, selectTo);
}

/** **x**, *x*, ~~x~~ around the selection, or off again if it's already there. */
function wrap(el: HTMLTextAreaElement, mark: string, placeholder: string) {
  const { selectionStart: s, selectionEnd: e, value } = el;
  const selected = value.slice(s, e);
  if (selected.length > 2 * mark.length && selected.startsWith(mark) && selected.endsWith(mark)) {
    const inner = selected.slice(mark.length, -mark.length);
    return replaceSelection(el, s, e, inner, s, s + inner.length);
  }
  if (value.slice(s - mark.length, s) === mark && value.slice(e, e + mark.length) === mark) {
    return replaceSelection(el, s - mark.length, e + mark.length, selected, s - mark.length, e - mark.length);
  }
  const inner = selected || placeholder;
  replaceSelection(el, s, e, mark + inner + mark, s + mark.length, s + mark.length + inner.length);
}

/** "## ", "- ", "1. ", "> " at the start of every selected line, or off again. */
function prefixLines(el: HTMLTextAreaElement, kind: "h" | "ul" | "ol" | "quote") {
  const { selectionStart: s, selectionEnd: e, value } = el;
  const from = value.lastIndexOf("\n", s - 1) + 1;
  const nextBreak = value.indexOf("\n", Math.max(e - (e > s && value[e - 1] === "\n" ? 1 : 0), s));
  const to = nextBreak === -1 ? value.length : nextBreak;
  const lines = value.slice(from, to).split("\n");
  const pattern = { h: /^#{1,3}\s+/, ul: /^\s*[-*+]\s+/, ol: /^\s*\d+[.)]\s+/, quote: /^>\s?/ }[kind];
  // Already on: every line with words in it has the mark (an empty line just gets it).
  const filled = lines.filter((l) => l.trim());
  const on = filled.length > 0 && filled.every((l) => pattern.test(l));
  const next = lines.map((l, i) => {
    if (on) return l.replace(pattern, "");
    if (!l.trim() && lines.length > 1) return l;
    const bare = l.replace(/^(#{1,3}\s+|\s*[-*+]\s+|\s*\d+[.)]\s+|>\s?)/, "");
    return ({ h: "## ", ul: "- ", ol: `${i + 1}. `, quote: "> " }[kind]) + bare;
  });
  const text = next.join("\n");
  replaceSelection(el, from, to, text, from + text.length, from + text.length);
}

function link(el: HTMLTextAreaElement) {
  const { selectionStart: s, selectionEnd: e, value } = el;
  const words = value.slice(s, e) || "link text";
  const text = `[${words}](https://)`;
  // Ready to type or paste the address.
  const at = s + words.length + 3;
  replaceSelection(el, s, e, text, at, at + "https://".length);
}

function rule(el: HTMLTextAreaElement) {
  const { selectionStart: s, selectionEnd: e, value } = el;
  const before = s > 0 && value[s - 1] !== "\n" ? "\n\n" : s > 1 && value[s - 2] !== "\n" ? "\n" : "";
  const text = `${before}---\n\n`;
  replaceSelection(el, s, e, text, s + text.length, s + text.length);
}

type Tool = { label: string; keys?: string; icon: ReactNode; run: (el: HTMLTextAreaElement) => void };

const TOOLS: (Tool | "|")[] = [
  { label: "Bold", keys: "Ctrl+B", icon: <Bold size={15} />, run: (el) => wrap(el, "**", "bold text") },
  { label: "Italic", keys: "Ctrl+I", icon: <Italic size={15} />, run: (el) => wrap(el, "*", "italic text") },
  { label: "Strikethrough", icon: <Strikethrough size={15} />, run: (el) => wrap(el, "~~", "text") },
  "|",
  { label: "Heading", icon: <Heading2 size={15} />, run: (el) => prefixLines(el, "h") },
  { label: "Bulleted list", icon: <List size={15} />, run: (el) => prefixLines(el, "ul") },
  { label: "Numbered list", icon: <ListOrdered size={15} />, run: (el) => prefixLines(el, "ol") },
  { label: "Quote", icon: <Quote size={15} />, run: (el) => prefixLines(el, "quote") },
  { label: "Divider line", icon: <Minus size={15} />, run: rule },
  "|",
  { label: "Link", keys: "Ctrl+K", icon: <Link2 size={15} />, run: link },
];

/** A Textarea with a formatting bar and a preview. What it saves is Markdown
 * (lib/markdown.ts), so it can also be typed by hand; RichText shows it. Same
 * props as Textarea, controlled or not. */
export function RichTextarea({ className, onKeyDown, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const tools = TOOLS.filter((t): t is Tool => t !== "|");

  function keys(e: KeyboardEvent<HTMLTextAreaElement>) {
    onKeyDown?.(e);
    if (e.defaultPrevented || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    const tool = tools.find((t) => t.keys?.endsWith(`+${e.key.toUpperCase()}`));
    if (!tool) return;
    e.preventDefault();
    tool.run(e.currentTarget);
  }

  return (
    <div className="rounded-md border border-border-subtle bg-surface focus-within:border-gold focus-within:ring-2 focus-within:ring-gold/50">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-border-subtle px-1.5 py-1" role="toolbar" aria-label="Formatting">
        {TOOLS.map((t, i) =>
          t === "|" ? (
            <span key={i} className="mx-1 h-4 w-px bg-border-subtle" aria-hidden />
          ) : (
            <button
              key={t.label}
              type="button"
              title={t.keys ? `${t.label} (${t.keys})` : t.label}
              aria-label={t.label}
              disabled={preview !== null || props.disabled || props.readOnly}
              // Keeps the selection in the box.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => ref.current && t.run(ref.current)}
              className="inline-flex size-8 items-center justify-center rounded text-charcoal/70 hover:bg-gold/10 hover:text-charcoal disabled:opacity-40"
            >
              {t.icon}
            </button>
          ),
        )}
        <button
          type="button"
          onClick={() => setPreview(preview === null ? (ref.current?.value ?? "") : null)}
          className="ml-auto rounded px-2.5 py-1 text-xs font-medium text-gold-deep hover:bg-gold/10"
          aria-pressed={preview !== null}
        >
          {preview === null ? "Preview" : "Edit"}
        </button>
      </div>
      {/* Hidden, not removed, while previewing: it still sends its value with the form. */}
      <Textarea
        ref={ref}
        {...props}
        onKeyDown={keys}
        className={cn("rounded-none rounded-b-md border-0 focus:ring-0", preview !== null && "hidden", className)}
      />
      {preview !== null && (
        <div className="min-h-28 px-3.5 py-2.5 text-sm leading-relaxed text-charcoal/80">
          {preview.trim() ? <RichText text={preview} /> : <p className="text-charcoal/50">Nothing to preview yet.</p>}
        </div>
      )}
      <p className="border-t border-border-subtle px-3 py-1.5 text-[11px] text-charcoal/55">
        Select words and use the buttons, or type <code>**bold**</code>, <code>*italic*</code>, <code>## heading</code>, <code>- list</code>, <code>[words](https://link)</code>.
      </p>
    </div>
  );
}
