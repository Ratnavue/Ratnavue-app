import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/test/prisma-mock";
import * as actions from "@/actions/external-buyers";
import { auth } from "@/lib/auth";
import { deleteUploadedFile, inspectDirectUpload } from "@/lib/media";
import { STAFF_AREAS, staffCanAccessPath } from "@/lib/staff-permissions";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
// Errors come back in the page's language, from the real message files.
const intl = vi.hoisted(() => ({ locale: "en" }));
vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  return {
    getTranslations: async (namespace: string) =>
      createTranslator({ locale: intl.locale, messages: (await import(`../../messages/${intl.locale}.json`)).default, namespace: namespace as never }),
    getRequestConfig: (f: unknown) => f,
  };
});
const { emailReply } = vi.hoisted(() => ({ emailReply: vi.fn(async () => 1) }));
const { alertTest } = vi.hoisted(() => ({ alertTest: vi.fn(async (to: string[]) => to.map((t) => ({ to: t, ok: true }))) }));
vi.mock("@/lib/external-feedback", () => ({ emailBuyersOfReply: emailReply, sendBuyerAlertTest: alertTest }));
vi.mock("@/lib/media", () => ({
  createDirectUpload: vi.fn(async () => ({ key: "k.jpg", uploadUrl: "https://upload", type: "IMAGE" })),
  inspectDirectUpload: vi.fn(),
  createDirectPdfUpload: vi.fn(async () => ({ key: "k.pdf", uploadUrl: "https://upload" })),
  inspectDirectPdf: vi.fn(async (key: string) => ({ url: `/media/${key}` })),
  isDirectPdfKey: (key: string) => key.endsWith(".pdf"),
  deleteUploadedFile: vi.fn(async () => {}),
}));

const signIn = (role: string) => vi.mocked(auth).mockResolvedValue({ user: { id: "u1", name: "Ravi", role, staffMarketScope: "both", staffPermissions: [...STAFF_AREAS] } } as never);
beforeEach(() => {
  intl.locale = "en";
  signIn("ADMIN");
  vi.mocked(deleteUploadedFile).mockClear();
});

const request = {
  title: "",
  openedOn: "2026-12-20",
  budget: "",
  budgetCurrency: "usd",
  note: "",
  items: [
    { variety: "Blue sapphire", amount: "5", unit: "CT", shape: "Oval", clarity: "" },
    { variety: "Spinel", amount: "2", unit: "PCS", shape: "", clarity: "VS" },
  ],
};

describe("who can use these", () => {
  it.each([
    ["a customer", "CUSTOMER", [...STAFF_AREAS]],
    ["staff without the requests area", "STAFF", STAFF_AREAS.filter((a) => a !== "requests")],
  ])("refuses %s every action", async (_who, role, permissions) => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "u1", name: "Ravi", role, staffMarketScope: "both", staffPermissions: permissions } } as never);
    for (const action of Object.values(actions) as ((...args: unknown[]) => Promise<unknown>)[]) {
      await expect(action("x", "y", "z"), action.name).rejects.toThrow("FORBIDDEN");
    }
  });

  it("lets staff with the requests area in", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "u1", name: "Ravi", role: "STAFF", staffMarketScope: "lk", staffPermissions: ["requests"] } } as never);
    prismaMock.externalSubmission.findUnique.mockResolvedValue({ requestId: "r1" } as never);
    expect(await actions.setExternalSubmissionStatusAction("s1", "ACCEPTED")).toEqual({ ok: true });
  });

  it("opens the pages to staff with the requests area, and only them", () => {
    for (const path of ["external-buyers", "external-buyers/b1", "external-buyers/requests/r1/edit"]) {
      expect(staffCanAccessPath(["requests"], `/admin/${path}`), path).toBe(true);
      expect(staffCanAccessPath(STAFF_AREAS.filter((a) => a !== "requests"), `/admin/${path}`), path).toBe(false);
    }
  });
});

