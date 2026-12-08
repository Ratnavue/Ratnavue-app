"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createMineral } from "@/actions/master-data";
import { Input, Label, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { HueRangePicker } from "@/components/admin/HueRangePicker";
import { useBusyState } from "@/lib/hooks/useBusy";

export function CreateMineralForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useBusyState(false);

  async function handleSubmit(formData: FormData) {
    setError(null);
    setPending(true);
    const result = await createMineral(formData);
    setPending(false);
    if (result && !result.ok) {
      setError(result.error);
      return;
    }
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <Button type="button" variant="gold" onClick={() => setOpen(true)}>Add Mineral</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Add Mineral">
        <form action={handleSubmit} className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="new-name">Name</Label>
            <Input id="new-name" name="name" required placeholder="E.g. Iolite" />
          </div>
          <div className="sm:col-span-2">
            <Label>Stone colour</Label>
            <HueRangePicker idPrefix="new" />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="gold" disabled={pending}>
              {pending ? "Adding..." : "Add Mineral"}
            </Button>
          </div>
          <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
        </form>
      </Modal>
    </>
  );
}
