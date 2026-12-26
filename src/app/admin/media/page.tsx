import Link from "next/link";
import Image from "next/image";
import { Video } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { Pagination } from "@/components/ui/Pagination";

const PAGE_SIZE = 30;

export default async function AdminMediaPage({ searchParams }: PageProps<"/admin/media">) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);

  const [media, total] = await Promise.all([
    prisma.mediaAsset.findMany({
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { gemstone: { select: { id: true, name: true } }, jewelry: { select: { id: true, name: true } } },
    }),
    prisma.mediaAsset.count(),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div>
      <h1 className="font-serif text-3xl text-charcoal">Media Library</h1>
      <p className="mt-1 text-sm text-charcoal/60">
        All uploaded product images and videos. Manage uploads, primary image, and ordering from each product&apos;s edit page.
      </p>

      <div className="mt-6 grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6">
        {media.map((item, i) => {
          const product = item.gemstone ?? item.jewelry;
          const href = item.gemstone ? `/admin/gems/${item.gemstone.id}` : item.jewelry ? `/admin/jewelry/${item.jewelry.id}` : "#";
          return (
            <Link key={item.id} href={href} className="group block">
              <div className="relative aspect-square overflow-hidden rounded-lg border border-border-subtle bg-ivory-soft">
                {item.type === "VIDEO" ? (
                  <div className="flex h-full w-full items-center justify-center">
                    <Video size={24} className="text-charcoal/40" />
                  </div>
                ) : (
                  <Image
                    src={item.url}
                    alt={item.altText ?? ""}
                    fill
                    sizes="(min-width: 1024px) 17vw, (min-width: 640px) 25vw, 33vw"
                    // First two rows (this grid's cells are small enough
                    // that more than one row fits above the fold) load
                    // eagerly — Next was flagging one of these as the
                    // page's Largest Contentful Paint element.
                    priority={i < 12}
                    className="object-cover transition-transform group-hover:scale-105"
                  />
                )}
              </div>
              <p className="mt-1.5 truncate text-xs text-charcoal/60">{product?.name ?? "Unlinked"}</p>
            </Link>
          );
        })}
        {media.length === 0 && <p className="col-span-full py-12 text-center text-charcoal/50">No media uploaded yet.</p>}
      </div>

      <Pagination currentPage={page} totalPages={totalPages} searchParams={sp} />
    </div>
  );
}
