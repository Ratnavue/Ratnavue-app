"use client";

import { useState } from "react";
import { copySiteLook, deleteSiteLook, saveSiteLook, setSiteLookEnabled } from "@/actions/site-looks";
import { DeleteButton, useLedgerAction } from "@/components/admin/ledger/shared";
import { EffectField } from "@/components/seasonal/EffectField";
import { HeaderDecoration } from "@/components/seasonal/SiteEffects";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldHint, Input, Label, Select } from "@/components/ui/Field";
import { MARKETS, type Market } from "@/lib/market-shared";
import { SEASONAL_THEMES, SEASONAL_THEME_KEYS, THEME_GROUPS, nextDates, type SeasonalThemeKey } from "@/lib/seasonal-themes";
import { ACCENTS, ACCENT_KEYS, AMOUNTS, DECORATIONS, DECORATION_KEYS, DEFAULT_TUNING, EFFECTS, EFFECT_KEYS, PLAYS, SIZES, SPEEDS, STRENGTHS, accentCss, type AccentKey, type DecorationKey, type EffectKey } from "@/lib/site-effects";
import { lookStatus, type LookStatus, type SiteLook } from "@/lib/site-looks-shared";
import { ledgerDate } from "@/lib/trade-shared";

type Draft = Omit<SiteLook, "id">;

const BLANK: Draft = { ...DEFAULT_TUNING, name: "", enabled: false, from: null, to: null, effects: ["snow"], pages: "all", plays: "always", onPhones: true, decoration: null, accent: null, tintChrome: false, greeting: null, greetingLink: true };

function fromTheme(key: SeasonalThemeKey, today: string): Draft {
  const t = SEASONAL_THEMES[key];
  const dates = nextDates(t, today);
  return { ...BLANK, name: t.label, from: dates?.from ?? null, to: dates?.to ?? null, effects: t.effects, decoration: t.decoration, accent: t.accent, greeting: t.greeting };
}

