// What a supplier deals in, as tags. The admin picks from this list or types
// their own; tags already given to other suppliers are offered too. The
// names are kept as typed (they're the trade's words, not translated).

export const SUPPLIER_SPECIALTY_GROUPS: { group: string; tags: string[] }[] = [
  {
    group: "sapphire",
    tags: [
      "Sapphires", "Blue sapphire", "Royal blue sapphire", "Cornflower blue sapphire", "Ceylon sapphire", "Padparadscha sapphire",
      "Pink sapphire", "Yellow sapphire", "White sapphire", "Purple sapphire", "Violet sapphire", "Green sapphire", "Orange sapphire",
      "Teal sapphire", "Colour-change sapphire", "Star sapphire", "Geuda", "Unheated sapphires", "Heated sapphires",
      "Unheated blue sapphire", "Unheated padparadscha", "Unheated yellow sapphire", "Unheated pink sapphire",
    ],
  },
  { group: "ruby", tags: ["Rubies", "Pigeon blood ruby", "Star ruby", "Unheated ruby", "Heated ruby"] },
  { group: "spinel", tags: ["Spinel", "Red spinel", "Pink spinel", "Blue spinel", "Cobalt spinel", "Grey spinel", "Purple spinel", "Lavender spinel"] },
  { group: "chrysoberyl", tags: ["Chrysoberyl", "Alexandrite", "Cat's eye", "Chrysoberyl cat's eye", "Yellow chrysoberyl"] },
  { group: "garnet", tags: ["Garnets", "Hessonite", "Spessartite", "Mandarin garnet", "Rhodolite", "Tsavorite", "Demantoid", "Almandine", "Colour-change garnet"] },
  { group: "beryl", tags: ["Aquamarine", "Emerald", "Morganite", "Heliodor"] },
  {
    group: "other",
    tags: [
      "Tourmaline", "Paraiba tourmaline", "Rubellite", "Zircon", "Blue zircon", "Topaz", "Imperial topaz", "Moonstone", "Rainbow moonstone",
      "Blue sheen moonstone", "Tanzanite", "Kunzite", "Peridot", "Iolite", "Amethyst", "Citrine", "Quartz", "Opal", "Sinhalite", "Taaffeite",
      "Kornerupine", "Enstatite", "Scapolite", "Apatite", "Pearls", "Diamonds",
    ],
  },
  { group: "origin", tags: ["Sri Lankan stones", "Ratnapura", "Elahera", "Madagascar", "Mozambique", "Tanzania", "Burma (Myanmar)", "Thailand", "Africa"] },
  {
    group: "trade",
    tags: [
      "Rough", "Cut & polished", "Calibrated stones", "Melee", "Parcels", "Matched pairs", "Certified stones", "Collector stones",
      "Large stones", "Mining", "Gem cutting", "Heat treatment", "Gold jewelry", "Silver jewelry", "Findings & settings",
    ],
  },
];

export const SUPPLIER_SPECIALTIES = SUPPLIER_SPECIALTY_GROUPS.flatMap((g) => g.tags);
export const MAX_SPECIALTIES = 40;
export const MAX_SPECIALTY_LENGTH = 60;

/** One tag tidied: single spaces, no ends, at most MAX_SPECIALTY_LENGTH. */
export function cleanSpecialty(tag: string): string {
  return tag.replace(/\s+/g, " ").trim().slice(0, MAX_SPECIALTY_LENGTH);
}

/** Tags from a form (one per line, or an array), tidied, without empties or repeats (case aside). */
export function parseSpecialties(input: unknown): string[] {
  const raw = Array.isArray(input) ? input.map(String) : typeof input === "string" ? input.split(/\n/) : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tag of raw.map(cleanSpecialty)) {
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    out.push(tag);
  }
  return out.slice(0, MAX_SPECIALTIES);
}

/**
 * Suggestions for what's being typed: tags from `known` (the list, then
 * ones already in use) not yet chosen. Ones starting with the text come
 * first, then ones with a word starting with it, then any containing it.
 */
export function suggestSpecialties(query: string, chosen: string[], known: string[], limit = 8): string[] {
  const q = cleanSpecialty(query).toLowerCase();
  const taken = new Set(chosen.map((t) => t.toLowerCase()));
  const pool: string[] = [];
  const seen = new Set<string>();
  for (const tag of known) {
    const key = tag.toLowerCase();
    if (taken.has(key) || seen.has(key)) continue;
    seen.add(key);
    pool.push(tag);
  }
  if (!q) return pool.slice(0, limit);
  const rank = (tag: string) => {
    const t = tag.toLowerCase();
    if (t.startsWith(q)) return 0;
    if (t.split(/[\s()&'-]+/).some((w) => w.startsWith(q))) return 1;
    return t.includes(q) ? 2 : 3;
  };
  return pool
    .map((tag, i) => ({ tag, r: rank(tag), i }))
    .filter((x) => x.r < 3)
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.tag);
}

/** Whether a supplier's tags match a search, part of a word being enough. */
export function specialtiesMatch(tags: string[], query: string): boolean {
  const q = query.trim().toLowerCase();
  return !!q && tags.some((t) => t.toLowerCase().includes(q));
}
