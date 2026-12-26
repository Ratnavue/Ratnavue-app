import { describe, expect, it } from "vitest";
import { cleanLocalNumber, flagOf, formatPhone, normalizePhone, splitPhone, whatsappLink } from "@/lib/phone";
import { supplierSchema } from "@/lib/validation/trade";

describe("phone numbers", () => {
  it("drops the leading 0 and anything that isn't a digit as it's typed", () => {
    expect(cleanLocalNumber("077 780-1607")).toBe("77 7801607");
    expect(cleanLocalNumber("00771")).toBe("771");
  });

  it("keeps a number in the international form, read for the country picked", () => {
    expect(normalizePhone("077 780 1607")).toBe("+94777801607");
    expect(normalizePhone("77 780 1607", "LK")).toBe("+94777801607");
    expect(normalizePhone("020 7946 0958", "GB")).toBe("+442079460958");
    expect(normalizePhone("0044 20 7946 0958")).toBe("+442079460958");
    expect(normalizePhone("12345")).toBeNull();
    expect(normalizePhone("")).toBeNull();
  });

  it("splits a saved number back into its country and the rest", () => {
    expect(splitPhone("+442079460958")).toEqual({ country: "GB", national: "2079460958" });
    expect(splitPhone(null)).toEqual({ country: "LK", national: "" });
    expect(splitPhone("ask at the shop")).toEqual({ country: "LK", national: "ask at the shop" });
  });

  it("shows and links it", () => {
    expect(formatPhone("+94777801607")).toBe("+94 77 780 1607");
    expect(whatsappLink("+94777801607", "Hi")).toBe("https://wa.me/94777801607?text=Hi");
    expect(whatsappLink("0777801607")).toBe("https://wa.me/94777801607");
    expect(whatsappLink("nope")).toBeNull();
    expect(flagOf("LK")).toBe("🇱🇰");
  });

  it("refuses a wrong number when saving a supplier, and keeps a blank WhatsApp blank", () => {
    const ok = supplierSchema.safeParse({ name: "Asly", phone: "0777801607", whatsapp: "" });
    expect(ok.success && ok.data).toMatchObject({ phone: "+94777801607", whatsapp: null });
    const bad = supplierSchema.safeParse({ name: "Asly", phone: "+94 12" });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues[0].message).toBe("Check the phone number.");
    expect(supplierSchema.safeParse({ name: "Asly", whatsapp: "555" }).error?.issues[0].message).toBe("Check the WhatsApp number.");
  });
});
