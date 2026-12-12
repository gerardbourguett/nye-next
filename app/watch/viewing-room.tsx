"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { activeSlot, ageSeconds, capLiveKeys, decodeSlots, embedUrl, HOUR_MS, MAIN_CHANNEL, optionKey, providerName, providerUrl, reconcilePlayback,
  selectedOption, streamHost, type PlaybackState, type Slot, type StreamOption } from "@/lib/streams/domain";
import { SimulationNotice } from "@/components/simulation-notice";
import { readClock, simulationQuery, type Simulation } from "@/lib/relay-clock";
import { cn } from "@/lib/utils";
import styles from "@/components/streams/surface.module.css";
import { ChatPanel, ComingUp, CopyAddress, decodeCountries, localTime, RoomTabs, source, StageRail, StreamInfo, type Browser, type CountryMap,
  type LiveMap } from "./room-parts";
import { StreamVideo } from "./stream-video";

/** `askedFor` is the deep-linked slot id this snapshot was fetched with, if any. */
type Snapshot = { slots: Slot[]; countries: CountryMap; serverNow: number; receivedAt: number; sentAt: number; askedFor: string | null };
const LIVE_POLL_MS = 60_000;
// A preview's time has nothing to do with what the providers report now, so it shows none.
const NO_STATUS: LiveMap = {};

type Selection = NonNullable<PlaybackState["selection"]>;

