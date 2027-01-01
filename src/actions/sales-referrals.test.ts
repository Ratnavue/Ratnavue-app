import { describe, it, expect, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { prismaMock } from "@/test/prisma-mock";
import { searchPromoterCandidates, createPromoter, togglePromoterActive, resolvePayoutRequest, requestOwnPayout, updatePromoterRate } from "@/actions/sales-referrals";

// Real messages, so the error text is what the admin or promoter reads.
const intl = vi.hoisted(() => ({ locale: "en" }));
vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  const all: Record<string, unknown> = { en: (await import("../../messages/en.json")).default, de: (await import("../../messages/de.json")).default };
  return {
    getTranslations: async (namespace: string) => createTranslator({ locale: intl.locale, messages: all[intl.locale] as never, namespace: namespace as never }),
    getLocale: async () => intl.locale,
    getRequestConfig: (f: unknown) => f,
  };
});

const requireAdminMock = vi.fn().mockResolvedValue({ id: "admin-1", role: "ADMIN" });
const requireUserMock = vi.fn().mockResolvedValue({ id: "user-1", role: "STAFF" });
vi.mock("@/lib/rbac", () => ({
  requireAdmin: () => requireAdminMock(),
  requireUser: () => requireUserMock(),
}));

function formData(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

describe("searchPromoterCandidates", () => {
  it("requires admin", async () => {
    requireAdminMock.mockRejectedValueOnce(new Error("Unauthorized"));
    await expect(searchPromoterCandidates("jane")).rejects.toThrow();
  });

  it("returns nothing for a too-short query without querying the database", async () => {
    const result = await searchPromoterCandidates("j");
    expect(result).toEqual([]);
    expect(prismaMock.user.findMany).not.toHaveBeenCalled();
  });

  it("filters to ADMIN or STAFF-with-areas users matching the query", async () => {
    prismaMock.user.findMany.mockResolvedValue([{ id: "u1", name: "Jane", email: "jane@x.com", role: "ADMIN" }] as never);
    const result = await searchPromoterCandidates("jane");
    expect(result).toHaveLength(1);
    expect(prismaMock.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { AND: [{ OR: [{ role: "ADMIN" }, { role: "STAFF", staffPermissions: { isEmpty: false } }] }, expect.anything()] },
      }),
    );
  });
});

describe("createPromoter", () => {
  it("requires admin", async () => {
    requireAdminMock.mockRejectedValueOnce(new Error("Unauthorized"));
    await expect(createPromoter("user-1")).rejects.toThrow();
  });

  it("rejects a user with no admin access", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ role: "CUSTOMER", staffPermissions: [] } as never);
    const result = await createPromoter("user-1");
    expect(result).toEqual({ ok: false, error: "This user has no admin portal access." });
    expect(prismaMock.salesReferralPromoter.create).not.toHaveBeenCalled();
  });

  it("explains a duplicate promoter instead of throwing", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ role: "ADMIN", staffPermissions: [] } as never);
    prismaMock.salesReferralPromoter.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "x" }));
    expect(await createPromoter("user-1")).toEqual({ ok: false, error: "This user is already a sales referral promoter." });
  });

  it("gives its errors in the admin's language", async () => {
    intl.locale = "de";
    try {
      prismaMock.user.findUnique.mockResolvedValue({ role: "CUSTOMER", staffPermissions: [] } as never);
      expect(await createPromoter("user-1")).toEqual({ ok: false, error: "Dieser Benutzer hat keinen Zugang zum Admin-Portal." });
    } finally {
      intl.locale = "en";
    }
  });

  it("rejects a STAFF user with no areas enabled", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ role: "STAFF", staffPermissions: [] } as never);
    const result = await createPromoter("user-1");
    expect(result.ok).toBe(false);
    expect(prismaMock.salesReferralPromoter.create).not.toHaveBeenCalled();
  });

  it("designates an ADMIN user", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ role: "ADMIN", staffPermissions: [] } as never);
    prismaMock.salesReferralPromoter.create.mockResolvedValue({} as never);
    const result = await createPromoter("user-1");
    expect(result).toEqual({ ok: true });
  });

  it("designates a STAFF user with at least one area", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ role: "STAFF", staffPermissions: ["orders"] } as never);
    prismaMock.salesReferralPromoter.create.mockResolvedValue({} as never);
    const result = await createPromoter("user-1");
    expect(result).toEqual({ ok: true });
  });
});

