import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { dateTag } from "@/lib/trade-shared";
import { BackLink } from "@/components/admin/BackLink";
import { BinActions } from "@/components/admin/ledger/BackOffice";
import { BIN_DAYS, BIN_KINDS, type BinKind } from "@/lib/recycle-bin";

const day = (d: Date, locale: string) => d.toLocaleDateString(dateTag(locale), { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Colombo" });

export default async function RecycleBinPage() {
  const records = await prisma.deletedRecord.findMany({ orderBy: { deletedAt: "desc" }, select: { id: true, kind: true, label: true, byName: true, deletedAt: true } });
  const [t, tCommon, locale] = await Promise.all([getTranslations("admin.ledger.bin"), getTranslations("admin.common"), getLocale()]);
  return (
    <div className="max-w-4xl">
      <BackLink href="/admin" label={tCommon("backToDashboard")} />
      <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
      <p className="mt-1 max-w-prose text-sm text-charcoal/65">{t("intro", { days: BIN_DAYS })}</p>
      <ul className="mt-6 divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface px-5">
        {records.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3.5 text-sm">
            <div className="min-w-0 flex-1 basis-60">
              <p className="text-charcoal [overflow-wrap:anywhere]">{r.label}</p>
              <p className="text-xs text-charcoal/65">{t("line", { kind: r.kind in BIN_KINDS ? t(`kind.${r.kind as BinKind}`) : t("kind.item"), by: r.byName, on: day(r.deletedAt, locale), until: day(new Date(r.deletedAt.getTime() + BIN_DAYS * 86_400_000), locale) })}</p>
            </div>
            <BinActions id={r.id} label={r.label} />
          </li>
        ))}
        {records.length === 0 && <li className="py-10 text-center text-sm text-charcoal/65">{t("empty")}</li>}
      </ul>
    </div>
  );
}
