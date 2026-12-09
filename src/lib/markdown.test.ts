import { describe, expect, it } from "vitest";
import { markdownToPlain, parseInline, parseMarkdown, safeHref } from "./markdown";

describe("markdown", () => {
  it("keeps plain text as it was: line breaks and paragraphs", () => {
    expect(parseMarkdown("One\nTwo\n\nThree")).toEqual([
      { type: "p", children: [{ type: "text", text: "One" }, { type: "br" }, { type: "text", text: "Two" }] },
      { type: "p", children: [{ type: "text", text: "Three" }] },
    ]);
  });

  it("reads bold, italic, struck and links, nested too", () => {
    expect(parseInline("a **b *c* d** ~~d~~ [e](https://x.com)")).toEqual([
      { type: "text", text: "a " },
      { type: "strong", children: [{ type: "text", text: "b " }, { type: "em", children: [{ type: "text", text: "c" }] }, { type: "text", text: " d" }] },
      { type: "text", text: " " },
      { type: "del", children: [{ type: "text", text: "d" }] },
      { type: "text", text: " " },
      { type: "link", href: "https://x.com", children: [{ type: "text", text: "e" }] },
    ]);
  });

  it("leaves lone marks, maths and escaped marks as text", () => {
    expect(parseInline("2 * 3 * 4")).toEqual([{ type: "text", text: "2 * 3 * 4" }]);
    expect(parseInline("\\*not italic\\*")).toEqual([{ type: "text", text: "*not italic*" }]);
    expect(parseInline("8.1 x 6.2 mm, 1.5 ct")).toEqual([{ type: "text", text: "8.1 x 6.2 mm, 1.5 ct" }]);
  });

  it("reads headings, lists, quotes and lines", () => {
    const blocks = parseMarkdown("## Origin\nRatnapura\n- Unheated\n- GIA\n\n3. three\n4. four\n> Rare\n---");
    expect(blocks.map((b) => b.type)).toEqual(["h", "p", "ul", "ol", "quote", "hr"]);
    expect(blocks[0]).toMatchObject({ level: 2 });
    expect(blocks[2]).toMatchObject({ items: [[{ text: "Unheated" }], [{ text: "GIA" }]] });
    expect(blocks[3]).toMatchObject({ start: 3 });
  });

  it("drops links that could run script, keeping their words", () => {
    expect(parseInline("[click](javascript:alert)")).toEqual([{ type: "text", text: "click" }]);
    expect(["javascript:x", "data:text/html,x", "//evil.com", "vbscript:x"].map(safeHref)).toEqual([null, null, null, null]);
    expect(["/gems", "#top", "mailto:a@b.c", "tel:+94", "www.x.com"].map(safeHref)).toEqual(["/gems", "#top", "mailto:a@b.c", "tel:+94", "https://www.x.com"]);
  });

  it("gives the words alone for search engines", () => {
    expect(markdownToPlain("## Royal blue\n**Unheated** sapphire.\n\n- GIA\n- Ceylon")).toBe("Royal blue Unheated sapphire. GIA, Ceylon");
    expect(markdownToPlain(null)).toBe("");
  });
});
