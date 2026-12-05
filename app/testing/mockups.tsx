"use client";

import { AnimatePresence, LazyMotion, MotionConfig, m, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import type { RelayBand } from "@/data/relay";
import { resolveRolloverArrival } from "@/data/relay";
import { type Simulation } from "@/lib/relay-clock";
import { useClock } from "@/lib/use-clock";
import { Dial } from "@/components/relay/dial";
import { onScrubKey, SCRUB_HINT } from "@/components/relay/scrub-keys";
import { isFreshCross } from "@/components/relay/zones";
import { EASE_OUT } from "./motion-bits";
import { ALL, Mosaic, type MosaicUi } from "./mosaic";
import { WaveMap } from "@/components/relay/wave-map";
import { ZoneStrip } from "@/components/relay/zone-strip";
import { formatLocal, formatUtc, isCrossed, type Moment } from "@/components/relay/zones";
import styles from "./mockups.module.css";

const PANEL = {
  enter: (direction: number) => ({ opacity: 0, x: direction * 28 }),
  show: { opacity: 1, x: 0 },
  exit: (direction: number) => ({ opacity: 0, x: direction * -28 }),
};
const loadFeatures = () => import("./motion-features").then((module) => module.default);
const PLAY_MS = 24_000;
const MARGIN_MS = 2 * 3_600_000;

const VIEWS = [
  {
    id: "wave",
    label: "A · The wave",
    kind: "With a map",
    caption:
      "Evaluating: does geography make the wave legible at a glance? Hypothesis: the map is the most intuitive way to see where midnight is, but small island zones and dense offsets are hard to hit, so the zone list lives in a strip below.",
  },
  {
    id: "dial",
    label: "B · The dial",
    kind: "No map",
    caption:
      "Evaluating: a clock-like, map-free view where every IANA zone is one dot and the wave is a sweeping hand. Hypothesis: it shows how uneven the bands are (some hold one zone, some about fifty) and works at any size, but loses geography.",
  },
  {
    id: "mosaic",
    label: "C · The mosaic",
    kind: "No map, optional map",
    caption:
      "Evaluating: a dense, searchable grid with one flag tile per zone, plus a toggle for a compact map on top. Hypothesis: best for finding a specific place and for scanning every zone at once; the hybrid shows whether a small map adds enough orientation.",
  },
] as const;
type ViewId = (typeof VIEWS)[number]["id"];

export function Mockups({
  bands,
  year,
  simulation,
}: {
  bands: RelayBand[];
  year: number;
  simulation: Simulation | null;
}) {
  const clock = useClock(simulation);
  const [scrub, setScrub] = useState<number | null>(null);
  const [view, setView] = useState<ViewId>("wave");
  const [direction, setDirection] = useState(1);
  const [mosaicUi, setMosaicUi] = useState<MosaicUi>({ query: "", continent: ALL, showMap: false });
  const [playing, setPlaying] = useState(false);
  const [playSpeed, setPlaySpeed] = useState(1);
  const calm = useReducedMotion();
  const [selectedOffset, setSelectedOffset] = useState<number | null>(null);
  const [selectedZone, setSelectedZone] = useState<string | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // The clock is null until mount, so everything derived from the browser's
  // timezone (viewer offset, local labels) is too: server and first client
  // render match.
  const mounted = clock !== null;
  const viewerOffset = useMemo(() => {
    if (!mounted) return undefined;
    try {
      return resolveRolloverArrival(Intl.DateTimeFormat().resolvedOptions().timeZone, year).offsetMinutes;
    } catch {
      return undefined;
    }
  }, [mounted, year]);

  const arrivals = useMemo(() => bands.map((band) => Date.parse(band.arrivalUtc)), [bands]);
  const first = Math.min(...arrivals);
  const last = Math.max(...arrivals);
  const lo = first - MARGIN_MS;
  const hi = last + MARGIN_MS;
  const at = scrub ?? clock;

  // "Play the night": advance the scrubbed instant from the first midnight to the last.
  const scrubRef = useRef<number | null>(null);
  useEffect(() => {
    scrubRef.current = scrub;
  }, [scrub]);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let previous = performance.now();
    const tick = (now: number) => {
      const delta = now - previous;
      previous = now;
      const from = scrubRef.current ?? lo;
      const to = Math.min(hi, Math.round((from + (delta * (hi - lo) * playSpeed) / PLAY_MS) / 60_000) * 60_000);
      if (to !== from) {
        scrubRef.current = to;
        setScrub(to);
      }
      if (to >= hi) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, playSpeed, lo, hi]);
  const togglePlay = () => {
    if (playing) return setPlaying(false);
    if (scrub === null || scrub >= hi || scrub < lo) setScrub(lo);
    setPlaying(true);
  };
  const next = at === null ? undefined : bands.find((band) => Date.parse(band.arrivalUtc) > at);

  const select = (offset: number | null) => {
    setSelectedOffset(offset);
    setSelectedZone(null);
  };
  const moment: Moment = {
    bands,
    year,
    at,
    mounted,
    viewerOffset,
    nextOffset: next?.offsetMinutes,
    selectedOffset,
    onSelectOffset: (offset) => {
      // A zone belongs to its band: a new band drops it. Dots and tiles select the band first, then the zone.
      setSelectedOffset(offset);
      setSelectedZone(null);
    },
  };
  const wavePicked = bands.find((band) => band.offsetMinutes === (hovered ?? selectedOffset));
  const crossedCount = at === null ? 0 : bands.filter((band) => isCrossed(Date.parse(band.arrivalUtc), at)).length;
  const zoneTotal = bands.reduce((sum, band) => sum + band.places.length, 0);
  const thumb = Math.min(hi, Math.max(lo, at ?? lo));

  const goTo = (id: ViewId) => {
    const delta = VIEWS.findIndex((entry) => entry.id === id) - VIEWS.findIndex((entry) => entry.id === view);
    if (delta !== 0) setDirection(delta > 0 ? 1 : -1);
    setView(id);
  };

  const onTabKey = (event: KeyboardEvent, index: number) => {
    const move =
      event.key === "ArrowRight" ? index + 1 : event.key === "ArrowLeft" ? index - 1 : event.key === "Home" ? 0 : event.key === "End" ? VIEWS.length - 1 : null;
    if (move === null) return;
    event.preventDefault();
    const target = VIEWS[(move + VIEWS.length) % VIEWS.length];
    goTo(target.id);
    tabRefs.current[target.id]?.focus();
  };

  return (
    <MotionConfig reducedMotion="user">
    <LazyMotion features={loadFeatures} strict>
    <main className={styles.root}>
      <div className={styles.container}>
        <header className={styles.header}>
          <p className={styles.banner}>Mockups — not the live relay</p>
          <h1>The road to {year}</h1>
          <p className={styles.lede}>
            Three ways to show the same data: {zoneTotal} IANA zones in {bands.length} offset bands, grouped by the offset each zone
            observes at its own New Year midnight. All three share the clock below, so you compare them at the same instant.
          </p>
        </header>

        <div className={styles.controls}>
          <div className={styles.clockRow}>
            <p className={styles.readout}>
              <output aria-live="off">
                {at === null ? "Loading the clock" : formatUtc(at)}
                {at !== null && mounted && <span> · your time {formatLocal(at)}</span>}
              </output>
              <span className={styles.status}>
                {scrub === null ? (simulation ? `Preview clock ×${simulation.speed}` : "Live clock") : "Scrubbed (clock paused)"}
                {at !== null && ` · ${crossedCount} of ${bands.length} bands in ${year}`}
              </span>
            </p>
            <div className={styles.buttons}>
              <button type="button" className={styles.button} aria-pressed={playing} onClick={togglePlay}>
                {playing ? "Pause the night" : "Play the night"}
              </button>
              <button
                type="button"
                className={styles.button}
                aria-label={`Play speed ${playSpeed}×, change`}
                onClick={() => setPlaySpeed((speed) => (speed === 1 ? 2 : speed === 2 ? 4 : 1))}
              >
                {playSpeed}×
              </button>
              <button type="button" className={styles.button} disabled={scrub === null} onClick={() => {
                  setPlaying(false);
                  setScrub(null);
                }}>
                Back to now
              </button>
              <button type="button" className={styles.button} onClick={() => {
                  setPlaying(false);
                  setScrub(first - 60_000);
                }}>
                Just before the first
              </button>
              <button type="button" className={styles.button} onClick={() => {
                  setPlaying(false);
                  setScrub(last - 60_000);
                }}>
                Just before the last
              </button>
            </div>
          </div>
          <div className={styles.scrubber}>
            <div className={styles.ticks} aria-hidden="true">
              {arrivals.map((arrival, index) => (
                <span key={bands[index].offsetMinutes} className={styles.tick} style={{ left: `${((arrival - lo) / (hi - lo)) * 100}%` }}>
                  <m.i
                    className={styles.tickLit}
                    initial={false}
                    animate={{ scaleY: at !== null && arrival <= at ? 1 : 0, scaleX: at !== null && arrival <= at && isFreshCross(arrival, at) && !calm ? 2 : 1 }}
                    transition={{ duration: at !== null && isFreshCross(arrival, at) ? 0.25 : 0, ease: EASE_OUT }}
                  />
                </span>
              ))}
            </div>
            <input
              type="range"
              className={styles.range}
              aria-label="Time scrubber, first midnight to last"
              min={lo}
              max={hi}
              step={60_000}
              value={thumb}
              disabled={at === null}
              aria-valuetext={at === null ? undefined : formatUtc(thumb)}
              aria-describedby="testing-scrub-hint"
              onKeyDown={(event) =>
                onScrubKey(event, {
                  value: thumb,
                  lo,
                  hi,
                  arrivals,
                  set: (value) => {
                    setPlaying(false);
                    setScrub(value);
                  },
                })
              }
              onChange={(event) => {
                setPlaying(false);
                setScrub(Number(event.target.value));
              }}
            />
          </div>
          <p id="testing-scrub-hint" className={styles.status}>
            {SCRUB_HINT}
          </p>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="Mockups">
          {VIEWS.map((entry, index) => (
            <button
              key={entry.id}
              ref={(node) => {
                tabRefs.current[entry.id] = node;
              }}
              type="button"
              role="tab"
              id={`tab-${entry.id}`}
              aria-selected={view === entry.id}
              aria-controls={`panel-${entry.id}`}
              tabIndex={view === entry.id ? 0 : -1}
              className={styles.tab}
              onClick={() => goTo(entry.id)}
              onKeyDown={(event) => onTabKey(event, index)}
            >
              <span>{entry.label}</span>
              <small>{entry.kind}</small>
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait" initial={false} custom={direction}>
          {VIEWS.filter((entry) => entry.id === view).map((entry) => (
            <m.div
              key={entry.id}
              role="tabpanel"
              id={`panel-${entry.id}`}
              aria-labelledby={`tab-${entry.id}`}
              className={styles.panel}
              custom={direction}
              variants={PANEL}
              initial="enter"
              animate="show"
              exit="exit"
              transition={{ duration: 0.2, ease: EASE_OUT }}
            >
              <p className={styles.caption}>{entry.caption}</p>
              {entry.id === "wave" && (
                <>
                  <WaveMap
                    bands={bands}
                    at={at}
                    year={year}
                    viewerOffset={viewerOffset}
                    nextOffset={moment.nextOffset}
                    selected={selectedOffset}
                    onSelect={select}
                    onPreview={setHovered}
                  />
                  <ZoneStrip band={wavePicked} at={at} year={year} mounted={mounted} pinned={hovered === null || hovered === selectedOffset} />
                  <p className={styles.credit}>Map: Heitordp, Wikimedia Commons (public domain), after the CIA and IANA tzdata.</p>
                </>
              )}
              {entry.id === "dial" && (
                <Dial moment={moment} selectedZone={selectedZone} onSelectZone={setSelectedZone} hovered={hovered} onPreview={setHovered} />
              )}
              {entry.id === "mosaic" && (
                <Mosaic moment={moment} ui={mosaicUi} setUi={setMosaicUi} selectedZone={selectedZone} onSelectZone={setSelectedZone} hovered={hovered} onPreview={setHovered} />
              )}
            </m.div>
          ))}
        </AnimatePresence>
        <p className={styles.sr} role="status">
          {selectedOffset === null ? "" : `Selected ${bands.find((band) => band.offsetMinutes === selectedOffset)?.offsetLabel}`}
        </p>
      </div>
    </main>
    </LazyMotion>
    </MotionConfig>
  );
}
