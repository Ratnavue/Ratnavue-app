import { getPageContent, savePageContent } from "@/lib/page-content";
import { getBusinessProfile } from "@/lib/business-profile";
import { DEFAULT_TEMPLATE, normalizeTemplate, type ThankYouTemplate } from "@/lib/thank-you-cards-shared";
import type { CardBusiness } from "@/components/admin/ThankYouCard";

// Saved thank-you card templates — one PageContent row, a short list read
// whole. Always at least one: the built-in Classic until an admin saves.

const PAGE = "thank-you-cards";

interface Stored {
  templates: ThankYouTemplate[];
  defaultId: string | null;
}

export async function getThankYouTemplates(): Promise<{ templates: ThankYouTemplate[]; defaultId: string }> {
  const saved = await getPageContent<Stored>(PAGE, { templates: [], defaultId: null });
  const templates = (Array.isArray(saved.templates) ? saved.templates : [])
    .filter((t) => t && typeof t.id === "string")
    .map((t) => normalizeTemplate(t));
  const list = templates.length > 0 ? templates : [DEFAULT_TEMPLATE];
  const defaultId = list.some((t) => t.id === saved.defaultId) ? saved.defaultId! : list[0].id;
  return { templates: list, defaultId };
}

export async function saveThankYouTemplates(templates: ThankYouTemplate[], defaultId: string): Promise<void> {
  await savePageContent(PAGE, { templates, defaultId });
}

/** The business details a card shows (from Admin → Business profile). */
export async function getCardBusiness(): Promise<CardBusiness> {
  const b = await getBusinessProfile();
  return { name: b.name, tagline: b.tagline, contact: b.contact, hasLogo: b.hasLogo };
}
