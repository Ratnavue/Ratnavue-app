import { describe, it, expect, vi } from "vitest";
import { prismaMock } from "@/test/prisma-mock";
import { moveCollectionItem } from "@/actions/subculture-items";
import { auth } from "@/lib/auth";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@/lib/subculture-content", () => ({ getSubcultureContent: vi.fn().mockResolvedValue({ urlSlug: "bridal" }) }));

function as(role: "ADMIN" | "STAFF", scope: string | null = null, permissions: string[] = ["catalog"]) {
  vi.mocked(auth).mockResolvedValue({ user: { id: "u1", role, staffMarketScope: scope, staffPermissions: permissions } } as never);
}
const row = (id: string, sortOrder: number, market: string) => ({ id, collection: "c-bridal", sortOrder, gemstone: null, jewelry: { market } });
// Display order: intl A, lk B, intl C
const rows = [row("a", 0, "intl"), row("b", 1, "lk"), row("c", 2, "intl")];

describe("moveCollectionItem", () => {
  it("lets catalog staff move an item of their store, past the other store's items", async () => {
    as("STAFF", "intl");
    prismaMock.subcultureCollectionItem.findUnique.mockResolvedValue(rows[2] as never);
    prismaMock.subcultureCollectionItem.findMany.mockResolvedValue(rows as never);

    expect(await moveCollectionItem("c", "up")).toEqual({ ok: true });
    // Swapped with A (the previous intl item), not B (Sri Lanka's).
    expect(prismaMock.subcultureCollectionItem.update).toHaveBeenCalledWith({ where: { id: "c" }, data: { sortOrder: 0 } });
    expect(prismaMock.subcultureCollectionItem.update).toHaveBeenCalledWith({ where: { id: "a" }, data: { sortOrder: 2 } });
  });

  it("an admin moves through every item", async () => {
    as("ADMIN");
    prismaMock.subcultureCollectionItem.findUnique.mockResolvedValue(rows[2] as never);
    prismaMock.subcultureCollectionItem.findMany.mockResolvedValue(rows as never);

    await moveCollectionItem("c", "up");
    expect(prismaMock.subcultureCollectionItem.update).toHaveBeenCalledWith({ where: { id: "b" }, data: { sortOrder: 2 } });
  });

  it("refuses staff from another store, and staff without the catalog area", async () => {
    as("STAFF", "lk");
    prismaMock.subcultureCollectionItem.findUnique.mockResolvedValue(rows[0] as never);
    await expect(moveCollectionItem("a", "down")).rejects.toThrow("FORBIDDEN");

    as("STAFF", "both", ["orders"]);
    await expect(moveCollectionItem("a", "down")).rejects.toThrow("FORBIDDEN");
    expect(prismaMock.subcultureCollectionItem.update).not.toHaveBeenCalled();
  });
});
