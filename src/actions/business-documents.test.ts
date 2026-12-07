import { describe, it, expect, vi, beforeEach } from "vitest";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { prismaMock } from "@/test/prisma-mock";
import * as actions from "@/actions/business-documents";
import { GET } from "@/app/admin/documents/[id]/file/route";
import { documentName, expiryStatus } from "@/lib/business-documents-shared";
import { auth } from "@/lib/auth";
import { STAFF_AREAS, staffCanAccessPath } from "@/lib/staff-permissions";

const { send, signed } = vi.hoisted(() => ({ send: vi.fn(), signed: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ storageClient: () => ({ send }), MEDIA_BUCKET: "media" }));
vi.mock("@aws-sdk/s3-request-presigner", () => ({ getSignedUrl: signed }));

const signIn = (role: string) => vi.mocked(auth).mockResolvedValue({ user: { id: "u1", role, staffMarketScope: "both", staffPermissions: [...STAFF_AREAS] } } as never);
const KEY = "0f8fad5b-d9cb-469f-a165-70867728950e.pdf";
const OLD = "1f8fad5b-d9cb-469f-a165-70867728950e.pdf";
const deleted = () => send.mock.calls.map(([c]) => c).filter((c) => c instanceof DeleteObjectCommand).map((c) => c.input);
const open = (id = "d1") => GET(new Request("http://x"), { params: Promise.resolve({ id }) } as never);

beforeEach(() => {
  signIn("ADMIN");
  send.mockReset().mockResolvedValue({ ContentLength: 1000 });
  signed.mockReset().mockResolvedValue("https://storage.test/signed");
});

describe("who can see business documents", () => {
  it.each(["STAFF", "CUSTOMER"])("refuses a %s every action and the file itself", async (role) => {
    signIn(role);
    for (const action of Object.values(actions) as ((...args: unknown[]) => Promise<unknown>)[]) {
      await expect(action("x", {}), action.name).rejects.toThrow("FORBIDDEN");
    }
    expect((await open()).status).toBe(404);
    expect(signed).not.toHaveBeenCalled();
    expect(staffCanAccessPath([...STAFF_AREAS], "/admin/documents")).toBe(false);
  });

  it("sends an admin to a one-minute link that isn't cached", async () => {
    prismaMock.businessDocument.findUnique.mockResolvedValue({ fileKey: KEY, fileName: "BR (1).pdf" } as never);
    const res = await open();
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("https://storage.test/signed");
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const [, command, options] = signed.mock.calls[0];
    expect(command).toBeInstanceOf(GetObjectCommand);
    // Never the bucket the public /media route reads from.
    expect(command.input).toMatchObject({ Bucket: "business-documents", Key: KEY, ResponseContentType: "application/pdf" });
    expect(options).toEqual({ expiresIn: 60 });
  });
});

describe("saveBusinessDocument", () => {
  it("needs nothing but the type", async () => {
    expect(await actions.saveBusinessDocument(null, { kind: "gem_dealer_licence", title: "", number: "", issuedOn: "", expiresOn: "" })).toEqual({ ok: true });
    expect(prismaMock.businessDocument.create).toHaveBeenCalledWith({
      data: { kind: "gem_dealer_licence", title: null, holder: null, number: null, issuedBy: null, issuedOn: null, expiresOn: null, note: null },
    });
    expect(await actions.saveBusinessDocument(null, { kind: "nonsense" })).toEqual({ ok: false, error: "Choose the type of document." });
  });

  it("refuses an expiry before the issue date", async () => {
    expect((await actions.saveBusinessDocument(null, { kind: "vat", issuedOn: "2026-05-01", expiresOn: "2026-04-01" })).ok).toBe(false);
  });

  it("replaces, keeps or removes the file", async () => {
    prismaMock.businessDocument.findUnique.mockResolvedValue({ fileKey: OLD } as never);
    await actions.saveBusinessDocument("d1", { kind: "vat" });
    expect(prismaMock.businessDocument.update.mock.calls[0][0].data).not.toHaveProperty("fileKey");
    expect(deleted()).toEqual([]);

    await actions.saveBusinessDocument("d1", { kind: "vat", file: { key: KEY, name: "VAT.pdf" } });
    expect(prismaMock.businessDocument.update.mock.calls[1][0].data).toMatchObject({ fileKey: KEY, fileName: "VAT.pdf" });
    expect(deleted()).toEqual([{ Bucket: "business-documents", Key: OLD }]);

    await actions.saveBusinessDocument("d1", { kind: "vat", file: null });
    expect(prismaMock.businessDocument.update.mock.calls[2][0].data).toMatchObject({ fileKey: null, fileName: null });
    expect(deleted()).toHaveLength(2);
  });

  it("won't point at an upload that isn't there, or a made-up name", async () => {
    expect((await actions.saveBusinessDocument(null, { kind: "vat", file: { key: "../media/x.pdf", name: "x" } })).ok).toBe(false);
    expect(send).not.toHaveBeenCalled();
    send.mockImplementation(async (c) => (c instanceof HeadObjectCommand ? { ContentLength: 0 } : {}));
    expect((await actions.saveBusinessDocument(null, { kind: "vat", file: { key: KEY, name: "x" } })).ok).toBe(false);
    expect(prismaMock.businessDocument.create).not.toHaveBeenCalled();
  });
});

describe("requestDocumentUpload", () => {
  it("takes PDFs and images up to 20MB", async () => {
    expect(await actions.requestDocumentUpload({ contentType: "application/pdf", size: 5_000_000 })).toMatchObject({ ok: true, key: expect.stringMatching(/\.pdf$/) });
    expect(signed.mock.calls[0][1].input.Bucket).toBe("business-documents");
    expect((await actions.requestDocumentUpload({ contentType: "text/html", size: 10 })).ok).toBe(false);
    expect((await actions.requestDocumentUpload({ contentType: "application/pdf", size: 21 * 1024 * 1024 })).ok).toBe(false);
  });
});

it("moves a deleted document to the recycle bin, keeping its file for a restore", async () => {
  prismaMock.businessDocument.findUnique.mockResolvedValue({ id: "d1", kind: "tin", title: null, fileKey: KEY } as never);
  expect(await actions.deleteBusinessDocument("d1")).toEqual({ ok: true });
  expect(prismaMock.deletedRecord.create.mock.calls[0][0].data).toMatchObject({ kind: "document", label: "Tax registration (TIN)", fileKeys: [KEY] });
  expect(prismaMock.businessDocument.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["d1"] } } });
  expect(deleted()).toEqual([]);
});

it("names a document and says when it runs out", () => {
  expect(documentName({ kind: "tin", title: null })).toBe("Tax registration (TIN)");
  expect(documentName({ kind: "tin", title: "My TIN" })).toBe("My TIN");
  const at = (d: string) => expiryStatus(new Date(`${d}T00:00:00Z`), "2026-12-07");
  expect(expiryStatus(null, "2026-12-07")).toBeNull();
  expect(at("2026-12-06")?.state).toBe("expired");
  expect(at("2026-12-07")?.label).toBe("Expires today");
  expect(at("2027-01-06")?.label).toBe("Expires in 30 days");
  expect(at("2027-12-07")?.state).toBe("ok");
});
