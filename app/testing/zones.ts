import type { RelayBand, RelayPlace } from "@/data/relay";

/** One IANA zone placed in its crossing band. */
export type ZoneEntry = RelayPlace & {
  offsetMinutes: number;
  offsetLabel: string;
  /** Instant (ms) at which this zone's local midnight reaches the target year. */
  arrivalMs: number;
  /** IANA prefix: Africa, America, Asia, Europe, Pacific, ... */
  continent: string;
};

/**
 * The single place that decides which IANA zones the mockups show: today,
 * every zone `getRelayBands` kept. The owner plans to drop redundant zones
 * later (e.g. equivalent Argentina/USA entries): filter here and all three
 * mockups follow.
 */
export function listZones(bands: readonly RelayBand[]): ZoneEntry[] {
  return bands.flatMap((band) =>
    band.places.map((place) => ({
      ...place,
      offsetMinutes: band.offsetMinutes,
      offsetLabel: band.offsetLabel,
      arrivalMs: Date.parse(band.arrivalUtc),
      continent: place.zoneName.split("/")[0],
    })),
  );
}
