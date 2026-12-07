"use client";

import { useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { EffectField } from "@/components/seasonal/EffectField";
import { DECORATIONS, DECORATION_HEIGHT, type DecorationKey } from "@/lib/site-effects";
import { effectsOnPage, type SiteLook } from "@/lib/site-looks-shared";
import { cn } from "@/lib/utils";

const OFF_KEY = "ratnavue-effects-off";
const listeners = new Set<() => void>();
// Covers a browser that blocks storage: off for as long as the page is open.
let offNow: string | null = null;

function turnedOff(): string {
  try {
    return localStorage.getItem(OFF_KEY) ?? offNow ?? "";
  } catch {
    return offNow ?? "";
  }
}

function turnOff(id: string) {
  offNow = id;
  try {
    localStorage.setItem(OFF_KEY, id);
  } catch {}
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

/** The current look's moving effects, over the page but under the header, menus
 * and dialogs. Added after the page has loaded, so they never hold it up. A
 * visitor can switch them off, which lasts until the store changes its look. */
export function SiteEffects({ look, path }: { look: SiteLook; path: string }) {
  // Null on the server: whether this visitor switched them off isn't known yet.
  const off = useSyncExternalStore(subscribe, turnedOff, () => null);
  if (off === null || off === look.id || look.effects.length === 0 || !effectsOnPage(look, path)) return null;
  return (
    <div className={cn("fx-site print:hidden", !look.onPhones && "max-sm:hidden")}>
      <div className="pointer-events-none fixed inset-0 z-20">
        <EffectField effects={look.effects} tuning={look} />
      </div>
      {/* Beside BackToTop's corner. */}
      <button
        type="button"
        onClick={() => turnOff(look.id)}
        className="fixed bottom-6 left-20 z-30 inline-flex h-10 items-center gap-1.5 rounded-full border border-border-subtle bg-surface/90 px-3 text-xs text-charcoal/75 shadow-sm hover:text-charcoal md:bottom-8 md:left-[5.5rem]"
      >
        <X size={13} aria-hidden /> Stop effects
      </button>
    </div>
  );
}

/** The decoration hanging from the bottom edge of the header. */
export function HeaderDecoration({ decoration }: { decoration: DecorationKey }) {
  return <div aria-hidden className="pointer-events-none absolute inset-x-0 top-full bg-repeat-x print:hidden" style={{ height: DECORATION_HEIGHT, backgroundImage: DECORATIONS[decoration].image, backgroundPosition: "center top" }} />;
}
