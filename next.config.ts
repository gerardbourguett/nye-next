import type { NextConfig } from "next";

// Files in /public are served with `max-age=0`, so the 430 KB time-zone map and the flags would be
// revalidated on every visit. Their names do not change when their content does, so they are not
// `immutable`: a day fresh, then a week of serving the old copy while a new one is fetched.
const STATIC_ASSETS = "public, max-age=86400, stale-while-revalidate=604800";

// Every response: no MIME sniffing, no framing of the site by other origins (the site embeds
// players; nothing needs to embed the site), referrers trimmed to the origin across sites, and no
// device features the pages never use. Autoplay, fullscreen, encrypted media and picture-in-picture
// stay allowed: the room's Twitch and YouTube players need them.
const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

const nextConfig: NextConfig = {
  // No `X-Powered-By: Next.js`: it tells visitors nothing and tells scanners what to try.
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      // Data for the pages and for monitors, not for search results.
      ...["/health", "/watch/live", "/watch/schedule"].map((source) => ({ source, headers: [{ key: "X-Robots-Tag", value: "noindex" }] })),
      { source: "/maps/:path*", headers: [{ key: "Cache-Control", value: STATIC_ASSETS }] },
      { source: "/flags/:path*", headers: [{ key: "Cache-Control", value: STATIC_ASSETS }] },
    ];
  },
};

export default nextConfig;
