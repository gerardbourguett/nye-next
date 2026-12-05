"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { resolveRolloverArrival, type RelayBand } from "@/data/relay";
import { cn } from "@/lib/utils";
import { Dial } from "./dial";
import { formatLocal, type Moment } from "./zones";
import styles from "./relay.module.css";

/**
 * The night as a dial: one dot per IANA zone, a hand sweeping the crossing
 * order. Follows the caller's clock (real or preview); selecting a band offers
 * a link to its row on the relay.
 */
export function RelayDial({
  bands,
  year,
  now,
  rowHref,
  className,
}: {
  bands: RelayBand[];
  year: number;
  /** The page's clock; null until mounted. */
  now: number | null;
  /** Where a crossing's row lives, carrying any preview query. */
  rowHref: (offsetMinutes: number) => string;
  className?: string;
}) {
  const [selectedOffset, setSelectedOffset] = useState<number | null>(null);
  const [selectedZone, setSelectedZone] = useState<string | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const mounted = now !== null;

  const viewerOffset = useMemo(() => {
    if (!mounted) return undefined;
    try {
      return resolveRolloverArrival(Intl.DateTimeFormat().resolvedOptions().timeZone, year).offsetMinutes;
    } catch {
      return undefined;
    }
  }, [mounted, year]);

  const next = now === null ? undefined : bands.find((band) => Date.parse(band.arrivalUtc) > now);
  const moment: Moment = {
    bands,
    year,
    at: now,
    mounted,
    viewerOffset,
    nextOffset: next?.offsetMinutes,
    selectedOffset,
    onSelectOffset: (offset) => {
      // A zone belongs to its band: a new band drops it. Dots select the band first, then the zone.
      setSelectedOffset(offset);
      setSelectedZone(null);
    },
  };
  const selected = bands.find((band) => band.offsetMinutes === selectedOffset);

  return (
    <div className={cn(styles.scope, className)}>
      <Dial moment={moment} selectedZone={selectedZone} onSelectZone={setSelectedZone} hovered={hovered} onPreview={setHovered} />
      {selected && (
        <p className={styles.dialLink}>
          <Link href={rowHref(selected.offsetMinutes)}>
            See {selected.offsetLabel} in the crossing order
            {now !== null && Date.parse(selected.arrivalUtc) > now && ` (midnight ${formatLocal(Date.parse(selected.arrivalUtc))} your time)`} →
          </Link>
        </p>
      )}
    </div>
  );
}
