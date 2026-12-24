"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { enterShareCodeAction } from "@/actions/external-share";
import { Button } from "@/components/ui/Button";
import { FieldError, Input, Label } from "@/components/ui/Field";
import { useBusyTransition } from "@/lib/hooks/useBusy";

/** Asks for the code that opens a shared request. */
export function ShareCodeForm({ token }: { token: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();
  return (
    <form
      className="mt-6 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const code = String(new FormData(e.currentTarget).get("code") ?? "");
        setError(null);
        startTransition(async () => {
          try {
            const result = await enterShareCodeAction(token, code);
            if (result.ok) router.refresh();
            else setError(result.error);
          } catch {
            setError("Something went wrong. Please try again.");
          }
        });
      }}
    >
      <div>
        <Label htmlFor="share-code">Code</Label>
        <Input id="share-code" name="code" required maxLength={32} autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} className="font-mono uppercase tracking-widest" />
      </div>
      <FieldError>{error ?? undefined}</FieldError>
      <Button type="submit" variant="gold" disabled={pending} className="w-full">{pending ? "Checking..." : "Open"}</Button>
    </form>
  );
}
