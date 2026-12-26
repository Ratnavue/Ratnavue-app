import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { NextIntlClientProvider } from "next-intl";
import { AdminNavSearch } from "./AdminNavSearch";
import messages from "../../../messages/en.json";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const entries = [
  { href: "/admin/sourcing", label: "Sourcing Requests", english: "Sourcing Requests" },
  { href: "/admin/external-buyers", label: "External Buyers", english: "External Buyers" },
];

function Harness({ onNavigate }: { onNavigate?: () => void }) {
  const [query, setQuery] = useState("");
  return (
    <NextIntlClientProvider locale="en" messages={messages}>
      <AdminNavSearch entries={entries} query={query} onQuery={setQuery} onNavigate={onNavigate} />
    </NextIntlClientProvider>
  );
}

describe("AdminNavSearch", () => {
  it("lists matches as you type and opens the chosen one with the keyboard", () => {
    const onNavigate = vi.fn();
    render(<Harness onNavigate={onNavigate} />);
    const box = screen.getByLabelText("Search admin pages");
    fireEvent.change(box, { target: { value: "sourcing" } });
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Sourcing Requests", "External Buyers"]);

    fireEvent.keyDown(box, { key: "ArrowDown" });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(push).toHaveBeenCalledWith("/admin/external-buyers");
    expect(onNavigate).toHaveBeenCalled();
    expect((box as HTMLInputElement).value).toBe("");
  });

  it("says so when nothing matches", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("Search admin pages"), { target: { value: "zzz" } });
    expect(screen.getByText("Nothing matches.")).toBeInTheDocument();
  });
});
