import type { Metadata } from "next";
import { XCircle } from "lucide-react";
import { auth } from "@/lib/auth";
import { cancelOwnUnpaidCardOrder } from "@/lib/checkout-cancel";
import { LinkButton } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Payment Cancelled" };

// Where PayHere sends the customer when they back out of paying by card.
// The page itself is public (see the proxy comment), but the unpaid order
// is only cancelled for its own signed-in customer (lib/checkout-cancel.ts),
// so someone else opening this link changes nothing. The cart is untouched.
export default async function CheckoutCancelPage({ searchParams }: PageProps<"/checkout/cancel">) {
  const sp = await searchParams;
  const orderRecordId = typeof sp.order === "string" ? sp.order : "";
  const userId = (await auth())?.user?.id;
  if (orderRecordId && userId) await cancelOwnUnpaidCardOrder(orderRecordId, userId);

  return (
    <div className="mx-auto max-w-lg px-5 pb-24 pt-10 text-center sm:px-8">
      <XCircle size={40} className="mx-auto text-charcoal/65" />
      <h1 className="mt-4 font-serif text-4xl text-charcoal">No Charge Was Made</h1>
      <p className="mt-4 text-charcoal/70">Your cart is still here whenever you&apos;re ready to try again.</p>
      <LinkButton href="/account/retail-cart" variant="primary" className="mt-8">Back to Cart</LinkButton>
    </div>
  );
}
