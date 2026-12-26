import { describe, expect, it } from "vitest";
import { enquiryText, fit, matchSuppliers, stoneWords, whatsappNumber, type MatchItem, type MatchSupplier } from "@/lib/supplier-match";

const item = (over: Partial<MatchItem> = {}): MatchItem => ({ id: "i1", variety: "Blue sapphire", unit: "PCS", amount: 5, pieceWeight: 2, heat: null, ...over });
const supplier = (over: Partial<MatchSupplier> & { id: string }): MatchSupplier => ({ name: over.id, specialties: [], lots: [], offers: [], ...over });

describe("reading stone names", () => {
  it("keeps what the stone is, singular, without heat words or sizes", () => {
    expect(stoneWords("Unheated Blue Sapphires 1.2ct")).toEqual(["blue", "sapphire"]);
    expect(stoneWords("Rubies")).toEqual(["ruby"]);
    expect(stoneWords("Chrysoberyl cat's eye")).toEqual(["chrysoberyl", "catseye"]);
  });
});

describe("how well a name fits", () => {
  it("ranks the same stone over a finer one over the broad name", () => {
    expect(fit("Blue sapphire", null, "Blue sapphire")).toBe(10);
    expect(fit("Blue sapphire", null, "Royal blue sapphire")).toBe(8);
    expect(fit("Blue sapphire", null, "Sapphires")).toBe(6);
  });

  it("doesn't take another colour, or ruby for sapphire", () => {
    expect(fit("Blue sapphire", null, "Pink sapphire")).toBe(0);
    expect(fit("Ruby", null, "Sapphires")).toBe(0);
    expect(fit("Spinel", null, "Sapphires")).toBe(0);
  });

  it("counts the family under another name a little", () => {
    expect(fit("Chrysoberyl", null, "Alexandrite")).toBe(4);
    expect(fit("Rubies", null, "Star ruby")).toBe(8);
  });

  it("rewards the wanted heat and marks down the other", () => {
    expect(fit("Blue sapphire", "UNHEATED", "Unheated blue sapphire")).toBe(12);
    expect(fit("Blue sapphire", "UNHEATED", "Heated sapphires")).toBe(3);
    expect(fit("Blue sapphire", null, "Heated sapphires")).toBe(6);
  });
});

describe("ranking suppliers", () => {
  const now = new Date("2026-12-01");
  const suppliers = [
    supplier({ id: "tags", specialties: ["Unheated blue sapphire", "Sapphires"] }),
    supplier({ id: "broad", specialties: ["Sapphires", "Spinel"] }),
    supplier({ id: "pink", specialties: ["Pink sapphire"] }),
    supplier({ id: "history", lots: [{ names: ["Blue sapphire parcel", "Blue sapphire 1.1ct"], acquiredAt: now }, { names: ["Blue sapphires"], acquiredAt: new Date("2026-05-01") }] }),
    supplier({
      id: "offered",
      offers: [
        { requestId: "old", varieties: ["blue sapphire"], status: "ACCEPTED", buyerResponse: "INTERESTED", at: now },
        { requestId: "this", varieties: ["blue sapphire"], status: "PENDING", buyerResponse: null, at: now },
      ],
    }),
  ];

  it("puts the closest first, with the reasons, and leaves out who doesn't fit", () => {
    const found = matchSuppliers(item({ heat: "UNHEATED" }), suppliers, "this");
    expect(found.map((m) => m.supplierId)).toEqual(["tags", "history", "offered", "broad"]);
    expect(found[0].reasons[0]).toEqual({ kind: "tag", tag: "Unheated blue sapphire", exact: true });
    expect(found.find((m) => m.supplierId === "history")?.reasons).toEqual([{ kind: "lots", count: 2, last: now }]);
    const offered = found.find((m) => m.supplierId === "offered")!;
    expect(offered.reasons).toEqual([{ kind: "offers", count: 1, accepted: 1, liked: 1 }, { kind: "offeredHere" }]);
  });

  it("adds trade tags that suit the order", () => {
    const [m] = matchSuppliers(item({ amount: 2 }), [supplier({ id: "pairs", specialties: ["Blue sapphire", "Matched pairs"] })], "r");
    expect(m.reasons).toContainEqual({ kind: "trade", tag: "Matched pairs" });
  });
});

describe("the enquiry", () => {
  it("lists what's wanted in plain words", () => {
    const text = enquiryText("Nimal", [{ variety: "Blue sapphire", amount: 5, unit: "PCS", pieceWeight: 2, shape: "Oval", clarity: null, heat: "UNHEATED" }]);
    expect(text).toContain("Hi Nimal");
    expect(text).toContain("• 5 pcs unheated Blue sapphire (about 2 ct each), Oval");
  });
});

describe("WhatsApp numbers", () => {
  it("adds Sri Lanka's code to a local number and keeps international ones", () => {
    expect(whatsappNumber("077 123 4567")).toBe("94771234567");
    expect(whatsappNumber("+44 20 7946 0958")).toBe("442079460958");
    expect(whatsappNumber("0094-77-1234567")).toBe("94771234567");
    expect(whatsappNumber("12")).toBeNull();
    expect(whatsappNumber(null)).toBeNull();
  });
});
