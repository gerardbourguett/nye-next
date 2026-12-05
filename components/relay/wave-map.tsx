"use client";


import map from "@/data/map-offsets.json";
import type { RelayBand } from "@/data/relay";
import { cn } from "@/lib/utils";
import { useRoving } from "./use-roving";
import { isCrossed, isFreshCross } from "./zones";
import styles from "./relay.module.css";

const MAP_URL = "/maps/time-zones.svg";

/**
 * Time-zone regions, one layer per UTC offset at New Year: muted until the
 * band's midnight passes, then emerald; ink for the next crossing; emerald
 * outline for the viewer's offset. Layers are keyboard-selectable buttons.
 */
export function WaveMap({
  bands,
  at,
  year,
  viewerOffset,
  nextOffset,
  selected,
  onSelect,
  onPreview,
  className,
}: {
  bands: RelayBand[];
  at: number | null;
  year: number;
  viewerOffset: number | undefined;
  nextOffset: number | undefined;
  selected: number | null;
  onSelect: (offset: number | null) => void;
  onPreview: (offset: number | null) => void;
  className?: string;
}) {
  const bandOf = new Map(bands.map((band) => [band.offsetMinutes, band]));
  const crossedOf = (band: RelayBand | undefined) => band !== undefined && isCrossed(Date.parse(band.arrivalUtc), at);
  // One tab stop for the whole map; arrows move between the listed regions.
  const roving = useRoving(map.offsets.filter((offset) => bandOf.has(offset)), selected ?? nextOffset);
  const crossedCount = map.offsets.filter((offset) => crossedOf(bandOf.get(offset))).length;

  return (
    <div className={cn(styles.mapWrap, className)}>
      <svg
        className={styles.map}
        viewBox={map.viewBox.join(" ")}
        role="group"
        aria-label={
          at === null
            ? `World time zones crossing into ${year}.`
            : `World time zones: ${crossedCount} of ${map.offsets.length} map regions already in ${year}.`
        }
      >
        {map.offsets.map((offset) => {
          const band = bandOf.get(offset);
          const crossed = crossedOf(band);
          const label = band
            ? `${band.offsetLabel}, ${band.headline.city}${band.places.length > 1 ? ` and ${band.places.length - 1} more` : ""}: ${crossed ? `in ${year}` : "not yet"}`
            : undefined;
          const select = () => onSelect(offset === selected ? null : offset);
          return (
            <use
              key={offset}
              href={`${MAP_URL}#o${offset}`}
              className={cn(
                styles.mapZone,
                !band && styles.mapUnlisted,
                crossed && styles.mapCrossed,
                offset === nextOffset && styles.mapNext,
                offset === viewerOffset && styles.mapViewer,
                offset === selected && styles.mapSelected,
              )}
              {...(band && {
                role: "button",
                "aria-label": label,
                "aria-pressed": offset === selected,
                onClick: select,
                onPointerEnter: () => onPreview(offset),
                onPointerLeave: () => onPreview(null),
                onBlur: () => onPreview(null),
                ...(() => {
                  const props = roving(offset, select);
                  return {
                    ...props,
                    onFocus: () => {
                      props.onFocus();
                      onPreview(offset);
                    },
                  };
                })(),
              })}
            >
              {label && <title>{label}</title>}
            </use>
          );
        })}
        {/* Decorative overlays (CSS): a quick emerald ring when a band crosses live, a slow pulse on the next one. */}
        {map.offsets.map((offset) => {
          const band = bandOf.get(offset);
          if (!band || !isFreshCross(Date.parse(band.arrivalUtc), at)) return null;
          return <use key={`flash-${offset}`} href={`${MAP_URL}#o${offset}`} className={styles.mapFlash} aria-hidden="true" />;
        })}
        {nextOffset !== undefined && bandOf.has(nextOffset) && map.offsets.includes(nextOffset) && (
          <use key={`pulse-${nextOffset}`} href={`${MAP_URL}#o${nextOffset}`} className={styles.mapPulse} aria-hidden="true" />
        )}
      </svg>
      <ul className={styles.legend} aria-label="Map legend">
        <li><span className={cn(styles.swatch, styles.swatchCrossed)} aria-hidden="true" /> ✓ Already in {year}</li>
        <li><span className={cn(styles.swatch, styles.swatchNext)} aria-hidden="true" /> Next crossing</li>
        <li><span className={cn(styles.swatch, styles.swatchViewer)} aria-hidden="true" /> Your midnight</li>
        <li><span className={styles.swatch} aria-hidden="true" /> Still in {year - 1}</li>
      </ul>
    </div>
  );
}
