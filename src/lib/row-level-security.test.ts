import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "fs";
import path from "path";

// Supabase exposes every table without row-level security through its public
// data API, and Prisma never enables it: each migration that creates a table
// has to (see 20260904143304_enable_row_level_security).
describe("row-level security", () => {
  it("is enabled by a migration for every table", () => {
    const dir = path.resolve(process.cwd(), "prisma/migrations");
    const open = new Set<string>();
    for (const name of readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
      const sql = readFileSync(path.join(dir, name, "migration.sql"), "utf8");
      for (const m of sql.matchAll(/(CREATE TABLE|DROP TABLE)(?: IF (?:NOT )?EXISTS)? "(\w+)"|ALTER TABLE "(\w+)" ENABLE ROW LEVEL SECURITY/g)) {
        if (m[1] === "CREATE TABLE") open.add(m[2]);
        else open.delete(m[2] ?? m[3]);
      }
    }
    expect([...open]).toEqual([]);
  });
});
