import Link from "next/link";
import { cn } from "@/lib/utils";

/** A supplier's speciality tags; with `href`, each links (e.g. to the list filtered by it). */
export function SpecialtyChips({ tags, href, className }: { tags: string[]; href?: (tag: string) => string; className?: string }) {
  if (tags.length === 0) return null;
  return (
    <ul className={cn("flex flex-wrap gap-1", className)}>
      {tags.map((tag) => (
        <li key={tag}>
          {href ? (
            <Link href={href(tag)} className="inline-block rounded-full bg-gold/15 px-2 py-0.5 text-[11px] text-charcoal hover:bg-gold/30">{tag}</Link>
          ) : (
            <span className="inline-block rounded-full bg-gold/15 px-2 py-0.5 text-[11px] text-charcoal">{tag}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
