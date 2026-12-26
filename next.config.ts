import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Sent with every response.
// - frame-ancestors / X-Frame-Options: no other site may show these pages
//   in a frame, so nobody can lay a fake page over the admin or checkout
//   and trick a click (clickjacking). The site never frames itself either.
// - nosniff: a browser must use the type we send (app/media picks it from
//   an allowlist), never guess one, so an upload can't run as a page.
// - Referrer-Policy: other sites only ever see our domain, never a full
//   address like a password-reset link with its token.
// - Permissions-Policy: the camera is only for the try-on on our own pages;
//   microphone and location are never used.
// - HSTS: browsers only ever talk to the site over HTTPS.
const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
];

// No remotePatterns needed: every uploaded image is served from our own
// origin at /media/[filename] (see app/media/[filename]/route.ts), not a
// direct Supabase Storage URL, so next/image treats it as a same-origin
// local image with no extra config.
const nextConfig: NextConfig = {
  // Server Actions default to a 1MB body limit, which the remaining
  // upload-through-an-action spots (hero slides, certificate scans, lab
  // logos, customer reference photos) blow past with a normal phone photo.
  // 4MB matches Vercel's own ~4.5MB serverless request cap — raising it
  // further wouldn't help there. Product photos/videos don't go through
  // an action at all (see lib/media.ts's direct-upload comment).
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  // Anything served on a *.vercel.app address (preview deployments, and the
  // production one's alias before proxy.ts redirects it) is never indexed —
  // only the real domain should appear in search. See lib/canonical-host.ts.
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      { source: "/:path*", has: [{ type: "host", value: ".*\\.vercel\\.app" }], headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
      // A buyer's shared request (app/shared/[token]): the link is the
      // secret, so it never goes to another site as a referrer, the page is
      // never kept in a shared cache, and search engines never list it.
      {
        source: "/shared/:token",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
    ];
  },
};

// Resolves src/i18n/request.ts (see its own comment) for both the server
// and client bundles — needed even though this app has no [locale] URL
// routing, since next-intl still needs to know where its request config
// lives.
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl(nextConfig);
