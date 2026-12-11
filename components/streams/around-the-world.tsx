"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { LOCALE } from "@/lib/locale";
import { simulationQuery, type Simulation } from "@/lib/relay-clock";
import { activeSlot, decodeSlots, optionKey, providerName, type Slot, type StreamOption } from "@/lib/streams/domain";
import { watchHref } from "@/lib/streams/relay-link";
import { cityFromZoneName } from "@/lib/zones";

const REFRESH_MS = 60_000;
const UP_NEXT = 3;

type Load = { slots: Slot[] } | { error: true } | null;

function time(iso: string, now: number) {
  const date = new Date(iso);
  const sameDay = date.toDateString() === new Date(now).toDateString();
  return date.toLocaleString(LOCALE, {
    ...(!sameDay && { month: "short", day: "numeric" }),
    hour: "numeric",
    minute: "2-digit",
  });
}

const place = (option: StreamOption) => (option.zone ? cityFromZoneName(option.zone) : null);

/**
 * The home page's window on the broadcast, after the "around the world" New Year specials: which
 * places the schedule has on now and next, each linking into the viewing room. It reads the same
 * published schedule as /watch and says only what the schedule says: a slot is "on the schedule
 * now", never "live", because only the room asks the providers. `now` is the page's (real or
 * preview) clock and is null before mount, so nothing here renders on the server.
 */
export function AroundTheWorld({ now, simulation }: { now: number | null; simulation: Simulation | null }) {
  const [load, setLoad] = useState<Load>(null);
  const nowRef = useRef(now);
  useEffect(() => {
    nowRef.current = now;
  });
  const mounted = now !== null;
  const simulated = simulation !== null;

  const refresh = useCallback(async (signal: AbortSignal) => {
    try {
      const current = nowRef.current;
      const query = simulated && current !== null ? `?${new URLSearchParams({ at: new Date(current).toISOString() })}` : "";
      const response = await fetch(`/watch/schedule${query}`, { credentials: "omit", signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]) });
      if (!response.ok) throw new Error("Unavailable");
      const value: unknown = await response.json();
      if (!value || typeof value !== "object" || !("slots" in value)) throw new Error("Invalid schedule");
      if (!signal.aborted) setLoad({ slots: decodeSlots(value.slots).filter((slot) => slot.published) });
    } catch {
      // Keep the last good schedule through a failed refresh; only say "unavailable" when there is none.
      if (!signal.aborted) setLoad((previous) => (previous && "slots" in previous ? previous : { error: true }));
    }
  }, [simulated]);

  useEffect(() => {
    if (!mounted) return;
    const controller = new AbortController();
    void refresh(controller.signal);
    const timer = setInterval(() => void refresh(controller.signal), REFRESH_MS);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [mounted, refresh]);

  const preview = simulation && now !== null ? simulationQuery(now, simulation.speed) : undefined;
  const room = preview ? `/watch?${preview}` : "/watch";
  const slots = load && "slots" in load ? load.slots : null;
  const current = slots && now !== null ? activeSlot(slots, now) : undefined;
  const next = slots && now !== null ? slots.filter((slot) => Date.parse(slot.starts_at) > now).slice(0, UP_NEXT) : [];

  return (
    <section aria-labelledby="world-heading" className="w-full max-w-3xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b pb-4">
        <div>
          <h2 id="world-heading" className="font-display text-4xl font-extrabold tracking-tight uppercase">Around the world</h2>
          <p className="mt-1 text-sm text-muted-foreground">Streams from the places crossing midnight, as scheduled for vanderfondi&rsquo;s broadcast.</p>
        </div>
        <Link href={room} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline-offset-[6px] hover:underline">
          Open the viewing room <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>

      {now === null || load === null ? (
        <p className="text-sm text-muted-foreground">Checking the schedule…</p>
      ) : !slots ? (
        <p className="text-sm text-muted-foreground">
          The schedule could not be loaded. It will be checked again in a minute; meanwhile, vanderfondi is on{" "}
          <a className="underline underline-offset-4" href="https://www.twitch.tv/vanderfondi" target="_blank" rel="noopener noreferrer">Twitch</a>.
        </p>
      ) : (
        <div className="flex flex-col gap-8">
          {current ? (
            <div>
              <p className="mb-3 text-xs tracking-[0.2em] text-muted-foreground uppercase">
                On the schedule now · {current.title} · until {time(current.ends_at, now)}
              </p>
              <ul className="grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2">
                {current.options.map((option) => (
                  <li key={optionKey(option)} className="bg-background">
                    <Link
                      href={watchHref({ slotId: current.id, key: optionKey(option) }, preview)}
                      className="group flex h-full flex-col gap-1 p-5 transition-colors hover:bg-muted"
                    >
                      {/* The spaces keep the link's accessible name readable ("From Sydney Harbour view…"). */}
                      <span className="text-xs tracking-[0.2em] text-muted-foreground uppercase">{place(option) ? "From" : "Stream"}</span>{" "}
                      <span className="font-display text-3xl leading-none font-extrabold uppercase">{place(option) ?? option.label}</span>{" "}
                      <span className="mt-2 text-sm">
                        {place(option) && <>{option.label} · </>}
                        <span className="text-muted-foreground">{providerName(option.provider)}</span>
                      </span>{" "}
                      <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-(--edition-text) group-hover:underline">
                        Watch in the room <ArrowRight size={14} aria-hidden="true" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-sm">
              {next.length ? "Nothing is on the schedule right now." : "No programming is published yet."}{" "}
              <span className="text-muted-foreground">
                The broadcast is on{" "}
                <a className="underline underline-offset-4" href="https://www.twitch.tv/vanderfondi" target="_blank" rel="noopener noreferrer">twitch.tv/vanderfondi</a>.
              </span>
            </p>
          )}

          {next.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs tracking-[0.2em] text-muted-foreground uppercase">Up next</h3>
              <ol className="divide-y border-y">
                {next.map((slot) => {
                  const places = [...new Set(slot.options.map(place).filter(Boolean))];
                  return (
                    <li key={slot.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3">
                      <time dateTime={slot.starts_at} className="w-36 shrink-0 text-sm tabular-nums">{time(slot.starts_at, now)}</time>
                      <span className="font-medium">{slot.title}</span>
                      {places.length > 0 && <span className="text-sm text-muted-foreground">{places.join(" · ")}</span>}
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
