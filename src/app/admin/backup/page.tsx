import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { Panel } from "@/components/admin/ledger/Panel";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Field";
import { dateTag, periodPresets, todayInColombo } from "@/lib/trade-shared";

// Plain forms rather than links: Next would prefetch or intercept a link, and
// these answer with a file.
export default async function BackupPage() {
  const last = await prisma.activityLog.findFirst({ where: { summary: "Downloaded a backup" }, orderBy: { createdAt: "desc" }, select: { createdAt: true, byName: true } });
  const year = periodPresets(todayInColombo()).find((p) => p.key === "thisYear")!;
  const [t, tCommon, tc, locale] = await Promise.all([getTranslations("admin.ledger.backup"), getTranslations("admin.common"), getTranslations("admin.ledger.common"), getLocale()]);
  return (
    <div className="max-w-3xl">
      <BackLink href="/admin" label={tCommon("backToDashboard")} />
      <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>

      <Panel className="mt-6" title={t("excelTitle")} hint={t("excelHint")}>
        <form data-download action="/admin/backup/excel" className="flex flex-wrap items-end gap-3">
          <div>
            <Label htmlFor="from">{tc("from")}</Label>
            <Input id="from" name="from" type="date" required defaultValue={year.from} />
          </div>
          <div>
            <Label htmlFor="to">{tc("to")}</Label>
            <Input id="to" name="to" type="date" required defaultValue={year.to} />
          </div>
          <Button type="submit" variant="gold">{t("downloadExcel")}</Button>
        </form>
      </Panel>

      <Panel className="mt-6" title={t("fullTitle")} hint={t("fullHint")}>
        <form data-download action="/admin/backup/download"><Button type="submit" variant="gold">{t("downloadBackup")}</Button></form>
        <p className="mt-3 text-sm text-charcoal/75">{last ? t("lastDownloaded", { name: last.byName, date: last.createdAt.toLocaleDateString(dateTag(locale), { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Colombo" }) }) : t("never")} {t("habit")}</p>
        <p className="mt-2 text-sm text-charcoal/75">{t("private")}</p>
      </Panel>
    </div>
  );
}
