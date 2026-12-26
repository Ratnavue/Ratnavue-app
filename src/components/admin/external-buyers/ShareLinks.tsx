"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { deleteExternalShareAction, saveExternalShareAction, setExternalSharePausedAction, unlockExternalShareAction } from "@/actions/external-buyers";
import { DeleteButton, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { useWords } from "@/components/admin/external-buyers/useWords";
import { useToast } from "@/components/providers/ToastProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldHint, Input, Label } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";

export interface ShareRow {
  id: string;
  url: string;
  code: string;
  maxOpens: number | null;
  opens: number;
  /** The last day it opens, YYYY-MM-DD in Sri Lanka. */
  expiresOn: string | null;
  state: "open" | "paused" | "locked" | "expired" | "used-up";
  showSubmissions: boolean;
  showPrices: boolean;
  showRejected: boolean;
  /** When it was last opened, as an ISO time. */
  lastOpenedAt: string | null;
  /** Wrong codes in a row; at the limit the link locks. */
  failedTries: number;
  /** Left by the buyer on the page, to hear back on. */
  buyerEmail: string | null;
  visitCount: number;
  /** The latest codes typed, right or wrong. */
  visits: { id: string; at: string; ok: boolean; where: string | null; ip: string | null; device: string | null }[];
}

const STATE_STYLES: Record<ShareRow["state"], { key: "stateOpen" | "statePaused" | "stateLocked" | "stateExpired" | "stateUsedUp"; className: string }> = {
  open: { key: "stateOpen", className: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  paused: { key: "statePaused", className: "bg-charcoal/5 text-charcoal/75 border-charcoal/20" },
  locked: { key: "stateLocked", className: "bg-red-50 text-red-700 border-red-200" },
  expired: { key: "stateExpired", className: "bg-charcoal/5 text-charcoal/65 border-charcoal/15" },
  "used-up": { key: "stateUsedUp", className: "bg-amber-50 text-amber-800 border-amber-200" },
};

function ShareDialog({ requestId, initial }: { requestId: string; initial?: ShareRow }) {
  const t = useTranslations("externalBuyers");
  const [open, setOpen] = useState(false);
  const [access, setAccess] = useState(initial?.maxOpens != null ? "LIMITED" : "PERMANENT");
  const { run, error, pending } = useLedgerAction(useWords());
  const p = initial ? `share-${initial.id}` : "share-new";
  return (
    <>
      <Button type="button" size="sm" variant={initial ? "outline" : "gold"} onClick={() => setOpen(true)}>{initial ? t("share.settings") : t("share.make")}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? t("share.settingsTitle") : t("share.make")}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            run(() => saveExternalShareAction(initial?.id ?? null, requestId, { ...v, access }), () => setOpen(false));
          }}
        >
          <div>
            <Label htmlFor={`${p}-code`}>{initial ? t("share.newCode") : t("share.code")}</Label>
            <Input id={`${p}-code`} name="code" maxLength={32} autoComplete="off" className="uppercase" placeholder={initial ? t("share.codeNow", { code: initial.code }) : t("share.codeRandom")} />
            <FieldHint>{initial ? t("share.newCodeHint") : t("share.codeHint")}</FieldHint>
          </div>
          <fieldset>
            <legend className="mb-1 text-sm text-charcoal/80">{t("share.howOften")}</legend>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="inline-flex items-center gap-2"><input type="radio" name={`${p}-access`} checked={access === "PERMANENT"} onChange={() => setAccess("PERMANENT")} /> {t("share.anyTimes")}</label>
              <label className="inline-flex items-center gap-2"><input type="radio" name={`${p}-access`} checked={access === "LIMITED"} onChange={() => setAccess("LIMITED")} /> {t("share.setTimes")}</label>
            </div>
          </fieldset>
          {access === "LIMITED" && (
            <div>
              <Label htmlFor={`${p}-max`}>{t("share.opens")}</Label>
              <Input id={`${p}-max`} name="maxOpens" type="number" min={1} max={10000} step={1} required defaultValue={initial?.maxOpens ?? 3} />
              <FieldHint>{t("share.opensHint", { hours: 12 })}</FieldHint>
            </div>
          )}
          <div>
            <Label htmlFor={`${p}-expires`}>{t("share.lastDay")}</Label>
            <Input id={`${p}-expires`} name="expiresOn" type="date" defaultValue={initial?.expiresOn ?? ""} />
            <FieldHint>{t("share.lastDayHint")}</FieldHint>
          </div>
          <fieldset className="space-y-2 text-sm">
            <legend className="mb-1 text-sm text-charcoal/80">{t("share.sees")}</legend>
            <p className="text-xs text-charcoal/65">{t("share.alwaysNever")}</p>
            <label className="flex items-center gap-2"><input type="checkbox" name="showSubmissions" defaultChecked={initial?.showSubmissions ?? true} /> {t("share.showSubmissions")}</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="showRejected" defaultChecked={initial?.showRejected ?? false} /> {t("share.showRejected")}</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="showPrices" defaultChecked={initial?.showPrices ?? true} /> {t("share.showPrices")}</label>
          </fieldset>
          {initial && initial.opens > 0 && (
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="resetOpens" /> {t("share.resetOpens", { count: initial.opens })}</label>
          )}
          <FieldError>{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending}>{pending ? t("common.saving") : t("common.save")}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

/** Pause or resume a link, or lift its lock: one click, no confirming. */
function ShareToggle({ label, action }: { label: string; action: () => ReturnType<typeof unlockExternalShareAction> }) {
  const { run, error, pending } = useLedgerAction(useWords());
  return (
    <span>
      <button type="button" disabled={pending} onClick={() => run(action)} className="text-xs text-gold-deep underline disabled:opacity-50">{label}</button>
      {error && <span role="alert" className="ml-2 text-xs text-red-700">{error}</span>}
    </span>
  );
}

/** A request's public links: copy the link and code to send the buyer, see how often it was opened, change or turn it off. */
export function ShareLinks({ requestId, shares, lockAfter }: { requestId: string; shares: ShareRow[]; lockAfter: number }) {
  const t = useTranslations("externalBuyers.share");
  const locale = useLocale();
  const toast = useToast();
  const words = useWords();
  const list = new Intl.ListFormat(locale, { type: "conjunction" });
  const day = (iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
  const moment = (iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" }).format(new Date(iso));

  async function copy(text: string, done: "linkCopied" | "codeCopied" | "bothCopied") {
    try {
      await navigator.clipboard.writeText(text);
      toast(t(done));
    } catch {
      toast(t("copyFailed"));
    }
  }

  return (
    <section className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl text-charcoal">{t("title")}</h2>
          <p className="mt-1 text-xs text-charcoal/65">{t("intro")}</p>
        </div>
        <ShareDialog requestId={requestId} />
      </div>
      {shares.length > 0 && (
        <ul className="mt-4 space-y-3">
          {shares.map((s) => {
            const shows = [s.showSubmissions && t(s.showRejected ? "showsAll" : "showsNotRejected"), s.showPrices && t("showsPrices")].filter((x): x is string => !!x);
            return (
              <li key={s.id} className="rounded-lg border border-border-subtle/70 p-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className={STATE_STYLES[s.state].className}>{t(STATE_STYLES[s.state].key)}</Badge>
                  <code className="min-w-0 flex-1 truncate text-xs text-charcoal/80" title={s.url}>{s.url}</code>
                  <button type="button" onClick={() => copy(s.url, "linkCopied")} className="inline-flex items-center gap-1 text-xs text-gold-deep underline"><Copy size={12} /> {t("copyLink")}</button>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-charcoal/75">
                  <span>{t("codeLabel")} <strong className="font-mono text-sm tracking-wider text-charcoal">{s.code}</strong></span>
                  <button type="button" onClick={() => copy(s.code, "codeCopied")} className="text-gold-deep underline">{t("copyCode")}</button>
                  <button type="button" onClick={() => copy(t("copyBothText", { url: s.url, code: s.code }), "bothCopied")} className="text-gold-deep underline">{t("copyBoth")}</button>
                </div>
                <p className="mt-2 text-xs text-charcoal/65">
                  {[
                    s.maxOpens == null ? t("openedUnlimited", { count: s.opens }) : t("openedOf", { count: s.opens, max: s.maxOpens }),
                    s.expiresOn ? t("until", { date: day(s.expiresOn) }) : t("noEnd"),
                    s.lastOpenedAt && t("lastOpened", { date: moment(s.lastOpenedAt) }),
                    t("shows", { what: shows.length > 0 ? list.format(shows) : t("showsRequestOnly") }),
                  ].filter(Boolean).join(" · ")}
                </p>
                {s.state === "locked" ? (
                  <p role="status" className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{t("lockedNote", { count: s.failedTries })}</p>
                ) : (
                  s.failedTries > 0 && <p className="mt-2 text-xs text-amber-800">{t("wrongTries", { count: s.failedTries, max: lockAfter })}</p>
                )}
                {s.state === "paused" && <p className="mt-2 text-xs text-charcoal/70">{t("pausedNote")}</p>}
                {s.buyerEmail && (
                  <p className="mt-2 text-xs text-charcoal/75">
                    {t("buyerEmail")} <a href={`mailto:${s.buyerEmail}`} className="text-gold-deep underline">{s.buyerEmail}</a>
                  </p>
                )}
                {s.visitCount > 0 && (
                  <details className="mt-2 text-xs">
                    <summary className="cursor-pointer text-charcoal/75 hover:text-charcoal">{t("visits", { count: s.visitCount })}</summary>
                    <ul className="mt-2 space-y-1 border-l border-border-subtle pl-3">
                      {s.visits.map((v) => (
                        <li key={v.id} className="text-charcoal/75">
                          <span className={v.ok ? "text-emerald-700" : "text-red-700"}>{v.ok ? t("visitOk") : t("visitWrong")}</span>
                          {" · "}
                          {[moment(v.at), v.where, v.device, v.ip].filter(Boolean).join(" · ")}
                        </li>
                      ))}
                      {s.visitCount > s.visits.length && <li className="text-charcoal/55">{t("visitsMore", { count: s.visitCount - s.visits.length })}</li>}
                    </ul>
                  </details>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <ShareDialog requestId={requestId} initial={s} />
                  {s.state === "locked" && <ShareToggle label={t("unlock")} action={() => unlockExternalShareAction(s.id)} />}
                  <ShareToggle label={s.state === "paused" ? t("resume") : t("pause")} action={() => setExternalSharePausedAction(s.id, s.state !== "paused")} />
                  <DeleteButton action={() => deleteExternalShareAction(s.id)} message={t("turnOffConfirm")} label={t("turnOff")} words={words} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
