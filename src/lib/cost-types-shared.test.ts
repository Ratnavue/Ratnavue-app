import { describe, it, expect } from "vitest";
import { COST_GROUPS, DEFAULT_COST_TYPES, groupCostTypes, withCostGroup } from "@/lib/cost-types-shared";

describe("cost types", () => {
  it("groups saved types in cluster order, putting an unknown group under Running the business", () => {
    expect(groupCostTypes([
      { name: "Travel", groupName: "Running the business" },
      { name: "Stone purchase", groupName: "Stones & gem work" },
      { name: "Odd one", groupName: "Something old" },
    ])).toEqual([
      { group: "Stones & gem work", names: ["Stone purchase"] },
      { group: "Running the business", names: ["Travel", "Odd one"] },
    ]);
  });

  it("puts an extra group first without repeating its names", () => {
    const types = [{ group: "Packaging & delivery", names: ["Packaging", "Shipping"] }];
    expect(withCostGroup(types, { group: "Import", names: ["Shipping", "Customs duty"] })).toEqual([
      { group: "Import", names: ["Shipping", "Customs duty"] },
      { group: "Packaging & delivery", names: ["Packaging"] },
    ]);
  });

  it("has a default list for every group, with no name twice", () => {
    expect(Object.keys(DEFAULT_COST_TYPES)).toEqual([...COST_GROUPS]);
    const names = Object.values(DEFAULT_COST_TYPES).flat();
    expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(names.length);
  });
});

describe("expenseTotalsByGroup", () => {
  it("totals by cluster per currency, with tax and unlisted types in their own groups", async () => {
    const { expenseTotalsByGroup } = await import("@/lib/cost-types-shared");
    const types = [
      { group: "Stones & gem work", names: ["Stone purchase"] },
      { group: "Running the business", names: ["Travel", "Rent"] },
    ];
    const e = (category: string, amount: number, currency = "LKR", taxPeriod: string | null = null) => ({ category, amount, currency, taxPeriod });
    expect(expenseTotalsByGroup([e("Rent", 50000), e("Travel", 1500.5), e("Old label", 300), e("Income tax", 9000, "LKR", "2026/27"), e("Stone purchase", 200, "USD"), e("Stone purchase", 1000)], types)).toEqual([
      { group: "Stones & gem work", amounts: [{ currency: "USD", amount: 200 }, { currency: "LKR", amount: 1000 }] },
      { group: "Running the business", amounts: [{ currency: "LKR", amount: 51500.5 }] },
      { group: "Tax", amounts: [{ currency: "LKR", amount: 9000 }] },
      { group: "Not on the list", amounts: [{ currency: "LKR", amount: 300 }] },
    ]);
  });
});