/** `requested` is a validated deep link (from the relay); it applies once its hour is on. */
export function ViewingRoom({ requested: initialRequest = null, simulation = null }: { requested?: Selection | null; simulation?: Simulation | null }) {
  const simAt = simulation?.at ?? null;
  const speed = simulation?.speed ?? 1;
  // Real time at which the simulated clock started; reset with each simulation.
  const anchor = useRef(0);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [clock, setClock] = useState<number | null>(null);
  const [browser, setBrowser] = useState<Browser | null>(null);
  const [live, setLive] = useState<LiveMap>({});
  const [playback, setPlayback] = useState<PlaybackState>({ selection: null, loadedPlayer: null });
  const [requested, setRequested] = useState<Selection | null>(initialRequest);
  const [linkGone, setLinkGone] = useState(false);
  // Read by the poll so a pending deep link fetches its own slot by id.
  const pendingSlotId = useRef(initialRequest?.slotId ?? null);
  useEffect(() => {
    pendingSlotId.current = requested?.slotId ?? null;
  }, [requested]);
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(false);
  const [width, setWidth] = useState(0);
  const playerColumn = useRef<HTMLDivElement>(null);
  const inflight = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    if (inflight.current) return;
    const controller = new AbortController();
    inflight.current = controller;
    setPending(true);
    try {
      const askedFor = pendingSlotId.current;
      const params = new URLSearchParams(askedFor ? { slot: askedFor } : {});
      const sentAt = Date.now();
      if (simAt !== null) params.set("at", new Date(readClock({ at: simAt, speed }, anchor.current, sentAt)).toISOString());
      const query = params.size ? `?${params}` : "";
      // Default cache mode: `no-store` would add `Cache-Control: no-cache` to the request and ask the CDN to skip its shared copy.
      const response = await fetch(`/watch/schedule${query}`, { credentials: "omit",
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]) });
      if (!response.ok) throw new Error("Unavailable");
      const value: unknown = await response.json();
      if (!value || typeof value !== "object" || !("slots" in value) || !("serverNow" in value) ||
          typeof value.serverNow !== "number" || !Number.isFinite(value.serverNow)) throw new Error("Invalid schedule");
      const slots = decodeSlots(value.slots).filter((slot) => slot.published);
      if (!controller.signal.aborted) {
        // A shared (CDN) answer carries the server's clock from when it was made: age it by the time it has waited.
        setSnapshot({ slots, countries: decodeCountries("countries" in value ? value.countries : undefined), serverNow: value.serverNow + ageSeconds(response.headers.get("age")) * 1_000, receivedAt: Date.now(), sentAt, askedFor });
        setError(false);
      }
    } catch {
      if (!controller.signal.aborted) setError(true);
    } finally {
      if (inflight.current === controller) {
        inflight.current = null;
        if (!controller.signal.aborted) setPending(false);
      }
    }
  }, [simAt, speed]);

  useEffect(() => {
    function mount() {
      anchor.current = Date.now();
      setBrowser({ hostname: window.location.hostname, secure: window.location.protocol === "https:" });
      setClock(Date.now());
      void refresh();
    }
    mount();
    const tick = setInterval(() => setClock(Date.now()), 1_000);
    const poll = setInterval(() => void refresh(), 30_000);
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    if (playerColumn.current) observer.observe(playerColumn.current);
    return () => {
      clearInterval(tick); clearInterval(poll); observer.disconnect();
      inflight.current?.abort(); inflight.current = null;
    };
  }, [refresh]);

  // A preview's `serverNow` is the simulated instant of the moment the request was sent, so it
  // advances from then (not from the response), or each refresh would rewind it by latency x speed.
  const now = snapshot && clock !== null ? snapshot.serverNow + (clock - (simAt !== null ? snapshot.sentAt : snapshot.receivedAt)) * speed : null;
  const stale = snapshot !== null && clock !== null && clock - snapshot.receivedAt > 90_000;
  const slot = snapshot && now !== null && !stale ? activeSlot(snapshot.slots, now) : undefined;
  const option = selectedOption(slot, playback.selection);
  const playerKey = slot && option ? `${slot.id}:${optionKey(option)}` : null;
  // "Next 14 days" only: a deep-linked slot further out is kept for its own
  // notice, not listed as coming up.
  const upcoming = snapshot && now !== null ? snapshot.slots.filter((item) =>
    Date.parse(item.starts_at) > now && Date.parse(item.starts_at) <= now + 14 * 24 * HOUR_MS) : [];
  const ended = snapshot && now !== null && snapshot.slots.some((item) => Date.parse(item.ends_at) <= now);
  // `link` sources are web pages: never embedded, only opened.
  const canEmbed = option && browser && (option.provider === "link" ? false : option.provider !== "twitch" ? width >= 200 :
    width >= 400 && browser.secure && /^[a-zA-Z0-9.-]+$/.test(browser.hostname));
  const direct = option?.provider === "hls" || option?.provider === "dash" ? option.provider : null;
  // A deep link waits for its hour, then becomes the selection (never a load:
  // players still start only on an explicit click). A slot missing from the
  // snapshot may still be beyond its 14-day window, so only a slot that is
  // present and ended, or lost the option, drops the request.
  const requestedSlot = requested && snapshot ? snapshot.slots.find((item) => item.id === requested.slotId) : undefined;
  const requestedOption = requestedSlot?.options.find((item) => optionKey(item) === requested?.key);
  // The server returns a requested slot by id whenever it is still published,
  // so its absence from a snapshot fetched for it means deleted or unpublished.
  if (requested && snapshot?.askedFor === requested.slotId && !requestedSlot) {
    setRequested(null);
    setLinkGone(true);
  }
  if (requested && requestedSlot && now !== null && !stale) {
    if (!requestedOption) {
      setRequested(null);
      setLinkGone(true);
    } else if (Date.parse(requestedSlot.ends_at) <= now) setRequested(null);
    else if (slot?.id === requested.slotId) {
      setRequested(null);
      setPlayback({ selection: requested, loadedPlayer: null });
    }
  }
  const reconciledPlayback = reconcilePlayback(playback, slot, Boolean(canEmbed));
  // Reconcile during render, before an iframe can commit, rather than in a delayed effect.
  // The helper preserves object identity when valid, so this update converges immediately.
  if (reconciledPlayback !== playback) setPlayback(reconciledPlayback);
  const loadedPlayer = reconciledPlayback.loadedPlayer;
  // Ask providers about what is on screen: this slot, the main channel, and
  // the streams in the next cards. Sorted so the CDN can share the answer.
  // A plain string, so the effect below only re-runs when the set changes.
  const liveKeySet = new Set([`twitch:${MAIN_CHANNEL}`]);
  for (const item of [...(slot ? [slot] : []), ...upcoming.slice(0, 12)]) {
    for (const stream of item.options) liveKeySet.add(optionKey(stream));
  }
  // Capped in priority order (main channel, this slot, then cards) before sorting.
  // Stream addresses are keys too, so the cap counts their percent-encoded length.
  const liveKeys = capLiveKeys(liveKeySet).sort().join(",");
  useEffect(() => {
    if (simAt !== null) return;
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await fetch(`/watch/live?${new URLSearchParams({ keys: liveKeys })}`,
          { credentials: "omit", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]) });
        if (!response.ok) throw new Error("Live status unavailable");
        const value: unknown = await response.json();
        if (!value || typeof value !== "object" || !("live" in value) || !value.live || typeof value.live !== "object") {
          throw new Error("Invalid live status");
        }
        setLive(value.live as LiveMap);
      } catch {
        // Unconfirmed is not live: drop old claims so streams read "Scheduled".
        if (!controller.signal.aborted) setLive({});
      }
    };
    void load();
    const interval = setInterval(() => void load(), LIVE_POLL_MS);
    return () => { controller.abort(); clearInterval(interval); };
  }, [liveKeys, simAt]);
  const statuses = simAt !== null ? NO_STATUS : live;
  const info = option ? statuses[optionKey(option)] : undefined;
  const emptyTitle = !snapshot ? error ? "The schedule is unavailable" : "Loading the schedule…" : stale
    ? "Waiting for a fresh schedule" : upcoming.length ? "The next slot is on its way" : ended
      ? "The published schedule has ended" : "No programming published yet";

  const select = (item: StreamOption) => slot && setPlayback({ selection: { slotId: slot.id, key: optionKey(item) }, loadedPlayer: null });

  return <>
    {simulation && <SimulationNotice simulation={simulation} now={now} exitHref="/watch" className={styles.notice} />}
    {linkGone && <p className={styles.notice} role="status">
      The stream in your link is no longer scheduled. Choose from what is on now or coming up.
    </p>}
    {requested && requestedSlot && requestedOption && slot?.id !== requested.slotId && <p className={styles.notice} role="status">
      {requestedOption.label} ({source(requestedOption)}) is scheduled for {localTime(requestedSlot.starts_at)}. It will be selected here when that slot begins.
    </p>}
    {error && <div className={styles.notice} role="status">
      The schedule could not be refreshed. {snapshot && !stale ? "Showing the last received schedule. " : ""}
      Retrying every 30 seconds. <button className={styles.button} disabled={pending} onClick={() => void refresh()}>{pending ? "Refreshing…" : "Try again"}</button>
    </div>}
    <div className={styles.room}>
      <StageRail slot={slot} selectedKey={option ? optionKey(option) : null} live={statuses} onSelect={select}
        countries={snapshot?.countries ?? {}} />
      <section className={styles.stage} aria-label="Player">
        <div className={styles.player} ref={playerColumn}>
          {option && canEmbed && loadedPlayer === playerKey && browser ?
            direct ? <StreamVideo key={playerKey} kind={direct} url={option.id} label={option.label} /> :
              <iframe key={playerKey} src={embedUrl(option, browser.hostname)} title={`${option.label} on ${providerName(option.provider)}`}
                allow="fullscreen; encrypted-media; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /> :
            <div className={cn(styles.playerMessage, info?.thumbnail && styles.poster)}>
              {info?.thumbnail && option && canEmbed &&
                // eslint-disable-next-line @next/next/no-img-element -- the provider's own live preview, shown until the player loads
                <img className={styles.posterImage} src={info.thumbnail} alt="" referrerPolicy="no-referrer" />}
              {!slot && <h2 id="scheduled-now" aria-live="polite">{emptyTitle}</h2>}
              <p>{option ? canEmbed
                ? direct ? `Load the ${providerName(option.provider)} stream, then press play. Loading connects your browser to ${streamHost(option)}, which this site does not run.`
                  : `Load ${providerName(option.provider)}'s player, then press play. Loading connects your browser to ${providerName(option.provider)}.`
                : option.provider === "link" ? `This source cannot be shown inside the room. Open ${streamHost(option)} in a new tab.`
                : option.provider === "twitch" ? "Twitch's player does not fit this window. Open the stream on Twitch, or make the window wider."
                  : "The player does not fit this window. Open the video directly, or make the window wider."
                : !snapshot ? error ? "Please try again shortly. You can still visit vanderfondi on Twitch." : "Checking published slots."
                  : stale ? "Playback is paused here until the schedule can be checked again."
                    : upcoming.length ? `Next: ${upcoming[0].title} · ${localTime(upcoming[0].starts_at)}`
                      : "Nothing else is scheduled in the next 14 days. Follow the relay meanwhile, or check back later."}</p>
              {slot && option && canEmbed && <button className={cn(styles.button, styles.primary)} onClick={() => setPlayback({
                selection: { slotId: slot.id, key: optionKey(option) }, loadedPlayer: playerKey,
              })}>Load {providerName(option.provider)} player</button>}
            </div>}
        </div>
        {slot && option && <StreamInfo option={option} info={info} slot={slot} now={now}
          country={option.zone ? snapshot?.countries[option.zone] : undefined} />}
        <div className={styles.actions}>
          {option && (direct ? <CopyAddress address={option.id} />
            : <a className={cn(styles.button, option.provider === "link" && styles.primary)} href={providerUrl(option)} target="_blank" rel="noopener noreferrer">
              {option.provider === "link" ? `Open ${streamHost(option)}` : `Open on ${providerName(option.provider)}`}</a>)}
          {option && loadedPlayer === playerKey && <button className={styles.button} onClick={() => setPlayback((current) => ({ ...current, loadedPlayer: null }))}>Close player</button>}
          <a className={cn(styles.button, styles.follow)} href={`https://www.twitch.tv/${MAIN_CHANNEL}`} target="_blank" rel="noopener noreferrer">
            Follow {MAIN_CHANNEL}</a>
        </div>
        <RoomTabs slot={slot} upNext={upcoming.slice(0, 3)} />
      </section>
      {/* The room is always dark, so the chat is too. */}
      <ChatPanel option={option} info={info} browser={browser} dark />
    </div>
    <ComingUp upcoming={upcoming} live={statuses} loaded={snapshot !== null}
      preview={simulation ? simulationQuery(now ?? simulation.at, speed) : undefined} />
  </>;
}
