export function AdminLoaderMark() {
  return (
    <>
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-border-subtle border-t-gold" />
      <p className="mt-4 text-xs uppercase tracking-[0.3em] text-charcoal/60">Loading</p>
    </>
  );
}

/**
 * Suspense fallback for admin routes (see app/admin/loading.tsx). Centred on
 * the screen, exactly where BusyOverlay draws the same mark, so the two read
 * as one. The sidebar stays visible and clickable around it.
 */
export function AdminPageLoader() {
  return (
    <div className="pointer-events-none fixed inset-0 flex flex-col items-center justify-center">
      <AdminLoaderMark />
    </div>
  );
}
