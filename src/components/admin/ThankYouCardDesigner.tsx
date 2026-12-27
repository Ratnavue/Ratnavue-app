"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";
import { saveThankYouTemplate, deleteThankYouTemplate, setDefaultThankYouTemplate } from "@/actions/thank-you-cards";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Input, Label, Textarea, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { ScaledThankYouCard, type CardBusiness } from "@/components/admin/ThankYouCard";
import {
  CARD_BORDER_KEYS,
  CARD_DECORATION_KEYS,
  CARD_LAYOUT_KEYS,
  CARD_THEMES,
  CARD_THEME_KEYS,
  DEFAULT_TEMPLATE,
  SEASONAL_PRESETS,
  daysInMonth,
  pickTemplate,
  toMonthDay,
  type CardSeason,
  type ThankYouTemplate,
} from "@/lib/thank-you-cards-shared";
import { cn } from "@/lib/utils";
import { useBusyState } from "@/lib/hooks/useBusy";

const NEW = "__new__";

/** "1 Dec – 26 Dec", in the admin's language. */
function useSeasonFormat() {
  const locale = useLocale();
  return (season: CardSeason) => {
    const one = (md: string) => {
      const [m, d] = md.split("-").map(Number);
      return new Date(Date.UTC(2000, m - 1, d)).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });
    };
    return `${one(season.from)} – ${one(season.to)}`;
  };
}

/** Create, edit, delete and pick the default thank-you card template,
 * with a live preview using a sample customer and piece. Plain onClick
 * handlers, not <form action>: useConfirm() inside a form action never
 * opens its dialog. */
