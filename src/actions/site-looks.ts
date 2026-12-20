"use server";

import { randomUUID } from "crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/rbac";
import { MARKETS, type Market } from "@/lib/market-shared";
import { SITE_CONFIG_TAG } from "@/lib/site-config-cache";
import { ACCENT_KEYS, AMOUNTS, DECORATION_KEYS, EFFECT_KEYS, PLAYS, SIZES, SPEEDS, STRENGTHS } from "@/lib/site-effects";
import { getSiteLooks, saveSiteLooks } from "@/lib/site-looks";
import type { SiteLook } from "@/lib/site-looks-shared";
import type { ActionResult } from "./auth";

// What each store wears for a season (/admin/site-looks). ADMIN only.
// At most one look per store is on at a time: a new look (or a copy from
// the other store) starts off, editing a look never changes whether it's
// on, and turning one on turns every other look in that store off.

const MAX_LOOKS = 60;
const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const day = z.preprocess(
  (v) => v || null,
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Check the dates.").refine((v) => !Number.isNaN(Date.parse(v)), "Check the dates.").nullable(),
);

const lookSchema = z
  .object({
    name: z.string().trim().min(1, "Give it a name.").max(100, "That name is too long."),
    from: day,
    to: day,
    effects: z.array(z.enum(EFFECT_KEYS)).max(2, "Choose at most two effects.").transform((e) => [...new Set(e)]),
    amount: z.enum(keys(AMOUNTS)),
    speed: z.enum(keys(SPEEDS)),
    size: z.enum(keys(SIZES)),
    strength: z.enum(keys(STRENGTHS)),
    pages: z.enum(["all", "home"]),
    plays: z.enum(keys(PLAYS)),
    onPhones: z.boolean(),
    decoration: z.enum(DECORATION_KEYS).nullable(),
    accent: z.enum(ACCENT_KEYS).nullable(),
    tintChrome: z.boolean(),
    greeting: z.string().trim().max(120, "Keep the greeting under 120 characters.").nullable().transform((v) => v || null),
    greetingLink: z.boolean(),
  })
  .refine((v) => !v.from || !v.to || v.to >= v.from, "The last day is before the first day.")
  .refine((v) => v.effects.length > 0 || v.decoration || v.accent || v.greeting, "Choose at least one thing to show.");

const marketSchema = z.enum(["intl", "lk"]);

async function store(market: Market, looks: SiteLook[]): Promise<ActionResult> {
  await saveSiteLooks(market, looks);
  revalidateTag(SITE_CONFIG_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Adds a look to one store, or (with `id`) changes one. */
export async function saveSiteLook(market: Market, id: string | null, input: unknown): Promise<ActionResult> {
  await requireAdmin();
  marketSchema.parse(market);
  const parsed = lookSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const looks = await getSiteLooks(market);
  if (!id) {
    if (looks.length >= MAX_LOOKS) return { ok: false, error: "That's the most looks a store can have. Delete one first." };
    return store(market, [...looks, { id: randomUUID(), ...parsed.data, enabled: false }]);
  }
  if (!looks.some((l) => l.id === id)) return { ok: false, error: "That look was deleted." };
  return store(market, looks.map((l) => (l.id === id ? { id, ...parsed.data, enabled: l.enabled } : l)));
}

export async function setSiteLookEnabled(market: Market, id: string, enabled: boolean): Promise<ActionResult> {
  await requireAdmin();
  marketSchema.parse(market);
  const looks = await getSiteLooks(market);
  if (!looks.some((l) => l.id === id)) return { ok: false, error: "That look was deleted." };
  // Turning one on turns the rest off, so only one look is ever on.
  const on = enabled === true;
  return store(market, looks.map((l) => (l.id === id ? { ...l, enabled: on } : on ? { ...l, enabled: false } : l)));
}

/** Copies a look from this store to the other one, as it is but turned off
 * (that store may already have a look on), and goes there. From then on
 * the two are separate. */
export async function copySiteLook(market: Market, id: string): Promise<ActionResult> {
  await requireAdmin();
  marketSchema.parse(market);
  const other: Market = market === "lk" ? "intl" : "lk";
  const [looks, others] = await Promise.all([getSiteLooks(market), getSiteLooks(other)]);
  const look = looks.find((l) => l.id === id);
  if (!look) return { ok: false, error: "That look was deleted." };
  // A second copy would only sit behind the first.
  if (others.some((l) => l.name.toLowerCase() === look.name.toLowerCase())) {
    return { ok: false, error: `${MARKETS[other].label} already has a look called "${look.name}". Rename or delete that one first.` };
  }
  if (others.length >= MAX_LOOKS) return { ok: false, error: `${MARKETS[other].label} has the most looks a store can have. Delete one there first.` };
  await store(other, [...others, { ...look, id: randomUUID(), enabled: false }]);
  return { ok: true, redirectTo: `/admin/site-looks?market=${other}` };
}

export async function deleteSiteLook(market: Market, id: string): Promise<ActionResult> {
  await requireAdmin();
  marketSchema.parse(market);
  const looks = await getSiteLooks(market);
  return store(market, looks.filter((l) => l.id !== id));
}
