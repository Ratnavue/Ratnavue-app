import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { navKey } from "@/lib/staff-permissions";
import { SUPPORTED_LOCALES } from "@/i18n/request";

// Every link in the admin menus has its name in every language, so the
// sidebar never mixes English into a translated menu.
const sources = ["src/components/admin/AdminSidebar.tsx", "src/lib/staff-permissions.ts"].map((f) => fs.readFileSync(path.join(process.cwd(), f), "utf8"));
const hrefs = [...new Set(sources.flatMap((s) => [...s.matchAll(/\{ href: "(\/admin[^"]*)", label: "/g)].map((m) => m[1])))];

describe("admin menu translations", () => {
  it("finds the menu links", () => {
    expect(hrefs.length).toBeGreaterThan(50);
  });

  it.each([...SUPPORTED_LOCALES])("names every link in %s", (locale) => {
    const nav = JSON.parse(fs.readFileSync(path.join(process.cwd(), "messages", `${locale}.json`), "utf8")).admin.nav as Record<string, string>;
    expect(hrefs.filter((href) => !nav[navKey(href)])).toEqual([]);
  });
});
