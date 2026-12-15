import { describe, it, expect, vi } from "vitest";
import { prismaMock } from "@/test/prisma-mock";
import { getHomeCollections } from "@/lib/home-collections";

vi.mock("next/cache", () => ({ unstable_cache: <T,>(fn: T) => fn }));
vi.mock("@/lib/collections", () => ({
  getAllCollections: vi.fn().mockResolvedValue([
    { key: "live", label: "Live one", emoji: "✨" },
    { key: "hidden", label: "Hidden one", emoji: "" },
    { key: "off-home", label: "Not on home", emoji: "" },
    { key: "empty", label: "Empty", emoji: "" },
  ]),
}));
vi.mock("@/lib/page-visibility", () => ({
  getPageVisibilities: vi.fn().mockResolvedValue({ live: "LIVE", hidden: "HIDDEN", "off-home": "LIVE", empty: "LIVE" }),
}));
const content = (urlSlug: string, extra: object = {}) => ({ urlSlug, heroSubtext: "Blurb", heroImage: "", showOnHome: true, ...extra });
vi.mock("@/lib/subculture-content", () => ({
  getAllSubcultureContent: vi.fn(async () => ({
    live: content("live-slug"),
    hidden: content("hidden"),
    "off-home": content("off", { showOnHome: false }),
    empty: content("empty"),
  })),
}));

describe("getHomeCollections", () => {
  it("lists only live, home-enabled collections with items, with a photo and count", async () => {
    const photo = (url: string) => ({ media: [{ url }] });
    prismaMock.subcultureCollectionItem.findMany.mockResolvedValue([
      { collection: "live", gemstone: null, jewelry: { media: [] } },
      { collection: "live", gemstone: photo("/media/a.webp"), jewelry: null },
      { collection: "hidden", gemstone: photo("/media/b.webp"), jewelry: null },
      { collection: "off-home", gemstone: photo("/media/c.webp"), jewelry: null },
    ] as never);
    expect(await getHomeCollections("intl")).toEqual([
      { key: "live", label: "Live one", emoji: "✨", blurb: "Blurb", href: "/collections/live-slug", image: "/media/a.webp", count: 2 },
    ]);
  });
});
