import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { ThankYouCardPrinter } from "@/components/admin/ThankYouCardPrinter";
import { getCardBusiness, getThankYouTemplates } from "@/lib/thank-you-cards";
import { firstName } from "@/lib/thank-you-cards-shared";

const firstImage = { where: { type: "IMAGE" as const }, orderBy: { sortOrder: "asc" as const }, take: 1, select: { url: true } };

export default async function OrderThankYouCardPage({ params }: PageProps<"/admin/orders/[id]/thank-you-card">) {
  const { id } = await params;
  const [order, session, { templates, defaultId }, business, t] = await Promise.all([
    prisma.order.findUnique({
      where: { id },
      select: {
        orderNumber: true,
        createdAt: true,
        market: true,
        shipName: true,
        user: { select: { name: true } },
        items: { select: { label: true, gemstone: { select: { media: firstImage } }, jewelry: { select: { media: firstImage } } } },
      },
    }),
    auth(),
    getThankYouTemplates(),
    getCardBusiness(),
    getTranslations("admin.orders.card"),
  ]);
  if (!order) notFound();
  // Same market scope as the order page itself.
  if (session?.user?.role === "STAFF") {
    const scope = session.user.staffMarketScope;
    if (scope !== "both" && scope !== order.market) notFound();
  }

  const items = order.items.map((i) => ({ name: i.label, imageUrl: (i.jewelry ?? i.gemstone)?.media[0]?.url ?? null }));

  return (
    <ThankYouCardPrinter
      templates={templates}
      defaultId={defaultId}
      business={business}
      initialName={firstName(order.user?.name || order.shipName)}
      items={items}
      backHref={`/admin/orders/${id}`}
      backLabel={t("backToOrder", { order: order.orderNumber })}
      canDesign={session?.user?.role === "ADMIN"}
      fileName={`thank-you-${order.orderNumber}`}
      cardDate={order.createdAt.toISOString()}
      cardDateKind="order"
    />
  );
}
