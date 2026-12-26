"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { rememberFilters, withSavedFilters } from "@/lib/admin-filter-memory";

/**
 * Keeps each admin list's filters (see lib/admin-filter-memory.ts): notes
 * them as they change, and sends a plain click on a link to a list — the
 * sidebar, a breadcrumb, a "back" link — to that list with its filters on.
 *
 * The click is caught on window, in the capture phase, so it runs before
 * React's own handler for <Link> (which sits on the document) and can take
 * over the navigation. Clicks that open a new tab or download are left alone.
 */
export function AdminFilterMemory() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const search = searchParams.toString();

  useEffect(() => {
    rememberFilters(pathname, search);
  }, [pathname, search]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as Element | null)?.closest?.("a");
      if (!anchor || anchor.hasAttribute("download")) return;
      if (anchor.target && anchor.target !== "_self") return;
      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin || url.search || url.hash) return;
      const next = withSavedFilters(url.pathname, window.location.pathname);
      if (next === url.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      router.push(next);
    }
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, [router]);

  return null;
}
