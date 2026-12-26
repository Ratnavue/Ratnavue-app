// Which of your suppliers could fill a buyer's request. Pure: the request
// page loads the suppliers with their tags, their stock lots and their past
// offers, and this ranks them for each item asked for, with the reasons.
//
// Three signals, strongest first when they agree:
//   • what they deal in (their speciality tags),
//   • what they have sold you before (stock lot and item names),
//   • what they offered on earlier buyer requests, and how that went.

export type Heat = "HEATED" | "UNHEATED" | null;

export interface MatchItem {
  id: string;
  variety: string;
  unit: "PCS" | "CT";
  amount: number;
  pieceWeight: number | null;
  heat: Heat;
}

export interface MatchSupplier {
  id: string;
  name: string;
  specialties: string[];
  /** Stock they sold you: the lot's name and its items' names. */
  lots: { names: string[]; acquiredAt: Date }[];
  /** Their offers on buyer requests, with the varieties each request asked for. */
  offers: { requestId: string; varieties: string[]; status: string; buyerResponse: string | null; at: Date }[];
}

export type MatchReason =
  | { kind: "tag"; tag: string; exact: boolean }
  | { kind: "trade"; tag: string }
  | { kind: "lots"; count: number; last: Date }
  | { kind: "offers"; count: number; accepted: number; liked: number }
  | { kind: "offeredHere" };

export interface SupplierMatch {
  supplierId: string;
  name: string;
  score: number;
  /** 1–3: a rough read of the score for the badge. */
  strength: 1 | 2 | 3;
  reasons: MatchReason[];
}

// Families: a variety is one of these kinds of stone, whatever its colour.
const FAMILY: Record<string, string> = {
  sapphire: "corundum", padparadscha: "corundum", geuda: "corundum", ruby: "corundum", corundum: "corundum",
  spinel: "spinel",
  chrysoberyl: "chrysoberyl", alexandrite: "chrysoberyl", cymophane: "chrysoberyl",
  garnet: "garnet", hessonite: "garnet", spessartite: "garnet", rhodolite: "garnet", tsavorite: "garnet", demantoid: "garnet", almandine: "garnet", pyrope: "garnet", grossular: "garnet",
  beryl: "beryl", aquamarine: "beryl", emerald: "beryl", morganite: "beryl", heliodor: "beryl",
  tourmaline: "tourmaline", rubellite: "tourmaline", paraiba: "tourmaline", indicolite: "tourmaline",
  zircon: "zircon", topaz: "topaz", moonstone: "feldspar", feldspar: "feldspar", tanzanite: "zoisite", zoisite: "zoisite",
  kunzite: "spodumene", spodumene: "spodumene", peridot: "peridot", iolite: "iolite", cordierite: "iolite",
  amethyst: "quartz", citrine: "quartz", quartz: "quartz", opal: "opal", sinhalite: "sinhalite", taaffeite: "taaffeite",
  kornerupine: "kornerupine", enstatite: "enstatite", scapolite: "scapolite", apatite: "apatite", pearl: "pearl", diamond: "diamond",
};
// Ruby is corundum but not a sapphire: asking for one never matches the other's colour tags.
const NOT_SAME: [string, string][] = [["ruby", "sapphire"], ["ruby", "padparadscha"], ["ruby", "geuda"]];

const HEAT_WORDS = new Set(["heated", "unheated", "heat", "unheat", "no", "nh", "untreated", "natural"]);
const FILLER = new Set(["stone", "stones", "gem", "gems", "gemstone", "gemstones", "and", "the", "of", "a", "loose", "fine", "top", "quality", "colour", "color"]);

function singular(word: string): string {
  if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith("ses") || word.endsWith("xes")) return word.slice(0, -2);
  if (word.endsWith("s") && !word.endsWith("ss") && word.length > 3) return word.slice(0, -1);
  return word;
}

/** The words that say what a stone is, lower-cased and singular; heat words and filler dropped. */
export function stoneWords(text: string): string[] {
  const words = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/colour-change|color-change/g, "colourchange")
    .replace(/cat'?s[\s-]?eye/g, "catseye")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(singular);
  return [...new Set(words.filter((w) => !HEAT_WORDS.has(w) && !FILLER.has(w) && !/^\d/.test(w)))];
}

function heatOf(text: string): Heat {
  const t = text.toLowerCase();
  if (/\b(unheated|no[\s-]?heat|nh|untreated)\b/.test(t)) return "UNHEATED";
  if (/\bheated\b/.test(t)) return "HEATED";
  return null;
}