describe("share links", () => {
  it("makes a new link with a random token and code, open as often as they like", async () => {
    prismaMock.externalRequest.findUnique.mockResolvedValue({ id: "r1" } as never);

    const result = await actions.saveExternalShareAction(null, "r1", { code: "", access: "PERMANENT", maxOpens: "5", expiresOn: "", showSubmissions: "on", showPrices: "on" });

    expect(result).toEqual({ ok: true });
    const data = prismaMock.externalRequestShare.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ requestId: "r1", maxOpens: null, expiresAt: null, showSubmissions: true, showPrices: true, showRejected: false });
    expect(data.token).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(data.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  });

  it("limits the opens and ends on the chosen day in Sri Lanka", async () => {
    prismaMock.externalRequest.findUnique.mockResolvedValue({ id: "r1" } as never);

    await actions.saveExternalShareAction(null, "r1", { code: "pearl 42", access: "LIMITED", maxOpens: "3", expiresOn: "2026-12-31" });

    expect(prismaMock.externalRequestShare.create.mock.calls[0][0].data).toMatchObject({
      code: "PEARL42",
      maxOpens: 3,
      expiresAt: new Date("2026-12-31T23:59:59+05:30"),
      showSubmissions: false,
    });
  });

  it("asks how many opens a limited link gets", async () => {
    expect(await actions.saveExternalShareAction(null, "r1", { access: "LIMITED", maxOpens: "" })).toEqual({ ok: false, error: "Enter how many times it can be opened." });
  });

  it("keeps the code and the count unless told otherwise", async () => {
    prismaMock.externalRequestShare.updateMany.mockResolvedValue({ count: 1 });

    await actions.saveExternalShareAction("sh1", "r1", { code: "", access: "PERMANENT", showSubmissions: "on" });
    expect(prismaMock.externalRequestShare.updateMany.mock.calls[0][0].data).not.toHaveProperty("code");
    expect(prismaMock.externalRequestShare.updateMany.mock.calls[0][0].data).not.toHaveProperty("opens");

    await actions.saveExternalShareAction("sh1", "r1", { code: "NEWCODE", access: "PERMANENT", resetOpens: "on" });
    // A new code lifts a lock: the guessing was at the old one.
    expect(prismaMock.externalRequestShare.updateMany.mock.calls[1][0]).toMatchObject({ where: { id: "sh1", requestId: "r1" }, data: { code: "NEWCODE", opens: 0, failedTries: 0, lockedAt: null } });
  });

  it("pauses, resumes and unlocks a link", async () => {
    prismaMock.externalRequestShare.findUnique.mockResolvedValue({ requestId: "r1" } as never);

    expect(await actions.setExternalSharePausedAction("sh1", true)).toEqual({ ok: true });
    expect(prismaMock.externalRequestShare.update.mock.calls[0][0].data.pausedAt).toBeInstanceOf(Date);
    await actions.setExternalSharePausedAction("sh1", false);
    expect(prismaMock.externalRequestShare.update.mock.calls[1][0].data).toEqual({ pausedAt: null });

    expect(await actions.unlockExternalShareAction("sh1")).toEqual({ ok: true });
    expect(prismaMock.externalRequestShare.update.mock.calls[2][0]).toEqual({ where: { id: "sh1" }, data: { lockedAt: null, failedTries: 0 } });

    prismaMock.externalRequestShare.findUnique.mockResolvedValue(null);
    expect(await actions.unlockExternalShareAction("gone")).toMatchObject({ ok: false });
  });
});

