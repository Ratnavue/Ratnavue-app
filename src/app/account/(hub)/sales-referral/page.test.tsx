import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import de from "../../../../../messages/de.json";
import { prismaMock } from "@/test/prisma-mock";

// The dom test project has no global Prisma mock (setup.dom.ts): never reach a real database.
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
// Only the payout email uses it (lib/sales-referrals.ts), never this page.
vi.mock("@/lib/email-i18n", () => ({ emailTranslator: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "user-1" } }) }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "de",
  getTranslations: async (namespace: string) => createTranslator({ locale: "de", messages: de, namespace: namespace as never }),
}));
vi.mock("@/components/account/CopyLinkButton", () => ({ CopyLinkButton: () => null }));
vi.mock("@/components/account/RequestPayoutButton", () => ({ RequestPayoutButton: () => null }));

import SalesReferralPage from "./page";

const item = (over: Record<string, unknown>) => ({ id: "i", label: "Blue Sapphire", description: null, value: 250000, status: "OUT", salePrice: null, ...over });
const memo = (over: Record<string, unknown>) => ({
  id: "m", number: "OUT-2027-0001", market: "lk", customerName: "Nimal", createdAt: new Date("2026-12-15"), wentOutAt: new Date("2026-12-15"), goesOutOn: null, dueBack: new Date("2026-12-20"), items: [], ...over,
});

function promoter(memos: unknown[], payoutRequests: unknown[] = [], commissions: unknown[] = []) {
  return { id: "p1", token: "tok", active: true, commissionRate: 30, commissions, memos, payoutRequests };
}

const commission = (id: string, amount: number, paidAt: string) => ({
  id, currency: "LKR", commissionAmount: amount, createdAt: new Date(paidAt), eligibleAt: new Date(paidAt),
  payoutRequestId: null, payoutRequest: null, order: { orderNumber: `ORD-${id}`, paidAt: new Date(paidAt) },
});

afterEach(() => vi.useRealTimers());
beforeEach(() => prismaMock.salesReferralVisitDay.findMany.mockResolvedValue([]));

describe("promoter account page: earnings (German)", () => {
  it("shows this month against last month, the totals, and a bar per month with its tooltip", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-20T06:00:00Z"));
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue(promoter([], [], [
      commission("a", 200, "2027-01-10T06:00:00Z"),
      commission("b", 100, "2027-01-15T06:00:00Z"),
      commission("c", 100, "2026-12-05T06:00:00Z"),
    ]) as never);

    render(<NextIntlClientProvider locale="de" messages={de}>{await SalesReferralPage()}</NextIntlClientProvider>);

    const e = de.account.salesReferral.earnings;
    expect(screen.getByText(e.title)).toBeTruthy();
    expect(screen.getByText(e.thisMonth)).toBeTruthy();
    expect(screen.getByText("Letzter Monat: LKR 100.00")).toBeTruthy();
    expect(screen.getByText("LKR 400.00")).toBeTruthy();
    expect(screen.getByText("LKR 133.33")).toBeTruthy();

    const bar = screen.getByRole("button", { name: "Januar 2027: LKR 300.00 · 2 Verkäufe" });
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.mouseEnter(bar);
    expect(screen.getByRole("tooltip").textContent).toContain("2 Verkäufe");
    expect(screen.getByRole("button", { name: "Juli 2026: LKR 0.00 · Keine Verkäufe" })).toBeTruthy();
  });

  it("shows link visits and sales per visit, even before the first sale", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-20T06:00:00Z"));
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue(promoter([]) as never);
    prismaMock.salesReferralVisitDay.findMany.mockResolvedValue([
      { day: new Date("2027-01-03T00:00:00Z"), visits: 12 },
      { day: new Date("2026-12-10T00:00:00Z"), visits: 5 },
    ] as never);

    render(<NextIntlClientProvider locale="de" messages={de}>{await SalesReferralPage()}</NextIntlClientProvider>);

    const v = de.account.salesReferral.earnings.visits;
    expect(screen.getByText(de.account.salesReferral.earnings.none)).toBeTruthy();
    expect(screen.getByText(v.title)).toBeTruthy();
    expect(screen.getByText("Letzter Monat: 5")).toBeTruthy();
    expect(screen.getByText("0.0%")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Januar 2027: 12 Aufrufe · Keine Verkäufe" })).toBeTruthy();
  });

  it("leaves the section out for a promoter with no sales or visits yet", async () => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue(promoter([]) as never);
    render(await SalesReferralPage());
    expect(screen.queryByText(de.account.salesReferral.earnings.title)).toBeNull();
  });
});

