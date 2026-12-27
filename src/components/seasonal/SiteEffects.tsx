"use client";

import { useUiText } from "@/components/ui/useUiText";
import { useEffect, useSyncExternalStore } from "react";
import { Play, X } from "lucide-react";
import { EffectField } from "@/components/seasonal/EffectField";
import { DECORATIONS, DECORATION_HEIGHT, PLAYS, type DecorationKey } from "@/lib/site-effects";
import { effectsOnPage, type SiteLook } from "@/lib/site-looks-shared";
import { cn } from "@/lib/utils";

// The look whose effects have stopped, by the visitor or at the end of their
// time. Kept only while the page is open: a refresh starts them again.
let stopped = "";
const listeners = new Set<() => void>();

function setStopped(id: string) {
  stopped = id;
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

const FADE_SECONDS = 2;

/** The current look's moving effects, over the page but under the header, menus
 * and dialogs. Added after the page has loaded, so they never hold it up. They
 * keep going or stop after a while, as the look says, and a visitor can stop
 * or restart them. */
export function SiteEffects({ look, path }: { look: SiteLook; path: string }) {
  const ui = useUiText();
  // Null on the server, so they're added in the browser.
  const stoppedId = useSyncExternalStore(subscribe, () => stopped, () => null);
  const playing = stoppedId !== null && stoppedId !== look.id;
  const seconds = PLAYS[look.plays]?.seconds ?? null;
  const here = look.effects.length > 0 && effectsOnPage(look, path);

  useEffect(() => {
    if (!playing || !here || !seconds) return;
    const timer = setTimeout(() => setStopped(look.id), seconds * 1000);
    return () => clearTimeout(timer);
  }, [playing, here, seconds, look.id]);

  if (stoppedId === null || !here) return null;
  return (
    <div className={cn("fx-site print:hidden", !look.onPhones && "max-sm:hidden")}>
      {playing && (
        <div className="pointer-events-none fixed inset-0 z-20" style={seconds ? { animation: `fx-end ${FADE_SECONDS}s linear ${seconds - FADE_SECONDS}s forwards` } : undefined}>
          <EffectField effects={look.effects} tuning={look} />
        </div>
      )}
      {/* Beside BackToTop's corner. */}
      <button
        type="button"
        onClick={() => setStopped(playing ? look.id : "")}
        className="fixed bottom-6 left-20 z-30 inline-flex h-10 items-center gap-1.5 rounded-full border border-border-subtle bg-surface/90 px-3 text-xs text-charcoal/75 shadow-sm hover:text-charcoal md:bottom-8 md:left-[5.5rem]"
      >
        {playing ? <X size={13} aria-hidden /> : <Play size={13} aria-hidden />} {playing ? ui("stopEffects") : ui("playEffects")}
      </button>
    </div>
  );
}

/** The decoration hanging from the bottom edge of the header. */
export function HeaderDecoration({ decoration }: { decoration: DecorationKey }) {
  return <div aria-hidden className="pointer-events-none absolute inset-x-0 top-full bg-repeat-x print:hidden" style={{ height: DECORATION_HEIGHT, backgroundImage: DECORATIONS[decoration].image, backgroundPosition: "center top" }} />;
}