describe("requests", () => {
  it("saves a new request with its variety lines in order, and an empty budget as an open one", async () => {
    prismaMock.externalBuyer.findUnique.mockResolvedValue({ id: "b1" } as never);
    prismaMock.externalRequest.create.mockResolvedValue({ id: "r1" } as never);

    const result = await actions.saveExternalRequestAction(null, "b1", request);

    expect(result).toEqual({ ok: true, redirectTo: "/admin/external-buyers/requests/r1" });
    expect(prismaMock.externalRequest.create).toHaveBeenCalledWith({
      data: {
        title: null,
        openedOn: new Date("2026-12-20T00:00:00Z"),
        status: "OPEN",
        budget: null,
        budgetCurrency: "USD",
        note: null,
        buyerId: "b1",
        items: {
          create: [
            { variety: "Blue sapphire", amount: 5, unit: "CT", shape: "Oval", clarity: null, pieceWeight: null, heat: null, sortOrder: 0 },
            { variety: "Spinel", amount: 2, unit: "PCS", shape: null, clarity: "VS", pieceWeight: null, heat: null, sortOrder: 1 },
          ],
        },
      },
    });
  });

  it("keeps a weight per piece only for pieces, and heated or unheated when chosen", async () => {
    prismaMock.externalBuyer.findUnique.mockResolvedValue({ id: "b1" } as never);
    prismaMock.externalRequest.create.mockResolvedValue({ id: "r1" } as never);

    await actions.saveExternalRequestAction(null, "b1", {
      ...request,
      items: [
        { variety: "Pink sapphire", amount: "2", unit: "PCS", shape: "", clarity: "", pieceWeight: "2", heat: "UNHEATED" },
        { variety: "Spinel", amount: "5", unit: "CT", shape: "", clarity: "", pieceWeight: "1.5", heat: "" },
      ],
    });

    const items = prismaMock.externalRequest.create.mock.calls[0][0].data.items as { create: { pieceWeight: number | null; heat: string | null }[] };
    expect(items.create.map((i) => [i.pieceWeight, i.heat])).toEqual([[2, "UNHEATED"], [null, null]]);
    expect(await actions.saveExternalRequestAction(null, "b1", { ...request, items: [{ ...request.items[1], heat: "WARM" }] })).toEqual({ ok: false, error: "Choose heated or unheated." });
    expect(await actions.saveExternalRequestAction(null, "b1", { ...request, items: [{ ...request.items[1], pieceWeight: "-1" }] })).toEqual({ ok: false, error: "Check the weight per piece." });
  });

  it("says what's wrong in the page's language", async () => {
    intl.locale = "de";
    expect(await actions.saveExternalRequestAction(null, "b1", { ...request, items: [] })).toEqual({ ok: false, error: "Fügen Sie mindestens eine Sorte hinzu." });
    expect(await actions.saveExternalRequestAction(null, "b1", { ...request, openedOn: "" })).toEqual({ ok: false, error: "Wählen Sie ein Datum." });
  });

  it("needs at least one variety, and an amount on each", async () => {
    expect(await actions.saveExternalRequestAction(null, "b1", { ...request, items: [] })).toEqual({ ok: false, error: "Add at least one variety." });
    expect(await actions.saveExternalRequestAction(null, "b1", { ...request, items: [{ ...request.items[0], amount: "0" }] })).toEqual({ ok: false, error: "Check the amount on each line." });
    expect(prismaMock.externalRequest.create).not.toHaveBeenCalled();
  });

  it("replaces the lines when a request is edited", async () => {
    prismaMock.externalRequest.findUnique.mockResolvedValue({ id: "r1" } as never);

    const result = await actions.saveExternalRequestAction("r1", "b1", { ...request, budget: "2500", status: "FULFILLED" });

    expect(result.ok).toBe(true);
    expect(prismaMock.externalRequestItem.deleteMany).toHaveBeenCalledWith({ where: { requestId: "r1" } });
    expect(prismaMock.externalRequest.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "r1" },
      data: expect.objectContaining({ budget: 2500, status: "FULFILLED" }),
    }));
  });

  it("deletes a request's stored photos and videos with it", async () => {
    prismaMock.externalRequest.findUnique.mockResolvedValue({ buyerId: "b1" } as never);
    prismaMock.externalMedia.findMany.mockResolvedValue([{ url: "/media/a.jpg" }, { url: "/media/b.mp4" }] as never);

    const result = await actions.deleteExternalRequestAction("r1");

    expect(result).toEqual({ ok: true, redirectTo: "/admin/external-buyers/b1" });
    expect(prismaMock.externalRequest.delete).toHaveBeenCalledWith({ where: { id: "r1" } });
    expect(deleteUploadedFile).toHaveBeenCalledWith("/media/a.jpg");
    expect(deleteUploadedFile).toHaveBeenCalledWith("/media/b.mp4");
  });
});