describe("promoter account page: items out (German)", () => {
  it("lists what's with them, overdue, and keeps returned and sold lists as history", async () => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue(promoter([
      memo({ id: "m1", items: [item({ id: "i1" }), item({ id: "i2", label: "Ruby", status: "SOLD", salePrice: 120000 })] }),
      memo({ id: "m2", number: "OUT-2026-0009", items: [item({ id: "i3", label: "Emerald", status: "RETURNED" })] }),
    ]) as never);

    render(await SalesReferralPage());

    const h = de.account.salesReferral.holding;
    expect(screen.getByText(h.title)).toBeTruthy();
    expect(screen.getByText(h.status.OUT)).toBeTruthy();
    expect(screen.getByText(/Verkauft für/)).toBeTruthy();
    expect(screen.getByText(/überfällig seit/i)).toBeTruthy();
    expect(screen.getByText("1 frühere Liste (zurückgegeben oder verkauft)")).toBeTruthy();
    expect(screen.getByText(/OUT-2026-0009/)).toBeTruthy();
    expect(screen.getByText(h.status.RETURNED)).toBeTruthy();
  });

  it("shows a list planned for a later day as held for them, never overdue", async () => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue(promoter([
      memo({ id: "m1", wentOutAt: null, goesOutOn: new Date("2027-01-15T00:00:00Z"), dueBack: new Date("2026-12-20"), items: [item({ id: "i1" })] }),
    ]) as never);
    render(await SalesReferralPage());
    const h = de.account.salesReferral.holding;
    expect(screen.getByText(/Ausgabe am 15\.1\.2027/)).toBeTruthy();
    expect(screen.getByText(h.status.HELD)).toBeTruthy();
    expect(screen.queryByText(/überfällig/i)).toBeNull();
    expect(prismaMock.salesReferralPromoter.findUnique).toHaveBeenLastCalledWith(expect.objectContaining({
      include: expect.objectContaining({ memos: expect.objectContaining({ where: { cancelledAt: null } }) }),
    }));
  });

  it("says when nothing is out", async () => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue(promoter([]) as never);
    render(await SalesReferralPage());
    expect(screen.getByText(de.account.salesReferral.holding.none)).toBeTruthy();
  });

  it("lists their payouts with the state and the payment reference", async () => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue(promoter([], [
      { id: "r1", currency: "LKR", amount: 1500, status: "REQUESTED", paymentReference: null, createdAt: new Date("2027-01-05"), resolvedAt: null },
      { id: "r2", currency: "LKR", amount: 4000, status: "PAID", paymentReference: "BOC-77", createdAt: new Date("2026-12-01"), resolvedAt: new Date("2026-12-03") },
    ]) as never);
    render(await SalesReferralPage());
    const p = de.account.salesReferral.payouts;
    expect(screen.getByText(p.title)).toBeTruthy();
    expect(screen.getByText("LKR 1500.00")).toBeTruthy();
    expect(screen.getByText(p.status.REQUESTED)).toBeTruthy();
    expect(screen.getByText(p.status.PAID)).toBeTruthy();
    expect(screen.getByText("Zahlungsreferenz: BOC-77")).toBeTruthy();
  });

  it("says when there are no payouts yet", async () => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue(promoter([]) as never);
    render(await SalesReferralPage());
    expect(screen.getByText(de.account.salesReferral.payouts.none)).toBeTruthy();
  });
});