const STATUS: Record<LookStatus, { label: string; className: string }> = {
  showing: { label: "Showing now", className: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  waiting: { label: "Behind another look", className: "border-amber-200 bg-amber-50 text-amber-800" },
  scheduled: { label: "Scheduled", className: "border-sapphire-soft/30 bg-sapphire-soft/15 text-sapphire" },
  ended: { label: "Ended", className: "border-charcoal/15 bg-charcoal/5 text-charcoal/70" },
  off: { label: "Off", className: "border-charcoal/15 bg-charcoal/5 text-charcoal/70" },
};

const date = (d: string) => ledgerDate(new Date(`${d}T00:00:00Z`));
function period({ from, to }: Pick<SiteLook, "from" | "to">): string {
  if (from && to) return `${date(from)} to ${date(to)}`;
  if (from) return `From ${date(from)}`;
  return to ? `Until ${date(to)}` : "No dates";
}

export function SiteLooks({ looks, market, today }: { looks: SiteLook[]; market: Market; today: string }) {
  // "new" = picking what to start from.
  const [editing, show] = useState<{ id: string | null; draft: Draft } | "new" | null>(null);
  // The list, the picker and the form differ a lot in height: start each at its top.
  const setEditing = (next: typeof editing) => {
    show(next);
    window.scrollTo(0, 0);
  };

  if (editing === "new") return <StartFrom onCancel={() => setEditing(null)} onPick={(draft) => setEditing({ id: null, draft })} today={today} />;
  if (editing) return <LookEditor key={editing.id ?? "new"} id={editing.id} initial={editing.draft} market={market} onClose={() => setEditing(null)} />;

  return (
    <div className="mt-6">
      <Button type="button" variant="gold" size="sm" onClick={() => setEditing("new")}>Add a look</Button>
      <ul className="mt-4 space-y-3">
        {looks.map((look) => (
          <LookRow key={look.id} look={look} status={lookStatus(look, looks, today)} market={market} onEdit={() => setEditing({ id: look.id, draft: look })} />
        ))}
        {looks.length === 0 && <li className="rounded-xl border border-dashed border-border-subtle px-5 py-10 text-center text-sm text-charcoal/65">No looks yet, so the store has its usual design.</li>}
      </ul>
    </div>
  );
}

function LookRow({ look, status, market, onEdit }: { look: SiteLook; status: LookStatus; market: Market; onEdit: () => void }) {
  const { run, error, pending } = useLedgerAction();
  const parts = [...look.effects.map((e) => EFFECTS[e].label), look.decoration && DECORATIONS[look.decoration].label, look.accent && ACCENTS[look.accent].label, look.tintChrome && "Coloured header and footer", look.greeting && "Greeting"].filter(Boolean);
  return (
    <li className="rounded-xl border border-border-subtle bg-surface p-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="font-serif text-xl text-charcoal [overflow-wrap:anywhere]">{look.name}</h2>
        <Badge className={STATUS[status].className}>{STATUS[status].label}</Badge>
      </div>
      <p className="mt-1 text-sm text-charcoal/75">{period(look)}</p>
      <p className="mt-1 text-sm text-charcoal/65">{parts.join(" · ")}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          type="button"
          size="sm"
          variant={look.enabled ? "outline" : "gold"}
          disabled={pending}
          title={look.enabled ? undefined : "Turns any other look in this store off"}
          onClick={() => run(() => setSiteLookEnabled(market, look.id, !look.enabled))}
        >
          {pending ? "Saving..." : look.enabled ? "Turn off" : "Turn on"}
        </Button>
        <button type="button" className="text-xs text-gold-deep underline" onClick={onEdit}>Edit</button>
        <button type="button" disabled={pending} className="text-xs text-gold-deep underline disabled:opacity-50" onClick={() => run(() => copySiteLook(market, look.id))}>
          Copy to {MARKETS[market === "lk" ? "intl" : "lk"].label}
        </button>
        <DeleteButton action={() => deleteSiteLook(market, look.id)} message={`Delete the look "${look.name}"?`} />
        <FieldError>{error ?? undefined}</FieldError>
      </div>
    </li>
  );
}

function StartFrom({ today, onPick, onCancel }: { today: string; onPick: (draft: Draft) => void; onCancel: () => void }) {
  const pill = "rounded-full border border-border-subtle bg-surface px-4 py-2 text-sm text-charcoal hover:border-charcoal/50";
  return (
    <div className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl text-charcoal">Start from a season</h2>
          <p className="mt-0.5 text-sm text-charcoal/65">It fills in the effects, colour and greeting. You can change everything next.</p>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
      </div>
      {THEME_GROUPS.map((group) => (
        <div key={group} className="mt-5">
          <p className="text-sm font-medium text-charcoal/75">{group}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {SEASONAL_THEME_KEYS.filter((k) => SEASONAL_THEMES[k].group === group).map((k) => (
              <button key={k} type="button" className={pill} onClick={() => onPick(fromTheme(k, today))}>{SEASONAL_THEMES[k].label}</button>
            ))}
          </div>
        </div>
      ))}
      <div className="mt-5 border-t border-border-subtle pt-5">
        <button type="button" className={pill} onClick={() => onPick(BLANK)}>Start with a blank look</button>
      </div>
    </div>
  );
}

function Choice<T extends string>({ id, label, value, options, onChange }: { id: string; label: string; value: T; options: Record<T, { label: string }>; onChange: (v: T) => void }) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {(Object.keys(options) as T[]).map((k) => <option key={k} value={k}>{options[k].label}</option>)}
      </Select>
    </div>
  );
}

