import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { hasStaffArea } from "@/lib/rbac";
import { getPageContent, DEFAULT_ABOUT_CONTENT } from "@/lib/page-content";
import { AboutBuilder } from "@/components/admin/AboutBuilder";

export default async function AdminAboutContentPage() {
  const user = (await auth())?.user;
  if (!user || !hasStaffArea(user, "content")) notFound();
  const content = await getPageContent("about", DEFAULT_ABOUT_CONTENT);

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-3xl text-charcoal">About Page Builder</h1>
        <Link href="/about" target="_blank" className="text-sm text-gold underline">
          View live page ↗
        </Link>
      </div>
      <p className="mt-1 text-sm text-charcoal/60">
        Drag rows to reorder them. Add columns to a row to place blocks side-by-side, and set how much width each
        one takes. The panel on the right updates live as you edit — nothing changes on the real page until you
        press Save.
      </p>

      <div className="mt-6">
        <AboutBuilder initialRows={content.rows} />
      </div>
    </div>
  );
}
