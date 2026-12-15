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