function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: string }) {
  return (
    <label className="flex items-center gap-2 text-sm text-charcoal">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}

// The Select needs a value for "nothing chosen".
const NONE = "none";

function LookEditor({ id, initial, market, onClose }: { id: string | null; initial: Draft; market: Market; onClose: () => void }) {
  const [draft, setDraft] = useState<Draft>(initial);
  const { run, error, pending } = useLedgerAction();
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const setEffect = (slot: number, value: string) => {
    const slots: (EffectKey | null)[] = [draft.effects[0] ?? null, draft.effects[1] ?? null];
    slots[slot] = value === NONE ? null : (value as EffectKey);
    set({ effects: slots.filter((e, i): e is EffectKey => !!e && slots.indexOf(e) === i) });
  };

  return (
    <div className="mt-6 grid items-start gap-6 xl:grid-cols-2">
      <form
        className="grid min-w-0 gap-4 rounded-xl border border-border-subtle bg-surface p-5 sm:grid-cols-2 max-xl:order-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => saveSiteLook(market, id, draft), onClose);
        }}
      >
        <div className="sm:col-span-2">
          <Label htmlFor="look-name">Name</Label>
          <Input id="look-name" required maxLength={100} value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="E.g. Christmas 2026" />
          <FieldHint>Only you see this.</FieldHint>
        </div>
        <div>
          <Label htmlFor="look-from">First day (optional)</Label>
          <Input id="look-from" type="date" value={draft.from ?? ""} onChange={(e) => set({ from: e.target.value || null })} />
        </div>
        <div>
          <Label htmlFor="look-to">Last day (optional)</Label>
          <Input id="look-to" type="date" value={draft.to ?? ""} onChange={(e) => set({ to: e.target.value || null })} />
        </div>

        <h3 className="mt-2 font-serif text-lg text-charcoal sm:col-span-2">Moving effects</h3>
        {[0, 1].map((slot) => (
          <div key={slot}>
            <Label htmlFor={`look-effect-${slot}`}>{slot ? "Second effect" : "Effect"}</Label>
            <Select id={`look-effect-${slot}`} value={draft.effects[slot] ?? NONE} onChange={(e) => setEffect(slot, e.target.value)}>
              {[<option key={NONE} value={NONE}>None</option>, ...EFFECT_KEYS.map((k) => <option key={k} value={k}>{`${EFFECTS[k].label} (${EFFECTS[k].group})`}</option>)]}
            </Select>
          </div>
        ))}
        {draft.effects.length > 0 && (
          <>
            <Choice id="look-amount" label="How many" value={draft.amount} options={AMOUNTS} onChange={(amount) => set({ amount })} />
            <Choice id="look-speed" label="Speed" value={draft.speed} options={SPEEDS} onChange={(speed) => set({ speed })} />
            <Choice id="look-size" label="Size" value={draft.size} options={SIZES} onChange={(size) => set({ size })} />
            <Choice id="look-strength" label="Strength" value={draft.strength} options={STRENGTHS} onChange={(strength) => set({ strength })} />
            <div>
              <Choice id="look-pages" label="Where" value={draft.pages} options={{ all: { label: "All shopping pages" }, home: { label: "Home page only" } }} onChange={(pages) => set({ pages })} />
              <FieldHint>Never at checkout or in customer accounts.</FieldHint>
            </div>
            <div>
              <Choice id="look-plays" label="How long" value={draft.plays} options={PLAYS} onChange={(plays) => set({ plays })} />
              <FieldHint>They start again each time the page is refreshed. The preview keeps going.</FieldHint>
            </div>
            <div className="sm:col-span-2"><Check checked={draft.onPhones} onChange={(onPhones) => set({ onPhones })}>Show effects on phones too</Check></div>
          </>
        )}

        <h3 className="mt-2 font-serif text-lg text-charcoal sm:col-span-2">Design</h3>
        <div>
          <Label htmlFor="look-decoration">Under the header</Label>
          <Select id="look-decoration" value={draft.decoration ?? NONE} onChange={(e) => set({ decoration: e.target.value === NONE ? null : (e.target.value as DecorationKey) })}>
            {[<option key={NONE} value={NONE}>Nothing</option>, ...DECORATION_KEYS.map((k) => <option key={k} value={k}>{DECORATIONS[k].label}</option>)]}
          </Select>
        </div>
        <div>
          <Label htmlFor="look-accent">Buttons and highlights</Label>
          <Select id="look-accent" value={draft.accent ?? NONE} onChange={(e) => set({ accent: e.target.value === NONE ? null : (e.target.value as AccentKey) })}>
            {[<option key={NONE} value={NONE}>Usual navy and gold</option>, ...ACCENT_KEYS.map((k) => <option key={k} value={k}>{ACCENTS[k].label}</option>)]}
          </Select>
        </div>
        <div className="sm:col-span-2">
          <Check checked={draft.tintChrome} onChange={(tintChrome) => set({ tintChrome })}>
            Colour the header and footer to match (a light shade by day, a deep one at night)
          </Check>
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="look-greeting">Greeting above the header (optional)</Label>
          <Input id="look-greeting" maxLength={120} value={draft.greeting ?? ""} onChange={(e) => set({ greeting: e.target.value || null })} placeholder="E.g. Merry Christmas" />
          {draft.greeting && <div className="mt-2"><Check checked={draft.greetingLink} onChange={(greetingLink) => set({ greetingLink })}>Link it to the promotions page when that page is on</Check></div>}
        </div>

        {id === null && <p className="border-t border-border-subtle pt-4 text-sm text-charcoal/65 sm:col-span-2">A new look starts off. Turn it on from the list when you&apos;re ready; that turns any other look in this store off.</p>}
        <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="gold" disabled={pending}>{pending ? "Saving..." : "Save"}</Button>
        </div>
      </form>
      <LookPreview draft={draft} />
    </div>
  );
}

