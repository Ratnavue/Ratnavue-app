import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import de from "../../../../../messages/de.json";
import { prismaMock } from "@/test/prisma-mock";

// The dom test project has no global Prisma mock (setup.dom.ts): never reach a real database.
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "de",
  getTranslations: async (namespace: string) => createTranslator({ locale: "de", messages: de, namespace: namespace as never }),
}));
vi.mock("@/components/admin/PromoterMemos", () => ({ PromoterMemos: () => null }));
vi.mock("@/components/admin/BackLink", () => ({ BackLink: () => null }));

import AdminSalesReferralDetailPage from "./page";

const promoter = {
  id: "p1", active: true, commissionRate: 30, user: { name: "Ishan", email: "i@example.com" },
  commissions: [{
    id: "c1", currency: "LKR", orderTotal: 1000, rate: 30, commissionAmount: 90, createdAt: new Date("2027-01-10T06:00:00Z"),
    eligibleAt: new Date("2027-02-09T06:00:00Z"), payoutRequest: null, order: { orderNumber: "ORD-1", createdAt: new Date("2027-01-10T06:00:00Z"), paidAt: new Date("2027-01-10T06:00:00Z") },
  }],
  payoutRequests: [], memos: [],
};

const page = async () => render(
  <NextIntlClientProvider locale="de" messages={de}>{await AdminSalesReferralDetailPage({ params: Promise.resolve({ id: "p1" }) })}</NextIntlClientProvider>,
);

afterEach(() => vi.useRealTimers());

describe("admin promoter page: earnings and link visits (German)", () => {
  it("charts their commission and their visits per month, worded about the promoter", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-20T06:00:00Z"));
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue(promoter as never);
    prismaMock.salesReferralVisitDay.findMany.mockResolvedValue([{ day: new Date("2027-01-03T00:00:00Z"), visits: 20 }] as never);

    await page();

    const v = de.account.salesReferral.earnings.visits;
    expect(screen.getByText(v.adminIntro)).toBeTruthy();
    expect(screen.queryByText(v.intro)).toBeNull();
    expect(screen.getByText("5.0%")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Januar 2027: 20 Aufrufe · 1 Verkauf" })).toBeTruthy();
    const d = de.admin.salesReferrals.detail;
    expect(screen.getByText(d.earningsTitle)).toBeTruthy();
    expect(screen.getByText(de.account.salesReferral.earnings.thisMonth)).toBeTruthy();
    expect(screen.getByText("Letzter Monat: LKR 0.00")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Januar 2027: LKR 90.00 · 1 Verkauf" })).toBeTruthy();
    expect(prismaMock.salesReferralVisitDay.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { promoterId: "p1", day: { gte: new Date("2026-02-01T00:00:00Z") } } }));
  });

  it("says when no visits were counted", async () => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue(promoter as never);
    prismaMock.salesReferralVisitDay.findMany.mockResolvedValue([]);
    await page();
    expect(screen.getByText(de.admin.salesReferrals.detail.noVisits)).toBeTruthy();
    expect(screen.getByText(de.admin.salesReferrals.detail.earningsTitle)).toBeTruthy();
  });
});
