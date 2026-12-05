"use client";

import { useMemo, useState, type CSSProperties } from "react";

import { RollingText } from "./rolling-text";
import { useRoving } from "./use-roving";
import { formatRemaining } from "@/lib/relay-clock";
import { cn } from "@/lib/utils";
import { isCrossed, isFreshCross, shortOffset, zoneStatus, type Moment } from "./zones";
import { ZoneStrip } from "./zone-strip";
import styles from "./relay.module.css";

const SIZE = 1000;
const C = SIZE / 2;
const R_IN = 110;
const R_OUT = 420;
const R_LABEL = 440;
const DOT_R = 4.2;
const DOT_STEP = 11;
const PAD = 0.012; // radians kept free at each sector edge

const polar = (radius: number, theta: number) => ({
  x: C + radius * Math.sin(theta),
  y: C - radius * Math.cos(theta),
});

function sectorPath(a0: number, a1: number): string {
  const o0 = polar(R_OUT, a0);
  const o1 = polar(R_OUT, a1);
  const i1 = polar(R_IN, a1);
  const i0 = polar(R_IN, a0);
  return `M${o0.x} ${o0.y}A${R_OUT} ${R_OUT} 0 0 1 ${o1.x} ${o1.y}L${i1.x} ${i1.y}A${R_IN} ${R_IN} 0 0 0 ${i0.x} ${i0.y}Z`;
}

/** Dots in rings, outermost first, as many per ring as the arc fits. */
function dotPositions(count: number, a0: number, a1: number): { x: number; y: number; ring: number }[] {
  const span = a1 - a0 - 2 * PAD;
  const out: { x: number; y: number; ring: number }[] = [];
  let ring = 0;
  for (let radius = R_OUT - 14; out.length < count && radius > 30; radius -= DOT_STEP) {
    const fit = Math.max(1, Math.floor((span * radius) / DOT_STEP));
    const here = Math.min(fit, count - out.length);
    for (let j = 0; j < here; j++) {
      out.push({ ...polar(radius, a0 + PAD + ((j + 0.5) * span) / here), ring });
    }
    ring++;
  }
  return out;
}

/** Hand angle: advances through the crossing sequence, band by band. */
function handAngle(arrivals: number[], at: number, step: number): number {
  if (arrivals.length === 0 || at < arrivals[0]) return 0;
  let index = arrivals.length - 1;
  while (index > 0 && arrivals[index] > at) index--;
  const end = index + 1 < arrivals.length ? arrivals[index + 1] : arrivals[index] + 3_600_000;
  const fraction = Math.min(1, (at - arrivals[index]) / (end - arrivals[index]));
  return (index + fraction) * step;
}

