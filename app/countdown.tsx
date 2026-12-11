"use client";

import NumberFlow from "@number-flow/react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { SiteHeader } from "@/components/site-header";
import { SimulationNotice } from "@/components/simulation-notice";
import { AroundTheWorld } from "@/components/streams/around-the-world";
import type { RelayBand } from "@/data/relay";
import { dialWindowStartUtc, editionClass, editionYear, localDialStart } from "@/lib/edition";
import { simulationHref, simulationQuery, type Simulation } from "@/lib/relay-clock";
import { cn } from "@/lib/utils";
import { useClock } from "@/lib/use-clock";

// The dial is its own chunk: it loads only when the window opens.
const RelayDial = dynamic(() => import("@/components/relay/relay-dial").then((module) => module.RelayDial), {
  ssr: false,
  // Holds the dial's square while its chunk loads, so the page does not jump.
  loading: () => <div aria-hidden className="aspect-square w-full" />,
});

type CountdownState = {
  /** The edition being counted down to, re-derived on every tick. */
  year: number;
  /** The viewer's own midnight has passed while the wave is still crossing. */
  arrived: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  /** Elapsed fraction of the start -> target window, clamped to 0..1. */
  progress: number;
};

// Both anchors are local-time calendar dates: the countdown targets the
// viewer's own new year, not UTC. Only read inside effects, so the server and
// client markup can't disagree.
function readCountdown(now: number): CountdownState {
  const year = editionYear(now);
  const start = new Date(year - 1, 0, 1, 0, 0, 0, 0).getTime();
  const target = new Date(year, 0, 1, 0, 0, 0, 0).getTime();
  const totalSeconds = Math.max(0, Math.floor((target - now) / 1000));

  return {
    year,
    arrived: now >= target,
    days: Math.floor(totalSeconds / 86_400),
    hours: Math.floor((totalSeconds % 86_400) / 3_600),
    minutes: Math.floor((totalSeconds % 3_600) / 60),
    seconds: totalSeconds % 60,
    progress: Math.min(1, Math.max(0, (now - start) / (target - start))),
  };
}

