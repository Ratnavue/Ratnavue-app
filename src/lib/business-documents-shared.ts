// The business's own papers (/admin/documents) — pure, safe for client
// components. Storage is in lib/business-documents.ts.

export const DOCUMENT_KINDS = {
  business_registration: "Business registration",
  gem_dealer_licence: "Gem dealer's licence",
  gem_cutting_licence: "Gem cutting or lapidary licence",
  jewellery_licence: "Jewellery manufacturing licence",
  export_registration: "Export registration or licence",
  customs_registration: "Customs registration",
  trade_licence: "Trade licence (local council)",
  tin: "Tax registration (TIN)",
  vat: "VAT registration",
  tax_clearance: "Tax clearance certificate",
  trademark: "Trademark",
  insurance: "Insurance policy",
  lease: "Lease or property agreement",
  bank: "Bank document",
  identity: "Owner's ID or passport",
  membership: "Association membership",
  agreement: "Contract or agreement",
  other: "Other",
} as const;
export type DocumentKind = keyof typeof DOCUMENT_KINDS;
export const DOCUMENT_KIND_KEYS = Object.keys(DOCUMENT_KINDS) as DocumentKind[];

export function documentName(doc: { kind: string; title: string | null }): string {
  return doc.title || DOCUMENT_KINDS[doc.kind as DocumentKind] || "Document";
}

export const DOCUMENT_FILE_TYPES: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;

const SOON_DAYS = 60;

/** Where a document stands against its expiry date (the last day it's valid).
 * Null when it has none. `today` is YYYY-MM-DD. */
export function expiryStatus(expiresOn: Date | null, today: string): { state: "expired" | "soon" | "ok"; label: string; /** Days left, negative once expired. */ days: number } | null {
  if (!expiresOn) return null;
  const days = Math.round((expiresOn.getTime() - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (days < 0) return { state: "expired", label: "Expired", days };
  if (days === 0) return { state: "soon", label: "Expires today", days };
  if (days <= SOON_DAYS) return { state: "soon", label: days === 1 ? "Expires tomorrow" : `Expires in ${days} days`, days };
  return { state: "ok", label: "Valid", days };
}
