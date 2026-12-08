import { signOutAction } from "@/actions/auth";
import { Button } from "@/components/ui/Button";
import Link from "@/components/ui/MarketLink";
import { FormBusy } from "@/components/layout/BusyOverlay";

export const metadata = { title: "Account disabled", robots: { index: false } };

export default function AccountDisabledPage() {
  return (
    <div className="mx-auto max-w-md px-4 pb-24 pt-10 text-center">
      <h1 className="font-serif text-3xl text-charcoal">This account is disabled</h1>
      <p className="mt-3 text-sm text-charcoal/70">
        Your account has been switched off, so you can&apos;t use it right now. If you think this is a mistake, or you&apos;d
        like it reviewed, please{" "}
        <Link href="/contact" className="text-gold-deep underline hover:text-charcoal">contact us</Link>.
      </p>
      <form action={signOutAction} className="mt-6">
        <FormBusy />
        <Button type="submit" variant="outline">Sign out</Button>
      </form>
    </div>
  );
}
