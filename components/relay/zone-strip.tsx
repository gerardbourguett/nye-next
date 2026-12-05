"use client";

import type { CSSProperties } from "react";

import type { RelayBand } from "@/data/relay";
import { flagSrc, isCrossed, midnightLabel, zoneStatus } from "./zones";
import styles from "./relay.module.css";

/** Every IANA zone of one band, with city, country and flag. */
export function ZoneStrip({
  band,
  at,
  year,
  mounted,
  pinned,
}: {
  band: RelayBand | undefined;
  at: number | null;
  year: number;
  mounted: boolean;
  /** Whether the band is selected (as opposed to merely hovered). */
  pinned: boolean;
}) {
  if (!band) {
    return (
      <div className={styles.strip}>
        <p className={styles.stripHint}>Hover or select a time zone to list every IANA zone in it.</p>
      </div>
    );
  }
  const arrival = Date.parse(band.arrivalUtc);
  return (
    <div className={styles.strip}>
      <p className={styles.stripHead}>
        <strong>{band.offsetLabel}</strong>
        <span aria-hidden="true"> · </span>
        {band.places.length} IANA {band.places.length === 1 ? "zone" : "zones"}
        <span aria-hidden="true"> · </span>
        {isCrossed(arrival, at) ? `✓ In ${year}` : `Midnight ${midnightLabel(arrival, mounted)}`}
        {!pinned && <span className={styles.stripNote}> (hover; select to keep)</span>}
      </p>
      {/* Keyed by band: a new band replays the entrance. Staggered 20 ms (CSS), capped so the whole list lands in < 400 ms. */}
      <ul key={band.offsetMinutes} className={styles.stripList} aria-label={`Zones at ${band.offsetLabel}`}>
        {band.places.map((place, index) => (
          <li
            key={place.zoneName}
            title={`${place.zoneName}: ${zoneStatus(arrival, at, year)}`}
            className={styles.stripItem}
            style={{ "--i": Math.min(index, 9) } as CSSProperties}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- static SVG flag icon */}
            <img src={flagSrc(place.countryCode)} alt="" width={20} height={15} loading="lazy" className={styles.flag} />
            <span>
              {place.city}
              <small>{place.countryName}</small>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
