import { z } from "zod";
import { blankToNull, day, optionalEmail, optionalText } from "@/lib/validation/trade";

// The back office's external buyers (see lib/external-buyers-shared.ts).

const MAX_MONEY = 1_000_000_000;
const currency = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a three-letter currency code, like USD.");
/** Blank means no figure: an open budget, or no price given yet. */
const optionalMoney = (what: string) =>
  z.preprocess(blankToNull, z.coerce.number({ error: `Check the ${what}.` }).positive(`Check the ${what}.`).max(MAX_MONEY, `Check the ${what}.`).nullable());

export const externalBuyerSchema = z.object({
  name: z.string().trim().min(1, "Enter the buyer's name.").max(200),
  company: optionalText(200),
  country: optionalText(100),
  phone: optionalText(50),
  email: optionalEmail,
  note: optionalText(4000),
});

export const externalRequestItemSchema = z.object({
  variety: z.string().trim().min(1, "Enter the variety on each line.").max(100),
  amount: z.coerce.number({ error: "Check the amount on each line." }).positive("Check the amount on each line.").max(1_000_000, "Check the amount on each line."),
  unit: z.enum(["PCS", "CT"], { error: "Choose pcs or ct." }),
  shape: optionalText(100),
  clarity: optionalText(100),
});

export const externalRequestSchema = z.object({
  title: optionalText(200),
  openedOn: day,
  status: z.enum(["OPEN", "FULFILLED", "CLOSED"]).default("OPEN"),
  budget: optionalMoney("budget"),
  budgetCurrency: currency,
  note: optionalText(4000),
  items: z.array(externalRequestItemSchema).min(1, "Add at least one variety.").max(50, "That's too many lines."),
});

export const externalSubmissionSchema = z.object({
  submittedOn: day,
  status: z.enum(["PENDING", "ON_HOLD", "ACCEPTED", "REJECTED"]).default("PENDING"),
  description: optionalText(300),
  price: optionalMoney("price"),
  currency,
  note: optionalText(4000),
});

const checkbox = z.preprocess((v) => v === true || v === "on" || v === "true", z.boolean());

/** A share link's settings. A blank code gets a new random one. */
export const externalShareSchema = z
  .object({
    code: z.preprocess(
      (v) => (typeof v === "string" ? v.replace(/\s+/g, "").toUpperCase() : v),
      z.union([z.literal(""), z.string().regex(/^[A-Z0-9]{4,32}$/, "Use 4 to 32 letters and digits for the code.")]),
    ).nullish().transform((v) => v || null),
    access: z.enum(["PERMANENT", "LIMITED"], { error: "Choose how often it can be opened." }),
    maxOpens: z.preprocess(blankToNull, z.coerce.number().int("Use a whole number of opens.").min(1, "Allow at least one open.").max(10_000, "That's too many opens.").nullable()),
    expiresOn: z.preprocess(blankToNull, day.nullable()),
    showSubmissions: checkbox,
    showPrices: checkbox,
    showRejected: checkbox,
    resetOpens: checkbox,
  })
  .refine((v) => v.access === "PERMANENT" || v.maxOpens != null, { message: "Enter how many times it can be opened.", path: ["maxOpens"] })
  .transform(({ access, maxOpens, expiresOn, ...rest }) => ({
    ...rest,
    maxOpens: access === "LIMITED" ? maxOpens : null,
    // Open until the end of that day in Sri Lanka.
    expiresAt: expiresOn ? new Date(expiresOn.getTime() + (24 * 60 - 330) * 60 * 1000 - 1000) : null,
  }));
