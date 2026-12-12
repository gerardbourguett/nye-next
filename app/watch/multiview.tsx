"use client";

import { embedUrl, MAX_SCREENS, type MultiviewState, optionKey, providerName, providerUrl, streamHost, type StreamOption } from "@/lib/streams/domain";
import { cn } from "@/lib/utils";
import styles from "@/components/streams/surface.module.css";
import { placeOf, StatusBadge, type Browser, type LiveMap } from "./room-parts";
import { ChannelPlayer } from "./channel-player";
import { StreamVideo } from "./stream-video";

/** Two columns only when each holds a Twitch player at its 400-pixel minimum; otherwise screens stack. */
const TWO_COLUMNS = 820;
const GAP = 4;

/** Single or multiview, and what multiview is doing now. */
export function ScreenBar({ multi, playable, place, waiting, onMulti, onLoadAll }: {
  multi: boolean;
  /** Streams of this slot a screen can play. */
  playable: number;
  /** Where the sound comes from, in multiview. */
  place: string | null;
  /** Multiview screens not loaded yet. */
  waiting: number;
  onMulti: (on: boolean) => void;
  onLoadAll: () => void;
}) {
  return <div className={styles.screenBar}>
    <div role="group" aria-label="Screens" className={styles.segmented}>
      <button type="button" aria-pressed={!multi} onClick={() => onMulti(false)}>Single</button>
      <button type="button" aria-pressed={multi} disabled={playable < 2} aria-describedby={multi ? undefined : "multiview-hint"}
        onClick={() => onMulti(true)}>Multiview</button>
    </div>
    {multi
      ? <p className={styles.screenStatus} role="status">Sound from <strong>{place}</strong></p>
      : <p id="multiview-hint" className={styles.screenStatus}>
        {playable >= 2 ? `Watch up to ${Math.min(playable, MAX_SCREENS)} streams of this hour at once.` : "Multiview needs two or more streams this hour that play here."}
      </p>}
    {multi && waiting > 1 && <button type="button" className={styles.button} onClick={onLoadAll}>Load all players</button>}
  </div>;
}

/**
 * Up to four screens of this slot, each loaded on its own click (or "Load all"). Every screen starts playing once
 * loaded and only the one with sound is unmuted: providers take mute as an embed setting, so moving the sound
 * reloads those two players (live streams lose nothing). HLS and DASH screens switch sound in place.
 */
export function Screens({ slotId, state, options, live, browser, width, onLoad, onSound, onRemove }: {
  slotId: string;
  state: MultiviewState;
  options: StreamOption[];
  live: LiveMap;
  browser: Browser | null;
  width: number;
  onLoad: (key: string) => void;
  onSound: (key: string) => void;
  onRemove: (key: string) => void;
}) {
  const shown = state.keys.flatMap((key) => options.filter((option) => optionKey(option) === key));
  const columns = width >= TWO_COLUMNS && shown.length > 1 ? 2 : 1;
  const half = columns === 2 ? (width - GAP) / 2 : width;
  return <div className={styles.multi} data-count={shown.length} data-columns={columns}>
    {shown.map((option) => {
      const key = optionKey(option);
      const sound = key === state.audio;
      // Three screens on two columns: the one with sound spans both.
      const tileWidth = columns === 2 && !(shown.length === 3 && sound) ? half : width;
      return <Screen key={key} slotId={slotId} option={option} sound={sound} loaded={state.loaded.includes(key)} info={live[key]} browser={browser}
        width={tileWidth} removable={shown.length > 1} onLoad={() => onLoad(key)} onSound={() => onSound(key)} onRemove={() => onRemove(key)} />;
    })}
  </div>;
}

function Screen({ slotId, option, sound, loaded, info, browser, width, removable, onLoad, onSound, onRemove }: {
  slotId: string;
  option: StreamOption;
  sound: boolean;
  loaded: boolean;
  info: LiveMap[string] | undefined;
  browser: Browser | null;
  width: number;
  removable: boolean;
  onLoad: () => void;
  onSound: () => void;
  onRemove: () => void;
}) {
  const place = placeOf(option);
  const direct = option.provider === "hls" || option.provider === "dash" ? option.provider : null;
  const fits = browser !== null && (option.provider === "twitch"
    ? width >= 400 && browser.secure && /^[a-zA-Z0-9.-]+$/.test(browser.hostname) : width >= 200);
  const play = { muted: !sound };
  return <section className={cn(styles.tile, sound && styles.tileSound)} aria-label={`${place} screen`}>
    {/* Above the player, never over it: the providers keep their own controls in the corners. */}
    <div className={styles.tileBar}>
      <span className={styles.tilePlace}>{place}</span>
      <button type="button" className={styles.tileButton} aria-pressed={sound} onClick={onSound}
        aria-label={`${sound ? "Sound on" : "Sound here"}: ${place}`} title={sound ? "Sound is from this screen" : "Play sound from this screen"}>
        {sound ? "Sound on" : "Sound here"}
      </button>
      {removable && <button type="button" className={styles.tileButton} onClick={onRemove} aria-label={`Remove ${place}`}
        title="Remove from the view">Remove</button>}
    </div>
    <div className={styles.player}>
      {loaded && fits && browser
        ? direct ? <StreamVideo kind={direct} url={option.id} label={option.label} play={play} />
          : option.provider === "youtube_channel" ? <ChannelPlayer slotId={slotId} option={option} play={play} />
          // Keyed by sound: the provider reads mute only when the player loads.
          : <iframe key={sound ? "sound" : "muted"} src={embedUrl(option, browser.hostname, play)}
            title={`${option.label} on ${providerName(option.provider)}${sound ? "" : " (muted)"}`}
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
        : <div className={cn(styles.playerMessage, info?.thumbnail && fits && styles.poster)}>
          {info?.thumbnail && fits &&
            // eslint-disable-next-line @next/next/no-img-element -- the provider's own live preview, shown until the player loads
            <img className={styles.posterImage} src={info.thumbnail} alt="" referrerPolicy="no-referrer" />}
          <p>{option.label} · <StatusBadge info={info} /></p>
          {fits
            ? <button type="button" className={cn(styles.button, styles.primary)} onClick={onLoad}>Load {providerName(option.provider)} player</button>
            : direct ? <p>This screen is too narrow for the player.</p>
              : <a className={styles.button} href={providerUrl(option)} target="_blank" rel="noopener noreferrer">Open on {providerName(option.provider)}</a>}
          {fits && <p className={styles.tileNote}>Loading connects your browser to {direct ? streamHost(option) : providerName(option.provider)}.</p>}
        </div>}
    </div>
  </section>;
}
