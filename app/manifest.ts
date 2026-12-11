import type { MetadataRoute } from "next";

import { editionTag } from "@/lib/edition";
import { requestEdition } from "@/lib/edition-server";

// Lets a viewer keep the site on a phone's home screen for the night. Read per request, so the name
// follows the edition (lib/edition.ts) instead of the year it was built in.
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const tag = editionTag(await requestEdition());
  return {
    name: tag,
    short_name: tag,
    description: "Follow midnight across every timezone and watch vanderfondi's live New Year's Eve broadcast.",
    start_url: "/",
    display: "standalone",
    background_color: "#0c0a09",
    theme_color: "#0c0a09",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
