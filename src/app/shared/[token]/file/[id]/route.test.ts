import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock, resetPrismaMock } from "@/test/prisma-mock";
import { GET } from "./route";

const { hasPass } = vi.hoisted(() => ({ hasPass: vi.fn() }));
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("@/test/prisma-mock")).prismaMock }));
vi.mock("@/lib/external-share", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/external-share")>()), hasSharePass: hasPass }));
vi.mock("@/lib/media", () => ({ signedReadUrl: vi.fn(async (name: string) => `https://storage.example/${name}?sig=1`) }));
vi.mock("@/lib/media-cache", () => ({ readCached: vi.fn(async () => Buffer.from("img")), writeCached: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ storageClient: vi.fn(), MEDIA_BUCKET: "media" }));

const share = { id: "sh1", code: "PEARL42", requestId: "r1", maxOpens: null, opens: 1, expiresAt: null, pausedAt: null, lockedAt: null, showSubmissions: true, showRejected: false };
const get = (id = "m1") => GET(new Request("https://x/shared/tok/file/" + id), { params: Promise.resolve({ token: "tok", id }) });

beforeEach(() => {
  resetPrismaMock();
  hasPass.mockResolvedValue(true);
  prismaMock.externalRequestShare.findUnique.mockResolvedValue(share as never);
});

describe("a shared request's files", () => {
  it("serves a photo of the request to someone who typed the code", async () => {
    prismaMock.externalMedia.findUnique.mockResolvedValue({ url: "/media/aa.webp", requestId: "r1", submission: null } as never);
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/webp");
    expect(res.headers.get("Cache-Control")).toContain("private");
  });

  it("sends videos and PDFs to a short-lived signed address", async () => {
    prismaMock.externalMedia.findUnique.mockResolvedValue({ url: "/media/bb.pdf", requestId: null, submission: { requestId: "r1", status: "PENDING" } } as never);
    const res = await get();
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("https://storage.example/bb.pdf?sig=1");
  });

  it("turns away anyone without the code, and everyone while paused", async () => {
    prismaMock.externalMedia.findUnique.mockResolvedValue({ url: "/media/aa.webp", requestId: "r1", submission: null } as never);
    hasPass.mockResolvedValue(false);
    expect((await get()).status).toBe(403);

    hasPass.mockResolvedValue(true);
    prismaMock.externalRequestShare.findUnique.mockResolvedValue({ ...share, pausedAt: new Date() } as never);
    expect((await get()).status).toBe(403);
  });

  it("serves only files this link shows", async () => {
    // Another request's file.
    prismaMock.externalMedia.findUnique.mockResolvedValue({ url: "/media/aa.webp", requestId: "r2", submission: null } as never);
    expect((await get()).status).toBe(404);
    // A rejected offer, when the link hides those.
    prismaMock.externalMedia.findUnique.mockResolvedValue({ url: "/media/aa.webp", requestId: null, submission: { requestId: "r1", status: "REJECTED" } } as never);
    expect((await get()).status).toBe(404);
    // Offers at all, when the link hides them.
    prismaMock.externalRequestShare.findUnique.mockResolvedValue({ ...share, showSubmissions: false } as never);
    prismaMock.externalMedia.findUnique.mockResolvedValue({ url: "/media/aa.webp", requestId: null, submission: { requestId: "r1", status: "PENDING" } } as never);
    expect((await get()).status).toBe(404);
  });
});
