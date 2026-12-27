import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import de from "../../../messages/de.json";
import { HeaderSearch } from "./HeaderSearch";
import { SourcingForm } from "@/components/quote/SourcingForm";
import { ReviewsSection } from "@/components/catalog/ReviewsSection";
import { Select } from "@/components/ui/SearchableSelect";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/components/providers/MarketProvider", () => ({ useMarket: () => "intl" }));
vi.mock("@/actions/search", () => ({ getSearchSuggestionsForHeader: vi.fn().mockResolvedValue({ gems: [], jewelry: [] }) }));
vi.mock("@/actions/quotes", () => ({ submitSourcingRequest: vi.fn() }));

const inGerman = (ui: React.ReactElement) =>
  render(
    <NextIntlClientProvider locale="de" messages={de}>
      {ui}
    </NextIntlClientProvider>,
  );

describe("storefront in German", () => {
  it("search box speaks German", () => {
    inGerman(<HeaderSearch transparent={false} />);
    fireEvent.click(screen.getByLabelText("Suche"));
    expect(screen.getByPlaceholderText("Edelsteine, Schmuck suchen...")).toBeInTheDocument();
  });

  it("sourcing form labels are German", () => {
    inGerman(<SourcingForm />);
    expect(screen.getByText("Wonach suchen Sie?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Beschaffungsanfrage senden" })).toBeInTheDocument();
  });

  it("reviews pluralise in German", () => {
    inGerman(
      <ReviewsSection
        summary={{ average: 5, count: 2, reviews: [{ id: "r1", rating: 5, body: "Schön", reviewerName: "A", createdAt: new Date("2026-01-02") }, { id: "r2", rating: 5, body: null, reviewerName: "B", createdAt: new Date("2026-01-03") }] }}
      />,
    );
    expect(screen.getByText("Bewertungen")).toBeInTheDocument();
    expect(screen.getByText(/\(2 Bewertungen\)/)).toBeInTheDocument();
    expect(screen.getAllByText(/Verifizierter Kauf/)).toHaveLength(2);
  });

  it("shared select says no matches in German", () => {
    inGerman(
      <Select name="x" defaultValue="a">
        <option value="a">Alpha</option>
      </Select>,
    );
    const box = screen.getByRole("combobox");
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: "zzz" } });
    expect(screen.getByText("Keine Treffer")).toBeInTheDocument();
  });
});
