import { describe, expect, it } from "vitest";
import { ageLabel, freshness, pickRate } from "./rates";
import { opportunityScore } from "./overview";

const at = (iso: string) => new Date(iso);
function row(over: Partial<{ hsCode: string; kind: string; ratePct: number; source: string; year: number | null; verifiedAt: Date | null; fetchedAt: Date }>) {
  return { hsCode: "7103", kind: "DUTY", ratePct: 0, source: "research", note: null, year: null, verifiedAt: null, fetchedAt: at("2026-11-01"), ...over };
}

describe("pickRate", () => {
  it("prefers a staff-checked rate over a fetched one over desk research", () => {
    const rows = [row({ source: "research", ratePct: 5 }), row({ source: "WITS", hsCode: "710391", ratePct: 3, year: 2023 }), row({ source: "manual", ratePct: 4, verifiedAt: at("2026-11-20") })];
    expect(pickRate(rows, "7103", "DUTY")?.ratePct).toBe(4);
    expect(pickRate(rows.slice(0, 2), "7103", "DUTY")).toMatchObject({ ratePct: 3, source: "WITS", year: 2023 });
  });

  it("takes the newest tariff year, and the highest line in it, from WITS", () => {
    const rows = [
      row({ source: "WITS", hsCode: "710391", ratePct: 9, year: 2021 }),
      row({ source: "WITS", hsCode: "710391", ratePct: 0, year: 2023 }),
      row({ source: "WITS", hsCode: "710399", ratePct: 2.5, year: 2023 }),
    ];
    expect(pickRate(rows, "7103", "DUTY")).toMatchObject({ ratePct: 2.5, year: 2023 });
  });

  it("uses an all-goods VAT row unless the heading has its own", () => {
    const rows = [row({ hsCode: "ALL", kind: "VAT", ratePct: 18 }), row({ hsCode: "7113", kind: "VAT", ratePct: 3 })];
    expect(pickRate(rows, "7103", "VAT")?.ratePct).toBe(18);
    expect(pickRate(rows, "7113", "VAT")?.ratePct).toBe(3);
  });

  it("never mixes headings: jewellery lines don't count for loose stones", () => {
    expect(pickRate([row({ source: "WITS", hsCode: "711319", ratePct: 6, year: 2023 })], "7103", "DUTY")).toBeNull();
  });
});

describe("freshness and ages", () => {
  const now = at("2026-11-29T12:00:00Z");
  it("flags a rate by how old it is for its kind", () => {
    expect(freshness(at("2026-11-29"), "fx", now)).toBe("fresh");
    expect(freshness(at("2026-11-25"), "fx", now)).toBe("aging");
    expect(freshness(at("2026-11-01"), "fx", now)).toBe("stale");
    expect(freshness(at("2026-06-01"), "tariff", now)).toBe("fresh");
    expect(freshness(null, "fare", now)).toBe("stale");
  });

  it("says how long ago in plain words", () => {
    expect(ageLabel(at("2026-11-29T08:00:00Z"), now)).toBe("today");
    expect(ageLabel(at("2026-11-26T12:00:00Z"), now)).toBe("3 days ago");
    expect(ageLabel(at("2026-06-01"), now)).toBe("6 months ago");
    expect(ageLabel(null, now)).toBe("never");
  });
});

describe("opportunityScore", () => {
  it("rewards a big market, low duty, a cheap fare and your own sales", () => {
    const strong = opportunityScore({ lkExportsUsd: 100_000_000, dutyPct: 0, fareUsd: 300, ownOrders: 2 });
    const weak = opportunityScore({ lkExportsUsd: 200_000, dutyPct: 20, fareUsd: 1400, ownOrders: 0 });
    expect(strong).toBe(98);
    expect(weak).toBeLessThan(30);
    expect(opportunityScore({ lkExportsUsd: null, dutyPct: null, fareUsd: null, ownOrders: 0 })).toBe(20);
  });
});
