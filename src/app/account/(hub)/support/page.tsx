import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { pollChatMessages } from "@/actions/chat";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { markNotificationsReadForRequest } from "@/lib/notifications";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.support");
  return { title: t("title") };
}

// The general "chat with support" thread — see ChatThread.generalUserId.
// Unlike /account/quotes/[id] and /account/sourcing/[id], there's no
// request row to look up or 404 on: requestId is simply the customer's
// own userId (see getChatContext's "general" branch in lib/chat.ts), and
// the thread itself is created lazily on the first message, same as
// every other chat thread.
export default async function AccountSupportPage() {
  const session = await auth();
  if (!session?.user) return null; // middleware guards this route

  const [openCart, initialMessages] = await Promise.all([
    prisma.cart.findFirst({ where: { userId: session.user.id, status: "OPEN" }, include: { items: true } }),
    pollChatMessages("general", session.user.id),
    markNotificationsReadForRequest("general", session.user.id, session.user.id),
  ]);

  const t = await getTranslations("account.support");

  return (
    <div className="w-full">
      <p className="text-xs uppercase tracking-widest text-gold-deep">{t("kicker")}</p>
      <h1 className="mt-2 font-serif text-3xl text-charcoal">{t("title")}</h1>
      <p className="mt-2 text-sm text-charcoal/60">
        {t("intro")}
      </p>

      <div className="mt-8">
        <ChatPanel
          requestType="general"
          requestId={session.user.id}
          currentUserId={session.user.id}
          initialMessages={initialMessages}
          hasOpenCart={!!openCart && openCart.items.length > 0}
        />
      </div>
    </div>
  );
}
