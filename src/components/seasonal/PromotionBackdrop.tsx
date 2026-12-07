import { EffectField } from "@/components/seasonal/EffectField";
import { SEASONAL_THEMES, type SeasonalThemeKey } from "@/lib/seasonal-themes";
import { cn } from "@/lib/utils";

const PUMPKIN_POSES = ["rotate-[-6deg]", "translate-y-2", "rotate-[8deg]", "translate-y-1", "rotate-[-4deg]"];

/** What moves behind the promotions page and its collection, for the theme. */
export function PromotionBackdrop({ theme }: { theme: SeasonalThemeKey }) {
  const { effects, isDark } = SEASONAL_THEMES[theme];
  return (
    <div className={cn("pointer-events-none absolute inset-0", isDark && "fx-on-dark")} aria-hidden>
      <EffectField effects={effects} />
      {/* Pumpkins don't fall: they sit along the bottom and grin. */}
      {theme === "halloween" && (
        <div className="absolute inset-x-0 bottom-0 flex justify-center gap-6 pb-4 text-4xl sm:gap-10 sm:text-6xl">
          {PUMPKIN_POSES.map((pose) => <span key={pose} className={pose}>🎃</span>)}
        </div>
      )}
    </div>
  );
}
