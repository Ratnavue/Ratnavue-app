"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { searchUsersForStaff, grantStaffAccess } from "@/actions/staff";
import { Input, Label, Select, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { STAFF_AREAS } from "@/lib/staff-permissions";
import { useBusyState } from "@/lib/hooks/useBusy";
import { useAdminMessage } from "@/lib/hooks/useAdminMessage";

type Candidate = { id: string; name: string | null; email: string };

/** Makes an EXISTING account staff: find them by email or name, pick the
 * areas and store(s), done — they keep their own password. (A brand-new
 * person is created with CreateStaffAccountForm instead.) Plain onClick
 * handlers, no <form action>, matching the rest of the staff screens. */
export function GrantStaffAccessForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Candidate[] | null>(null);
  const [selected, setSelected] = useState<Candidate | null>(null);
  const [scope, setScope] = useState("intl");
  const [areas, setAreas] = useState<string[]>(["orders"]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useBusyState(false);
  const t = useTranslations("admin.people.staff");
  const tAreas = useTranslations("admin.people.areas");
  const tCommon = useTranslations("admin.common");
  const message = useAdminMessage();

  function reset() {
    setQuery("");
    setResults(null);
    setSelected(null);
    setScope("intl");
    setAreas(["orders"]);
    setError(null);
  }

  function close() {
    setOpen(false);
    reset();
  }

  async function handleSearch() {
    setError(null);
    setPending(true);
    try {
      setResults(await searchUsersForStaff(query));
    } catch {
      setError(t("searchFailed"));
    } finally {
      setPending(false);
    }
  }

  async function handleGrant() {
    if (!selected) return;
    setError(null);
    setPending(true);
    try {
      const result = await grantStaffAccess(selected.id, scope, areas);
      if (!result.ok) {
        setError(message(result.error));
        return;
      }
      close();
      router.refresh();
    } catch {
      setError(tCommon("failed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>{t("addExisting")}</Button>
      <Modal open={open} onClose={close} title={t("grantTitle")}>
        <div className="space-y-4">
          {!selected ? (
            <>
              <div>
                <Label htmlFor="gs-query">{t("find")}</Label>
                <div className="flex gap-2">
                  <Input
                    id="gs-query"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleSearch();
                      }
                    }}
                    placeholder={t("findPlaceholder")}
                  />
                  <Button type="button" variant="gold" disabled={pending || query.trim().length < 2} onClick={handleSearch}>{t("search")}</Button>
                </div>
              </div>
              {results && results.length === 0 && <p className="text-sm text-charcoal/60">{t("noneFound")}</p>}
              {results && results.length > 0 && (
                <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
                  {results.map((u) => (
                    <li key={u.id}>
                      <button type="button" onClick={() => setSelected(u)} className="flex w-full flex-col px-3 py-2 text-left hover:bg-ivory-soft">
                        <span className="text-sm text-charcoal">{u.name ?? u.email}</span>
                        {u.name && <span className="text-xs text-charcoal/60">{u.email}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <>
              <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-ivory-soft px-3 py-2">
                <span className="text-sm text-charcoal">
                  {selected.name ?? selected.email}
                  <span className="block text-xs text-charcoal/60">{selected.email}</span>
                </span>
                <button type="button" className="text-xs text-gold underline" onClick={() => setSelected(null)}>{t("change")}</button>
              </div>
              <div>
                <Label htmlFor="gs-scope">{t("storeAccess")}</Label>
                <Select id="gs-scope" value={scope} onChange={(e) => setScope(e.target.value)}>
                  <option value="intl">{t("intlOnly")}</option>
                  <option value="lk">{t("lkOnly")}</option>
                  <option value="both">{t("bothStores")}</option>
                </Select>
              </div>
              <fieldset>
                <legend className="mb-1 text-sm font-medium text-charcoal">{t("canManage")}</legend>
                <div className="space-y-2">
                  {STAFF_AREAS.map((area) => (
                    <label key={area} className="flex items-start gap-2 text-sm text-charcoal/80">
                      <input
                        type="checkbox"
                        checked={areas.includes(area)}
                        onChange={(e) => setAreas(e.target.checked ? [...areas, area] : areas.filter((a) => a !== area))}
                        className="mt-1 accent-gold"
                      />
                      <span>
                        <span className="font-medium text-charcoal">{tAreas(`${area}.label`)}</span>
                        <span className="block text-xs text-charcoal/55">{tAreas(`${area}.description`)}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </>
          )}
          <FieldError>{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={close}>{tCommon("cancel")}</Button>
            {selected && (
              <Button type="button" variant="gold" disabled={pending || areas.length === 0} onClick={handleGrant}>
                {pending ? tCommon("saving") : t("grant")}
              </Button>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}
