import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../messages/en.json";
import { prismaMock, resetPrismaMock } from "@/test/prisma-mock";
import LedgerPage from "./page";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("@/test/prisma-mock")).prismaMock }));
vi.mock("@/actions/trade", () => ({}));
vi.mock("@/components/admin/ledger/Expenses", () => ({ ExpenseForm: () => null, ExpenseList: () => null }));
vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  const en = (await import("../../../../messages/en.json")).default;
  return {
    getLocale: async () => "en",
    getTranslations: async (namespace?: string) => createTranslator({ locale: "en", messages: en, namespace: namespace as never }),
  };
});
vi.mock("next/navigation", () => ({ usePathname: () => "/admin/ledger", useRouter: () => ({}) }));

async function open(searchParams: Record<string, string>) {
  render(<NextIntlClientProvider locale="en" messages={messages} timeZone="Asia/Colombo">{await LedgerPage({ params: Promise.resolve({}), searchParams: Promise.resolve(searchParams) })}</NextIntlClientProvider>);
  // The sales list is the only tradeSale query that counts.
  return prismaMock.tradeSale.count.mock.calls[0][0]?.where;
}

describe("private sales filter", () => {
  beforeEach(() => {
    resetPrismaMock();
    for (const model of [prismaMock.tradeSale, prismaMock.orderItem, prismaMock.stockLot, prismaMock.tradeExpense, prismaMock.tradeReturn, prismaMock.expenseType, prismaMock.fxRate]) model.findMany.mockResolvedValue([]);
    prismaMock.tradeSale.count.mockResolvedValue(0);
    prismaMock.tradeExpense.count.mockResolvedValue(0);
  });

  it("lists only commission sales, keeping the chosen period", async () => {
    expect(await open({ from: "2026-12-01", to: "2026-12-07", kind: "COMMISSION" })).toMatchObject({ kind: "COMMISSION" });
    expect(screen.getByRole("link", { name: "Commission" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: "Own goods" })).toHaveAttribute("href", "/admin/ledger?from=2026-12-01&to=2026-12-07&kind=DIRECT");
    expect(screen.getByRole("link", { name: "This month" })).toHaveAttribute("href", expect.stringContaining("kind=COMMISSION"));
  });

  it("lists everything by default, or for an unknown type", async () => {
    expect(await open({ kind: "nonsense" })).not.toHaveProperty("kind");
    expect(screen.getByRole("link", { name: "All" })).toHaveAttribute("aria-current", "true");
  });
});
