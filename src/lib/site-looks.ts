import { unstable_cache } from "next/cache";
import { marketKey, type Market } from "@/lib/market-shared";
import { getPageContent, savePageContent } from "@/lib/page-content";
import { SITE_CONFIG_TAG } from "@/lib/site-config-cache";
import { ACCENTS, DECORATIONS, EFFECTS, PLAYS } from "@/lib/site-effects";
import type { SiteLook } from "@/lib/site-looks-shared";

const KEY = "site-looks";

/** A store's looks, in the order they were added. Anything since removed from
 * the code is dropped rather than breaking every page of the store. */
export async function getSiteLooks(market: Market): Promise<SiteLook[]> {
  const { looks } = await getPageContent<{ looks: SiteLook[] }>(marketKey(KEY, market), { looks: [] });
  return looks.map((l) => ({
    ...l,
    // Looks saved before this was a choice have none.
    plays: l.plays && Object.hasOwn(PLAYS, l.plays) ? l.plays : "always",
    effects: l.effects.filter((e) => Object.hasOwn(EFFECTS, e)),
    decoration: l.decoration && Object.hasOwn(DECORATIONS, l.decoration) ? l.decoration : null,
    accent: l.accent && Object.hasOwn(ACCENTS, l.accent) ? l.accent : null,
    // Looks saved before this was a choice: header and footer stay as they were.
    tintChrome: l.tintChrome === true,
  }));
}

export async function saveSiteLooks(market: Market, looks: SiteLook[]): Promise<void> {
  await savePageContent(marketKey(KEY, market), { looks });
}

/** For the root layout, on every page view. Which one is on depends on the
 * date, so that's worked out from this and not cached. */
export const getCachedSiteLooks = unstable_cache((market: Market) => getSiteLooks(market), ["site-config-site-looks"], { revalidate: 60, tags: [SITE_CONFIG_TAG] });
