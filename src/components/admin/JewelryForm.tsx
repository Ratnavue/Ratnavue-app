"use client";

import { useRef, useState } from "react";
import { CollectionPicker, type CollectionPickerData } from "@/components/admin/CollectionPicker";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { createJewelry, updateJewelry, deleteJewelry } from "@/actions/catalog-admin";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Input, Select, Label, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { StoreField, type ListingMarket } from "@/components/admin/StoreField";
import { ListingStatusField } from "@/components/admin/ListingStatusField";
import { LkPricingFields } from "@/components/admin/LkPricingFields";
import { CostPriceField, StonesField, stoneCosts, type ListingLedger } from "@/components/admin/ledger/ListingLedgerFields";
import { DraftMediaPicker } from "@/components/admin/DraftMediaPicker";
import { PIECE_TYPES, METAL_TYPES, PLATING_TYPES } from "@/lib/gem-constants";
import { JEWELRY_AUDIENCES } from "@/lib/jewelry-categories";
import { useBusyState } from "@/lib/hooks/useBusy";
import { useAdminMessage } from "@/lib/hooks/useAdminMessage";
import { useFormValues } from "@/components/admin/preview/useFormValues";
import { PreviewBody, PreviewHeader, PreviewPanel, PreviewPhoto, PreviewPrice, previewMedia, previewPrice, previewRingSize, type PreviewMedia } from "@/components/admin/preview/ListingPagePreview";
import { RichTextarea } from "@/components/ui/RichTextarea";

interface JewelryFormProps {
  shippingWeightTiers: { id: string; label: string }[];
  initial?: {
    id: string;
    name: string;
    description: string | null;
    pieceType: string;
    audience?: string;
    metalType: string;
    metalPurity: string | null;
    plating?: string | null;
    metalWeightG: number | null;
    ringSize: string | null;
    styleTags: string[];
    price: number | null;
    showPrice: boolean;
    retailPrice: number | null;
    costPrice: number | null;
    stockStatus: string;
    listingStatus: string;
    isFeatured: boolean;
    market: string;
    lkrRetailPrice: number | null;
    lkrPrice: number | null;
    shippingWeightTierId: string | null;
    quoteShipping: boolean;
  };
  /** Which store a NEW piece starts on (from the list page's "Add Sri Lanka" button). */
  defaultMarket?: ListingMarket;
  /** A STAFF member: no cost price, no featuring, no deleting, and an existing
   * item's prices are read-only (the server enforces all of this too). */
  staff?: boolean;
  /** Lots and cost breakdown. ADMIN only: never passed for STAFF. */
  ledger?: ListingLedger;
  /** Fixes the store picker (a STAFF member scoped to one store). */
  lockMarket?: boolean;
  /** Its saved photos and videos, in order, for the page preview. */
  media?: PreviewMedia[];
  /** The collections it can be put in (ADMIN and STAFF alike). */
  collections?: CollectionPickerData;
}

