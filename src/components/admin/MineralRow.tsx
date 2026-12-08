"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateMineral, deleteMineral, toggleMineralActive } from "@/actions/master-data";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Input, Textarea } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { HueBand, HueRangePicker } from "@/components/admin/HueRangePicker";
import { CARD_TR, CARD_TD, CARD_FIRST, CARD_SECOND, CARD_TD_ACTIONS } from "@/components/admin/responsive-table";
import { useBusyTransition } from "@/lib/hooks/useBusy";

interface Mineral {
  id: string;
  name: string;
  description: string | null;
  hueMin: number;
  hueMax: number;
  active: boolean;
}

export function MineralRow({ mineral }: { mineral: Mineral }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useBusyTransition();
  const confirm = useConfirm();

  async function handleSave(formData: FormData) {
    await updateMineral(mineral.id, formData);
    setEditing(false);
    router.refresh();
  }

  if (!editing) {
    return (
      <tr className={CARD_TR}>
        <td className={`${CARD_FIRST} text-charcoal`}>{mineral.name}</td>
        <td data-label="Colour" className={`${CARD_TD} text-charcoal/70`}><HueBand min={mineral.hueMin} max={mineral.hueMax} className="mr-2" />{mineral.hueMin}° – {mineral.hueMax}°</td>
        <td data-label="Status" className={`${CARD_SECOND} text-charcoal/70`}>{mineral.active ? "Active" : "Inactive"}</td>
        <td className={`${CARD_TD_ACTIONS} space-x-3`}>
          <button className="text-xs text-gold underline" onClick={() => setEditing(true)}>Edit</button>
          <button
            className="text-xs text-charcoal/60 underline"
            disabled={pending}
            onClick={() => startTransition(async () => { await toggleMineralActive(mineral.id, !mineral.active); router.refresh(); })}
          >
            {mineral.active ? "Deactivate" : "Activate"}
          </button>
          <button
            className="text-xs text-red-700 underline"
            disabled={pending}
            onClick={async () => {
              if (await confirm(`Delete "${mineral.name}"?`, { confirmLabel: "Delete", danger: true })) startTransition(async () => { await deleteMineral(mineral.id); router.refresh(); });
            }}
          >
            Delete
          </button>
        </td>
      </tr>
    );
  }

  return (
    <tr className="border-b border-border-subtle bg-ivory-soft last:border-0 max-lg:block">
      <td colSpan={4} className="px-4 py-4 max-lg:block">
        <form action={handleSave} className="grid gap-3 sm:grid-cols-5 sm:items-end">
          <div className="sm:col-span-2">
            <Input name="name" defaultValue={mineral.name} required />
          </div>
          <div className="flex gap-2 sm:col-span-3 sm:justify-end">
            <Button type="submit" size="sm" variant="gold">Save</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
          </div>
          <div className="sm:col-span-5">
            <HueRangePicker idPrefix={`edit-${mineral.id}`} defaultMin={mineral.hueMin} defaultMax={mineral.hueMax} />
          </div>
          <div className="sm:col-span-5">
            <Textarea name="description" defaultValue={mineral.description ?? ""} placeholder="Description" />
          </div>
          <input type="hidden" name="active" value={mineral.active ? "true" : "false"} />
        </form>
      </td>
    </tr>
  );
}