describe("togglePromoterActive", () => {
  it("requires admin", async () => {
    requireAdminMock.mockRejectedValueOnce(new Error("Unauthorized"));
    await expect(togglePromoterActive("promo-1", false)).rejects.toThrow();
  });

  it("updates the active flag", async () => {
    prismaMock.salesReferralPromoter.update.mockResolvedValue({} as never);
    const result = await togglePromoterActive("promo-1", false);
    expect(result).toEqual({ ok: true });
    expect(prismaMock.salesReferralPromoter.update).toHaveBeenCalledWith({ where: { id: "promo-1" }, data: { active: false } });
  });
});

describe("resolvePayoutRequest", () => {
  it("requires admin", async () => {
    requireAdminMock.mockRejectedValueOnce(new Error("Unauthorized"));
    await expect(resolvePayoutRequest("payout-1", "PAID", formData({}))).rejects.toThrow();
  });

  it("resolves PAID with the given reference", async () => {
    prismaMock.salesReferralPayoutRequest.updateMany.mockResolvedValue({ count: 1 });
    const result = await resolvePayoutRequest("payout-1", "PAID", formData({ paymentReference: "TXN-1" }));
    expect(result).toEqual({ ok: true });
    expect(prismaMock.salesReferralPayoutRequest.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "PAID", paymentReference: "TXN-1" }) }),
    );
  });

  it("says when the request was already dealt with", async () => {
    prismaMock.salesReferralPayoutRequest.updateMany.mockResolvedValue({ count: 0 });
    expect(await resolvePayoutRequest("payout-1", "PAID", formData({}))).toEqual({ ok: false, error: "This request has already been dealt with. Reload the page." });
  });
});

describe("updatePromoterRate", () => {
  it("requires admin", async () => {
    requireAdminMock.mockRejectedValueOnce(new Error("Unauthorized"));
    await expect(updatePromoterRate("promo-1", 30)).rejects.toThrow();
  });

  it("saves a share between 0 and 100%", async () => {
    prismaMock.salesReferralPromoter.update.mockResolvedValue({} as never);
    expect(await updatePromoterRate("promo-1", 30)).toEqual({ ok: true });
    expect(prismaMock.salesReferralPromoter.update).toHaveBeenCalledWith({ where: { id: "promo-1" }, data: { commissionRate: 30 } });
  });

  it("refuses a share outside 0–100% or not a number", async () => {
    prismaMock.salesReferralPromoter.update.mockClear();
    for (const rate of [-1, 101, Number.NaN]) {
      expect(await updatePromoterRate("promo-1", rate)).toEqual({ ok: false, error: "Enter a share between 0 and 100%." });
    }
    expect(prismaMock.salesReferralPromoter.update).not.toHaveBeenCalled();
  });
});

describe("requestOwnPayout", () => {
  it("requires sign-in", async () => {
    requireUserMock.mockRejectedValueOnce(new Error("UNAUTHENTICATED"));
    await expect(requestOwnPayout("USD")).rejects.toThrow();
  });

  it("rejects a signed-in user who isn't a promoter", async () => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue(null);
    const result = await requestOwnPayout("USD");
    expect(result).toEqual({ ok: false, error: "You're not a sales referral promoter." });
  });

  it("says when nothing is eligible yet, in the promoter's language", async () => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue({ id: "promo-1", active: true } as never);
    prismaMock.salesReferralCommission.findMany.mockResolvedValue([] as never);
    expect(await requestOwnPayout("USD")).toEqual({ ok: false, error: "Nothing is eligible for payout yet." });
    intl.locale = "de";
    try {
      expect(await requestOwnPayout("USD")).toEqual({ ok: false, error: "Noch ist nichts zur Auszahlung bereit." });
    } finally {
      intl.locale = "en";
    }
  });

  it("requests a payout for the signed-in user's own promoter row", async () => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue({ id: "promo-1", active: true } as never);
    prismaMock.salesReferralCommission.findMany.mockResolvedValue([{ id: "c1", commissionAmount: 20 }] as never);
    prismaMock.salesReferralPayoutRequest.create.mockResolvedValue({ id: "payout-1" } as never);
    prismaMock.salesReferralCommission.updateMany.mockResolvedValue({ count: 1 } as never);

    const result = await requestOwnPayout("USD");
    expect(result).toEqual({ ok: true });
    expect(prismaMock.salesReferralPayoutRequest.create).toHaveBeenCalledWith({ data: { promoterId: "promo-1", currency: "USD", amount: 20 } });
  });
});
