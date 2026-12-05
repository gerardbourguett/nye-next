import type { Metadata } from "next";

import { getRelayBands } from "@/data/relay";
import { editionYear } from "@/lib/edition";
import { requestEdition } from "@/lib/edition-server";
import { parseSimulation } from "@/lib/relay-clock";
import { loadRelayCatalog } from "@/lib/timezones/server";
import { Mockups } from "./mockups";

export const dynamic = "force-dynamic";

// A sandbox for comparing layouts: never linked, never indexed.
export const metadata: Metadata = {
  title: "Relay mockups",
  robots: { index: false, follow: false },
};

export default async function Page({ searchParams }: PageProps<"/testing">) {
  const { at, speed } = await searchParams;
  const simulation = parseSimulation(at, speed);
  const year = simulation ? editionYear(simulation.at) : await requestEdition();
  const catalog = await loadRelayCatalog();
  const bands = getRelayBands(year, catalog);

  return <Mockups bands={bands} year={year} simulation={simulation} />;
}
