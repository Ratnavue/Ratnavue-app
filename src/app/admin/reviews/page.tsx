import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { marketFilterFor } from "@/lib/rbac";
import type { ReviewStatus } from "@prisma/client";
import { ReviewModerationRow } from "@/components/admin/ReviewModerationRow";
import { Badge } from "@/components/ui/Badge";
import { Pagination } from "@/components/ui/Pagination";

const TABS: { value: ReviewStatus | "ALL" }[] = [{ value: "PENDING" }, { value: "APPROVED" }, { value: "REJECTED" }, { value: "ALL" }];

const STATUS_STYLES: Record<ReviewStatus, string> = {
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  APPROVED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  REJECTED: "bg-red-50 text-red-700 border-red-200",
};

const PAGE_SIZE = 20;

export default async function AdminReviewsPage({ searchParams }: PageProps<"/admin/reviews">) {
  const sp = await searchParams;
  const tab = (typeof sp.status === "string" ? sp.status : "PENDING") as ReviewStatus | "ALL";
  const status = TABS.some((t) => t.value === tab) ? tab : "PENDING";
  const page = Math.max(1, Number(sp.page) || 1);

  // A STAFF member scoped to one store only sees reviews of that store's items.
  const session = await auth();
  const market = session?.user ? marketFilterFor(session.user) : undefined;

  const where = {
    ...(status === "ALL" ? {} : { status }),
    ...(market ? { OR: [{ gemstone: { market } }, { jewelry: { market } }] } : {}),
  };

  const [reviews, total] = await Promise.all([
    prisma.review.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        user: { select: { name: true, email: true } },
        gemstone: { select: { name: true, slug: true } },
        jewelry: { select: { name: true, slug: true } },
      },
    }),
    prisma.review.count({ where }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const [t, locale] = await Promise.all([getTranslations("admin.reviews"), getLocale()]);

  return (
    <div>
      <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
      <p className="mt-1 text-sm text-charcoal/60">{t("intro")}</p>

      <div className="mt-6 flex flex-wrap gap-x-2 border-b border-border-subtle">
        {TABS.map((tab) => (
          <Link
            key={tab.value}
            href={`/admin/reviews?status=${tab.value}`}
            className={`border-b-2 px-3 py-2 text-sm ${status === tab.value ? "border-gold text-charcoal" : "border-transparent text-charcoal/60 hover:text-charcoal"}`}
          >
            {t(`tabs.${tab.value}`)}
          </Link>
        ))}
      </div>

      <div className="mt-6 space-y-4">
        {reviews.length === 0 ? (
          <p className="text-sm text-charcoal/60">{t("nothing")}</p>
        ) : (
          reviews.map((review) => {
            const item = review.gemstone ?? review.jewelry;
            const href = item ? `/${review.gemstone ? "gems" : "jewelry"}/${item.slug}` : null;
            return (
              <div key={review.id} className="rounded-xl border border-border-subtle bg-surface p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-charcoal">{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</span>
                      <Badge className={STATUS_STYLES[review.status]}>{t(`tabs.${review.status}`)}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-charcoal/60">
                      {t.rich("byOn", {
                        who: review.user.name ?? review.user.email,
                        name: item?.name ?? t("deletedItem"),
                        date: review.createdAt.toLocaleDateString(locale),
                        item: (chunks) =>
                          href ? (
                            <a href={href} target="_blank" rel="noopener noreferrer" className="underline hover:text-charcoal">
                              {chunks}
                            </a>
                          ) : (
                            chunks
                          ),
                      })}
                    </p>
                  </div>
                  {review.status === "PENDING" && <ReviewModerationRow id={review.id} />}
                </div>
                {review.body && <p className="mt-3 text-sm text-charcoal/80">{review.body}</p>}
                {review.adminNotes && <p className="mt-2 text-xs text-charcoal/50">{t("adminNote", { note: review.adminNotes })}</p>}
              </div>
            );
          })
        )}
      </div>

      <Pagination currentPage={page} totalPages={totalPages} searchParams={sp} />
    </div>
  );
}
