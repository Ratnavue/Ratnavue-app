import { z } from "zod";
import { optionalHttpUrl } from "@/lib/validation/url";
import { isHttpUrl } from "@/lib/safe-url";
import { PIECE_TYPES } from "@/lib/gem-constants";
import { LISTING_STATUSES } from "@/lib/item-number";
import { lotRegularPrice } from "@/lib/gem-lot";

// Coerces the "true"/"false" STRING an HTML checkbox form submits (via
// the hidden-false + checkbox-true pattern every boolean toggle on these
// admin forms uses) into an actual boolean. z.coerce.boolean() can't be
// used here: it coerces via JS's Boolean(), and Boolean("false") is
// true — any non-empty string is truthy — so it would silently coerce
// every "unchecked" submission back to true regardless of the checkbox's
// real state.
function formBoolean(defaultValue: boolean) {
  return z.preprocess((v) => v === "true" || v === true, z.boolean()).default(defaultValue);
}

// A blank number input submits "" — which z.coerce.number() turns into 0,
// silently turning "no price" into "$0, buy now" (price/retailPrice/costPrice
// included — clearing retailPrice to go back to quote-only must leave it
// genuinely null, not 0, which addToRetailCart's `!= null` check would treat
// as a valid, free purchase price). Every money field on these forms uses
// this instead of a bare z.coerce.number() so blank means unset.
const optionalMoney = z.preprocess(
  (v) => (v === "" || v == null ? undefined : v),
  z.coerce.number().min(0).max(1_000_000_000).optional(),
);

// Same "blank must mean unset, not 0" guard as optionalMoney — these
// dimension/weight fields have no free-purchase stakes, but a cleared
// field silently becoming "0mm"/"0g" instead of staying unset is still
// wrong data (and on an update, see the `?? null` coalescing in
// updateGemstone/updateJewelry for why blank also has to actually clear
// the saved value, not just avoid becoming 0).
function optionalMeasurement(max: number) {
  return z.preprocess(
    (v) => (v === "" || v == null ? undefined : v),
    z.coerce.number().min(0).max(max).optional(),
  );
}

const listingMarket = z.enum(["intl", "lk"]).default("intl");

// A listing belongs to exactly one storefront, and a Sri Lanka listing must be
// priced in rupees: every Sri Lanka listing is buyable at a shown LKR price.
function requireLkPrice(data: { market: "intl" | "lk"; lkrRetailPrice?: number }, ctx: z.RefinementCtx) {
  if (data.market === "lk" && !(data.lkrRetailPrice && data.lkrRetailPrice > 0)) {
    ctx.addIssue({ code: "custom", path: ["lkrRetailPrice"], message: "A Sri Lanka listing needs a retail price in LKR." });
  }
}

// At most one shipping override at a time — a weight tier (a specific
// flat rate) and quoteShipping (no fixed rate at all, arranged after
// purchase) don't mean anything together.
function requireExclusiveShippingOverride(data: { shippingWeightTierId?: string; quoteShipping: boolean }, ctx: z.RefinementCtx) {
  if (data.shippingWeightTierId && data.quoteShipping) {
    ctx.addIssue({ code: "custom", path: ["quoteShipping"], message: "Choose a weight tier or Quote Shipping, not both." });
  }
}

interface LotFields {
  market: "intl" | "lk";
  caratWeight: number;
  isLot: boolean;
  lotPricing: "CARAT" | "LOT";
  stoneCount?: number;
  pricePerCarat?: number;
  lotSpecialPrice?: number;
}

function checkLot(data: LotFields, ctx: z.RefinementCtx) {
  const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
  if (!data.isLot) {
    if (data.caratWeight > 500) issue("caratWeight", "A single stone can't be over 500 ct.");
    return;
  }
  if (data.lotPricing !== "CARAT") return;
  const regular = lotRegularPrice(data);
  if (!regular) issue("pricePerCarat", "Enter the price per carat.");
  else if (data.lotSpecialPrice !== undefined && (data.lotSpecialPrice < 1 || data.lotSpecialPrice >= regular)) {
    issue("lotSpecialPrice", `The special lot price has to be lower than the full price (${regular.toLocaleString("en-US")}).`);
  }
}

// Turns the lot fields into what's saved: a lot priced per carat gets its
// total as the store's retail price, and a single stone keeps no lot data.
function applyLot<T extends LotFields & { retailPrice?: number; lkrRetailPrice?: number }>({ lotPricing, lotSpecialPrice, ...data }: T) {
  if (!data.isLot) return { ...data, stoneCount: undefined, pricePerCarat: undefined };
  if (lotPricing !== "CARAT") return { ...data, pricePerCarat: undefined };
  const total = lotSpecialPrice ?? lotRegularPrice(data) ?? undefined;
  return data.market === "lk" ? { ...data, lkrRetailPrice: total } : { ...data, retailPrice: total };
}

