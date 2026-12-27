import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isGemDigEligible, gemDigPointsRange } from "@/lib/gem-dig";
import { DigForGemAnimation } from "@/components/account/DigForGemAnimation";
import { BackLink } from "@/components/admin/BackLink";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.dig");
  return { title: t("metaTitle") };
}

export default async function DigForGemPage({ params }: PageProps<"/account/orders/[id]/dig">) {
  const { id } = await params;
  const session = await auth();
  if (!session?.user) return null; // proxy.ts guards this route

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      items: {
        select: {
          quantity: true,
          lineTotal: true,
          gemstone: { select: { costPrice: true } },
          jewelry: { select: { costPrice: true } },
          jewelryVariant: { select: { costPrice: true } },
        },
      },
    },
  });
  // Same "not found" whether the id is wrong or belongs to someone else,
  // or there was simply never a reward on this order — never confirms a
  // guessed id exists but isn't theirs.
  if (!order || order.userId !== session.user.id) notFound();
  if (!isGemDigEligible(order) && order.gemDigPlayedAt == null) notFound();

  const t = await getTranslations("account.dig");

  return (
    <div className="mx-auto w-full max-w-lg">
      <BackLink href={`/account/orders/${order.id}`} label={t("back")} />
      <h1 className="mt-2 font-serif text-3xl text-charcoal">{t("order", { number: order.orderNumber })}</h1>

      <div className="mt-6">
        {order.gemDigPlayedAt != null ? (
          <div className="rounded-2xl border border-border-subtle bg-surface px-6 py-10 text-center">
            <p className="font-serif text-2xl text-gold-deep">{t("points", { count: order.gemDigPointsAwarded ?? 0 })}</p>
            <p className="mt-2 text-sm text-charcoal/65">{t("already")}</p>
            <p className="mt-6 max-w-sm text-xs text-charcoal/65">
              {t("wasOneTime")}
            </p>
          </div>
        ) : (
          <DigForGemRange order={order} />
        )}
      </div>
    </div>
  );
}

async function DigForGemRange({ order }: { order: Parameters<typeof gemDigPointsRange>[0] }) {
  const { min, max } = await gemDigPointsRange(order);
  return <DigForGemAnimation orderId={order.id} min={min} max={max} />;
}