export function ThankYouCardDesigner({
  templates,
  defaultId,
  business,
  sample,
}: {
  templates: ThankYouTemplate[];
  defaultId: string;
  business: CardBusiness;
  sample: { name: string; imageUrl: string | null };
}) {
  const t = useTranslations("admin.cards");
  const formatSeason = useSeasonFormat();
  const router = useRouter();
  const confirm = useConfirm();
  const [selectedId, setSelectedId] = useState(defaultId);
  const current = templates.find((t) => t.id === selectedId);
  const [draft, setDraft] = useState<ThankYouTemplate>(current ?? DEFAULT_TEMPLATE);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useBusyState(false);
  const isNew = selectedId === NEW || !current;
  // What a card printed today would use, for the note above the tabs.
  const [today] = useState(() => new Date());
  const todays = pickTemplate(templates, defaultId, today);

  function select(id: string) {
    setSelectedId(id);
    setError(null);
    setSaved(false);
    setDraft(id === NEW ? { ...DEFAULT_TEMPLATE, id: NEW, name: t("newName") } : (templates.find((t) => t.id === id) ?? DEFAULT_TEMPLATE));
  }

  /** Starts a new template from a seasonal preset (saved only on Create). */
  function fromPreset(key: string) {
    const preset = SEASONAL_PRESETS.find((p) => p.key === key);
    if (!preset) return;
    setSelectedId(NEW);
    setError(null);
    setSaved(false);
    setDraft({ ...preset.template, id: NEW });
  }

  function set<K extends keyof ThankYouTemplate>(key: K, value: ThankYouTemplate[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
    setSaved(false);
  }

  async function run(action: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) {
    setError(null);
    setSaved(false);
    setPending(true);
    try {
      const result = await action();
      if (!result.ok) return setError(result.error ?? t("wrong"));
      after?.();
      router.refresh();
    } catch {
      setError(t("tryAgain"));
    } finally {
      setPending(false);
    }
  }

  function save() {
    const { id: _id, ...input } = draft;
    void _id;
    void run(
      async () => {
        const result = await saveThankYouTemplate(isNew ? null : selectedId, input);
        if (result.ok && result.id) setSelectedId(result.id);
        return result;
      },
      () => setSaved(true),
    );
  }

  async function remove() {
    if (!current || !(await confirm(t("deleteConfirm", { name: current.name }), { confirmLabel: t("delete"), danger: true }))) return;
    void run(() => deleteThankYouTemplate(current.id), () => select(templates.find((t) => t.id !== current.id)?.id ?? NEW));
  }

  return (
    <div>
      <p className="mb-4 text-sm text-charcoal/65">
        {t.rich(todays.seasonal ? "todaySeasonal" : "todayDefault", {
          name: todays.template.name,
          season: todays.seasonal ? formatSeason(todays.template.season!) : "",
          b: (chunks) => <span className="font-medium text-charcoal">{chunks}</span>,
        })}
      </p>
      <div className="flex flex-wrap gap-2">
        {templates.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => select(tpl.id)}
            className={cn(
              "rounded-full border px-4 py-2 text-sm transition-colors",
              selectedId === tpl.id ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/70 hover:border-charcoal/40",
            )}
          >
            {tpl.name}
            {tpl.id === defaultId && <span className="ml-1.5 text-xs opacity-70">{t("default")}</span>}
            {tpl.season && <span className="ml-1.5 text-xs opacity-70">· {formatSeason(tpl.season)}</span>}
          </button>
        ))}
        <button
          type="button"
          onClick={() => select(NEW)}
          className={cn(
            "rounded-full border border-dashed px-4 py-2 text-sm transition-colors",
            isNew ? "border-charcoal bg-night text-cream" : "border-gold text-gold hover:border-charcoal/40",
          )}
        >
          {t("newTemplate")}
        </button>
        {/* Styled like the "+ New template" pill beside it: no native arrow
            or padding, so it lines up at the same height. */}
        <span className="relative inline-flex">
          <select
            aria-label={t("seasonalAria")}
            value=""
            onChange={(e) => fromPreset(e.target.value)}
            className="field-sizing-content cursor-pointer appearance-none rounded-full border border-dashed border-gold bg-transparent py-2 pl-4 pr-9 text-sm leading-5 text-gold transition-colors hover:border-charcoal/40"
          >
            <option value="">{t("seasonalDesign")}</option>
            {SEASONAL_PRESETS.map((p) => (
              <option key={p.key} value={p.key}>{t(`presets.${p.key}`)}</option>
            ))}
          </select>
          <ChevronDown aria-hidden size={14} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-gold" />
        </span>
      </div>

      <div className="mt-6 grid gap-8 xl:grid-cols-[minmax(0,1fr)_auto]">
        <div className="max-w-xl space-y-5">
          <div>
            <Label htmlFor="tc-name">{t("templateName")}</Label>
            <Input id="tc-name" value={draft.name} onChange={(e) => set("name", e.target.value)} maxLength={60} />
          </div>

          <div>
            <Label>{t("colours")}</Label>
            <div className="flex flex-wrap gap-2">
              {CARD_THEME_KEYS.map((key) => {
                const theme = CARD_THEMES[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => set("theme", key)}
                    className={cn(
                      "flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors",
                      draft.theme === key ? "border-charcoal ring-1 ring-charcoal" : "border-border-subtle hover:border-charcoal/40",
                    )}
                  >
                    <span className="flex h-5 w-5 items-center justify-center rounded-full border border-black/10" style={{ backgroundColor: theme.paper }}>
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: theme.accent }} />
                    </span>
                    {t(`themes.${key}`)}
                  </button>
                );
              })}
            </div>
          </div>

          <SeasonField season={draft.season} onChange={(v) => set("season", v)} />

          <div className="grid gap-4 sm:grid-cols-3">
            <ChoiceGroup label={t("layout")} value={draft.layout} options={CARD_LAYOUT_KEYS.map((k) => [k, t(`layouts.${k}`)])} onChange={(v) => set("layout", v)} />
            <ChoiceGroup label={t("border")} value={draft.border} options={CARD_BORDER_KEYS.map((k) => [k, t(`borders.${k}`)])} onChange={(v) => set("border", v)} />
            <ChoiceGroup label={t("decoration")} value={draft.decoration} options={CARD_DECORATION_KEYS.map((k) => [k, t(`decorations.${k}`)])} onChange={(v) => set("decoration", v)} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="tc-heading">{t("heading")}</Label>
              <Input id="tc-heading" value={draft.heading} onChange={(e) => set("heading", e.target.value)} maxLength={40} placeholder="Thank you" />
            </div>
            <div>
              <Label htmlFor="tc-greeting">{t("greeting")}</Label>
              <Input id="tc-greeting" value={draft.greeting} onChange={(e) => set("greeting", e.target.value)} maxLength={60} placeholder="Dear {name}," />
            </div>
          </div>
          <div>
            <Label htmlFor="tc-message">{t("message")}</Label>
            <Textarea id="tc-message" value={draft.message} onChange={(e) => set("message", e.target.value)} maxLength={500} className="min-h-28" />
            <p className="mt-1 text-xs text-charcoal/50">{t("placeholderHelp", { name: "{name}", piece: "{piece}", business: "{business}" })}. {draft.message.length}/500</p>
          </div>
          <div>
            <Label htmlFor="tc-signoff">{t("signOff")}</Label>
            <Input id="tc-signoff" value={draft.signOff} onChange={(e) => set("signOff", e.target.value)} maxLength={80} placeholder="With gratitude, {business}" />
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-charcoal/75">
            {([["showLogo", t("showLogo")], ["showItems", t("showItems")], ["showContact", t("showContact")]] as const).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2">
                <input type="checkbox" checked={draft[key]} onChange={(e) => set(key, e.target.checked)} className="accent-gold" />
                {label}
              </label>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-border-subtle pt-5">
            <Button type="button" variant="gold" size="sm" disabled={pending || !draft.name.trim()} onClick={save}>
              {pending ? t("saving") : isNew ? t("create") : t("save")}
            </Button>
            {!isNew && current && current.id !== defaultId && (
              <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => run(() => setDefaultThankYouTemplate(current.id))}>
                {t("makeDefault")}
              </Button>
            )}
            {!isNew && templates.length > 1 && (
              <Button type="button" variant="outline" size="sm" disabled={pending} onClick={remove}>
                {t("delete")}
              </Button>
            )}
            {saved && !error && <span className="text-sm text-green-700">{t("saved")}</span>}
          </div>
          <FieldError>{error ?? undefined}</FieldError>
        </div>

        <div>
          <p className="mb-3 text-xs font-medium uppercase tracking-wide text-charcoal/60">{t("preview")}</p>
          <div className="rounded-xl bg-charcoal/5 p-5">
            <ScaledThankYouCard scale={0.85} template={draft} business={business} recipientName="Amaya" items={[{ name: sample.name, imageUrl: sample.imageUrl }]} />
          </div>
          <p className="mt-2 text-xs text-charcoal/50">{t("sampleNote", { piece: sample.name })}</p>
        </div>
      </div>
    </div>
  );
}

