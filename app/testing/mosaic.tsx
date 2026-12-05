"use client";

import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useMemo, useState, type CSSProperties } from "react";

import { cn } from "@/lib/utils";
import { isFreshCross } from "@/components/relay/zones";
import { EASE_OUT } from "./motion-bits";
import { listZones } from "./zones";
import { WaveMap } from "@/components/relay/wave-map";
import { ZoneStrip } from "@/components/relay/zone-strip";
import { flagSrc, isCrossed, midnightLabel, shortOffset, zoneStatus, type Moment } from "@/components/relay/zones";
import styles from "./mockups.module.css";

export const ALL = "All";
export type MosaicUi = { query: string; continent: string; showMap: boolean };

export function Mosaic({
  moment,
  ui,
  setUi,
  selectedZone,
  onSelectZone,
  hovered,
  onPreview,
}: {
  moment: Moment;
  ui: MosaicUi;
  setUi: (ui: MosaicUi) => void;
  selectedZone: string | null;
  onSelectZone: (zoneName: string | null) => void;
  hovered: number | null;
  onPreview: (offset: number | null) => void;
}) {
  const { bands, at, year, mounted, viewerOffset, nextOffset, selectedOffset, onSelectOffset } = moment;
  // Held by the page, so a tab switch keeps the search.
  const { query, continent, showMap } = ui;
  const setQuery = (value: string) => setUi({ ...ui, query: value });
  const setContinent = (value: string) => setUi({ ...ui, continent: value });
  const setShowMap = (update: (value: boolean) => boolean) => setUi({ ...ui, showMap: update(showMap) });

  const calm = useReducedMotion();
  const [flash, setFlash] = useState<{ offset: number; n: number } | null>(null);
  const zones = useMemo(() => listZones(bands), [bands]);
  const continents = useMemo(() => [ALL, ...[...new Set(zones.map((zone) => zone.continent))].sort()], [zones]);
  const needle = query.trim().toLowerCase();
  const textHit = (zone: (typeof zones)[number]) =>
    needle === "" ||
    `${zone.city} ${zone.zoneName} ${zone.countryName} ${zone.countryCode}`.toLowerCase().includes(needle);
  // Filtering dims instead of removing, so columns never reflow while typing.
  const matches = (zone: (typeof zones)[number]) => (continent === ALL || zone.continent === continent) && textHit(zone);
  const filtering = needle !== "" || continent !== ALL;
  const matched = zones.filter(matches).length;

  // A map pick brings its column into view and flashes it briefly.
  const pickFromMap = (offset: number | null) => {
    onSelectOffset(offset);
    if (offset === null) return;
    setFlash({ offset, n: Date.now() });
    requestAnimationFrame(() =>
      document.getElementById(`mosaic-col-${offset}`)?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "nearest", inline: "center" }),
    );
  };

  const columns = bands.map((band) => ({
    band,
    arrival: Date.parse(band.arrivalUtc),
    tiles: zones.filter((zone) => zone.offsetMinutes === band.offsetMinutes),
  }));
  const active = bands.find((band) => band.offsetMinutes === (hovered ?? selectedOffset));

  return (
    <div className={styles.mosaic}>
      <div className={styles.toolbar}>
        <label className={styles.field}>
          <span>Search zone, city or country</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="e.g. Santiago, Japan, Kolkata" />
        </label>
        <label className={styles.field}>
          <span>Continent</span>
          <select value={continent} onChange={(event) => setContinent(event.target.value)}>
            {continents.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </label>
        <button type="button" className={styles.button} aria-pressed={showMap} onClick={() => setShowMap((value) => !value)}>
          {showMap ? "Hide map" : "Show map"}
        </button>
        <p className={styles.count} role="status">
          {filtering ? `${matched} of ${zones.length} zones match` : `${zones.length} zones shown`}
        </p>
      </div>

      <AnimatePresence initial={false}>
        {showMap && (
          <m.div
            key="map"
            style={{ overflow: "hidden" }}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: EASE_OUT }}
          >
            <WaveMap
              className={styles.mapCompact}
              bands={bands}
              at={at}
              year={year}
              viewerOffset={viewerOffset}
              nextOffset={nextOffset}
              selected={selectedOffset}
              onSelect={pickFromMap}
              onPreview={onPreview}
            />
          </m.div>
        )}
      </AnimatePresence>

      <div className={styles.scroller} role="region" aria-label="Mosaic of time zones, one column per offset" tabIndex={0}>
        <div className={styles.columns}>
          {columns.map(({ band, arrival, tiles }) => {
            const crossed = isCrossed(arrival, at);
            return (
              <div role="group"
                key={band.offsetMinutes}
                id={`mosaic-col-${band.offsetMinutes}`}
                className={cn(
                  styles.column,
                  band.offsetMinutes === viewerOffset && styles.columnViewer,
                  band.offsetMinutes === nextOffset && styles.columnNext,
                  band.offsetMinutes === selectedOffset && styles.columnSelected,
                )}
                aria-label={`${band.offsetLabel}, ${band.places.length} zones`}
              >
                {flash?.offset === band.offsetMinutes && (
                  <m.span
                    key={flash.n}
                    className={styles.columnFlash}
                    aria-hidden="true"
                    initial={{ opacity: calm ? 0 : 0.9 }}
                    animate={{ opacity: 0 }}
                    transition={{ duration: 1.1, ease: "easeOut" }}
                  />
                )}
                <button
                  type="button"
                  className={styles.columnHead}
                  aria-pressed={band.offsetMinutes === selectedOffset}
                  onClick={() => onSelectOffset(band.offsetMinutes === selectedOffset ? null : band.offsetMinutes)}
                  onPointerEnter={() => onPreview(band.offsetMinutes)}
                  onPointerLeave={() => onPreview(null)}
                >
                  <span>{shortOffset(band.offsetMinutes)}</span>
                  <small>{crossed ? "✓" : ""}{band.offsetMinutes === viewerOffset ? " You" : ""}{band.offsetMinutes === nextOffset ? " Next" : ""}</small>
                </button>
                <div className={styles.tiles}>
                  {tiles.map((zone, index) => {
                    const hit = needle !== "" && matches(zone);
                    const dim = filtering && !matches(zone);
                    const name = `${zone.city}, ${zone.countryName} — ${zone.offsetLabel}, midnight at ${midnightLabel(arrival, mounted)}${mounted ? "" : " (UTC)"}: ${zoneStatus(arrival, at, year)}`;
                    const live = !calm && isFreshCross(arrival, at);
                    return (
                      <m.button
                        key={zone.zoneName}
                        type="button"
                        title={name}
                        aria-label={name}
                        aria-pressed={zone.zoneName === selectedZone}
                        style={{ "--flag": `url(${flagSrc(zone.countryCode)})` } as CSSProperties}
                        className={cn(
                          styles.tile,
                          crossed && styles.tileCrossed,
                          band.offsetMinutes === nextOffset && styles.tileNext,
                          hit && styles.tileHit,
                          zone.zoneName === selectedZone && styles.tileChosen,
                        )}
                        initial={false}
                        animate={{ scale: hit ? 1.18 : 1, opacity: dim ? 0.18 : 1 }}
                        transition={{ duration: 0.2, ease: EASE_OUT }}
                        onClick={() => {
                          onSelectOffset(band.offsetMinutes);
                          onSelectZone(zone.zoneName === selectedZone ? null : zone.zoneName);
                        }}
                      >
                        {/* Two faces on one flipper: muted front, emerald back with a check. The ripple runs down the column. */}
                        <m.span
                          className={styles.flipper}
                          initial={false}
                          animate={{ rotateY: crossed ? 180 : 0 }}
                          transition={live ? { duration: 0.5, delay: Math.min(index * 0.02, 0.4), ease: EASE_OUT } : { duration: 0 }}
                        >
                          <span className={cn(styles.face, styles.faceFront)}>
                            <span className={styles.art} />
                          </span>
                          <span className={cn(styles.face, styles.faceBack)}>
                            <span className={styles.art} />
                          </span>
                        </m.span>
                      </m.button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <ul className={styles.legend} aria-label="Mosaic legend">
        <li><span className={cn(styles.tileKey, styles.tileCrossed)} aria-hidden="true" /> ✓ Already in {year}</li>
        <li><span className={cn(styles.tileKey, styles.tileNext)} aria-hidden="true" /> Next band</li>
        <li><span className={cn(styles.tileKey, styles.tileHit)} aria-hidden="true" /> Search match</li>
        <li><span className={cn(styles.swatch, styles.swatchViewer)} aria-hidden="true" /> Your midnight</li>
      </ul>
      <ZoneStrip band={active} at={at} year={year} mounted={mounted} pinned={hovered === null || hovered === selectedOffset} />
      {selectedZone && (
        <p className={styles.zoneCard}>
          Selected zone: <code>{selectedZone}</code>
        </p>
      )}
    </div>
  );
}
