import { beforeEach, describe, expect, it, vi } from "vitest";
import { prismaMock } from "@/test/prisma-mock";

vi.mock("@/lib/email", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/email")>()), sendEmail: vi.fn(), SUPPORT_EMAIL: "support@ratnavue.com" }));
// No admin wording overrides: the shipped messages/*.json only.
vi.mock("@/lib/translations", () => ({ getTranslationOverrides: async () => ({}), applyOverrides: (m: unknown) => m }));
vi.mock("@/lib/orders", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/orders")>()), createManualSaleOrder: vi.fn() }));

import { sendEmail } from "@/lib/email";
import { createManualSaleOrder } from "@/lib/orders";
import { cancelScheduledMemo, createPromoterMemo, returnMemoItems, sellMemoItem, sendOverdueMemoReminders, startMemo, startScheduledMemos } from "@/lib/promoter-memos";

const promoterUser = { name: "Ishan", email: "ishan@example.com", secondaryEmail: null, locale: "en" };

function storedMemo(over: Record<string, unknown> = {}) {
  return {
    id: "memo-1",
    number: "OUT-2027-0001",
    promoterId: "p1",
    market: "lk",
    customerName: "Nimal",
    customerEmail: "nimal@example.com",
    customerPhone: "0771234567",
    customerLocale: "de",
    note: null,
    dueBack: null,
    goesOutOn: null,
    wentOutAt: new Date("2027-01-01T06:00:00Z"),
    cancelledAt: null,
    items: [{ id: "i1", label: "Blue Sapphire", description: null, value: 250000, status: "OUT", gemstoneId: "g1", jewelryId: null }],
    promoter: { user: promoterUser },
    ...over,
  };
}

beforeEach(() => {
  vi.mocked(sendEmail).mockReset();
  vi.mocked(sendEmail).mockResolvedValue({ ok: true });
  vi.mocked(createManualSaleOrder).mockReset();
});

describe("createPromoterMemo", () => {
  const base = { promoterId: "p1", market: "lk" as const, customerName: "Nimal", customerEmail: "Nimal@Example.com", customerLocale: "de" };

  beforeEach(() => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue({ id: "p1" } as never);
    prismaMock.gemstone.findUnique.mockResolvedValue({ id: "g1", name: "Blue Sapphire", market: "lk", stockStatus: "AVAILABLE" } as never);
    prismaMock.gemstone.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.promoterMemo.count.mockResolvedValue(2);
    prismaMock.promoterMemo.create.mockResolvedValue({ id: "memo-1" } as never);
    prismaMock.promoterMemo.findUniqueOrThrow.mockResolvedValue(storedMemo() as never);
  });

  it("holds a listed item, numbers the memo and emails the buyer and the promoter", async () => {
    const result = await createPromoterMemo({ ...base, items: [{ gemstoneId: "g1", value: 250000 }, { label: " Ring ", description: "Gold", value: 90000 }] });
    expect(result).toEqual({ ok: true, memoId: "memo-1" });
    expect(prismaMock.gemstone.updateMany).toHaveBeenCalledWith({ where: { id: { in: ["g1"] }, stockStatus: "AVAILABLE" }, data: { stockStatus: "RESERVED" } });
    const data = prismaMock.promoterMemo.create.mock.calls[0][0].data;
    expect(data.number).toMatch(/^OUT-\d{4}-0003$/);
    expect(data.customerEmail).toBe("nimal@example.com");
    expect(data.customerLocale).toBe("de");
    expect(data.items).toEqual({
      create: [
        { gemstone: { connect: { id: "g1" } }, label: "Blue Sapphire", value: 250000 },
        { label: "Ring", description: "Gold", value: 90000 },
      ],
    });
    const calls = vi.mocked(sendEmail).mock.calls.map((c) => c[0]);
    expect(calls).toHaveLength(2);
    expect(calls[0].to).toBe("nimal@example.com");
    expect(calls[0].subject).toContain("OUT-2027-0001");
    expect(calls[1].to).toEqual(["ishan@example.com"]);
  });

  it("holds one unit of a jewelry option", async () => {
    prismaMock.jewelryVariant.findUnique.mockResolvedValue({ id: "v1", label: "Size 7", quantity: 2, jewelry: { id: "j1", name: "Signet Ring", market: "lk" } } as never);
    prismaMock.jewelryVariant.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.jewelryVariant.findMany.mockResolvedValue([]);

    expect(await createPromoterMemo({ ...base, items: [{ jewelryId: "j1", jewelryVariantId: "v1", value: 50000 }] })).toEqual({ ok: true, memoId: "memo-1" });
    expect(prismaMock.jewelryVariant.updateMany).toHaveBeenCalledWith({ where: { id: "v1", quantity: { gte: 1 } }, data: { quantity: { decrement: 1 }, reservedCount: { increment: 1 } } });
    expect(prismaMock.jewelryPiece.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.promoterMemo.create.mock.calls[0][0].data.items).toEqual({
      create: [{ jewelry: { connect: { id: "j1" } }, jewelryVariant: { connect: { id: "v1" } }, label: "Signet Ring — Size 7", value: 50000 }],
    });
  });

  it("refuses an option that's sold out, or belongs to another piece", async () => {
    prismaMock.jewelryVariant.findUnique.mockResolvedValueOnce({ id: "v1", label: "Size 7", quantity: 0, jewelry: { id: "j1", name: "Signet Ring", market: "lk" } } as never);
    expect(await createPromoterMemo({ ...base, items: [{ jewelryId: "j1", jewelryVariantId: "v1" }] })).toEqual({ ok: false, error: "itemUnavailable" });
    prismaMock.jewelryVariant.findUnique.mockResolvedValueOnce({ id: "v1", label: "Size 7", quantity: 1, jewelry: { id: "j2", name: "Other", market: "lk" } } as never);
    expect(await createPromoterMemo({ ...base, items: [{ jewelryId: "j1", jewelryVariantId: "v1" }] })).toEqual({ ok: false, error: "itemNotFound" });
  });

  it("emails only the promoter when the buyer gave no address", async () => {
    prismaMock.promoterMemo.findUniqueOrThrow.mockResolvedValue(storedMemo({ customerEmail: null, customerLocale: null }) as never);
    await createPromoterMemo({ ...base, customerEmail: "", items: [{ label: "Ring" }] });
    expect(prismaMock.promoterMemo.create.mock.calls[0][0].data.customerLocale).toBeNull();
    expect(vi.mocked(sendEmail)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendEmail).mock.calls[0][0].to).toEqual(["ishan@example.com"]);
  });

  it("refuses an item that isn't for sale, or from the other storefront", async () => {
    prismaMock.gemstone.findUnique.mockResolvedValueOnce({ id: "g1", name: "x", market: "lk", stockStatus: "RESERVED" } as never);
    expect(await createPromoterMemo({ ...base, items: [{ gemstoneId: "g1" }] })).toEqual({ ok: false, error: "itemUnavailable" });
    prismaMock.gemstone.findUnique.mockResolvedValueOnce({ id: "g1", name: "x", market: "intl", stockStatus: "AVAILABLE" } as never);
    expect(await createPromoterMemo({ ...base, items: [{ gemstoneId: "g1" }] })).toEqual({ ok: false, error: "itemNotFound" });
    expect(prismaMock.promoterMemo.create).not.toHaveBeenCalled();
  });

  it("reports an item that sold while the form was open", async () => {
    prismaMock.gemstone.updateMany.mockResolvedValue({ count: 0 });
    expect(await createPromoterMemo({ ...base, items: [{ gemstoneId: "g1" }] })).toEqual({ ok: false, error: "itemUnavailable" });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("validates the basics", async () => {
    expect(await createPromoterMemo({ ...base, items: [] })).toEqual({ ok: false, error: "noItems" });
    expect(await createPromoterMemo({ ...base, customerName: " ", items: [{ label: "Ring" }] })).toEqual({ ok: false, error: "noCustomer" });
    expect(await createPromoterMemo({ ...base, items: [{ label: "Ring", value: -1 }] })).toEqual({ ok: false, error: "badPrice" });
  });
});

describe("returnMemoItems", () => {
  it("marks items returned, puts listed ones back on sale and tells the promoter", async () => {
    prismaMock.promoterMemo.findUnique.mockResolvedValue(storedMemo() as never);
    prismaMock.promoterMemoItem.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.promoterMemo.findUniqueOrThrow.mockResolvedValue(storedMemo() as never);
    expect(await returnMemoItems("memo-1", ["i1"])).toEqual({ ok: true });
    expect(prismaMock.promoterMemoItem.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: { in: ["i1"] }, status: "OUT" } }));
    expect(prismaMock.gemstone.updateMany).toHaveBeenCalledWith({ where: { id: { in: ["g1"] }, stockStatus: "RESERVED" }, data: { stockStatus: "AVAILABLE" } });
    expect(vi.mocked(sendEmail)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendEmail).mock.calls[0][0].to).toEqual(["ishan@example.com"]);
  });

  it("gives a jewelry option's unit back, leaving the piece alone", async () => {
    const item = { id: "i1", label: "Signet Ring — Size 7", description: null, value: 50000, status: "OUT", gemstoneId: null, jewelryId: "j1", jewelryVariantId: "v1" };
    prismaMock.promoterMemo.findUnique.mockResolvedValue(storedMemo({ items: [item] }) as never);
    prismaMock.promoterMemoItem.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.jewelryVariant.findMany.mockResolvedValue([]);
    prismaMock.promoterMemo.findUniqueOrThrow.mockResolvedValue(storedMemo() as never);
    expect(await returnMemoItems("memo-1", ["i1"])).toEqual({ ok: true });
    expect(prismaMock.jewelryVariant.updateMany).toHaveBeenCalledWith({ where: { id: "v1", reservedCount: { gte: 1 } }, data: { reservedCount: { decrement: 1 }, quantity: { increment: 1 } } });
    expect(prismaMock.jewelryPiece.updateMany).not.toHaveBeenCalled();
  });

  it("does nothing twice on a double click", async () => {
    prismaMock.promoterMemo.findUnique.mockResolvedValue(storedMemo() as never);
    prismaMock.promoterMemoItem.updateMany.mockResolvedValue({ count: 0 });
    expect(await returnMemoItems("memo-1", ["i1"])).toEqual({ ok: true });
    expect(prismaMock.gemstone.updateMany).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("refuses items already back or sold", async () => {
    prismaMock.promoterMemo.findUnique.mockResolvedValue(storedMemo({ items: [{ ...storedMemo().items[0], status: "SOLD" }] }) as never);
    expect(await returnMemoItems("memo-1", ["i1"])).toEqual({ ok: false, error: "notOut" });
  });
});