/** "Use automatically from … to …", or off. */
function SeasonField({ season, onChange }: { season: CardSeason | null; onChange: (v: CardSeason | null) => void }) {
  const t = useTranslations("admin.cards");
  return (
    <div className="rounded-lg border border-border-subtle bg-surface p-3">
      <label className="flex items-center gap-2 text-sm text-charcoal/80">
        <input
          type="checkbox"
          checked={season !== null}
          onChange={(e) => onChange(e.target.checked ? { from: "12-01", to: "12-26" } : null)}
          className="accent-gold"
        />
        {t("useSeason")}
      </label>
      {season && (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-charcoal/75">
            <span>{t("from")}</span>
            <MonthDayPicker value={season.from} onChange={(from) => onChange({ ...season, from })} label={t("seasonStarts")} />
            <span>{t("to")}</span>
            <MonthDayPicker value={season.to} onChange={(to) => onChange({ ...season, to })} label={t("seasonEnds")} />
          </div>
          <p className="mt-2 text-xs text-charcoal/50">{t("seasonHint")}</p>
        </>
      )}
    </div>
  );
}

function MonthDayPicker({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const t = useTranslations("admin.cards");
  const locale = useLocale();
  const months = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2000, i, 1)).toLocaleDateString(locale, { month: "long", timeZone: "UTC" }));
  const [m, d] = value.split("-").map(Number);
  const cls = "rounded-md border border-border-subtle bg-surface px-2 py-1 text-sm text-charcoal";
  return (
    <span className="inline-flex gap-1">
      <select aria-label={t("dayOf", { label })} value={d} onChange={(e) => onChange(toMonthDay(m, Number(e.target.value)))} className={cls}>
        {Array.from({ length: daysInMonth(m) }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
      <select
        aria-label={t("monthOf", { label })}
        value={m}
        onChange={(e) => {
          const month = Number(e.target.value);
          onChange(toMonthDay(month, Math.min(d, daysInMonth(month))));
        }}
        className={cls}
      >
        {months.map((name, i) => <option key={i} value={i + 1}>{name}</option>)}
      </select>
    </span>
  );
}

function ChoiceGroup<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div>
      <Label>{label}</Label>
      <div className="space-y-1.5">
        {options.map(([key, text]) => (
          <label key={key} className="flex items-center gap-2 text-sm text-charcoal/75">
            <input type="radio" checked={value === key} onChange={() => onChange(key)} className="accent-gold" />
            {text}
          </label>
        ))}
      </div>
    </div>
  );
}