describe("submissions", () => {
  it("adds one to a request, pending unless said otherwise", async () => {
    prismaMock.externalRequest.findUnique.mockResolvedValue({ id: "r1" } as never);
    prismaMock.externalSubmission.create.mockResolvedValue({ id: "s9" } as never);

    const result = await actions.saveExternalSubmissionAction(null, "r1", { submittedOn: "2026-12-22", description: "Sapphire 5.1 ct", price: "1800", askingPrice: "1500", currency: "USD", note: "" });

    // The new one's id, so the popup can send its files to it.
    expect(result).toEqual({ ok: true, id: "s9" });
    expect(prismaMock.externalSubmission.create).toHaveBeenCalledWith({
      data: { submittedOn: new Date("2026-12-22T00:00:00Z"), status: "PENDING", description: "Sapphire 5.1 ct", price: 1800, askingPrice: 1500, currency: "USD", note: null, supplierId: null, requestId: "r1" },
      select: { id: true },
    });
  });

  it("links an admin's chosen supplier, if it still exists", async () => {
    prismaMock.externalRequest.findUnique.mockResolvedValue({ id: "r1" } as never);
    const input = { submittedOn: "2026-12-22", currency: "LKR", supplierId: "sup1" };

    prismaMock.supplier.findUnique.mockResolvedValue(null);
    expect(await actions.saveExternalSubmissionAction(null, "r1", input)).toEqual({ ok: false, error: "That supplier was deleted. Choose another." });

    prismaMock.supplier.findUnique.mockResolvedValue({ id: "sup1" } as never);
    prismaMock.externalSubmission.create.mockResolvedValue({ id: "s9" } as never);
    expect(await actions.saveExternalSubmissionAction(null, "r1", input)).toEqual({ ok: true, id: "s9" });
    expect(prismaMock.externalSubmission.create.mock.calls[0][0].data).toMatchObject({ supplierId: "sup1" });
  });

  it("lets staff with the requests area pick a supplier and register a new one", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "u1", name: "Ravi", role: "STAFF", staffMarketScope: "lk", staffPermissions: ["requests"] } } as never);
    prismaMock.externalSubmission.updateMany.mockResolvedValue({ count: 1 } as never);
    prismaMock.supplier.findUnique.mockResolvedValue({ id: "sup1" } as never);
    prismaMock.supplier.create.mockResolvedValue({ id: "sup2", name: "Nimal" } as never);

    expect(await actions.saveExternalSubmissionAction("s1", "r1", { submittedOn: "2026-12-22", currency: "LKR", supplierId: "sup1" })).toEqual({ ok: true, id: "s1" });
    expect(prismaMock.externalSubmission.updateMany.mock.calls[0][0].data).toMatchObject({ supplierId: "sup1" });
    expect(await actions.addSupplierFromSubmissionAction({ name: "Nimal" })).toEqual({ ok: true, supplier: { id: "sup2", name: "Nimal" } });
  });

  it("registers a new supplier from the popup", async () => {
    prismaMock.supplier.create.mockResolvedValue({ id: "sup2", name: "Nimal" } as never);

    expect(await actions.addSupplierFromSubmissionAction({ name: "  ", role: "", phone: "" })).toEqual({ ok: false, error: "Enter the supplier's name." });
    expect(await actions.addSupplierFromSubmissionAction({ name: "Nimal", role: "Miner", phone: "" })).toEqual({ ok: true, supplier: { id: "sup2", name: "Nimal" } });
    expect(prismaMock.supplier.create).toHaveBeenCalledWith({ data: { name: "Nimal", role: "Miner", phone: null }, select: { id: true, name: true } });
  });

  it("changes the status to a known one only", async () => {
    prismaMock.externalSubmission.findUnique.mockResolvedValue({ requestId: "r1" } as never);

    expect(await actions.setExternalSubmissionStatusAction("s1", "DONE")).toEqual({ ok: false, error: "Choose a status." });
    expect(await actions.setExternalSubmissionStatusAction("s1", "ACCEPTED")).toEqual({ ok: true });
    expect(prismaMock.externalSubmission.update).toHaveBeenCalledWith({ where: { id: "s1" }, data: { status: "ACCEPTED" } });
  });
});

describe("who hears about buyers' comments", () => {
  it("saves the addresses, tidied, and tests them", async () => {
    signIn("ADMIN");
    prismaMock.commerceSettings.findUnique.mockResolvedValue({ id: "singleton", buyerAlertEmails: ["a@shop.com", "b@shop.com"] } as never);
    expect(await actions.saveBuyerAlertEmailsAction(" A@Shop.com, b@shop.com\na@shop.com ")).toEqual({ ok: true, emails: ["a@shop.com", "b@shop.com"] });
    expect(prismaMock.commerceSettings.update).toHaveBeenCalledWith({ where: { id: "singleton" }, data: { buyerAlertEmails: ["a@shop.com", "b@shop.com"] } });
    expect(await actions.sendBuyerAlertTestAction()).toEqual({ ok: true, sentTo: ["a@shop.com", "b@shop.com"] });
  });

  it("refuses a bad address, and staff can't change it", async () => {
    signIn("ADMIN");
    prismaMock.commerceSettings.findUnique.mockResolvedValue({ id: "singleton", buyerAlertEmails: [] } as never);
    expect(await actions.saveBuyerAlertEmailsAction("not-an-email")).toMatchObject({ ok: false });
    signIn("STAFF");
    await expect(actions.saveBuyerAlertEmailsAction("a@shop.com")).rejects.toThrow();
    expect(prismaMock.commerceSettings.update).not.toHaveBeenCalled();
  });
});

