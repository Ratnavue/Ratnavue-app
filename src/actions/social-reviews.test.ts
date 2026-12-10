import { describe, it, expect, vi, beforeEach } from "vitest";
import { createSocialReview, moveSocialReview } from "@/actions/social-reviews";
import { prisma } from "@/lib/prisma";
import { platformFromUrl } from "@/lib/social-reviews-shared";

vi.mock("@/lib/rbac", () => ({
  requireAdmin: vi.fn().mockResolvedValue({ id: "admin-1", role: "ADMIN" }),
  requireStaffArea: vi.fn().mockResolvedValue({ id: "admin-1", role: "ADMIN", staffMarketScope: null }),
  requireMarketAccess: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/media", () => ({
  saveUploadedMedia: vi.fn().mockResolvedValue({ url: "/media/shot.webp", type: "IMAGE" }),
  deleteUploadedFile: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    socialReview: {
      aggregate: vi.fn(),
      create: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn((args: unknown) => args),
    },
    gemstone: { findUnique: vi.fn() },
    jewelryPiece: { findUnique: vi.fn() },
    $transaction: vi.fn().mockResolvedValue([]),
  },
}));

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ market: "intl", platform: "INSTAGRAM", authorName: "Nadia", body: "Beautiful sapphire!", ...fields })) fd.append(k, v);
  return fd;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(prisma.socialReview.aggregate).mockResolvedValue({ _min: { sortOrder: 3 } } as never);
});

describe("createSocialReview", () => {
  it("saves a comment first in the list, with the handle's @ dropped and no stars", async () => {
    const result = await createSocialReview(form({ authorHandle: "@@nadia.p", postUrl: "instagram.com/p/abc" }));
    expect(result.ok).toBe(true);
    expect(prisma.socialReview.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        market: "intl",
        platform: "INSTAGRAM",
        authorName: "Nadia",
        authorHandle: "nadia.p",
        rating: null,
        postUrl: "https://instagram.com/p/abc",
        sortOrder: 2,
        gemstoneId: null,
        jewelryId: null,
      }),
    });
  });

  it("refuses stars outside 1-5 and a missing text", async () => {
    expect((await createSocialReview(form({ rating: "6" }))).ok).toBe(false);
    expect((await createSocialReview(form({ body: "  " }))).ok).toBe(false);
    expect(prisma.socialReview.create).not.toHaveBeenCalled();
  });

  it("only ties a review to a product of the same store", async () => {
    vi.mocked(prisma.gemstone.findUnique).mockResolvedValue({ market: "lk" } as never);
    const other = await createSocialReview(form({ item: "g:gem-1" }));
    expect(other.ok).toBe(false);

    vi.mocked(prisma.gemstone.findUnique).mockResolvedValue({ market: "intl" } as never);
    const same = await createSocialReview(form({ item: "g:gem-1" }));
    expect(same.ok).toBe(true);
    expect(prisma.socialReview.create).toHaveBeenCalledWith({ data: expect.objectContaining({ gemstoneId: "gem-1", jewelryId: null }) });
  });
});

describe("moveSocialReview", () => {
  it("renumbers the whole store list with the review moved", async () => {
    vi.mocked(prisma.socialReview.findUnique).mockResolvedValue({ id: "b", market: "intl" } as never);
    vi.mocked(prisma.socialReview.findMany).mockResolvedValue([{ id: "a" }, { id: "b" }, { id: "c" }] as never);
    await moveSocialReview("b", -1);
    const calls = vi.mocked(prisma.socialReview.update).mock.calls.map(([args]) => args);
    expect(calls).toEqual([
      { where: { id: "b" }, data: { sortOrder: 0 } },
      { where: { id: "a" }, data: { sortOrder: 1 } },
      { where: { id: "c" }, data: { sortOrder: 2 } },
    ]);
  });
});

describe("platformFromUrl", () => {
  it("knows Facebook and Instagram links", () => {
    expect(platformFromUrl("https://www.facebook.com/ratnavue/posts/123")).toBe("FACEBOOK");
    expect(platformFromUrl("https://m.facebook.com/story.php?id=1")).toBe("FACEBOOK");
    expect(platformFromUrl("https://www.instagram.com/p/abc/")).toBe("INSTAGRAM");
    expect(platformFromUrl("https://example.com")).toBeNull();
    expect(platformFromUrl("not a link")).toBeNull();
  });
});
