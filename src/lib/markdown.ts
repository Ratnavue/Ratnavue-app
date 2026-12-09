// The small part of Markdown that store text boxes (descriptions, home and
// about page text...) can use. Pure, and never HTML: RichText draws the result
// as React elements, so nothing typed can become markup or script.
//
//   # Heading / ## Heading / ### Heading
//   **bold**  *italic*  ~~struck~~  [words](https://link)
//   - bullet           1. numbered          > quote          ---
//
// Plain text reads as before: a line break stays a line break, and a blank
// line starts a new paragraph. A \ before a mark shows the mark itself.

export type Inline =
  | { type: "text"; text: string }
  | { type: "strong" | "em" | "del"; children: Inline[] }
  | { type: "link"; href: string; children: Inline[] }
  | { type: "br" };

export type Block =
  | { type: "p"; children: Inline[] }
  | { type: "h"; level: 1 | 2 | 3; children: Inline[] }
  | { type: "ul" | "ol"; items: Inline[][]; start?: number }
  | { type: "quote"; children: Inline[] }
  | { type: "hr" };

const HEADING = /^(#{1,3})\s+(.*)$/;
const BULLET = /^\s*[-*+]\s+(.*)$/;
const NUMBERED = /^\s*(\d{1,4})[.)]\s+(.*)$/;
const QUOTE = /^>\s?(.*)$/;
const RULE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;

const startsBlock = (line: string) => HEADING.test(line) || BULLET.test(line) || NUMBERED.test(line) || QUOTE.test(line) || RULE.test(line);

/** Only links a visitor can safely follow: the web, email, phone, or a page of this site. */
export function safeHref(href: string): string | null {
  const h = href.trim();
  if (/^(https?:\/\/|mailto:|tel:)/i.test(h)) return h;
  if (/^\/(?!\/)/.test(h) || h.startsWith("#")) return h;
  if (/^www\./i.test(h)) return `https://${h}`;
  return null;
}

// Earliest of: an escaped mark, **bold**, ~~struck~~, *italic*, [text](link).
const INLINE = /\\([\\*_~[\]()#>`-])|\*\*(?=\S)([\s\S]+?)\*\*|~~(?=\S)([\s\S]+?)~~|\*(?=[^\s*])([\s\S]*?[^\s\\])\*|\[([^\]\n]+)\]\(([^)\s]+)\)/;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const pushText = (t: string) => {
    if (!t) return;
    const parts = t.split("\n");
    parts.forEach((part, i) => {
      if (i > 0) out.push({ type: "br" });
      if (!part) return;
      const last = out.at(-1);
      if (last?.type === "text") last.text += part;
      else out.push({ type: "text", text: part });
    });
  };
  let rest = text;
  while (rest) {
    const m = INLINE.exec(rest);
    if (!m) {
      pushText(rest);
      break;
    }
    pushText(rest.slice(0, m.index));
    const [whole, escaped, bold, struck, italic, linkText, href] = m;
    if (escaped !== undefined) pushText(escaped);
    else if (bold !== undefined) out.push({ type: "strong", children: parseInline(bold) });
    else if (struck !== undefined) out.push({ type: "del", children: parseInline(struck) });
    else if (italic !== undefined) out.push({ type: "em", children: parseInline(italic) });
    else {
      const safe = safeHref(href);
      if (safe) out.push({ type: "link", href: safe, children: parseInline(linkText) });
      else pushText(linkText);
    }
    rest = rest.slice(m.index + whole.length);
  }
  return out;
}

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    let m: RegExpMatchArray | null;
    if (RULE.test(line)) {
      blocks.push({ type: "hr" });
      i++;
    } else if ((m = line.match(HEADING))) {
      blocks.push({ type: "h", level: m[1].length as 1 | 2 | 3, children: parseInline(m[2].trim()) });
      i++;
    } else if (BULLET.test(line)) {
      const items: Inline[][] = [];
      while (i < lines.length && (m = lines[i].match(BULLET))) {
        items.push(parseInline(m[1]));
        i++;
      }
      blocks.push({ type: "ul", items });
    } else if ((m = line.match(NUMBERED))) {
      const start = Number(m[1]);
      const items: Inline[][] = [];
      while (i < lines.length && (m = lines[i].match(NUMBERED))) {
        items.push(parseInline(m[2]));
        i++;
      }
      blocks.push({ type: "ol", items, start: start === 1 ? undefined : start });
    } else if (QUOTE.test(line)) {
      const quoted: string[] = [];
      while (i < lines.length && (m = lines[i].match(QUOTE))) {
        quoted.push(m[1]);
        i++;
      }
      blocks.push({ type: "quote", children: parseInline(quoted.join("\n")) });
    } else {
      const para: string[] = [];
      while (i < lines.length && lines[i].trim() && (para.length === 0 || !startsBlock(lines[i]))) {
        para.push(lines[i]);
        i++;
      }
      blocks.push({ type: "p", children: parseInline(para.join("\n")) });
    }
  }
  return blocks;
}

const inlinePlain = (nodes: Inline[]): string =>
  nodes.map((n) => (n.type === "text" ? n.text : n.type === "br" ? " " : inlinePlain(n.children))).join("");

/** The words without the marks: for search results, page descriptions for
 * search engines and other places that show plain text. */
export function markdownToPlain(source: string | null | undefined): string {
  if (!source) return "";
  return parseMarkdown(source)
    .map((b) => {
      if (b.type === "hr") return "";
      if ("items" in b) return b.items.map(inlinePlain).join(", ");
      return inlinePlain(b.children);
    })
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}
