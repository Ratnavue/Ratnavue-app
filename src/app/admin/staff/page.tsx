import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { CreateStaffAccountForm } from "@/components/admin/CreateStaffAccountForm";
import { GrantStaffAccessForm } from "@/components/admin/GrantStaffAccessForm";
import { describeDisabledWith } from "@/lib/user-status";
import { STAFF_AREAS } from "@/lib/staff-permissions";
import { CARD_TABLE, CARD_THEAD, CARD_TBODY } from "@/components/admin/responsive-table";
import { StaffAccountRow } from "@/components/admin/StaffAccountRow";
import { BackLink } from "@/components/admin/BackLink";

export default async function AdminStaffPage() {
  const staff = await prisma.user.findMany({
    where: { role: "STAFF" },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, email: true, staffMarketScope: true, staffPermissions: true, disabledAt: true, disabledUntil: true, disabledReason: true, createdAt: true },
  });
  const [t, tPeople, tCommon, locale] = await Promise.all([getTranslations("admin.people.staff"), getTranslations("admin.people"), getTranslations("admin.common"), getLocale()]);

  return (
    <div>
      <BackLink href="/admin" label={tCommon("backToDashboard")} />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
          <p className="mt-1 text-sm text-charcoal/60">{t("intro")}</p>
        </div>
        <div className="flex flex-wrap gap-2 sm:shrink-0 sm:justify-end">
          <GrantStaffAccessForm />
          <CreateStaffAccountForm />
        </div>
      </div>

      <div className="mt-6 overflow-x-auto rounded-xl border border-border-subtle bg-surface">
        <table className={`${CARD_TABLE} lg:min-w-[72rem]`}>
          <thead className={CARD_THEAD}>
            <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
              <th className="px-4 py-3 font-medium">{t("member")}</th>
              <th className="px-3 py-3 font-medium">{t("store")}</th>
              {STAFF_AREAS.map((area) => (
                <th key={area} className="w-24 px-2 py-3 text-center font-medium leading-tight" title={tPeople(`areas.${area}.description`)}>
                  {tPeople(`areas.${area}.short`)}
                </th>
              ))}
              <th className="px-3 py-3 font-medium">{t("status")}</th>
              <th className="px-4 py-3 font-medium">{t("actions")}</th>
            </tr>
          </thead>
          <tbody className={CARD_TBODY}>
            {staff.map((s) => {
              const disabled = describeDisabledWith(s, { until: (date) => tPeople("disabled.until", { date: date.toLocaleDateString(locale) }), permanent: tPeople("disabled.permanent") });
              return (
                <StaffAccountRow
                  key={s.id}
                  userId={s.id}
                  name={s.name ?? s.email}
                  email={s.email}
                  added={s.createdAt.toLocaleDateString(locale)}
                  marketScope={s.staffMarketScope ?? "intl"}
                  permissions={s.staffPermissions}
                  disabled={disabled ? { label: disabled, reason: s.disabledReason } : null}
                />
              );
            })}
            {staff.length === 0 && (
              <tr><td colSpan={4 + STAFF_AREAS.length} className="px-4 py-8 text-center text-charcoal/65">{t("empty")}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
