import type { Metadata } from "next";

import { SiteHeader } from "@/components/site-header";
import { requestEdition } from "@/lib/edition-server";
import { WatchMockups } from "./watch-mockups";

// A sandbox for comparing viewing-room layouts: never linked, never indexed.
export const metadata: Metadata = {
  title: "Viewing room mockups",
  robots: { index: false, follow: false },
};

export default async function Page() {
  const year = await requestEdition();
  return (
    <>
      <SiteHeader year={year} />
      <WatchMockups year={year} />
    </>
  );
}
