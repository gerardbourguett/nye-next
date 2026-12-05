"use client";

import { useMemo, useState } from "react";

import type { RelayBand } from "@/data/relay";
import { cn } from "@/lib/utils";
import { WaveMap } from "./wave-map";
import { ZoneStrip } from "./zone-strip";
import { onScrubKey, SCRUB_HINT } from "./scrub-keys";
import { formatLocal, formatUtc, isCrossed, isFreshCross } from "./zones";
import styles from "./relay.module.css";

const MARGIN_MS = 2 * 3_600_000;

/**
 * The time-zone map with a local "explore the night" scrubber and the list of
 * every IANA zone in the selected band. The scrubber only changes what this
 * section paints; the caller's clock, countdowns and list never move with it.
 */
export function RelayWave({
  bands,
  year,
  now,
  viewerOffset,
  onShow,
}: {
  bands: RelayBand[];
  year: number;
  /** The page's real (or preview) clock; null until mounted. */
  now: number | null;
  viewerOffset: number | undefined;
  /** Jump to the crossing row of a zone. */
  onShow: (zoneName: string) => void;
}) {
  const [scrub, setScrub] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);

  const arrivals = useMemo(() => bands.map((band) => Date.parse(band.arrivalUtc)), [bands]);
  const first = Math.min(...arrivals);
  const last = Math.max(...arrivals);
  const lo = first - MARGIN_MS;
  const hi = last + MARGIN_MS;
  const at = scrub ?? now;
  const mounted = now !== null;
  const next = at === null ? undefined : bands.find((band) => Date.parse(band.arrivalUtc) > at);
  const active = bands.find((band) => band.offsetMinutes === selected);
  const shown = bands.find((band) => band.offsetMinutes === (hovered ?? selected));
  const thumb = Math.min(hi, Math.max(lo, at ?? lo));

  return (
    <section className={cn(styles.scope, styles.wave)} aria-labelledby="relay-wave-heading">
      <div className={styles.waveHeading}>
        <h2 id="relay-wave-heading">The wave</h2>
        <p>Select a time zone for its midnight.</p>
      </div>

      <div className={styles.explore}>
        <div className={styles.exploreRow}>
          <p className={styles.exploreText}>
            <strong>Explore the night</strong>
            <span>
              {scrub === null
                ? " Drag to preview the map at another moment. The countdowns and the crossing list stay in real time."
                : ` Previewing the map at ${formatUtc(scrub)}${mounted ? ` (your time ${formatLocal(scrub)})` : ""}. The crossing list below is still real time.`}
            </span>
          </p>
          <button type="button" className={styles.button} disabled={scrub === null} onClick={() => setScrub(null)}>
            Back to now
          </button>
        </div>
        <div className={styles.scrubber}>
          <div className={styles.ticks} aria-hidden="true">
            {arrivals.map((arrival, index) => (
              <span key={bands[index].offsetMinutes} className={styles.tick} style={{ left: `${((arrival - lo) / (hi - lo)) * 100}%` }}>
                <i
                  className={cn(
                    styles.tickLit,
                    at !== null && arrival <= at && styles.tickOn,
                    at !== null && isFreshCross(arrival, at) && styles.tickFresh,
                  )}
                />
              </span>
            ))}
          </div>
          <input
            type="range"
            className={styles.range}
            aria-label="Explore the night: preview the map from the first midnight to the last"
            min={lo}
            max={hi}
            step={60_000}
            value={thumb}
            disabled={at === null}
            aria-valuetext={at === null ? undefined : formatUtc(thumb)}
            aria-describedby="relay-scrub-hint"
            onChange={(event) => setScrub(Number(event.target.value))}
            onKeyDown={(event) => onScrubKey(event, { value: thumb, lo, hi, arrivals, set: setScrub })}
          />
        </div>
        <p id="relay-scrub-hint" className={styles.scrubHint}>
          {SCRUB_HINT}
        </p>
      </div>

      <WaveMap
        bands={bands}
        at={at}
        year={year}
        viewerOffset={viewerOffset}
        nextOffset={next?.offsetMinutes}
        selected={selected}
        onSelect={setSelected}
        onPreview={setHovered}
      />

      <div className={styles.waveCaption}>
        {active ? (
          <>
            <p>
              <strong>{active.offsetLabel}</strong>
              <span aria-hidden="true"> · </span>
              {active.headline.city}
              {active.places.length > 1 && ` and ${active.places.length - 1} more`}
              {mounted && at !== null && (
                <>
                  <span aria-hidden="true"> · </span>
                  {isCrossed(Date.parse(active.arrivalUtc), at) ? (
                    `In ${year}`
                  ) : (
                    <>
                      Midnight <time dateTime={active.arrivalUtc}>{formatLocal(Date.parse(active.arrivalUtc))}</time> your time
                    </>
                  )}
                </>
              )}
            </p>
            <button type="button" className={styles.textButton} onClick={() => onShow(active.headline.zoneName)}>
              Show in crossing order
            </button>
          </>
        ) : (
          <p>Time zones light up as their midnight passes.</p>
        )}
      </div>

      {/* Announces committed selections only; the caption above changes with hover and scrubbing and stays silent. */}
      <p role="status" className={styles.sr}>
        {active ? `Selected ${active.offsetLabel}, ${active.headline.city}${active.places.length > 1 ? ` and ${active.places.length - 1} more` : ""}.` : ""}
      </p>

      <ZoneStrip band={shown} at={at} year={year} mounted={mounted} pinned={hovered === null || hovered === selected} />

      <p className={styles.mapCredit}>Map: Heitordp, Wikimedia Commons (public domain), after the CIA and IANA tzdata.</p>
    </section>
  );
}