describe("sellMemoItem", () => {
  const listed = { id: "i1", status: "OUT", gemstoneId: "g1", jewelryId: null, jewelryVariantId: null, memo: storedMemo() };

  it("sells a listed item through the manual sale, credited to the promoter", async () => {
    prismaMock.promoterMemoItem.findUnique.mockResolvedValue(listed as never);
    vi.mocked(createManualSaleOrder).mockResolvedValue({ ok: true, orderId: "o1" } as never);
    expect(await sellMemoItem("i1", { price: 240000, paymentMethod: "CASH", recordedById: "admin-1" })).toEqual({ ok: true, orderId: "o1" });
    expect(createManualSaleOrder).toHaveBeenCalledWith(expect.objectContaining({
      walkIn: { name: "Nimal", phone: "0771234567", email: "nimal@example.com", locale: "de" },
      market: "lk",
      items: [{ gemstoneId: "g1", jewelryId: undefined, jewelryVariantId: undefined, unitPrice: 240000 }],
      referredByPromoterId: "p1",
      heldItems: { gemstoneIds: ["g1"], jewelryIds: [], variantIds: [] },
    }));
    expect(prismaMock.promoterMemoItem.update).toHaveBeenCalledWith({ where: { id: "i1" }, data: expect.objectContaining({ status: "SOLD", salePrice: 240000, orderId: "o1" }) });
  });

  it("sells a held jewelry option as that option", async () => {
    prismaMock.promoterMemoItem.findUnique.mockResolvedValue({ ...listed, gemstoneId: null, jewelryId: "j1", jewelryVariantId: "v1" } as never);
    vi.mocked(createManualSaleOrder).mockResolvedValue({ ok: true, orderId: "o2" } as never);
    await sellMemoItem("i1", { price: 50000, paymentMethod: "CASH" });
    expect(createManualSaleOrder).toHaveBeenCalledWith(expect.objectContaining({
      items: [{ gemstoneId: undefined, jewelryId: "j1", jewelryVariantId: "v1", unitPrice: 50000 }],
      heldItems: { gemstoneIds: [], jewelryIds: [], variantIds: ["v1"] },
    }));
  });

  it("keeps the item out when the sale fails", async () => {
    prismaMock.promoterMemoItem.findUnique.mockResolvedValue(listed as never);
    vi.mocked(createManualSaleOrder).mockResolvedValue({ ok: false, error: "Something went wrong" } as never);
    expect(await sellMemoItem("i1", { price: 1, paymentMethod: "CASH" })).toEqual({ ok: false, error: "Something went wrong" });
    expect(prismaMock.promoterMemoItem.update).not.toHaveBeenCalled();
  });

  it("an unlisted item just records its price", async () => {
    prismaMock.promoterMemoItem.findUnique.mockResolvedValue({ ...listed, gemstoneId: null } as never);
    expect(await sellMemoItem("i1", { price: 90000, paymentMethod: "CASH" })).toEqual({ ok: true, orderId: undefined });
    expect(createManualSaleOrder).not.toHaveBeenCalled();
    expect(prismaMock.promoterMemoItem.update).toHaveBeenCalledWith({ where: { id: "i1" }, data: expect.objectContaining({ status: "SOLD", salePrice: 90000, orderId: null }) });
  });

  it("refuses a bad price or an item not out", async () => {
    expect(await sellMemoItem("i1", { price: Number.NaN, paymentMethod: "CASH" })).toEqual({ ok: false, error: "badPrice" });
    prismaMock.promoterMemoItem.findUnique.mockResolvedValue({ ...listed, status: "RETURNED" } as never);
    expect(await sellMemoItem("i1", { price: 1, paymentMethod: "CASH" })).toEqual({ ok: false, error: "notOut" });
  });
});

