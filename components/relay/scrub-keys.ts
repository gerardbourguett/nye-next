import type { KeyboardEvent } from "react";

export const SCRUB_HINT =
  "Arrow keys jump to the previous or next crossing. Page Up and Page Down move an hour; Shift with an arrow moves a minute.";

/**
 * Keyboard use for a minute-precise range over many hours: arrows jump between
 * crossings, Page keys move an hour, Shift+arrow keeps the native one-minute
 * step, Home and End stay native. `arrivals` are the crossing instants.
 */
export function onScrubKey(
  event: KeyboardEvent<HTMLInputElement>,
  { value, lo, hi, arrivals, set }: { value: number; lo: number; hi: number; arrivals: readonly number[]; set: (value: number) => void },
) {
  if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
  const forward = event.key === "ArrowRight" || event.key === "ArrowUp";
  const backward = event.key === "ArrowLeft" || event.key === "ArrowDown";
  if (forward) set(Math.min(hi, arrivals.filter((arrival) => arrival > value).sort((a, b) => a - b)[0] ?? hi));
  else if (backward) set(Math.max(lo, arrivals.filter((arrival) => arrival < value).sort((a, b) => b - a)[0] ?? lo));
  else if (event.key === "PageUp") set(Math.min(hi, value + 3_600_000));
  else if (event.key === "PageDown") set(Math.max(lo, value - 3_600_000));
  else return;
  event.preventDefault();
}
