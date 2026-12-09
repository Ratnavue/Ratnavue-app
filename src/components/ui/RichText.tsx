import { Fragment, type ReactNode } from "react";
import Link from "@/components/ui/MarketLink";
import { parseMarkdown, type Inline } from "@/lib/markdown";
import { cn } from "@/lib/utils";

function renderInline(nodes: Inline[]): ReactNode[] {
  return nodes.map((n, i) => {
    switch (n.type) {
      case "text":
        return <Fragment key={i}>{n.text}</Fragment>;
      case "br":
        return <br key={i} />;
      case "strong":
        return <strong key={i} className="font-semibold">{renderInline(n.children)}</strong>;
      case "em":
        return <em key={i}>{renderInline(n.children)}</em>;
      case "del":
        return <del key={i}>{renderInline(n.children)}</del>;
      case "link":
        return n.href.startsWith("/") ? (
          <Link key={i} href={n.href} className="text-gold-deep underline underline-offset-2 hover:text-charcoal">{renderInline(n.children)}</Link>
        ) : (
          <a key={i} href={n.href} className="text-gold-deep underline underline-offset-2 hover:text-charcoal" {...(/^https?:/.test(n.href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
            {renderInline(n.children)}
          </a>
        );
    }
  });
}

/** Text typed into a store text box, with its formatting (see lib/markdown.ts).
 * The size and colour come from className; headings, lists and quotes are
 * styled to sit inside it. */
export function RichText({ text, className }: { text: string | null | undefined; className?: string }) {
  if (!text?.trim()) return null;
  return (
    <div className={cn("[overflow-wrap:anywhere] [&>*+*]:mt-[0.8em]", className)}>
      {parseMarkdown(text).map((b, i) => {
        switch (b.type) {
          case "p":
            return <p key={i}>{renderInline(b.children)}</p>;
          case "h": {
            const size = b.level === 1 ? "text-[1.45em]" : b.level === 2 ? "text-[1.25em]" : "text-[1.1em]";
            const Tag = b.level === 1 ? "h2" : b.level === 2 ? "h3" : "h4";
            return <Tag key={i} className={cn("font-serif leading-snug", size)}>{renderInline(b.children)}</Tag>;
          }
          case "ul":
            return <ul key={i} className="list-disc space-y-1 pl-[1.3em] marker:text-gold-deep">{b.items.map((it, j) => <li key={j}>{renderInline(it)}</li>)}</ul>;
          case "ol":
            return <ol key={i} start={b.start} className="list-decimal space-y-1 pl-[1.5em] marker:text-gold-deep">{b.items.map((it, j) => <li key={j}>{renderInline(it)}</li>)}</ol>;
          case "quote":
            return <blockquote key={i} className="border-l-2 border-gold/60 pl-[0.9em] italic">{renderInline(b.children)}</blockquote>;
          case "hr":
            return <hr key={i} className="border-border-subtle" />;
        }
      })}
    </div>
  );
}
