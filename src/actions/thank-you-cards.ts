"use server";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/rbac";
import { getThankYouTemplates, saveThankYouTemplates } from "@/lib/thank-you-cards";
import { CARD_BORDER_KEYS, CARD_DECORATION_KEYS, CARD_LAYOUT_KEYS, CARD_THEME_KEYS, isMonthDay, type ThankYouTemplate } from "@/lib/thank-you-cards-shared";
import type { ActionResult } from "./auth";

const MAX_TEMPLATES = 30;

const templateSchema = z.object({
  name: z.string().trim().min(1, "Give the template a name.").max(60),
  theme: z.enum(CARD_THEME_KEYS as [string, ...string[]]),
  layout: z.enum(CARD_LAYOUT_KEYS as [string, ...string[]]),
  border: z.enum(CARD_BORDER_KEYS as [string, ...string[]]),
  decoration: z.enum(CARD_DECORATION_KEYS as [string, ...string[]]),
  season: z
    .object({
      from: z.string().refine(isMonthDay, "Pick a real start date for the season."),
      to: z.string().refine(isMonthDay, "Pick a real end date for the season."),
    })
    .nullable(),
  heading: z.string().trim().max(40, "Keep the heading under 40 characters."),
  greeting: z.string().trim().max(60),
  message: z.string().trim().min(1, "Write a message.").max(500, "Keep the message under 500 characters so it fits the card."),
  signOff: z.string().trim().max(80),
  showLogo: z.boolean(),
  showItems: z.boolean(),
  showContact: z.boolean(),
});

export type TemplateInput = Omit<ThankYouTemplate, "id">;

function revalidate() {
  revalidatePath("/admin/thank-you-cards");
}

/** Saves a template — a new one when `id` is unset. Returns its id. */
export async function saveThankYouTemplate(id: string | null, input: TemplateInput): Promise<ActionResult & { id?: string }> {
  await requireAdmin();
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid template." };

  const { templates, defaultId } = await getThankYouTemplates();
  const data = parsed.data as TemplateInput;
  let next: ThankYouTemplate[];
  let savedId: string;
  if (id && templates.some((t) => t.id === id)) {
    savedId = id;
    next = templates.map((t) => (t.id === id ? { ...data, id } : t));
  } else {
    if (templates.length >= MAX_TEMPLATES) return { ok: false, error: `You can keep up to ${MAX_TEMPLATES} templates.` };
    savedId = `t-${randomBytes(5).toString("hex")}`;
    next = [...templates, { ...data, id: savedId }];
  }
  await saveThankYouTemplates(next, defaultId);
  revalidate();
  return { ok: true, id: savedId };
}

export async function deleteThankYouTemplate(id: string): Promise<ActionResult> {
  await requireAdmin();
  const { templates, defaultId } = await getThankYouTemplates();
  if (templates.length <= 1) return { ok: false, error: "Keep at least one template." };
  const next = templates.filter((t) => t.id !== id);
  await saveThankYouTemplates(next, defaultId === id ? next[0].id : defaultId);
  revalidate();
  return { ok: true };
}

export async function setDefaultThankYouTemplate(id: string): Promise<ActionResult> {
  await requireAdmin();
  const { templates } = await getThankYouTemplates();
  if (!templates.some((t) => t.id === id)) return { ok: false, error: "Template not found." };
  await saveThankYouTemplates(templates, id);
  revalidate();
  return { ok: true };
}
