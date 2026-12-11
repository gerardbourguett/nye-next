import { ImageResponse } from "next/og";

import { ACCENT_HEX } from "@/lib/edition";

/**
 * The site's app icon: a clock face at midnight, both hands on twelve. It is the same for every
 * edition (a home-screen icon should not change under the viewer), so it uses the incumbent emerald.
 * `size` is the square's side in pixels; the face keeps a margin so masked (round) icons crop cleanly.
 */
export function appIcon(size: number) {
  const ring = Math.round(size * 0.06);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#0c0a09" }}>
        <svg width={size * 0.64} height={size * 0.64} viewBox="0 0 100 100">
          <circle cx="50" cy="50" r={50 - (ring / size) * 50} fill="none" stroke="#fafaf9" strokeWidth={(ring / size) * 100} />
          <line x1="50" y1="50" x2="50" y2="14" stroke={ACCENT_HEX.emerald} strokeWidth="9" strokeLinecap="round" />
          <line x1="50" y1="50" x2="50" y2="28" stroke="#fafaf9" strokeWidth="11" strokeLinecap="round" />
          <circle cx="50" cy="50" r="7" fill="#fafaf9" />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
