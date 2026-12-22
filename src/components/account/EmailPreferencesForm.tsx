"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { updateEmailPreferences } from "@/actions/email-preferences";
import type { NewArrivalsFrequency } from "@/lib/marketing-emails-shared";

interface Preferences {
  cartReminders: boolean;
  newArrivalsGems: boolean;
  newArrivalsJewelry: boolean;
  frequency: NewArrivalsFrequency;
}

function Check({ checked, onChange, title, body }: { checked: boolean; onChange: (value: boolean) => void; title: string; body: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border-subtle bg-surface p-4 transition-colors hover:border-gold/40">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--color-gold)]" />
      <span>
        <span className="block text-sm font-medium text-charcoal">{title}</span>
        <span className="mt-0.5 block text-sm text-charcoal/60">{body}</span>
      </span>
    </label>
  );
}

export function EmailPreferencesForm({ initial }: { initial: Preferences }) {
  const [prefs, setPrefs] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (patch: Partial<Preferences>) => {
    setPrefs((p) => ({ ...p, ...patch }));
    setMessage(null);
  };
  const arrivalsOn = prefs.newArrivalsGems || prefs.newArrivalsJewelry;

  function save() {
    startTransition(async () => {
      const res = await updateEmailPreferences(prefs);
      setMessage(res.ok ? { ok: true, text: "Saved." } : { ok: false, text: res.error });
    });
  }

  return (
    <div className="max-w-xl space-y-8">
      <section>
        <h2 className="font-serif text-xl text-charcoal">New arrivals</h2>
        <p className="mt-1 text-sm text-charcoal/60">An email with pieces listed since the last one. Nothing is sent when there&apos;s nothing new.</p>
        <div className="mt-4 space-y-3">
          <Check checked={prefs.newArrivalsGems} onChange={(v) => set({ newArrivalsGems: v })} title="New gemstones" body="Loose stones as they're listed." />
          <Check checked={prefs.newArrivalsJewelry} onChange={(v) => set({ newArrivalsJewelry: v })} title="New jewelry" body="Rings, pendants, earrings and more." />
        </div>
        <fieldset className={`mt-4 ${arrivalsOn ? "" : "opacity-50"}`} disabled={!arrivalsOn}>
          <legend className="text-sm font-medium text-charcoal">How often</legend>
          <div className="mt-2 flex gap-2">
            {(["daily", "weekly"] as const).map((f) => (
              <label key={f} className={`cursor-pointer rounded-full px-4 py-1.5 text-sm ring-1 transition-colors ${prefs.frequency === f ? "bg-gold/15 text-gold-deep ring-gold/40" : "text-charcoal/70 ring-border-subtle hover:ring-gold/30"}`}>
                <input type="radio" name="frequency" value={f} checked={prefs.frequency === f} onChange={() => set({ frequency: f })} className="sr-only" />
                {f === "daily" ? "Daily" : "Weekly"}
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <section>
        <h2 className="font-serif text-xl text-charcoal">Reminders</h2>
        <div className="mt-4">
          <Check checked={prefs.cartReminders} onChange={(v) => set({ cartReminders: v })} title="Cart reminders" body="One email a day after you leave something in your cart." />
        </div>
      </section>

      <div className="flex items-center gap-4">
        <Button type="button" variant="gold" onClick={save} disabled={pending}>
          {pending ? "Saving…" : "Save preferences"}
        </Button>
        {message && (
          <p role="status" className={`text-sm ${message.ok ? "text-gold-deep" : "text-red-600"}`}>
            {message.text}
          </p>
        )}
      </div>
    </div>
  );
}
