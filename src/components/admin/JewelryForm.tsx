"use client";

import { useRef, useState } from "react";
import { CollectionPicker, type CollectionPickerData } from "@/components/admin/CollectionPicker";
import { useRouter } from "next/navigation";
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
import { JEWELRY_AUDIENCES, AUDIENCE_LABELS, pieceTypeLabel } from "@/lib/jewelry-categories";
import { useBusyState } from "@/lib/hooks/useBusy";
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
  /** The collections it can be put in. ADMIN only: never passed for STAFF. */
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
        setError(result.error);
      } else if (result.redirectTo) {
        // A new piece: go to its edit page (createJewelry returns where,
        // rather than redirecting — see ActionResult). No toast — it would
        // fire right as the page navigates away.
        router.push(result.redirectTo);
      } else {
        // An update stays on the same page, where the confirmation is visible.
        toast("Saved");
        router.refresh();
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function handleDelete() {
    if (!initial) return;
    if (!(await confirm(`Delete "${initial.name}"? This cannot be undone.`, { confirmLabel: "Delete", danger: true }))) return;
    setError(null);
    setPending(true);
    try {
      const result = await deleteJewelry(initial.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push("/admin/jewelry");
    } catch {
      setError("Something went wrong. Please try again.");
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
      <PreviewHeader eyebrow={pieceTypeLabel(values.get("pieceType") || "RING")} name={values.get("name")} stock={values.get("stockStatus") || "AVAILABLE"} />
      <PreviewPrice price={price} before={null} currency={lk ? "LKR" : "USD"} />
      <PreviewBody
        description={values.get("description")}
        stock={values.get("stockStatus") || "AVAILABLE"}
        onlyOne="This is the only one: once it sells, it's gone."
        status={values.get("listingStatus")}
        specs={[
          ["Metal", METAL_TYPES.find((m) => m.value === values.get("metalType"))?.label],
          ["Purity", values.get("metalPurity").trim()],
          ["Plating", PLATING_TYPES.find((p) => p.value === values.get("plating"))?.label],
          ["Metal weight", weight > 0 ? `${weight} g` : null],
          ["Ring size", previewRingSize(values.get("ringSize"))],
          ["Style", tags.join(", ")],
        ]}
      />
    </PreviewPanel>
    <form ref={formRef} action={handleSubmit} className="min-w-0 space-y-8">
      <StoreField market={market} onChange={setMarket} locked={!!initial || lockMarket} noun="piece" />

      <section className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="name">Name</Label>
          <Input id="name" name="name" required defaultValue={initial?.name} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="description">Description</Label>
          <RichTextarea id="description" name="description" defaultValue={initial?.description ?? ""} />
        </div>
      </section>

      <section className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="pieceType">Piece Type</Label>
          <Select id="pieceType" name="pieceType" defaultValue={initial?.pieceType ?? "RING"}>
            {PIECE_TYPES.map((p) => <option key={p} value={p}>{pieceTypeLabel(p)}</option>)}
          </Select>
        </div>
        <div>
          <Label htmlFor="audience">Designed for</Label>
          <Select id="audience" name="audience" defaultValue={initial?.audience ?? "UNISEX"}>
            {JEWELRY_AUDIENCES.map((a) => <option key={a} value={a.toUpperCase()}>{AUDIENCE_LABELS[a]}</option>)}
          </Select>
          <p className="mt-1 text-xs text-charcoal/45">
            The top level of the jewelry catalog. Men and Women also show Unisex pieces; Couple is for matching pairs.
          </p>
        </div>
        <div>
          <Label htmlFor="metalType">Metal Type</Label>
          <Select id="metalType" name="metalType" defaultValue={initial?.metalType ?? "GOLD"}>
            {METAL_TYPES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </Select>
        </div>
        <div>
          <Label htmlFor="metalPurity">Metal Purity</Label>
          <Input id="metalPurity" name="metalPurity" defaultValue={initial?.metalPurity ?? ""} placeholder="E.g. 18K, 950" />
        </div>
        <div>
          <Label htmlFor="plating">Plating</Label>
          <Select id="plating" name="plating" defaultValue={initial?.plating ?? ""}>
            <option value="">Not plated</option>
            {PLATING_TYPES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </Select>
        </div>
        <div>
          <Label htmlFor="metalWeightG">Metal Weight (g)</Label>
          <Input id="metalWeightG" name="metalWeightG" type="number" step="0.01" defaultValue={initial?.metalWeightG ?? ""} />
        </div>
        <div>
          <Label htmlFor="ringSize">Ring Size / Adjustability</Label>
          <Input id="ringSize" name="ringSize" defaultValue={initial?.ringSize ?? ""} placeholder="E.g. 7, or Adjustable" />
          <p className="mt-1 text-xs text-charcoal/45">A US size, such as 7 or 7.5, also shows its inside diameter in mm on the page.</p>
        </div>
        <div>
          <Label htmlFor="styleTags">Style Tags (comma-separated)</Label>
          <Input id="styleTags" name="styleTags" defaultValue={initial?.styleTags?.join(", ") ?? ""} placeholder="Bridal, Everyday, Statement" />
        </div>
        <div>
          <Label htmlFor="stockStatus">Stock Status</Label>
          <Select id="stockStatus" name="stockStatus" defaultValue={initial?.stockStatus ?? "AVAILABLE"}>
            <option value="AVAILABLE">Available</option>
            <option value="RESERVED">Reserved</option>
            <option value="SOLD">Sold</option>
          </Select>
        </div>
        {!lk && !lockPricing && (
        <>
        <div>
          <Label htmlFor="price">Price (USD)</Label>
          <Input id="price" name="price" type="number" step="0.01" min="0" defaultValue={initial?.price ?? ""} placeholder="E.g. 6800" />
          <p className="mt-1 text-xs text-charcoal/45">
            Used as the quoting reference either way. Only shown to customers if &ldquo;Show price publicly&rdquo; is
            checked.
          </p>
        </div>
        <label className="flex items-center gap-2 self-end pb-2.5 text-sm text-charcoal/75">
          <input type="hidden" name="showPrice" value="false" />
          <input type="checkbox" name="showPrice" value="true" defaultChecked={initial?.showPrice ?? false} className="accent-gold" />
          Show price publicly (otherwise this piece stays quote-only)
        </label>
        </>
        )}
      </section>

      {ledger && !staff && <StonesField ledger={ledger} sources={sources} onChange={setSources} currency={lk ? "LKR" : "USD"} />}

      {!lk && !lockPricing && (
      <section className="grid gap-5 sm:grid-cols-2 border-t border-border-subtle pt-5">
        <div>
          <Label htmlFor="retailPrice">Retail Price (USD)</Label>
          <Input id="retailPrice" name="retailPrice" type="number" step="0.01" min="0" defaultValue={initial?.retailPrice ?? ""} placeholder="E.g. 7400" />
          <p className="mt-1 text-xs text-charcoal/45">
            Once set, retail customers see this price directly and can buy the piece outright — always shown,
            independent of &ldquo;Show price publicly&rdquo; above.
          </p>
        </div>
        {!staff && (
        <CostPriceField currency="USD" initialTotal={initial?.costPrice ?? null} ledger={ledger} stones={stones}>
          Internal only, never shown to customers. Used to compute the birthday promotion&apos;s 10%-off-profit
          discount (Retail Price − Cost Price) — left blank, this piece simply never gets that discount.
        </CostPriceField>
        )}
      </section>
      )}

      {lk && !lockPricing && <LkPricingFields initial={initial} noun="piece" hideCost={staff} ledger={ledger} stones={stones} />}
      {lockPricing && (
        <p className="rounded-lg border border-border-subtle bg-ivory-soft p-3 text-xs text-charcoal/60">
          Prices can only be changed by an admin.
        </p>
      )}

      <ListingStatusField defaultValue={initial?.listingStatus} />

      {!staff && (
      <label className="flex items-center gap-2 text-sm text-charcoal/75">
        <input type="hidden" name="isFeatured" value="false" />
        <input type="checkbox" name="isFeatured" value="true" defaultChecked={initial?.isFeatured ?? false} className="accent-gold" />
        Featured (shown in the {lk ? "Sri Lanka" : "international"} home page&apos;s Featured Jewelry section)
      </label>
      )}

      {!staff && collections && <CollectionPicker {...collections} />}

      <section className="rounded-xl border border-border-subtle bg-ivory-soft/50 p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">Shipping (optional)</p>
        <p className="mt-1 text-xs text-charcoal/50">
          Leave both blank to charge the normal destination-based rate. A weight tier gives this item its own flat
          rate instead; Quote Shipping charges nothing at checkout and flags the order for you to follow up on.
        </p>
        <div className="mt-3">
          <Label htmlFor="shippingWeightTierId">Weight tier</Label>
          <Select
            id="shippingWeightTierId"
            name="shippingWeightTierId"
            value={shippingWeightTierId}
            onChange={(e) => {
              setShippingWeightTierId(e.target.value);
              if (e.target.value) setQuoteShipping(false);
            }}
          >
            <option value="">None — use the destination-based rate</option>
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
          Quote Shipping (no fixed shipping cost — arranged with the customer after purchase)
        </label>
      </section>

      {!initial && (
        <section className="rounded-xl border border-border-subtle bg-ivory-soft/50 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">Photos &amp; videos</p>
          <div className="mt-3">
            <DraftMediaPicker />
          </div>
        </section>
      )}

      <FieldError>{error ?? undefined}</FieldError>

      <div className="flex items-center gap-3">
        <Button type="submit" variant="gold" disabled={pending}>
          {pending ? "Saving..." : initial ? "Save Changes" : "Create Jewelry Piece"}
        </Button>
        {initial && !staff && (
          <Button type="button" variant="outline" disabled={pending} onClick={handleDelete}>
            Delete
          </Button>
        )}
      </div>
    </form>
    </div>
  );
}