export function Dial({
  moment,
  selectedZone,
  onSelectZone,
  hovered,
  onPreview,
}: {
  moment: Moment;
  selectedZone: string | null;
  onSelectZone: (zoneName: string | null) => void;
  hovered: number | null;
  onPreview: (offset: number | null) => void;
}) {
  const { bands, at, year, mounted, viewerOffset, nextOffset, selectedOffset, onSelectOffset } = moment;
  const step = (2 * Math.PI) / Math.max(1, bands.length);
  const layout = useMemo(
    () =>
      bands.map((band, index) => {
        const a0 = index * step;
        const a1 = a0 + step;
        return {
          band,
          arrival: Date.parse(band.arrivalUtc),
          a0,
          a1,
          path: sectorPath(a0 + 0.002, a1 - 0.002),
          dots: dotPositions(band.places.length, a0, a1),
          label: polar(R_LABEL, (a0 + a1) / 2),
          mid: (a0 + a1) / 2,
        };
      }),
    [bands, step],
  );
  const arrivals = layout.map((entry) => entry.arrival);
  const angle = ((at === null ? 0 : handAngle(arrivals, at, step)) * 180) / Math.PI;
  // Unwrap to the nearest equivalent angle so the hand never spins the long way round (adjusted during render, from the previous value).
  const [hand, setHand] = useState(angle);
  const unwrapped = hand + ((((angle - hand + 540) % 360) + 360) % 360) - 180;
  if (Math.abs(unwrapped - hand) > 1e-6) setHand(unwrapped);
  const next = bands.find((band) => band.offsetMinutes === nextOffset);
  const active = bands.find((band) => band.offsetMinutes === (hovered ?? selectedOffset));
  // The zone card belongs to the selected band; a zone chosen in another band is never shown.
  const selectedBand = bands.find((band) => band.offsetMinutes === selectedOffset);
  const chosenZone = selectedZone ? selectedBand?.places.find((place) => place.zoneName === selectedZone) : undefined;
  // One tab stop for the sectors and one for the selected band's dots; arrows move inside each.
  const sectorProps = useRoving(bands.map((band) => band.offsetMinutes), selectedOffset ?? nextOffset, true);
  const dotProps = useRoving(selectedBand?.places.map((place) => place.zoneName) ?? [], selectedZone, true);

  const countdown = next && at !== null ? formatRemaining(Date.parse(next.arrivalUtc) - at) : null;
  const readout =
    at === null ? null : next ? (
      <>
        <span className={styles.dialKicker}>Next midnight</span>
        <RollingText text={countdown ?? ""} className={styles.dialCount} />
        <span key={next.offsetMinutes} className={styles.dialHeadline}>
          <span className={styles.dialCity}>{next.headline.city}</span>
          <span className={styles.dialKicker}>{next.offsetLabel}</span>
        </span>
      </>
    ) : (
      <span className={styles.dialCity}>Every zone is in {year}</span>
    );

  return (
    <div className={styles.dialLayout}>
      <div className={styles.dialBox}>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className={styles.dial} role="group" aria-label={`Time-zone dial: ${bands.length} offset bands in crossing order, clockwise from the top.`}>
          {layout.map(({ band, arrival, path, dots, label, mid }) => {
            const crossed = isCrossed(arrival, at);
            const isNext = band.offsetMinutes === nextOffset;
            const isViewer = band.offsetMinutes === viewerOffset;
            const isSelected = band.offsetMinutes === selectedOffset;
            const select = () => onSelectOffset(isSelected ? null : band.offsetMinutes);
            const side = Math.sin(mid);
            const roving = sectorProps(band.offsetMinutes, select);
            return (
              <g
                key={band.offsetMinutes}
                className={styles.band}
                onPointerEnter={() => onPreview(band.offsetMinutes)}
                onPointerLeave={() => onPreview(null)}
                style={{ transform: `translate(${isSelected ? Math.sin(mid) * 10 : 0}px, ${isSelected ? -Math.cos(mid) * 10 : 0}px)` }}
              >
                <path
                  d={path}
                  className={cn(
                    styles.sector,
                    crossed && styles.sectorCrossed,
                    isNext && styles.sectorNext,
                    isViewer && styles.sectorViewer,
                    isSelected && styles.sectorSelected,
                  )}
                  role="button"
                  aria-pressed={isSelected}
                  aria-label={`${band.offsetLabel}, ${band.headline.city}${band.places.length > 1 ? ` and ${band.places.length - 1} more` : ""}, ${band.places.length} zones: ${zoneStatus(arrival, at, year)}${isViewer ? ", your offset" : ""}`}
                  onClick={select}
                  {...roving}
                  onFocus={() => {
                    roving.onFocus();
                    onPreview(band.offsetMinutes);
                  }}
                  onBlur={() => onPreview(null)}
                />
                <text
                  x={label.x}
                  y={label.y}
                  dy="0.35em"
                  textAnchor={side > 0.3 ? "start" : side < -0.3 ? "end" : "middle"}
                  className={cn(styles.dialLabel, isNext && styles.dialLabelNext, isViewer && styles.dialLabelViewer)}
                  aria-hidden="true"
                >
                  {shortOffset(band.offsetMinutes)}
                </text>
                {dots.map((position, index) => {
                  const place = band.places[index];
                  const dot = position;
                  const chosen = place.zoneName === selectedZone;
                  // Ripple outward from the center through the rings, only for live crossings; anything older snaps.
                  const live = crossed && isFreshCross(arrival, at);
                  const maxRing = dots[dots.length - 1]?.ring ?? 0;
                  const pick = () => {
                    onSelectOffset(band.offsetMinutes);
                    onSelectZone(chosen ? null : place.zoneName);
                  };
                  return (
                    <circle
                      key={place.zoneName}
                      cx={position.x}
                      cy={position.y}
                      r={DOT_R}
                      className={cn(styles.dot, crossed ? styles.dotCrossed : styles.dotPending, isNext && styles.dotNext, chosen && styles.dotChosen, live && styles.dotPop)}
                      style={live ? ({ "--d": `${Math.min((maxRing - dot.ring) * 25, 500)}ms` } as CSSProperties) : undefined}
                      onClick={pick}
                      {...(isSelected
                        ? {
                            role: "button",
                            "aria-pressed": chosen,
                            "aria-label": `${place.city}, ${place.countryName}, ${band.offsetLabel}: ${zoneStatus(arrival, at, year)}`,
                            ...dotProps(place.zoneName, pick),
                          }
                        : { "aria-hidden": true })}
                    >
                      <title>{`${place.city}, ${place.countryName}`}</title>
                    </circle>
                  );
                })}
              </g>
            );
          })}
          <circle cx={C} cy={C} r={R_IN - 3} className={styles.dialDisc} aria-hidden="true" />
          <g className={styles.handGroup} style={{ transform: `rotate(${hand}deg)` }} aria-hidden="true">
            <line x1={C} y1={C - R_IN + 3} x2={C} y2={C - R_OUT - 8} className={styles.hand} />
          </g>
        </svg>
        <div className={styles.dialCenter} aria-hidden={readout === null}>
          {readout}
        </div>
      </div>
      <p className={styles.dialNarrow} aria-hidden="true">
        {next && at !== null ? `Next: ${next.headline.city} (${next.offsetLabel}) in ${countdown}` : ""}
      </p>
      <ul className={styles.legend} aria-label="Dial legend">
        <li><span className={cn(styles.dotKey, styles.dotCrossed)} aria-hidden="true" /> ✓ Zone already in {year} (filled)</li>
        <li><span className={cn(styles.dotKey, styles.dotPending)} aria-hidden="true" /> Zone still in {year - 1} (hollow)</li>
        <li><span className={cn(styles.dotKey, styles.dotNext)} aria-hidden="true" /> Next band</li>
        <li><span className={cn(styles.swatch, styles.swatchViewer)} aria-hidden="true" /> Your midnight</li>
      </ul>
      <div className={styles.dialDetail}>
        {chosenZone && selectedBand && (
          <p className={styles.zoneCard}>
            <strong>{chosenZone.city}</strong>, {chosenZone.countryName}
            <span aria-hidden="true"> · </span>
            <code>{chosenZone.zoneName}</code>
            <span aria-hidden="true"> · </span>
            {selectedBand.offsetLabel}
          </p>
        )}
        <ZoneStrip band={active} at={at} year={year} mounted={mounted} pinned={hovered === null || hovered === selectedOffset} />
      </div>
    </div>
  );
}
