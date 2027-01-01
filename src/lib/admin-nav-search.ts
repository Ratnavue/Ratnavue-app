/**
 * Finds admin pages and tasks for the search box at the top of the admin
 * menu. Each entry is matched on its label in the admin's language, its
 * English label, its menu section and a few English words people are
 * likely to type for it ("sourcing" finds External Buyers, "coupon" finds
 * Discount Codes).
 */
export interface NavEntry {
  href: string;
  /** In the admin's language. */
  label: string;
  english: string;
  group?: string;
}

const KEYWORDS: Record<string, string> = {
  "/admin/external-buyers": "sourcing requests foreign buyers register manual submissions share link",
  "/admin/sourcing": "customer sourcing requests find gem",
  "/admin/orders": "retail orders payments shipping tracking cod refunds",
  "/admin/sales": "sales edit sale customer",
  "/admin/gems": "gemstones stones listings catalog",
  "/admin/jewelry": "rings necklaces pendants earrings listings catalog",
  "/admin/customers": "users accounts points",
  "/admin/staff": "employees permissions team",
  "/admin/discount-codes": "coupons promo vouchers",
  "/admin/commerce-settings": "payment methods currency settings checkout",
  "/admin/translations": "languages locale wording",
  "/admin/expenses": "costs spending bills",
  "/admin/owed": "debts receivables payables",
  "/admin/backup": "export excel download",
  "/admin/recycle-bin": "deleted restore trash",
  "/admin/media": "photos videos images uploads",
  "/admin/messages": "chat inbox",
  "/admin/price-list": "prices retail reference view only",
  "/admin/sales-referrals/payouts": "promoter commission pay payments",
  "/admin/quotes": "quotations custom price",
  "/admin/site-status": "maintenance offline",
  "/admin/thank-you-cards": "print card templates",
  "/admin/invoices": "bills receipts",
  "/admin/orders/manual/new": "walk-in in person shop sale",
  "/admin/gems/new": "new stone listing create",
  "/admin/jewelry/new": "new piece listing create",
  "/admin/auctions/new": "new auction bid",
  "/admin/ledger/new": "ledger trade sale",
};

// Lower case, Latin accents dropped ("é" finds "e"). Other scripts are left
// whole: their vowel signs are combining marks too, and need to stay.
function fold(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function searchAdminNav(entries: NavEntry[], query: string, limit = 12): NavEntry[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const whole = words.join(" ");
  const seen = new Set<string>();
  return entries
    .map((entry, index) => {
      const label = fold(entry.label);
      const english = fold(entry.english);
      const hay = [label, english, fold(entry.group ?? ""), KEYWORDS[entry.href] ?? ""].join(" ");
      if (!words.every((w) => hay.includes(w))) return null;
      const rank = label.startsWith(whole) || english.startsWith(whole) ? 0 : label.includes(whole) || english.includes(whole) ? 1 : 2;
      return { entry, rank, index };
    })
    .filter((hit): hit is { entry: NavEntry; rank: number; index: number } => hit !== null)
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((hit) => hit.entry)
    .filter((entry) => !seen.has(entry.href) && seen.add(entry.href))
    .slice(0, limit);
}
