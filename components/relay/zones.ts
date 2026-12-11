import type { RelayBand } from "@/data/relay";
import { LOCALE } from "@/lib/locale";

export function flagSrc(countryCode: string): string {
  return `/flags/4x3/${countryCode.toLowerCase()}.svg`;
}

/** "+5:45", "−3", "+0": compact offset for tight labels. */
export function shortOffset(offsetMinutes: number): string {
  const abs = Math.abs(offsetMinutes);
  const minutes = abs % 60;
  const sign = offsetMinutes < 0 ? "−" : "+";
  return `${sign}${Math.floor(abs / 60)}${minutes ? `:${String(minutes).padStart(2, "0")}` : ""}`;
}

/** Deterministic (server = client) instant label. */
export function formatUtc(ms: number): string {
  return `${new Date(ms).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

/** The viewer's own clock label, only valid after mount. */
export function formatLocal(ms: number): string {
  return new Date(ms).toLocaleString(LOCALE, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** What the relay views paint: one shared instant, viewer and selection. */
export type Moment = {
  bands: RelayBand[];
  year: number;
  /** Painted instant (ms), `null` until mounted. */
  at: number | null;
  /** True once the viewer's own timezone is known (after mount). */
  mounted: boolean;
  viewerOffset: number | undefined;
  /** Offset of the first band that has not crossed yet. */
  nextOffset: number | undefined;
  selectedOffset: number | null;
  onSelectOffset: (offset: number | null) => void;
};

export function isCrossed(arrivalMs: number, at: number | null): boolean {
  return at !== null && arrivalMs <= at;
}

export function zoneStatus(arrivalMs: number, at: number | null, year: number): string {
  if (at === null) return "status unknown";
  return arrivalMs <= at ? `already in ${year}` : "not yet";
}

export function midnightLabel(arrivalMs: number, mounted: boolean): string {
  return mounted ? formatLocal(arrivalMs) : formatUtc(arrivalMs);
}

/** A crossing within this much simulated time of the painted instant is "live" and animates; older ones snap. */
export const SNAP_MS = 30 * 60_000;

/** True when a band crossed just now (not long ago, e.g. before a scrubber jump). */
export function isFreshCross(arrivalMs: number, at: number | null): boolean {
  return at !== null && at >= arrivalMs && at - arrivalMs <= SNAP_MS;
}