export const gemstoneSchema = z.object({
  name: z.string().min(2).max(150),
  description: z.string().max(4000).optional().or(z.literal("")),
  mineralId: z.string().min(1, "Select a mineral"),
  variety: z.string().max(100).optional().or(z.literal("")),
  cutId: z.string().min(1, "Select a cut"),
  // One stone's weight, or a lot's total (checkLot limits a single stone).
  caratWeight: z.coerce.number().min(0.01).max(100_000),
  isLot: formBoolean(false),
  stoneCount: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().int("The number of stones must be a whole number.").min(2, "A lot has at least 2 stones.").max(1_000_000).optional()),
  lotPricing: z.enum(["CARAT", "LOT"]).default("LOT"),
  pricePerCarat: optionalMoney,
  lotSpecialPrice: optionalMoney,
  lengthMm: optionalMeasurement(200),
  widthMm: optionalMeasurement(200),
  depthMm: optionalMeasurement(200),
  colorHue: z.coerce.number().min(0).max(360),
  colorSaturation: z.coerce.number().min(0).max(100).default(72),
  colorLightness: z.coerce.number().min(0).max(100).default(50),
  colorLabel: z.string().max(100).optional().or(z.literal("")),
  clarityGradeId: z.string().min(1, "Select a clarity grade"),
  treatmentId: z.string().min(1, "Select a treatment"),
  originId: z.string().min(1, "Select an origin"),
  symmetryNotes: z.string().max(500).optional().or(z.literal("")),
  polishNotes: z.string().max(500).optional().or(z.literal("")),
  certLabId: z.string().optional().or(z.literal("")),
  certReportNumber: z.string().max(100).optional().or(z.literal("")),
  certFileUrl: z.string().max(500).optional().or(z.literal("")),
  price: optionalMoney,
  showPrice: formBoolean(false),
  retailPrice: optionalMoney,
  costPrice: optionalMoney,
  market: listingMarket,
  lkrRetailPrice: optionalMoney,
  lkrPrice: optionalMoney,
  stockStatus: z.enum(["AVAILABLE", "RESERVED", "SOLD"]).default("AVAILABLE"),
  listingStatus: z.enum(LISTING_STATUSES).default("DRAFT"),
  isFeatured: formBoolean(false),
  shippingWeightTierId: z.string().optional().or(z.literal("")),
  quoteShipping: formBoolean(false),
  // The form's ticked "specialties" checkboxes (Specialty ids), joined with
  // commas by the action (FormData repeats the key once per box). The action
  // checks they exist before linking them.
  specialties: z
    .string()
    .optional()
    .transform((v) => [...new Set((v ?? "").split(",").map((s) => s.trim()).filter(Boolean))])
    .pipe(z.array(z.string().max(64)).max(50)),
}).superRefine(checkLot).transform(applyLot).superRefine(requireLkPrice).superRefine(requireExclusiveShippingOverride);

export type GemstoneInput = z.infer<typeof gemstoneSchema>;

export const jewelrySchema = z.object({
  name: z.string().min(2).max(150),
  description: z.string().max(4000).optional().or(z.literal("")),
  pieceType: z.enum(PIECE_TYPES),
  audience: z.enum(["WOMEN", "MEN", "COUPLE", "UNISEX"]).default("UNISEX"),
  metalType: z.enum(["GOLD", "WHITE_GOLD", "ROSE_GOLD", "PLATINUM", "SILVER"]),
  metalPurity: z.string().max(30).optional().or(z.literal("")),
  plating: z.enum(["RHODIUM", "BLACK_RHODIUM", "YELLOW_GOLD", "ROSE_GOLD"]).optional().or(z.literal("")),
  metalWeightG: optionalMeasurement(2000),
  ringSize: z.string().max(20).optional().or(z.literal("")),
  styleTags: z.string().max(300).optional().or(z.literal("")), // comma-separated in the form
  price: optionalMoney,
  showPrice: formBoolean(false),
  retailPrice: optionalMoney,
  costPrice: optionalMoney,
  market: listingMarket,
  lkrRetailPrice: optionalMoney,
  lkrPrice: optionalMoney,
  stockStatus: z.enum(["AVAILABLE", "RESERVED", "SOLD"]).default("AVAILABLE"),
  listingStatus: z.enum(LISTING_STATUSES).default("DRAFT"),
  isFeatured: formBoolean(false),
  shippingWeightTierId: z.string().optional().or(z.literal("")),
  quoteShipping: formBoolean(false),
}).superRefine(requireLkPrice).superRefine(requireExclusiveShippingOverride);