const familyOf = (words: string[]) => words.map((w) => FAMILY[w]).find(Boolean);
const kindWords = (words: string[]) => words.filter((w) => FAMILY[w]);

/**
 * How well a tag or a stock name fits what was asked for, 0–10. 10: the same
 * stone ("Blue sapphire" for blue sapphire); 8: a more specific kind of it
 * ("Royal blue sapphire"); 6: the broader name ("Sapphires"); 4: the same
 * family under another name (alexandrite for chrysoberyl). Heat: a tag that
 * says the wanted heat adds 2, one that says the other takes 3 away.
 */
export function fit(wanted: string, wantedHeat: Heat, offered: string): number {
  const w = stoneWords(wanted);
  const o = stoneWords(offered);
  if (!w.length || !o.length) return 0;
  const wKinds = kindWords(w);
  const oKinds = kindWords(o);
  if (NOT_SAME.some(([a, b]) => (wKinds.includes(a) && oKinds.includes(b)) || (wKinds.includes(b) && oKinds.includes(a)))) return 0;
  const has = (list: string[], x: string) => list.includes(x);
  const wInO = w.every((x) => has(o, x));
  const oInW = o.every((x) => has(w, x));
  let score = 0;
  if (wInO && oInW) score = 10;
  else if (wInO) score = 8;
  else if (oInW && oKinds.length > 0) score = 6;
  else if (wKinds.some((k) => has(oKinds, k))) {
    // Same stone, a different colour or detail ("Pink sapphire" for blue): only the family counts.
    const clash = o.filter((x) => !FAMILY[x]).some((x) => !has(w, x));
    score = clash ? 0 : 6;
  } else if (familyOf(w) && familyOf(w) === familyOf(o)) score = oKinds.length === o.length ? 4 : 0;
  if (score === 0) return 0;
  const heat = heatOf(offered);
  if (wantedHeat && heat) score += heat === wantedHeat ? 2 : -3;
  return Math.max(0, score);
}

// Trade tags that suit the size of the order.
function tradeTags(item: MatchItem, tags: string[]): string[] {
  const lower = tags.map((t) => t.toLowerCase());
  const pick = (name: string) => tags[lower.indexOf(name.toLowerCase())];
  const out: string[] = [];
  if (item.unit === "PCS" && item.amount === 2 && lower.includes("matched pairs")) out.push(pick("Matched pairs"));
  if (item.unit === "PCS" && item.amount >= 10) for (const n of ["Calibrated stones", "Parcels"]) if (lower.includes(n.toLowerCase())) out.push(pick(n));
  if (item.unit === "CT" && item.amount >= 20 && lower.includes("parcels")) out.push(pick("Parcels"));
  if (item.pieceWeight != null && item.pieceWeight >= 5 && lower.includes("large stones")) out.push(pick("Large stones"));
  if (item.pieceWeight != null && item.pieceWeight <= 0.1 && lower.includes("melee")) out.push(pick("Melee"));
  return out;
}

const GOOD = 6;

