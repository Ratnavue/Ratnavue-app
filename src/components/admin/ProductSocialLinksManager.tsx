"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { ExternalLink, Globe } from "lucide-react";
import { useTranslations } from "next-intl";
import { addProductSocialLink, updateProductSocialLink, deleteProductSocialLink, type ProductSocialLinkInput } from "@/actions/social";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Input, Label, Select, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { SOCIAL_LINK_KINDS, socialHostname, socialProfileLabel, type SocialLinkKind } from "@/lib/social-shared";
import type { ActionResult } from "@/actions/auth";
import { useBusyTransition } from "@/lib/hooks/useBusy";
import { safeHref } from "@/lib/safe-url";
import { useAdminMessage } from "@/lib/hooks/useAdminMessage";

export interface AdminProductSocialLink {
  id: string;
  profileId: string | null;
  kind: SocialLinkKind;
  label: string | null;
  url: string;
}

export interface AdminProfileOption {
  id: string;
  name: string | null;
  url: string;
  logoUrl: string | null;
  active: boolean;
}

type Owner = { gemstoneId: string } | { jewelryId: string };

function readForm(form: HTMLFormElement): ProductSocialLinkInput {
  const data = new FormData(form);
  const get = (key: string) => String(data.get(key) ?? "");
  return { profileId: get("profileId") || null, kind: get("kind"), label: get("label"), url: get("url") };
}

export function ProductSocialLinksManager({
  owner,
  market,
  links,
  profiles,
  canDelete,
}: {
  owner: Owner;
  market: string;
  links: AdminProductSocialLink[];
  profiles: AdminProfileOption[];
  canDelete: boolean;
}) {
  const router = useRouter();
  const t = useTranslations("admin.catalog.social");
  const message = useAdminMessage();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();
  // Bumped after a successful add, to remount (clear) the add form.
  const [formKey, setFormKey] = useState(0);

  function handleAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const input = readForm(e.currentTarget);
    setError(null);
    startTransition(async () => {
      const result = await addProductSocialLink(owner, input);
      if (!result.ok) {
        setError(message(result.error));
        return;
      }
      setFormKey((k) => k + 1);
      router.refresh();
    });
  }

  const profilesPath = `/admin/content/social${market === "lk" ? "?market=lk" : ""}`;

  return (
    <div className="max-w-3xl">
      {links.length > 0 && (
        <ul className="mb-5 space-y-2">
          {links.map((link) => (
            <LinkRow key={link.id} link={link} profiles={profiles} canDelete={canDelete} />
          ))}
        </ul>
      )}

      <form key={formKey} onSubmit={handleAdd} className="rounded-xl border border-border-subtle bg-surface p-4">
        <p className="text-sm font-medium text-charcoal">{t("addTitle")}</p>
        <LinkFields idPrefix="new-social-link" profiles={profiles} />
        <FieldError>{error ?? undefined}</FieldError>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-charcoal/50">
            {t.rich(profiles.length === 0 ? "noProfiles" : "managedOn", { link: (chunks) => <Link href={profilesPath} className="text-gold underline">{chunks}</Link> })}
          </p>
          <Button type="submit" size="sm" variant="gold" disabled={pending}>{pending ? t("adding") : t("add")}</Button>
        </div>
      </form>
    </div>
  );
}

function LinkFields({ idPrefix, profiles, initial }: { idPrefix: string; profiles: AdminProfileOption[]; initial?: AdminProductSocialLink }) {
  const t = useTranslations("admin.catalog.social");
  return (
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Label htmlFor={`${idPrefix}-url`}>{t("link")}</Label>
        <Input id={`${idPrefix}-url`} name="url" required defaultValue={initial?.url} placeholder="https://www.instagram.com/reel/…" />
      </div>
      <div>
        <Label htmlFor={`${idPrefix}-profile`}>{t("profile")}</Label>
        <Select id={`${idPrefix}-profile`} name="profileId" defaultValue={initial?.profileId ?? profiles.find((p) => p.active)?.id ?? ""}>
          <option value="">{t("noProfile")}</option>
          {profiles.map((p) => (
            // One string: Select reads an option's label with String(children).
            <option key={p.id} value={p.id}>{p.active ? socialProfileLabel(p) : t("hiddenProfile", { name: socialProfileLabel(p) })}</option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor={`${idPrefix}-kind`}>{t("type")}</Label>
        <Select id={`${idPrefix}-kind`} name="kind" defaultValue={initial?.kind ?? "POST"}>
          {SOCIAL_LINK_KINDS.map((kind) => (
            <option key={kind} value={kind}>{t(`kind.${kind}`)}</option>
          ))}
        </Select>
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor={`${idPrefix}-label`}>{t("customLabel")}</Label>
        <Input id={`${idPrefix}-label`} name="label" maxLength={80} defaultValue={initial?.label ?? ""} placeholder={t("customLabelPlaceholder")} />
      </div>
    </div>
  );
}

function LinkRow({ link, profiles, canDelete }: { link: AdminProductSocialLink; profiles: AdminProfileOption[]; canDelete: boolean }) {
  const router = useRouter();
  const t = useTranslations("admin.catalog.social");
  const common = useTranslations("admin.common");
  const message = useAdminMessage();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();
  const profile = profiles.find((p) => p.id === link.profileId) ?? null;

  function run(action: () => Promise<ActionResult>, after?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setError(message(result.error));
        return;
      }
      after?.();
      router.refresh();
    });
  }

  function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const input = readForm(e.currentTarget);
    run(() => updateProductSocialLink(link.id, input), () => setEditing(false));
  }

  async function handleDelete() {
    if (await confirm(t("removeConfirm"), { confirmLabel: t("remove"), danger: true })) {
      run(() => deleteProductSocialLink(link.id));
    }
  }

  return (
    <li className="rounded-xl border border-border-subtle bg-surface p-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border-subtle bg-white">
          {profile?.logoUrl ? <Image src={profile.logoUrl} alt="" fill className="object-contain p-1" sizes="32px" /> : <Globe size={14} className="text-charcoal/30" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-charcoal">
            {profile ? socialProfileLabel(profile) : socialHostname(link.url)}
            <span className="text-charcoal/55"> · {link.label?.trim() || t(`kind.${link.kind}`)}</span>
          </p>
          <a href={safeHref(link.url)} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 text-xs text-charcoal/55 hover:text-gold">
            <span className="truncate">{link.url}</span> <ExternalLink size={11} className="shrink-0" />
          </a>
        </div>
        <div className="flex gap-3 text-xs">
          <button type="button" className="text-gold underline" onClick={() => setEditing((v) => !v)}>{editing ? t("close") : t("edit")}</button>
          {canDelete && <button type="button" className="text-red-700 underline" disabled={pending} onClick={handleDelete}>{t("remove")}</button>}
        </div>
      </div>
      {editing && (
        <form onSubmit={handleSave} className="mt-3 border-t border-border-subtle pt-3">
          <LinkFields idPrefix={`social-link-${link.id}`} profiles={profiles} initial={link} />
          <div className="mt-3 flex gap-2">
            <Button type="submit" size="sm" variant="gold" disabled={pending}>{common("save")}</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>{common("cancel")}</Button>
          </div>
        </form>
      )}
      <FieldError>{error ?? undefined}</FieldError>
    </li>
  );
}
