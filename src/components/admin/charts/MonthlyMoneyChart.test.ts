import { describe, it, expect } from "vitest";
import { monthHref } from "./MonthlyMoneyChart";

describe("monthHref", () => {
  it("opens the ledger on the whole month, up to today for this one", () => {
    expect(monthHref("2026-11", "2026-12-27")).toBe("/admin/ledger?from=2026-11-01&to=2026-11-30");
    expect(monthHref("2024-02", "2026-12-27")).toBe("/admin/ledger?from=2024-02-01&to=2024-02-29");
    expect(monthHref("2026-12", "2026-12-27")).toBe("/admin/ledger?from=2026-12-01&to=2026-12-27");
  });
});