/** The suppliers who could fill one item, best first; only those with some reason. */
export function matchSuppliers(item: MatchItem, suppliers: MatchSupplier[], requestId: string, limit = 8): SupplierMatch[] {
  const out: SupplierMatch[] = [];
  for (const s of suppliers) {
    const reasons: MatchReason[] = [];
    let score = 0;

    // Their tags: the best one counts in full, a second good one a little.
    const tagFits = s.specialties.map((tag) => ({ tag, n: fit(item.variety, item.heat, tag) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
    if (tagFits.length) {
      score += tagFits[0].n * 3;
      reasons.push({ kind: "tag", tag: tagFits[0].tag, exact: tagFits[0].n >= 10 });
      if (tagFits[1] && tagFits[1].n >= GOOD) {
        score += 4;
        reasons.push({ kind: "tag", tag: tagFits[1].tag, exact: tagFits[1].n >= 10 });
      }
      const trade = tradeTags(item, s.specialties);
      score += trade.length * 3;
      trade.forEach((tag) => reasons.push({ kind: "trade", tag }));
    }

    // Stock they've sold you of this kind.
    const lots = s.lots.filter((l) => l.names.some((n) => fit(item.variety, item.heat, n) >= GOOD));
    if (lots.length) {
      score += Math.min(lots.length, 4) * 10;
      reasons.push({ kind: "lots", count: lots.length, last: new Date(Math.max(...lots.map((l) => l.acquiredAt.getTime()))) });
    }

    // Their offers on other buyers' requests for this kind of stone.
    const offers = s.offers.filter((o) => o.requestId !== requestId && o.varieties.some((v) => fit(item.variety, item.heat, v) >= GOOD));
    if (offers.length) {
      const accepted = offers.filter((o) => o.status === "ACCEPTED").length;
      const liked = offers.filter((o) => o.buyerResponse === "INTERESTED").length;
      const rejected = offers.filter((o) => o.status === "REJECTED").length;
      score += Math.min(offers.length, 4) * 5 + accepted * 10 + liked * 5 - Math.min(rejected, 3) * 2;
      reasons.push({ kind: "offers", count: offers.length, accepted, liked });
    }

    if (score <= 0) continue;
    if (s.offers.some((o) => o.requestId === requestId)) reasons.push({ kind: "offeredHere" });
    out.push({ supplierId: s.id, name: s.name, score, strength: score >= 40 ? 3 : score >= 20 ? 2 : 1, reasons });
  }
  return out.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, limit);
}

/** A short enquiry to send a supplier, in English (the trade's working language). */
export function enquiryText(supplierName: string, items: { variety: string; amount: number; unit: "PCS" | "CT"; pieceWeight: number | null; shape: string | null; clarity: string | null; heat: Heat }[]): string {
  const lines = items.map((i) => {
    const qty = i.unit === "PCS" ? `${i.amount} pcs` : `${i.amount} ct`;
    const each = i.unit === "PCS" && i.pieceWeight != null ? ` (about ${i.pieceWeight} ct each)` : "";
    const heat = i.heat === "UNHEATED" ? "unheated " : i.heat === "HEATED" ? "heated " : "";
    const extra = [i.shape, i.clarity].filter(Boolean).join(", ");
    return `• ${qty} ${heat}${i.variety}${each}${extra ? `, ${extra}` : ""}`;
  });
  return `Hi ${supplierName}, I have a buyer looking for:\n${lines.join("\n")}\nDo you have anything like this? Please send photos, videos and your price.`;
}

/** A phone number as WhatsApp wants it (digits, country code first); a Sri Lankan 0… number gets 94. Null when it can't be one. */
export function whatsappNumber(phone: string | null): string | null {
  if (!phone) return null;
  let digits = phone.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("00")) digits = digits.slice(2);
  else if (/^0\d{9}$/.test(digits)) digits = `94${digits.slice(1)}`;
  digits = digits.replace(/\D/g, "");
  return digits.length >= 9 && digits.length <= 15 ? digits : null;
}

export interface WantedItem {
  id: string;
  variety: string;
  amount: number;
  unit: "PCS" | "CT";
  pieceWeight: number | null;
  shape: string | null;
  clarity: string | null;
  heat: Heat;
}

export interface MatchRow {
  supplierId: string;
  name: string;
  strength: 1 | 2 | 3;
  /** Dates as ISO strings, to cross to the browser. */
  reasons: (Exclude<MatchReason, { kind: "lots" }> | { kind: "lots"; count: number; last: string })[];
  /** Admins only: the supplier pages and contact details are theirs. */
  contact: { whatsapp: string | null; email: string | null } | null;
  message: string;
}

export interface MatchTab {
  itemId: string;
  label: string;
  subject: string;
  rows: MatchRow[];
}

/** The finder's panel: for each item asked for, the suppliers who could fill it and a ready enquiry to each. */
export function supplierMatchTabs(items: WantedItem[], suppliers: MatchSupplier[], contacts: Record<string, { whatsapp: string | null; email: string | null }> | null, requestId: string, limit = 8): MatchTab[] {
  return items
    .filter((item) => item.variety.trim())
    .map((item) => ({
      itemId: item.id,
      label: item.variety,
      subject: `Enquiry: ${item.variety}`,
      rows: matchSuppliers(item, suppliers, requestId, limit).map((m) => ({
        supplierId: m.supplierId,
        name: m.name,
        strength: m.strength,
        reasons: m.reasons.map((r) => (r.kind === "lots" ? { ...r, last: r.last.toISOString() } : r)),
        contact: contacts ? (contacts[m.supplierId] ?? null) : null,
        message: enquiryText(m.name, [item]),
      })),
    }));
}
