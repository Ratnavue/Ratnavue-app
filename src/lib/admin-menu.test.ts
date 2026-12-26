import { describe, it, expect } from "vitest";
import en from "../../messages/en.json";
import { ADMIN_MENU, menuCount, menuFor, menuTrail, type MenuNode } from "@/lib/admin-menu";
import { navKey, staffCanAccessPath } from "@/lib/staff-permissions";

const leaves = (nodes: MenuNode[]): Exclude<MenuNode, { kind: "group" }>[] => nodes.flatMap((n) => (n.kind === "group" ? leaves(n.items) : [n]));

describe("admin menu", () => {
  it("names every area, page and task in the English catalog", () => {
    const walk = (nodes: MenuNode[]): void =>
      nodes.forEach((n) => {
        if (n.kind === "group") {
          expect(en.admin.menu.groups).toHaveProperty(n.key);
          walk(n.items);
        } else if (n.kind === "page") expect(en.admin.nav).toHaveProperty(navKey(n.href));
        else expect(en.admin.search.tasks).toHaveProperty(n.task);
      });
    walk(ADMIN_MENU);
  });

  it("follows a path one level at a time", () => {
    const trail = menuTrail(ADMIN_MENU, "business.money");
    expect(trail?.map((g) => g.key)).toEqual(["business", "money"]);
    expect(menuTrail(ADMIN_MENU, "")).toEqual([]);
    expect(menuTrail(ADMIN_MENU, "business.nowhere")).toBeNull();
    expect(menuCount(trail![0])).toBeGreaterThan(menuCount(trail![1]));
  });

  it("shows staff only their own areas, and no admin-only tasks", () => {
    const menu = menuFor("STAFF", ["catalog"]);
    expect(menu.map((g) => g.key)).toEqual(["catalog"]);
    const found = leaves(menu);
    expect(found.every((n) => staffCanAccessPath(["catalog"], n.href))).toBe(true);
    expect(found.map((n) => n.href)).toContain("/admin/gems/new");
    expect(menuFor("STAFF", []).length).toBe(0);
    expect(leaves(menuFor("STAFF", ["orders"])).some((n) => n.kind === "task")).toBe(false);
  });

  it("lets any staff member with an area open the menu", () => {
    expect(staffCanAccessPath(["reviews"], "/admin/menu")).toBe(true);
    expect(staffCanAccessPath([], "/admin/menu")).toBe(false);
  });
});