export function JewelryForm({ shippingWeightTiers, initial, defaultMarket, staff = false, lockMarket = false, ledger, media, collections }: JewelryFormProps) {
  const lockPricing = staff && !!initial;
  const router = useRouter();
  const [market, setMarket] = useState<ListingMarket>((initial?.market as ListingMarket | undefined) ?? defaultMarket ?? "intl");
  const lk = market === "lk";
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useBusyState(false);
  const confirm = useConfirm();
  const toast = useToast();
  const t = useTranslations("admin.catalog.form");
  const tc = useTranslations("admin.catalog");
  const common = useTranslations("admin.common");
  const message = useAdminMessage();
  const tStock = useTranslations("catalog.stock");
  const tj = useTranslations("admin.catalog.jewelryForm");
  const pieceLabel = (p: string) => (tc.has(`piece.${p}`) ? tc(`piece.${p}` as "piece.RING") : p);
  const [shippingWeightTierId, setShippingWeightTierId] = useState(initial?.shippingWeightTierId ?? "");
  const [quoteShipping, setQuoteShipping] = useState(initial?.quoteShipping ?? false);
  const [sources, setSources] = useState(ledger?.sources ?? []);
  const stones = stoneCosts(ledger, sources, market === "lk" ? "LKR" : "USD");
  const formRef = useRef<HTMLFormElement>(null);
  const values = useFormValues(formRef);

  async function handleSubmit(formData: FormData) {
    setError(null);
    setPending(true);
    try {
      const result = initial ? await updateJewelry(initial.id, formData) : await createJewelry(formData);
      if (!result.ok) {
        setError(message(result.error));
      } else if (result.redirectTo) {
        // A new piece: go to its edit page (createJewelry returns where,
        // rather than redirecting — see ActionResult). No toast — it would
        // fire right as the page navigates away.
        router.push(result.redirectTo);
      } else {
        // An update stays on the same page, where the confirmation is visible.
        toast(common("saved"));
        router.refresh();
      }
    } catch {
      setError(common("failed"));
    } finally {
      setPending(false);
    }
  }

  async function handleDelete() {
    if (!initial) return;
    if (!(await confirm(t("deleteConfirm", { name: initial.name }), { confirmLabel: t("delete"), danger: true }))) return;
    setError(null);
    setPending(true);
    try {
      const result = await deleteJewelry(initial.id);
      if (!result.ok) {
        setError(message(result.error));
        return;
      }
      router.push("/admin/jewelry");
    } catch {
      setError(common("failed"));
    } finally {
      setPending(false);
    }
  }

  const { price } = previewPrice(values, market);
  const weight = Number(values.get("metalWeightG"));
  const tags = values.get("styleTags").split(",").map((t) => t.trim()).filter(Boolean);

  return (
    <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,42rem)_380px]">
    <PreviewPanel>
      <PreviewPhoto media={previewMedia(values, media)} name={values.get("name")} />
      <PreviewHeader eyebrow={pieceLabel(values.get("pieceType") || "RING")} name={values.get("name")} stock={values.get("stockStatus") || "AVAILABLE"} />
      <PreviewPrice price={price} before={null} currency={lk ? "LKR" : "USD"} />
      <PreviewBody
        description={values.get("description")}
        stock={values.get("stockStatus") || "AVAILABLE"}
        onlyOne={t("onlyOne")}
        status={values.get("listingStatus")}
        specs={[
          [tj("spec.metal"), METAL_TYPES.some((m) => m.value === values.get("metalType")) ? tc(`metal.${values.get("metalType")}` as "metal.GOLD") : null],
          [tj("spec.purity"), values.get("metalPurity").trim()],
          [tj("spec.plating"), PLATING_TYPES.some((p) => p.value === values.get("plating")) ? tc(`plating.${values.get("plating")}` as "plating.RHODIUM") : null],
          [tj("spec.weight"), weight > 0 ? tj("grams", { weight }) : null],
          [tj("spec.ringSize"), previewRingSize(values.get("ringSize"))],
          [tj("spec.style"), tags.join(", ")],
        ]}
      />
    </PreviewPanel>
    <form ref={formRef} action={handleSubmit} className="min-w-0 space-y-8">
      <StoreField market={market} onChange={setMarket} locked={!!initial || lockMarket} noun="piece" />

      <section className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="name">{t("name")}</Label>
          <Input id="name" name="name" required defaultValue={initial?.name} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="description">{t("description")}</Label>
          <RichTextarea id="description" name="description" defaultValue={initial?.description ?? ""} />
        </div>
      </section>

      <section className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="pieceType">{tj("pieceType")}</Label>
          <Select id="pieceType" name="pieceType" defaultValue={initial?.pieceType ?? "RING"}>
            {PIECE_TYPES.map((p) => <option key={p} value={p}>{pieceLabel(p)}</option>)}
          </Select>
        </div>
        <div>
          <Label htmlFor="audience">{tj("audience")}</Label>
          <Select id="audience" name="audience" defaultValue={initial?.audience ?? "UNISEX"}>
            {JEWELRY_AUDIENCES.map((a) => <option key={a} value={a.toUpperCase()}>{tc(`audience.${a}`)}</option>)}
          </Select>
          <p className="mt-1 text-xs text-charcoal/45">{tj("audienceHint")}</p>
        </div>
        <div>
          <Label htmlFor="metalType">{tj("metalType")}</Label>
          <Select id="metalType" name="metalType" defaultValue={initial?.metalType ?? "GOLD"}>
            {METAL_TYPES.map((m) => <option key={m.value} value={m.value}>{tc(`metal.${m.value}`)}</option>)}
          </Select>
        </div>
        <div>
          <Label htmlFor="metalPurity">{tj("purity")}</Label>
          <Input id="metalPurity" name="metalPurity" defaultValue={initial?.metalPurity ?? ""} placeholder={tj("purityPlaceholder")} />
        </div>
        <div>
          <Label htmlFor="plating">{tj("plating")}</Label>
          <Select id="plating" name="plating" defaultValue={initial?.plating ?? ""}>
            <option value="">{tj("notPlated")}</option>
            {PLATING_TYPES.map((p) => <option key={p.value} value={p.value}>{tc(`plating.${p.value}`)}</option>)}
          </Select>
        </div>
        <div>
          <Label htmlFor="metalWeightG">{tj("weight")}</Label>
          <Input id="metalWeightG" name="metalWeightG" type="number" step="0.01" defaultValue={initial?.metalWeightG ?? ""} />
        </div>
        <div>
          <Label htmlFor="ringSize">{tj("ringSize")}</Label>
          <Input id="ringSize" name="ringSize" defaultValue={initial?.ringSize ?? ""} placeholder={tj("ringSizePlaceholder")} />
          <p className="mt-1 text-xs text-charcoal/45">{tj("ringSizeHint")}</p>
        </div>
        <div>
          <Label htmlFor="styleTags">{tj("styleTags")}</Label>
          <Input id="styleTags" name="styleTags" defaultValue={initial?.styleTags?.join(", ") ?? ""} placeholder={tj("styleTagsPlaceholder")} />
        </div>
        <div>
          <Label htmlFor="stockStatus">{t("stockStatus")}</Label>
          <Select id="stockStatus" name="stockStatus" defaultValue={initial?.stockStatus ?? "AVAILABLE"}>
            {(["AVAILABLE", "RESERVED", "SOLD"] as const).map((s) => <option key={s} value={s}>{tStock(s)}</option>)}
          </Select>
        </div>
        {!lk && !lockPricing && (
        <>
        <div>
          <Label htmlFor="price">{t("price")}</Label>
          <Input id="price" name="price" type="number" step="0.01" min="0" defaultValue={initial?.price ?? ""} placeholder={t("pricePlaceholder", { amount: 6800 })} />
          <p className="mt-1 text-xs text-charcoal/45">
            {t("priceHint")}
          </p>
        </div>
        <label className="flex items-center gap-2 self-end pb-2.5 text-sm text-charcoal/75">
          <input type="hidden" name="showPrice" value="false" />
          <input type="checkbox" name="showPrice" value="true" defaultChecked={initial?.showPrice ?? false} className="accent-gold" />
          {t("showPrice")}
        </label>
        </>
        )}
      </section>

      {ledger && !staff && <StonesField ledger={ledger} sources={sources} onChange={setSources} currency={lk ? "LKR" : "USD"} />}

      {!lk && !lockPricing && (
      <section className="grid gap-5 sm:grid-cols-2 border-t border-border-subtle pt-5">
        <div>
          <Label htmlFor="retailPrice">{t("retailPrice")}</Label>
          <Input id="retailPrice" name="retailPrice" type="number" step="0.01" min="0" defaultValue={initial?.retailPrice ?? ""} placeholder={t("pricePlaceholder", { amount: 7400 })} />
          <p className="mt-1 text-xs text-charcoal/45">
            {t("retailHint")}
          </p>
        </div>
        {!staff && (
        <CostPriceField currency="USD" initialTotal={initial?.costPrice ?? null} ledger={ledger} stones={stones}>
          {t("costHint.piece")}
        </CostPriceField>
        )}
      </section>
      )}

      {lk && !lockPricing && <LkPricingFields initial={initial} noun="piece" hideCost={staff} ledger={ledger} stones={stones} />}
      {lockPricing && (
        <p className="rounded-lg border border-border-subtle bg-ivory-soft p-3 text-xs text-charcoal/60">
          {t("pricesLocked")}
        </p>
      )}

      <ListingStatusField defaultValue={initial?.listingStatus} />

      {!staff && (
      <label className="flex items-center gap-2 text-sm text-charcoal/75">
        <input type="hidden" name="isFeatured" value="false" />
        <input type="checkbox" name="isFeatured" value="true" defaultChecked={initial?.isFeatured ?? false} className="accent-gold" />
        {t(lk ? "featured.lk" : "featured.intl")}
      </label>
      )}

      {collections && <CollectionPicker {...collections} canManage={!staff} />}

      <section className="rounded-xl border border-border-subtle bg-ivory-soft/50 p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("shipping.title")}</p>
        <p className="mt-1 text-xs text-charcoal/50">
          {t("shipping.intro")}
        </p>
        <div className="mt-3">
          <Label htmlFor="shippingWeightTierId">{t("shipping.tier")}</Label>
          <Select
            id="shippingWeightTierId"
            name="shippingWeightTierId"
            value={shippingWeightTierId}
            onChange={(e) => {
              setShippingWeightTierId(e.target.value);
              if (e.target.value) setQuoteShipping(false);
            }}
          >
            <option value="">{t("shipping.none")}</option>
            {shippingWeightTiers.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </Select>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm text-charcoal/75">
          <input type="hidden" name="quoteShipping" value="false" />
          <input
            type="checkbox"
            name="quoteShipping"
            value="true"
            checked={quoteShipping}
            onChange={(e) => {
              setQuoteShipping(e.target.checked);
              if (e.target.checked) setShippingWeightTierId("");
            }}
            className="accent-gold"
          />
          {t("shipping.quote")}
        </label>
      </section>

      {!initial && (
        <section className="rounded-xl border border-border-subtle bg-ivory-soft/50 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("photos")}</p>
          <div className="mt-3">
            <DraftMediaPicker />
          </div>
        </section>
      )}

      <FieldError>{error ?? undefined}</FieldError>

      <div className="flex items-center gap-3">
        <Button type="submit" variant="gold" disabled={pending}>
          {pending ? common("saving") : initial ? t("saveChanges") : t("createPiece")}
        </Button>
        {initial && !staff && (
          <Button type="button" variant="outline" disabled={pending} onClick={handleDelete}>
            {t("delete")}
          </Button>
        )}
      </div>
    </form>
    </div>
  );
}