/** The look on a small mock page, by day or night. */
function LookPreview({ draft }: { draft: Draft }) {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  return (
    <div className="min-w-0 max-xl:order-1 xl:sticky xl:top-6">
      <div className="flex items-center justify-between gap-3">
        <p className="font-serif text-lg text-charcoal">Preview</p>
        <button type="button" className="text-sm text-gold-deep underline" onClick={() => setTheme(theme === "light" ? "dark" : "light")}>{theme === "light" ? "See it at night" : "See it by day"}</button>
      </div>
      {draft.accent && <style>{accentCss(draft.accent, ".look-preview")}</style>}
      {/* --fx-w/h: the effects travel this box, not the screen. */}
      <div data-theme={theme} data-chrome-tint={draft.tintChrome ? "" : undefined} className="look-preview @container relative mt-2 h-[26rem] overflow-hidden rounded-xl border border-border-subtle bg-ivory text-charcoal [--fx-h:26rem] [--fx-w:100cqw]">
        {draft.greeting && <p className="greeting-band greeting-text text-center text-sm font-medium text-action-ink">{draft.greeting}</p>}
        <div className="chrome-tint-bar relative z-10 border-b border-border-subtle bg-ivory px-5 py-3 font-serif text-xl">
          Ratnavue
          {draft.decoration && <HeaderDecoration decoration={draft.decoration} />}
        </div>
        <div className="px-5 pt-14 text-center">
          <p className="text-sm text-gold-deep">Ceylon gemstones</p>
          <p className="mt-2 font-serif text-3xl">Chosen for the season</p>
          <span className="mt-5 inline-block rounded-full bg-action px-6 py-2.5 text-sm font-semibold text-action-ink">Shop gems</span>
          <div className="mt-6 grid grid-cols-3 gap-3">
            {[0, 1, 2].map((i) => <div key={i} className="h-24 rounded-lg border border-border-subtle bg-surface" />)}
          </div>
        </div>
        <div className="chrome-tint-footer absolute inset-x-0 bottom-0 bg-sunken px-5 py-3 text-xs text-charcoal/65">About · Contact · Size Guide</div>
        <EffectField effects={draft.effects} tuning={draft} />
      </div>
      <p className="mt-2 text-xs text-charcoal/65 motion-safe:hidden">Your device is set to reduce motion, so the moving effects are hidden here. Visitors with that setting don&apos;t see them either.</p>
    </div>
  );
}
