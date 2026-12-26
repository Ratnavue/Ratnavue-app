import { z } from "zod";
import { blankToNull, day, optionalEmail, optionalId, optionalPhone, optionalText, WHATSAPP_INVALID } from "@/lib/validation/trade";

// The back office's external buyers (see lib/external-buyers-shared.ts).
// Messages are keys under externalBuyers in messages/*.json; the actions
// translate them (actions/external-buyers.ts's failed()).

const MAX_MONEY = 1_000_000_000;
const currency = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "errors.currency");
/** Blank means no figure: an open budget, or no price given yet. */
const optionalMoney = (key: string) =>
  z.preprocess(blankToNull, z.coerce.number({ error: key }).positive(key).max(MAX_MONEY, key).nullable());

export const externalBuyerSchema = z.object({
  name: z.string().trim().min(1, "errors.buyerName").max(200, "errors.tooLong"),
  company: optionalText(200),
  country: optionalText(100),
  phone: optionalPhone(),
  whatsapp: optionalPhone(WHATSAPP_INVALID),
  email: optionalEmail,
  note: optionalText(4000),
});

export const externalRequestItemSchema = z
  .object({
    variety: z.string().trim().min(1, "errors.variety").max(100, "errors.tooLong"),
    amount: z.coerce.number({ error: "errors.amount" }).positive("errors.amount").max(1_000_000, "errors.amount"),
    unit: z.enum(["PCS", "CT"], { error: "errors.unit" }),
    shape: optionalText(100),
    clarity: optionalText(100),
    /** Roughly what each piece should weigh, in carats. Kept only for pieces. */
    pieceWeight: z.preprocess(blankToNull, z.coerce.number({ error: "errors.pieceWeight" }).positive("errors.pieceWeight").max(100_000, "errors.pieceWeight").nullable()).optional(),
    /** Blank: either is fine. */
    heat: z.preprocess(blankToNull, z.enum(["HEATED", "UNHEATED"], { error: "errors.heat" }).nullable()).optional(),
  })
  .transform((item) => ({ ...item, pieceWeight: item.unit === "PCS" ? (item.pieceWeight ?? null) : null, heat: item.heat ?? null }));

export const externalRequestSchema = z.object({
  title: optionalText(200),
  openedOn: day,
  status: z.enum(["OPEN", "FULFILLED", "CLOSED"], { error: "errors.status" }).default("OPEN"),
  budget: optionalMoney("errors.budget"),
  budgetCurrency: currency,
  note: optionalText(4000),
  items: z.array(externalRequestItemSchema).min(1, "errors.atLeastOne").max(50, "errors.tooManyLines"),
});

export const externalSubmissionSchema = z.object({
  submittedOn: day,
  status: z.enum(["PENDING", "ON_HOLD", "ACCEPTED", "REJECTED"], { error: "errors.status" }).default("PENDING"),
  description: optionalText(300),
  price: optionalMoney("errors.price"),
  /** What the seller asks for it. Admin-only. */
  askingPrice: optionalMoney("errors.price"),
  currency,
  note: optionalText(4000),
  /** Who it came from: one of the ledger's suppliers. */
  supplierId: optionalId,
});

/** A supplier registered from the submission popup: just enough to find them again. */
export const quickSupplierSchema = z.object({
  name: z.string().trim().min(1, "errors.supplierName").max(200, "errors.tooLong"),
  role: optionalText(80),
  phone: optionalPhone(),
});

const checkbox = z.preprocess((v) => v === true || v === "on" || v === "true", z.boolean());

/** A share link's settings. A blank code gets a new random one. */
export const externalShareSchema = z
  .object({
    code: z.preprocess(
      (v) => (typeof v === "string" ? v.replace(/\s+/g, "").toUpperCase() : v),
      z.union([z.literal(""), z.string().regex(/^[A-Z0-9]{4,32}$/, "errors.code")]),
    ).nullish().transform((v) => v || null),
    access: z.enum(["PERMANENT", "LIMITED"], { error: "errors.access" }),
    maxOpens: z.preprocess(blankToNull, z.coerce.number({ error: "errors.opens" }).int("errors.opens").min(1, "errors.opens").max(10_000, "errors.opens").nullable()),
    expiresOn: z.preprocess(blankToNull, day.nullable()),
    showSubmissions: checkbox,
    showPrices: checkbox,
    showRejected: checkbox,
    resetOpens: checkbox,
  })
  .refine((v) => v.access === "PERMANENT" || v.maxOpens != null, { message: "errors.opensRequired", path: ["maxOpens"] })
  .transform(({ access, maxOpens, expiresOn, ...rest }) => ({
    ...rest,
    maxOpens: access === "LIMITED" ? maxOpens : null,
    // Open until the end of that day in Sri Lanka.
    expiresAt: expiresOn ? new Date(expiresOn.getTime() + (24 * 60 - 330) * 60 * 1000 - 1000) : null,
  }));
