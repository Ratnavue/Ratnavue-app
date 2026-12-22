"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowDown, ArrowUp, ExternalLink, Globe, Trash2 } from "lucide-react";
import {
  createSocialProfile,
  updateSocialProfile,
  setSocialProfileActive,
  moveSocialProfile,
  uploadSocialProfileLogo,
  removeSocialProfileLogo,
  deleteSocialProfile,
} from "@/actions/social";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Input, Label, FieldError, FieldHint } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { socialHostname, socialProfileLabel } from "@/lib/social-shared";
import type { Market } from "@/lib/market-shared";
import type { ActionResult } from "@/actions/auth";
import { useBusyTransition } from "@/lib/hooks/useBusy";
import { safeHref } from "@/lib/safe-url";

export interface AdminSocialProfile {
  id: string;
  name: string | null;
  url: string;
  logoUrl: string | null;
  active: boolean;
  linkCount: number;
}

const FILE_INPUT =
  "block w-full text-sm text-charcoal/70 file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-gold file:px-4 file:py-2 file:text-xs file:font-medium file:tracking-wide file:text-night file:transition-colors hover:file:bg-gold-soft";

export function SocialProfilesManager({ market, profiles, canDelete }: { market: Market; profiles: AdminSocialProfile[]; canDelete: boolean }) {
  return (
    <div>
      <AddProfileButton market={market} />
      <div className="mt-6 space-y-3">
        {profiles.map((profile, i) => (
          <ProfileRow key={profile.id} profile={profile} isFirst={i === 0} isLast={i === profiles.length - 1} canDelete={canDelete} />
        ))}
        {profiles.length === 0 && (
          <p className="rounded-xl border border-dashed border-border-subtle bg-surface px-4 py-10 text-center text-sm text-charcoal/50">
            No profiles yet for this store. Add your first one above.
          </p>
        )}
      </div>
    </div>
  );
}