describe("comments with the buyer", () => {
  it("adds the shop's reply, emails buyers who asked, and says how many", async () => {
    prismaMock.externalRequest.findUnique.mockResolvedValue({ id: "r1" } as never);
    prismaMock.externalSubmission.findUnique.mockResolvedValue({ requestId: "r1" } as never);

    expect(await actions.addStaffCommentAction("r1", "s1", "  Yes, daylight video tomorrow.  ")).toEqual({ ok: true, emailed: 1 });
    expect(prismaMock.externalComment.create).toHaveBeenCalledWith({ data: { requestId: "r1", submissionId: "s1", fromBuyer: false, authorName: expect.any(String), body: "Yes, daylight video tomorrow." } });
    expect(emailReply).toHaveBeenCalledWith("r1", "Yes, daylight video tomorrow.");
  });

  it("refuses an empty reply or one on another request's offer", async () => {
    prismaMock.externalRequest.findUnique.mockResolvedValue({ id: "r1" } as never);
    expect(await actions.addStaffCommentAction("r1", null, "  ")).toMatchObject({ ok: false });
    prismaMock.externalSubmission.findUnique.mockResolvedValue({ requestId: "r2" } as never);
    expect(await actions.addStaffCommentAction("r1", "s9", "Hello")).toMatchObject({ ok: false });
    expect(prismaMock.externalComment.create).not.toHaveBeenCalled();
  });
});

describe("photos and videos", () => {
  it("attaches an upload to exactly one request or submission", async () => {
    expect(await actions.addExternalMediaAction({ key: "k.jpg" })).toEqual({ ok: false, error: "Missing what the file belongs to." });
    expect(await actions.addExternalMediaAction({ key: "k.jpg", requestId: "r1", submissionId: "s1" })).toEqual({ ok: false, error: "Missing what the file belongs to." });
  });

  it("checks the upload landed and adds it at the end", async () => {
    prismaMock.externalSubmission.findUnique.mockResolvedValue({ id: "s1" } as never);
    vi.mocked(inspectDirectUpload).mockResolvedValue({ url: "/media/k.mp4", type: "VIDEO" });
    prismaMock.externalMedia.count.mockResolvedValue(2);

    const result = await actions.addExternalMediaAction({ key: "k.mp4", submissionId: "s1" });

    expect(result).toEqual({ ok: true });
    expect(prismaMock.externalMedia.create).toHaveBeenCalledWith({ data: { submissionId: "s1", url: "/media/k.mp4", type: "VIDEO", fileName: null, certificate: false, sortOrder: 2 } });
  });

  it("takes a PDF certificate, keeping its name", async () => {
    prismaMock.externalSubmission.findUnique.mockResolvedValue({ id: "s1" } as never);
    prismaMock.externalMedia.count.mockResolvedValue(0);

    expect(await actions.requestExternalMediaUpload({ contentType: "application/pdf", size: 1000 })).toEqual({ ok: true, key: "k.pdf", uploadUrl: "https://upload" });
    expect(await actions.addExternalMediaAction({ key: "k.pdf", submissionId: "s1", fileName: "GRS report.pdf", certificate: true })).toEqual({ ok: true });
    expect(inspectDirectUpload).not.toHaveBeenCalled();
    expect(prismaMock.externalMedia.create).toHaveBeenCalledWith({ data: { submissionId: "s1", url: "/media/k.pdf", type: "IMAGE", fileName: "GRS report.pdf", certificate: true, sortOrder: 0 } });
  });

  it("refuses a key that isn't a finished upload", async () => {
    prismaMock.externalRequest.findUnique.mockResolvedValue({ id: "r1" } as never);
    vi.mocked(inspectDirectUpload).mockRejectedValue(new Error("Invalid upload reference."));

    expect(await actions.addExternalMediaAction({ key: "../other", requestId: "r1" })).toEqual({ ok: false, error: "Invalid upload reference." });
    expect(prismaMock.externalMedia.create).not.toHaveBeenCalled();
  });
});
