import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { RichTextarea } from "./RichTextarea";
import { RichText } from "./RichText";

vi.mock("@/components/ui/MarketLink", () => ({ default: (p: { href: string; children: React.ReactNode }) => <a href={p.href}>{p.children}</a> }));

function select(el: HTMLTextAreaElement, start: number, end: number) {
  el.focus();
  el.setSelectionRange(start, end);
}

describe("RichTextarea", () => {
  it("bolds the selected words, and un-bolds them again (form field, no React state)", () => {
    render(<RichTextarea aria-label="Description" name="d" defaultValue="A royal blue gem" />);
    const box = screen.getByLabelText("Description") as HTMLTextAreaElement;
    select(box, 2, 12);
    fireEvent.click(screen.getByRole("button", { name: "Bold" }));
    expect(box.value).toBe("A **royal blue** gem");
    fireEvent.click(screen.getByRole("button", { name: "Bold" }));
    expect(box.value).toBe("A royal blue gem");
  });

  it("starts a heading on an empty line, and takes it off again", () => {
    render(<RichTextarea aria-label="H" defaultValue={"Intro\n"} />);
    const box = screen.getByLabelText("H") as HTMLTextAreaElement;
    select(box, 6, 6);
    fireEvent.click(screen.getByRole("button", { name: "Heading" }));
    expect(box.value).toBe("Intro\n## ");
    fireEvent.click(screen.getByRole("button", { name: "Heading" }));
    expect(box.value).toBe("Intro\n");
  });

  it("tells a controlled box's onChange, and makes lists of the selected lines", () => {
    function Box() {
      const [v, setV] = useState("Unheated\nGIA");
      return <RichTextarea aria-label="Body" value={v} onChange={(e) => setV(e.target.value)} />;
    }
    render(<Box />);
    const box = screen.getByLabelText("Body") as HTMLTextAreaElement;
    select(box, 0, box.value.length);
    fireEvent.click(screen.getByRole("button", { name: "Numbered list" }));
    expect(box.value).toBe("1. Unheated\n2. GIA");
    select(box, 0, box.value.length);
    fireEvent.click(screen.getByRole("button", { name: "Bulleted list" }));
    expect(box.value).toBe("- Unheated\n- GIA");
  });

  it("has Ctrl+B and Ctrl+K, and a preview that still sends the value", () => {
    const { container } = render(<form><RichTextarea aria-label="D" name="d" defaultValue="Ceylon" /></form>);
    const box = screen.getByLabelText("D") as HTMLTextAreaElement;
    select(box, 0, 6);
    fireEvent.keyDown(box, { key: "b", ctrlKey: true });
    expect(box.value).toBe("**Ceylon**");
    select(box, box.value.length, box.value.length);
    fireEvent.keyDown(box, { key: "k", ctrlKey: true });
    expect(box.value).toBe("**Ceylon**[link text](https://)");
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(container.querySelector("strong")).toHaveTextContent("Ceylon");
    expect(new FormData(container.querySelector("form")!).get("d")).toBe("**Ceylon**[link text](https://)");
  });
});

describe("RichText", () => {
  it("draws the formatting, never raw HTML", () => {
    const { container } = render(<RichText text={"## Heading\n**bold** <img src=x onerror=alert(1)>\n- one\n[site](/gems)"} />);
    expect(container.querySelector("h3")).toHaveTextContent("Heading");
    expect(container.querySelector("strong")).toHaveTextContent("bold");
    expect(container.querySelector("img")).toBeNull();
    expect(container).toHaveTextContent("<img src=x onerror=alert(1)>");
    expect(container.querySelector("li")).toHaveTextContent("one");
    expect(container.querySelector("a")).toHaveAttribute("href", "/gems");
  });

  it("draws nothing for empty text", () => {
    expect(render(<RichText text="  " />).container).toBeEmptyDOMElement();
  });
});