function AddProfileButton({ market }: { market: Market }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    formData.set("market", market);
    setError(null);
    startTransition(async () => {
      const result = await createSocialProfile(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button type="button" variant="gold" onClick={() => setOpen(true)}>Add Profile</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Add a ${market === "lk" ? "Sri Lanka" : "International"} store profile`}>
        <form onSubmit={handleSubmit} className="grid gap-4">
          <div>
            <Label htmlFor="new-social-url">Link</Label>
            <Input id="new-social-url" name="url" required placeholder="https://instagram.com/yourpage" />
          </div>
          <div>
            <Label htmlFor="new-social-name">Name (optional)</Label>
            <Input id="new-social-name" name="name" maxLength={80} placeholder="E.g. Instagram, or @ratnavue" />
            <FieldHint>Shown next to the logo. Leave blank to show only the logo, or the site&apos;s address if there&apos;s no logo either.</FieldHint>
          </div>
          <div>
            <Label htmlFor="new-social-logo">Logo (optional)</Label>
            <input id="new-social-logo" name="logo" type="file" accept="image/jpeg,image/png,image/webp" className={FILE_INPUT} />
            <FieldHint>A square PNG with a transparent background looks best.</FieldHint>
          </div>
          <FieldError>{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="gold" disabled={pending}>{pending ? "Adding..." : "Add Profile"}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

function ProfileRow({ profile, isFirst, isLast, canDelete }: { profile: AdminSocialProfile; isFirst: boolean; isLast: boolean; canDelete: boolean }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();

  function run(action: () => Promise<ActionResult>, after?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      after?.();
      router.refresh();
    });
  }

  function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    run(() => updateSocialProfile(profile.id, formData), () => setEditing(false));
  }

  async function handleDelete() {
    const linked = profile.linkCount > 0 ? ` ${profile.linkCount} product link${profile.linkCount === 1 ? "" : "s"} to it will stay, shown with the site's address instead of this logo and name.` : "";
    if (await confirm(`Delete "${socialProfileLabel(profile)}"?${linked}`, { confirmLabel: "Delete", danger: true })) {
      run(() => deleteSocialProfile(profile.id));
    }
  }

  return (
    <div className={`rounded-xl border border-border-subtle bg-surface p-4 ${profile.active ? "" : "opacity-70"}`}>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex flex-col gap-1">
          <button type="button" aria-label="Move up" disabled={isFirst || pending} onClick={() => run(() => moveSocialProfile(profile.id, -1))} className="rounded p-0.5 text-charcoal/50 hover:bg-charcoal/10 disabled:opacity-25">
            <ArrowUp size={14} />
          </button>
          <button type="button" aria-label="Move down" disabled={isLast || pending} onClick={() => run(() => moveSocialProfile(profile.id, 1))} className="rounded p-0.5 text-charcoal/50 hover:bg-charcoal/10 disabled:opacity-25">
            <ArrowDown size={14} />
          </button>
        </div>
        <LogoBox src={profile.logoUrl} size={48} />
        <div className="min-w-0 flex-1">
          <p className="font-medium text-charcoal">
            {profile.name?.trim() || <span className="text-charcoal/50">{profile.logoUrl ? "Logo only" : socialHostname(profile.url)}</span>}
            {!profile.active && <span className="ml-2 rounded-full bg-charcoal/10 px-2 py-0.5 text-[10px] uppercase tracking-wide text-charcoal/60">Hidden</span>}
          </p>
          <a href={safeHref(profile.url)} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate text-xs text-charcoal/60 hover:text-gold">
            <span className="truncate">{profile.url}</span> <ExternalLink size={11} className="shrink-0" />
          </a>
          {profile.linkCount > 0 && <p className="mt-0.5 text-xs text-charcoal/50">Used by {profile.linkCount} product link{profile.linkCount === 1 ? "" : "s"}</p>}
        </div>
        <div className="flex flex-wrap gap-3 text-xs">
          <button type="button" className="text-gold underline" onClick={() => setEditing((v) => !v)}>{editing ? "Close" : "Edit"}</button>
          <button type="button" className="text-charcoal/60 underline" disabled={pending} onClick={() => run(() => setSocialProfileActive(profile.id, !profile.active))}>
            {profile.active ? "Hide" : "Show"}
          </button>
          {canDelete && (
            <button type="button" className="text-red-700 underline" disabled={pending} onClick={handleDelete}>Delete</button>
          )}
        </div>
      </div>

      {editing && (
        <div className="mt-4 grid gap-5 border-t border-border-subtle pt-4 sm:grid-cols-[auto_1fr]">
          <LogoUploader profile={profile} />
          <form onSubmit={handleSave} className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor={`social-url-${profile.id}`}>Link</Label>
              <Input id={`social-url-${profile.id}`} name="url" defaultValue={profile.url} required />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor={`social-name-${profile.id}`}>Name (optional)</Label>
              <Input id={`social-name-${profile.id}`} name="name" defaultValue={profile.name ?? ""} maxLength={80} />
            </div>
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit" size="sm" variant="gold" disabled={pending}>Save</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
            </div>
          </form>
        </div>
      )}
      <FieldError>{error ?? undefined}</FieldError>
    </div>
  );
}

function LogoBox({ src, size }: { src: string | null; size: number }) {
  return (
    <div className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-border-subtle bg-white" style={{ width: size, height: size }}>
      {src ? <Image src={src} alt="" fill className="object-contain p-1.5" sizes={`${size}px`} /> : <Globe size={size / 2.4} className="text-charcoal/30" />}
    </div>
  );
}

// Uploads as soon as a file is picked, separately from the Link/Name Save
// button — same pattern as the Certification Labs logo.
function LogoUploader({ profile }: { profile: AdminSocialProfile }) {
  const router = useRouter();
  const confirm = useConfirm();
  const fileInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();

  function handleFile() {
    const file = fileInput.current?.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.set("file", file);
    setError(null);
    startTransition(async () => {
      const result = await uploadSocialProfileLogo(profile.id, formData);
      if (!result.ok) setError(result.error);
      if (fileInput.current) fileInput.current.value = "";
      router.refresh();
    });
  }

  async function handleRemove() {
    if (!(await confirm("Remove this profile's logo?"))) return;
    startTransition(async () => {
      await removeSocialProfileLogo(profile.id);
      router.refresh();
    });
  }

  return (
    <div className="w-36">
      <Label>Logo</Label>
      <LogoBox src={profile.logoUrl} size={80} />
      <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFile} disabled={pending} className="mt-2 w-36 text-[11px] text-charcoal/70 file:mr-2 file:cursor-pointer file:rounded-full file:border-0 file:bg-gold file:px-2.5 file:py-1 file:text-[10px] file:font-medium file:text-night hover:file:bg-gold-soft" />
      <div className="mt-1.5 flex items-center gap-2 text-[11px] text-charcoal/50">
        {pending ? "Uploading..." : "JPEG, PNG or WEBP"}
        {profile.logoUrl && !pending && (
          <button type="button" onClick={handleRemove} title="Remove logo" className="rounded p-1 text-charcoal/50 hover:bg-charcoal/10 hover:text-red-700">
            <Trash2 size={13} />
          </button>
        )}
      </div>
      <FieldError>{error ?? undefined}</FieldError>
    </div>
  );
}