describe("sendOverdueMemoReminders", () => {
  const now = new Date("2027-01-11T01:30:00Z");
  const overdue = () => storedMemo({ dueBack: new Date("2027-01-10T12:00:00Z"), lastReminderAt: null, promoter: { user: { ...promoterUser, locale: "de" } } });

  it("emails the promoter once the due day is over, listing what's still out, in their language", async () => {
    prismaMock.promoterMemo.findMany.mockResolvedValue([overdue()] as never);
    prismaMock.promoterMemo.updateMany.mockResolvedValue({ count: 1 });

    expect(await sendOverdueMemoReminders(now)).toEqual({ sent: 1, failed: 0 });
    const where = prismaMock.promoterMemo.findMany.mock.calls[0][0]!.where!;
    expect(where.dueBack).toEqual({ lt: new Date("2027-01-10T13:30:00Z") });
    expect(where.OR).toEqual([{ lastReminderAt: null }, { lastReminderAt: { lt: new Date("2027-01-08T02:30:00Z") } }]);
    expect(prismaMock.promoterMemo.updateMany).toHaveBeenCalledWith({ where: expect.objectContaining({ id: "memo-1" }), data: { lastReminderAt: now } });
    const mail = vi.mocked(sendEmail).mock.calls[0][0];
    expect(mail.to).toEqual(["ishan@example.com"]);
    expect(mail.subject).toContain("Erinnerung");
    expect(mail.text).toContain("Blue Sapphire");
    expect(mail.text).toContain("10. Januar 2027");
  });

  it("skips a list another run just claimed", async () => {
    prismaMock.promoterMemo.findMany.mockResolvedValue([overdue()] as never);
    prismaMock.promoterMemo.updateMany.mockResolvedValue({ count: 0 });
    expect(await sendOverdueMemoReminders(now)).toEqual({ sent: 0, failed: 0 });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("releases the claim when the email fails, so the next run retries", async () => {
    const previous = new Date("2027-01-05T01:30:00Z");
    prismaMock.promoterMemo.findMany.mockResolvedValue([{ ...overdue(), lastReminderAt: previous }] as never);
    prismaMock.promoterMemo.updateMany.mockResolvedValue({ count: 1 });
    vi.mocked(sendEmail).mockResolvedValue({ ok: false, error: "down" });
    expect(await sendOverdueMemoReminders(now)).toEqual({ sent: 0, failed: 1 });
    expect(prismaMock.promoterMemo.update).toHaveBeenCalledWith({ where: { id: "memo-1" }, data: { lastReminderAt: previous } });
  });
});

describe("scheduling a list for a later day", () => {
  const base = { promoterId: "p1", market: "lk" as const, customerName: "Nimal", customerEmail: "nimal@example.com", customerLocale: "de", items: [{ gemstoneId: "g1" }] };
  // Tomorrow and today in Sri Lanka, as the form's date field gives them.
  const colomboDay = (offsetDays: number) => new Date(`${new Date(Date.now() + offsetDays * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" })}T00:00:00Z`);

  beforeEach(() => {
    prismaMock.salesReferralPromoter.findUnique.mockResolvedValue({ id: "p1" } as never);
    prismaMock.gemstone.findUnique.mockResolvedValue({ id: "g1", name: "Blue Sapphire", market: "lk", stockStatus: "AVAILABLE" } as never);
    prismaMock.gemstone.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.promoterMemo.count.mockResolvedValue(0);
    prismaMock.promoterMemo.create.mockResolvedValue({ id: "memo-1" } as never);
    prismaMock.promoterMemo.findUniqueOrThrow.mockResolvedValue(storedMemo() as never);
  });

  it("holds the listed items now but emails nobody until the day", async () => {
    const tomorrow = colomboDay(1);
    expect(await createPromoterMemo({ ...base, goesOutOn: tomorrow })).toEqual({ ok: true, memoId: "memo-1" });
    expect(prismaMock.gemstone.updateMany).toHaveBeenCalledWith({ where: { id: { in: ["g1"] }, stockStatus: "AVAILABLE" }, data: { stockStatus: "RESERVED" } });
    expect(prismaMock.promoterMemo.create.mock.calls[0][0].data).toMatchObject({ goesOutOn: tomorrow, wentOutAt: null });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("goes out at once for today", async () => {
    await createPromoterMemo({ ...base, goesOutOn: colomboDay(0) });
    const data = prismaMock.promoterMemo.create.mock.calls[0][0].data;
    expect(data.goesOutOn).toBeNull();
    expect(data.wentOutAt).toBeInstanceOf(Date);
    expect(sendEmail).toHaveBeenCalledTimes(2);
  });

  it("goes out once, emailing the buyer and the promoter, early or on its day", async () => {
    prismaMock.promoterMemo.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    expect(await startMemo("memo-1")).toEqual({ ok: true });
    expect(prismaMock.promoterMemo.updateMany).toHaveBeenCalledWith({ where: { id: "memo-1", wentOutAt: null, cancelledAt: null }, data: { wentOutAt: expect.any(Date) } });
    expect(sendEmail).toHaveBeenCalledTimes(2);
    expect(await startMemo("memo-1")).toEqual({ ok: false, error: "notScheduled" });
    expect(sendEmail).toHaveBeenCalledTimes(2);
  });

  it("the daily job sends out every list whose Sri Lanka day has come", async () => {
    prismaMock.promoterMemo.findMany.mockResolvedValue([{ id: "memo-1" }, { id: "memo-2" }] as never);
    prismaMock.promoterMemo.updateMany.mockResolvedValue({ count: 1 });
    const now = new Date("2027-01-14T19:00:00Z"); // 15 Jan, 00:30 in Colombo
    expect(await startScheduledMemos(now)).toEqual({ started: 2 });
    expect(prismaMock.promoterMemo.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { wentOutAt: null, cancelledAt: null, goesOutOn: { lte: new Date("2027-01-15T00:00:00Z") } } }));
  });

  it("cancelling puts the items back on sale and emails nobody", async () => {
    prismaMock.promoterMemo.findUnique.mockResolvedValue(storedMemo({ wentOutAt: null, goesOutOn: new Date("2027-01-15T00:00:00Z") }) as never);
    prismaMock.promoterMemo.updateMany.mockResolvedValue({ count: 1 });
    expect(await cancelScheduledMemo("memo-1")).toEqual({ ok: true });
    expect(prismaMock.promoterMemoItem.updateMany).toHaveBeenCalledWith({ where: { memoId: "memo-1", status: "OUT" }, data: { status: "RETURNED", resolvedAt: expect.any(Date) } });
    expect(prismaMock.gemstone.updateMany).toHaveBeenCalledWith({ where: { id: { in: ["g1"] }, stockStatus: "RESERVED" }, data: { stockStatus: "AVAILABLE" } });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("can't cancel a list that already went out", async () => {
    prismaMock.promoterMemo.findUnique.mockResolvedValue(storedMemo() as never);
    prismaMock.promoterMemo.updateMany.mockResolvedValue({ count: 0 });
    expect(await cancelScheduledMemo("memo-1")).toEqual({ ok: false, error: "notScheduled" });
    expect(prismaMock.gemstone.updateMany).not.toHaveBeenCalled();
  });

  it("nothing on a scheduled list can be returned or sold before it goes out", async () => {
    prismaMock.promoterMemo.findUnique.mockResolvedValue(storedMemo({ wentOutAt: null }) as never);
    expect(await returnMemoItems("memo-1", ["i1"])).toEqual({ ok: false, error: "notOut" });
    prismaMock.promoterMemoItem.findUnique.mockResolvedValue({ id: "i1", status: "OUT", gemstoneId: "g1", memo: storedMemo({ wentOutAt: null }) } as never);
    expect(await sellMemoItem("i1", { price: 100, paymentMethod: "CASH" })).toEqual({ ok: false, error: "notOut" });
  });

  it("overdue reminders only look at lists that have gone out", async () => {
    prismaMock.promoterMemo.findMany.mockResolvedValue([]);
    await sendOverdueMemoReminders(new Date("2027-01-20T06:00:00Z"));
    expect(prismaMock.promoterMemo.findMany.mock.calls[0][0]!.where).toMatchObject({ wentOutAt: { not: null } });
  });
});