export type JewelryInput = z.infer<typeof jewelrySchema>;

// A style/size variant's optional overrides — same "blank means inherit
// the parent piece's own value" convention as the piece's own price
// fields; only the field for the piece's own market is ever used (the
// action decides which, same as createJewelry/updateJewelry).
export const jewelryVariantSchema = z.object({
  label: z.string().min(1, "Enter a label, e.g. \"Size 7\"").max(100),
  retailPrice: optionalMoney,
  costPrice: optionalMoney,
  lkrRetailPrice: optionalMoney,
  // Units on sale now. Held and sold units are counted separately.
  quantity: z.coerce.number().int("Enter a whole number of units.").min(0, "Units can't be negative.").max(100000).default(1),
});

export type JewelryVariantInput = z.infer<typeof jewelryVariantSchema>;

// A minimal catalog record for a one-off item an admin creates on the fly
// while building a sourcing order (actions/sourcing-order.ts) — private
// (isPublished: false) and priced only through that order's own
// OrderItem.unitPrice, not through the usual retailPrice/lkrRetailPrice
// fields. Skips everything the full gemstone/jewelry forms collect beyond
// what the schema actually requires (Gemstone still needs a real
// mineral/cut/clarity/treatment/origin/caratWeight — those columns are
// NOT NULL and describe what the stone actually is, so they can't be
// waived just because this is a quick add).
export const quickCreateGemstoneSchema = z.object({
  name: z.string().min(2).max(150),
  description: z.string().max(2000).optional().or(z.literal("")),
  mineralId: z.string().min(1, "Select a mineral"),
  cutId: z.string().min(1, "Select a cut"),
  caratWeight: z.coerce.number().min(0.01).max(500),
  clarityGradeId: z.string().min(1, "Select a clarity grade"),
  treatmentId: z.string().min(1, "Select a treatment"),
  originId: z.string().min(1, "Select an origin"),
});

export type QuickCreateGemstoneInput = z.infer<typeof quickCreateGemstoneSchema>;

// Jewelry has far fewer required columns (pieceType/metalType are enums
// with sensible defaults), so this one really is just name + description.
export const quickCreateJewelrySchema = z.object({
  name: z.string().min(2).max(150),
  description: z.string().max(2000).optional().or(z.literal("")),
  pieceType: z.enum(["RING", "NECKLACE", "EARRINGS", "BRACELET", "PENDANT", "BROOCH", "OTHER"]).default("OTHER"),
  metalType: z.enum(["GOLD", "WHITE_GOLD", "ROSE_GOLD", "PLATINUM", "SILVER"]).default("GOLD"),
});

export type QuickCreateJewelryInput = z.infer<typeof quickCreateJewelrySchema>;

export const mineralSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().max(500).optional().or(z.literal("")),
  hueMin: z.coerce.number().min(0).max(360),
  hueMax: z.coerce.number().min(0).max(360),
  active: formBoolean(true),
});

export const clarityGradeSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().min(2).max(300),
  sortOrder: z.coerce.number().min(0).max(100).default(0),
  active: formBoolean(true),
});

// A speciality tag (Specialty). The description is the hint shown beside
// its checkbox on the gem form; optional, unlike a clarity grade's.
export const specialtySchema = z.object({
  name: z.string().min(2).max(60),
  description: z.string().max(300).optional().or(z.literal("")),
  sortOrder: z.coerce.number().min(0).max(100).default(0),
  active: formBoolean(true),
});

export const simpleMasterDataSchema = z.object({
  name: z.string().min(2).max(100),
  active: formBoolean(true),
});

export const certLabSchema = z.object({
  name: z.string().min(2).max(100),
  // The lab's general website (e.g. a homepage link on its logo badge) —
  // separate from verifyUrlTemplate below, which is a specific per-report
  // lookup URL, not every lab has one, and this one doesn't need {certId}.
  websiteUrl: optionalHttpUrl("Enter a full URL, e.g. https://www.gia.edu"),
  // Must contain the literal token `{certId}` if present — checked so a
  // template without it (which would silently produce a broken link for
  // every gem) is rejected at save time instead of at render time.
  verifyUrlTemplate: z
    .string()
    .max(500)
    .optional()
    .or(z.literal(""))
    .refine((v) => !v || v.includes("{certId}"), {
      message: "The verification URL must contain the {certId} placeholder.",
    })
    .refine((v) => !v || isHttpUrl(v.replace("{certId}", "x")), {
      message: "The verification URL must be a web address starting with https://",
    }),
  active: formBoolean(true),
});
