import { z } from "zod";
import { PAYMENT_METHOD_KEYS } from "@/lib/payments-shared";
import { parseSpecialties } from "@/lib/supplier-specialties";
import { normalizePhone } from "@/lib/phone";

// Form fields shared by the private ledger's actions.

const MAX_MONEY = 1_000_000_000;
export const money = (what: string) => z.coerce.number({ error: `Check the ${what}.` }).min(0, `Check the ${what}.`).max(MAX_MONEY, `Check the ${what}.`);
// A blank optional number means "not given", where z.coerce would read it as 0.
export const blankToNull = (v: unknown) => (v === "" || v === undefined ? null : v);
export const optionalText = (max: number) => z.string().trim().max(max, "That text is too long.").nullish().transform((v) => v || null);
export const optionalId = z.string().nullish().transform((v) => v || null);
export const PHONE_INVALID = "Check the phone number.";
export const WHATSAPP_INVALID = "Check the WhatsApp number.";
/** An optional phone number, kept as +94771234567; a local one is read as Sri Lankan. */
export const optionalPhone = (message = PHONE_INVALID) =>
  z
    .string()
    .trim()
    .max(50, message)
    .nullish()
    .transform((v, ctx) => {
      if (!v) return null;
      const phone = normalizePhone(v);
      if (!phone) {
        ctx.addIssue({ code: "custom", message });
        return z.NEVER;
      }
      return phone;
    });
export const optionalEmail = z.union([z.literal(""), z.string().trim().email("Check the email address.").max(200)]).nullish().transform((v) => v || null);
export const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.")
  .transform((v) => new Date(`${v}T00:00:00Z`))
  .refine((d) => !Number.isNaN(d.getTime()), "Pick a date.");
export const optionalDay = z.preprocess(blankToNull, day.nullable());
export const paymentMethod = z.enum(PAYMENT_METHOD_KEYS, { error: "Choose how it was paid." });

/** How a new sale, lot or expense was paid: in full (left out), or some now and the rest owed. */
export const firstPayment = z
  .object({ payInParts: z.boolean(), paidNow: money("amount paid now"), method: paymentMethod, dueOn: optionalDay })
  .default({ payInParts: false, paidNow: 0, method: "cash", dueOn: null });
/** A file already uploaded to the private bucket (see lib/client-upload.ts). */
export const uploadedFile = z.object({ key: z.string(), name: z.string().trim().max(255) }).nullish().transform((v) => v ?? null);

export const supplierSchema = z.object({
  name: z.string().trim().min(1, "Enter the supplier's name.").max(200),
  role: optionalText(80),
  phone: optionalPhone(),
  whatsapp: optionalPhone(WHATSAPP_INVALID),
  email: optionalEmail,
  address: optionalText(500),
  note: optionalText(2000),
  /** One tag per line (lib/supplier-specialties.ts). Left out: unchanged. */
  specialties: z.unknown().optional().transform((v) => (v === undefined ? undefined : parseSpecialties(v))),
});

type Failure = { ok: false; error: string };
export const invalid = (error: z.ZodError): Failure => ({ ok: false, error: error.issues[0]?.message ?? "Check the form." });
