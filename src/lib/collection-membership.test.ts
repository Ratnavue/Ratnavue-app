import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/test/prisma-mock";
import { syncItemCollections } from "@/lib/collection-membership";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@/lib/collections", () => ({
  getAllCollections: vi.fn().mockResolvedValue([
    { key: "goth-dark-romantic", label: "Goth", shortLabel: "Goth", emoji: "", look: "goth-dark-romantic", custom: false },
    { key: "c-bridal", label: "Bridal", shortLabel: "Bridal", emoji: "", look: "dark-academia", custom: true },
  ]),
}));
vi.mock("@/lib/subculture-content", () => ({
  getAllSubcultureContent: vi.fn().mockResolvedValue({ "goth-dark-romantic": { urlSlug: "goth" }, "c-bridal": { urlSlug: "bridal" } }),
}));

const admin = { role: "ADMIN" };
function form(collections: string[], marker = true) {
  const fd = new FormData();
  if (marker) fd.append("collectionsField", "1");
  for (const c of collections) fd.append("collections", c);
  return fd;
}

describe("syncItemCollections", () => {
  beforeEach(() => {
    prismaMock.subcultureCollectionItem.count.mockResolvedValue(3);
  });

  it("adds the item to newly ticked collections and removes it from unticked ones", async () => {
    prismaMock.subcultureCollectionItem.findMany.mockResolvedValue([{ id: "row-1", collection: "goth-dark-romantic" }] as never);
    await syncItemCollections(admin, { jewelryId: "j1" }, form(["c-bridal"]));
    expect(prismaMock.subcultureCollectionItem.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["row-1"] } } });
    expect(prismaMock.subcultureCollectionItem.create).toHaveBeenCalledWith({ data: { collection: "c-bridal", jewelryId: "j1", sortOrder: 3 } });
  });

  it("ignores unknown collection keys and leaves unchanged memberships alone", async () => {
    prismaMock.subcultureCollectionItem.findMany.mockResolvedValue([{ id: "row-1", collection: "goth-dark-romantic" }] as never);
    await syncItemCollections(admin, { gemstoneId: "g1" }, form(["goth-dark-romantic", "made-up"]));
    expect(prismaMock.subcultureCollectionItem.deleteMany).not.toHaveBeenCalled();
    expect(prismaMock.subcultureCollectionItem.create).not.toHaveBeenCalled();
  });

  it("empties the item's collections when the picker is on the form with none ticked", async () => {
    prismaMock.subcultureCollectionItem.findMany.mockResolvedValue([{ id: "row-1", collection: "c-bridal" }] as never);
    await syncItemCollections(admin, { gemstoneId: "g1" }, form([]));
    expect(prismaMock.subcultureCollectionItem.deleteMany).toHaveBeenCalled();
  });

  it("does nothing for a form without the picker, or for staff", async () => {
    await syncItemCollections(admin, { gemstoneId: "g1" }, form([], false));
    await syncItemCollections({ role: "STAFF" }, { gemstoneId: "g1" }, form(["c-bridal"]));
    expect(prismaMock.subcultureCollectionItem.findMany).not.toHaveBeenCalled();
  });
});
