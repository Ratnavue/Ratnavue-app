import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { createTranslator } from "next-intl";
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
  id: "m", number: "OUT-2027-0001", market: "lk", customerName: "Nimal", createdAt: new Date("2026-12-15"), dueBack: new Date("2026-12-20"), items: [], ...over,
});

function promoter(memos: unknown[], payoutRequests: unknown[] = []) {
  return { id: "p1", token: "tok", active: true, commissionRate: 30, commissions: [], memos, payoutRequests };
}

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
