"use client";

import { useRouter } from "next/navigation";
import { approveWholesaleApplication, rejectWholesaleApplication } from "@/actions/wholesale";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Button } from "@/components/ui/Button";
import { useBusyTransition } from "@/lib/hooks/useBusy";

export function WholesaleApplicationActions({ userId }: { userId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useBusyTransition();
  const confirm = useConfirm();

  function approve() {
    startTransition(async () => {
      await approveWholesaleApplication(userId);
      router.refresh();
    });
  }

  async function reject() {
    if (!(await confirm("Reject this wholesale application?"))) return;
    startTransition(async () => {
      await rejectWholesaleApplication(userId);
      router.refresh();
    });
  }

  return (
    <div className="flex gap-2">
      <Button type="button" variant="gold" size="sm" disabled={pending} onClick={approve}>
        Approve
      </Button>
      <Button type="button" variant="outline" size="sm" disabled={pending} onClick={reject}>
        Reject
      </Button>
    </div>
  );
}