export function Countdown({
  initialYear,
  simulation,
  bands,
}: {
  initialYear: number;
  simulation: Simulation | null;
  /** Crossings for `initialYear`, sent only near the wave; null otherwise. */
  bands: RelayBand[] | null;
}) {
  const router = useRouter();
  const nowRef = useRef<number | null>(null);
  // null until mounted, so the first client render matches the server output.
  const now = useClock(simulation);
  const countdown = now === null ? null : readCountdown(now);
  // A preview carries its simulated instant to the other pages.
  const carry = (path: string) => (simulation ? simulationHref(now ?? simulation.at, simulation.speed, path) : path);

  // A tab opened before the data window gets no bands from the server. Once the window opens, ask again: a small
  // random delay first (so open tabs do not all hit the server in the same second), then a few retries with
  // backoff, because the server's clock can trail the device's. It stops when the bands arrive, the window closes
  // (the edition moves on) or the attempts run out.
  useEffect(() => {
    nowRef.current = now;
  });
  const year0 = countdown?.year;
  const waiting = now !== null && year0 !== undefined && bands === null && now >= dialWindowStartUtc(year0);
  const speed = simulation?.speed;
  const previewing = simulation !== null;
  useEffect(() => {
    if (!waiting) return;
    // A preview moves its own clock, so it needs no jitter; the real page spreads its first attempt over 20 s.
    const delays = [previewing ? 0 : Math.random() * 20_000, 15_000, 30_000, 60_000, 60_000];
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout>;
    const run = () => {
      const current = nowRef.current;
      if (previewing && current !== null) router.replace(simulationHref(current, speed ?? 1, "/"), { scroll: false });
      else router.refresh();
      attempt += 1;
      if (attempt < delays.length) timer = setTimeout(run, delays[attempt]);
    };
    timer = setTimeout(run, delays[0]);
    return () => clearTimeout(timer);
  }, [waiting, previewing, speed, router]);

  // The viewer's own Dec 31 until the wave ends (the edition changes then).
  const showDial = now !== null && countdown !== null && bands !== null && bands.length > 0 && initialYear === countdown.year && now >= localDialStart(countdown.year);
  const rowHref = (offset: number) => `${carry("/road-to")}#crossing-${offset}`;

  const units = [
    { label: "Days", value: countdown?.days },
    { label: "Hours", value: countdown?.hours },
    { label: "Minutes", value: countdown?.minutes },
    { label: "Seconds", value: countdown?.seconds },
  ];

  const percent = (countdown?.progress ?? 0) * 100;
  const year = countdown?.year ?? initialYear;
  const ctaClass = "inline-flex min-h-11 items-center gap-2 rounded-full border px-5 text-sm font-semibold transition-colors";

  return (
    <>
    <SiteHeader year={year} current="home" query={simulation ? simulationQuery(now ?? simulation.at, simulation.speed) : undefined} />
    <main data-dial-bands={bands?.length ?? 0} className={cn(editionClass(year), "relative flex flex-1 flex-col items-center gap-12 overflow-hidden px-6 pt-16 pb-20")}>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          backgroundImage:
            "linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage:
            "radial-gradient(ellipse at center, black, transparent 70%)",
          WebkitMaskImage:
            "radial-gradient(ellipse at center, black, transparent 70%)",
        }}
      />

      {simulation && <SimulationNotice simulation={simulation} now={now} exitHref="/" className="w-full max-w-3xl" />}

      <header className="flex flex-col items-center gap-6 text-center">
        <h1 className="text-6xl font-semibold tracking-tighter text-balance sm:text-8xl">
          #{year}
          <span className="text-(--edition-strong)">Live</span>
        </h1>
        <p className="max-w-xl text-balance text-sm text-muted-foreground">
          Follow the countdown to January 1, {year}, and watch midnight cross every timezone.
        </p>
        {countdown?.arrived && (
          <p role="status" className="text-lg text-balance">
            It&rsquo;s {year} here. Midnight is still crossing the planet.
          </p>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          <Link href={carry("/watch")} className={cn(ctaClass, "border-foreground bg-foreground text-background hover:bg-foreground/85")}>
            Enter the viewing room →
          </Link>
          <Link href={carry("/road-to")} className={cn(ctaClass, "hover:bg-muted")}>
            See the relay →
          </Link>
        </div>
      </header>

      <div
        role="timer"
        aria-label={`Remaining time until January 1, ${year}`}
        className="grid w-full max-w-3xl grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-4"
      >
        {units.map((unit) => (
          <div
            key={unit.label}
            className="flex flex-col items-center gap-3 bg-background px-4 py-8 sm:py-10"
          >
            <span className="text-5xl font-medium tracking-tighter tabular-nums sm:text-6xl">
              {/* Dashes until the clock is read, rather than a zero that is not true. */}
              {unit.value === undefined ? (
                <span aria-hidden="true" className="text-muted-foreground">––</span>
              ) : (
                <NumberFlow value={unit.value} format={{ minimumIntegerDigits: 2 }} />
              )}
            </span>
            <span className="text-[0.7rem] tracking-[0.2em] text-muted-foreground uppercase">
              {unit.label}
            </span>
          </div>
        ))}
      </div>

      <div className="w-full max-w-3xl">
        <div className="mb-3 flex items-baseline justify-between text-xs tracking-[0.2em] text-muted-foreground uppercase">
          <span>{year - 1}</span>
          {/* Six decimals: the last one moves every second (a year is ~31.5 million seconds), so the
              digits still roll each tick but stay readable instead of churning past the eye. */}
          {countdown ? (
            <NumberFlow
              className="tabular-nums font-black"
              value={percent}
              locales="en-US"
              format={{ minimumFractionDigits: 6, maximumFractionDigits: 6 }}
              suffix="%"
            />
          ) : (
            <span aria-hidden="true" className="font-black">––%</span>
          )}
          <span>{year}</span>
        </div>
        <div
          role="progressbar"
          aria-label={`Progress of the year ${year - 1}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(percent)}
          className="h-1 w-full overflow-hidden rounded-full bg-border"
        >
          <div
            className="h-full rounded-full bg-(--edition-strong) transition-[width] duration-1000 ease-linear"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      {showDial && (
        <section aria-labelledby="home-dial-heading" className="w-full max-w-3xl">
          <h2 id="home-dial-heading" className="mb-1 text-2xl font-semibold tracking-tight">
            Midnight is crossing the planet
          </h2>
          <p className="mb-6 text-sm text-muted-foreground">
            Each dot is a place; it fills when its midnight passes. Select a band to find it in the relay.
          </p>
          <RelayDial bands={bands} year={initialYear} now={now} rowHref={rowHref} />
        </section>
      )}

      <AroundTheWorld now={now} simulation={simulation} />
    </main>
    </>
  );
}
