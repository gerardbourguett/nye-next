"use client";

import {
  ArrowUpRight, Check, ChevronDown, Heart, LayoutGrid, MessageSquare, Play, Plus, Radio, Share2, Square, Volume2, VolumeX, X,
} from "lucide-react";
import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";

import { editionClass } from "@/lib/edition";
import { LOCALE } from "@/lib/locale";
import { useClock } from "@/lib/use-clock";
import { cn } from "@/lib/utils";
import styles from "./watch-mockups.module.css";

/*
 * Three layouts for /watch, borrowing the *structure* of familiar streaming sites (where the rail,
 * player, chat and schedule sit) but never their colours, logos or names on screen: the palette is
 * the site's own tokens and the edition accent. Every stream, message and schedule row below is
 * placeholder data, labelled "(mock)": nothing here is the real lineup. Local times are real (Intl).
 */

const VIEWS = [
  {
    id: "channel",
    label: "A · Channel",
    like: "Twitch-style",
    caption:
      "Evaluating: a three-column room (rail, player, chat) where switching streams is one click in the rail. Hypothesis: the most familiar to vanderfondi's Twitch viewers and the best on a desktop second screen; the rail shows the whole hour (1–4 streams) at a glance, but on a phone the chat and rail must stack under the player.",
  },
  {
    id: "stage",
    label: "B · Stage",
    like: "Kick-style",
    caption:
      "Evaluating: a dark, player-first stage with a slim avatar rail, a bold channel strip and tabs for About and Schedule. Hypothesis: the most immersive for the night itself (the room dims around the picture), but the slim rail hides names until hover or focus, so places are harder to scan.",
  },
  {
    id: "theater",
    label: "C · Theater",
    like: "YouTube-style",
    caption:
      "Evaluating: a large player with title, channel row and a description card below, and a right column of collapsible chat over an \"Up next\" list with thumbnails. Hypothesis: the best for browsing what comes next and for phones (chat collapses), but the other streams of this hour compete with later hours in one list.",
  },
] as const;
type ViewId = (typeof VIEWS)[number]["id"];

type MockStream = {
  key: string;
  label: string;
  place: string | null;
  zone: string | null;
  /** ISO 3166 code of the place, for its flag (`/flags/4x3/<code>.svg`); the studio has none. */
  country: string | null;
  provider: "Twitch" | "YouTube" | "HLS" | "Web";
};

/** One hour's lineup, in the order the admin would enter it. The selector shows 1 to 4 of them. */
const STREAMS: MockStream[] = [
  { key: "tokyo", label: "Shibuya crossing (mock)", place: "Tokyo", zone: "Asia/Tokyo", country: "jp", provider: "Twitch" },
  { key: "seoul", label: "Bosingak bell (mock)", place: "Seoul", zone: "Asia/Seoul", country: "kr", provider: "YouTube" },
  { key: "studio", label: "vanderfondi studio (mock)", place: null, zone: null, country: null, provider: "Twitch" },
  { key: "palau", label: "Koror waterfront (mock)", place: "Palau", zone: "Pacific/Palau", country: "pw", provider: "HLS" },
];

/** Multiview shows at most this many players side by side (a slot has 1–4 streams). */
const MAX_SCREENS = 4;

const SLOT_TITLE = "Midnight in Tokyo and Seoul (mock)";

const UP_NEXT = [
  { title: "Midnight in Hong Kong (mock)", places: ["Hong Kong", "Singapore", "Perth"], zone: "Asia/Hong_Kong", hours: 1 },
  { title: "Midnight in Bangkok (mock)", places: ["Bangkok", "Jakarta"], zone: "Asia/Bangkok", hours: 2 },
  { title: "Midnight in Dubai (mock)", places: ["Dubai", "Baku"], zone: "Asia/Dubai", hours: 5 },
];

/** Sample lines to show the chat's shape; generic names, no real people. */
const CHAT = [
  { user: "viewer_one", text: "Happy New Year from the other side of the planet!" },
  { user: "night_owl", text: "Tokyo looks packed" },
  { user: "midnight_fan", text: "Which city is next?" },
  { user: "second_screen", text: "Keeping this open all night" },
  { user: "viewer_two", text: "The bell sounds amazing" },
  { user: "late_shift", text: "Still 9 hours until mine" },
];

const initials = (stream: MockStream) => (stream.place ?? stream.label).slice(0, 1).toUpperCase();

function localTime(zone: string | null, now: number | null) {
  if (now === null) return "––:––";
  return new Date(now).toLocaleTimeString(LOCALE, { hour: "numeric", minute: "2-digit", ...(zone && { timeZone: zone }) });
}

function slotTime(now: number | null, hours: number) {
  if (now === null) return "––:––";
  const start = Math.floor(now / 3_600_000) * 3_600_000 + hours * 3_600_000;
  return new Date(start).toLocaleTimeString(LOCALE, { hour: "numeric", minute: "2-digit" });
}

export function WatchMockups({ year }: { year: number }) {
  const now = useClock(null, 15_000);
  const [view, setView] = useState<ViewId>("channel");
  const [count, setCount] = useState(4);
  const [multiOn, setMultiOn] = useState(false);
  const [shownKeys, setShownKeys] = useState<string[]>([STREAMS[0].key]);
  const [audioKey, setAudioKey] = useState(STREAMS[0].key);
  const [loaded, setLoaded] = useState<ReadonlySet<string>>(() => new Set());
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Everything below is derived, so changing "Streams this hour" never leaves a screen for a stream that left.
  const streams = STREAMS.slice(0, count);
  const multi = multiOn && streams.length > 1;
  const inHour = shownKeys.flatMap((key) => streams.filter((stream) => stream.key === key));
  const visible = inHour.length ? inHour : [streams[0]];
  const audio = visible.find((stream) => stream.key === audioKey) ?? visible[0];
  const shown = multi ? visible.slice(0, MAX_SCREENS) : [audio];

  const remove = (stream: MockStream) => {
    const keys = shown.filter((item) => item !== stream).map((item) => item.key);
    if (!keys.length) return;
    setShownKeys(keys);
    if (stream === audio) setAudioKey(keys[0]);
  };
  const screens: ScreenState = {
    multi,
    canMulti: streams.length > 1,
    shown,
    audio,
    loaded,
    isOn: (stream) => shown.includes(stream),
    setMulti: (on) => {
      setMultiOn(on);
      // Entering multiview opens every stream of the hour (up to four); leaving keeps the one with sound.
      setShownKeys(on ? streams.slice(0, MAX_SCREENS).map((stream) => stream.key) : [audio.key]);
    },
    load: (keys) => setLoaded((before) => new Set([...before, ...keys])),
    setAudio: (stream) => setAudioKey(stream.key),
    remove,
  };
  const pick = (stream: MockStream) => {
    if (!multi) {
      setShownKeys([stream.key]);
      setAudioKey(stream.key);
      setLoaded(new Set());
    } else if (shown.includes(stream)) {
      remove(stream);
    } else if (shown.length < MAX_SCREENS) {
      setShownKeys([...shown.map((item) => item.key), stream.key]);
    }
  };
  const props: VariantProps = { streams, now, screens, onPick: pick };

  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    const to = event.key === "Home" ? 0 : event.key === "End" ? VIEWS.length - 1 : step ? (index + step + VIEWS.length) % VIEWS.length : -1;
    if (to < 0) return;
    event.preventDefault();
    setView(VIEWS[to].id);
    tabs.current[VIEWS[to].id]?.focus();
  };
  const active = VIEWS.find((item) => item.id === view)!;

  return (
    <main className={cn(styles.root, editionClass(year))}>
      <div className={styles.container}>
        <header className={styles.intro}>
          <h1>Viewing room mockups</h1>
          <p>
            Three layouts for <code>/watch</code>, each with a single player or a multiview of up to {MAX_SCREENS}{" "}
            screens. Placeholder programming: every stream, message and schedule row is a mock, not the real lineup.
            Local times are real.
          </p>
        </header>

        <div className={styles.toolbar}>
          <div role="tablist" aria-label="Layout" className={styles.tabs}>
            {VIEWS.map((item, index) => (
              <button
                key={item.id}
                ref={(node) => {
                  tabs.current[item.id] = node;
                }}
                role="tab"
                id={`tab-${item.id}`}
                aria-selected={view === item.id}
                aria-controls="watch-mockup"
                tabIndex={view === item.id ? 0 : -1}
                className={styles.tab}
                onClick={() => setView(item.id)}
                onKeyDown={(event) => onTabKey(event, index)}
              >
                <span>{item.label}</span>
                <span className={styles.tabKind}>{item.like}</span>
              </button>
            ))}
          </div>
          <fieldset className={styles.count}>
            <legend>Streams this hour</legend>
            {[1, 2, 3, 4].map((value) => (
              <label key={value} className={styles.countOption}>
                <input type="radio" name="count" value={value} checked={count === value} onChange={() => setCount(value)} />
                <span>{value}</span>
              </label>
            ))}
          </fieldset>
        </div>
        <p className={styles.caption}>{active.caption}</p>
      </div>

      <section id="watch-mockup" role="tabpanel" aria-labelledby={`tab-${view}`} className={styles.stageWrap}>
        {view === "channel" && <Channel {...props} />}
        {view === "stage" && <Stage {...props} />}
        {view === "theater" && <Theater {...props} />}
      </section>
    </main>
  );
}

type ScreenState = {
  multi: boolean;
  /** Multiview needs at least two streams this hour. */
  canMulti: boolean;
  /** The streams on screen, in order: one in single view, up to MAX_SCREENS in multiview. */
  shown: MockStream[];
  /** The one screen with sound; its stream is the "current" one for the info bar and chat. */
  audio: MockStream;
  loaded: ReadonlySet<string>;
  isOn: (stream: MockStream) => boolean;
  setMulti: (on: boolean) => void;
  load: (keys: string[]) => void;
  setAudio: (stream: MockStream) => void;
  remove: (stream: MockStream) => void;
};

type VariantProps = {
  streams: MockStream[];
  now: number | null;
  screens: ScreenState;
  /** Single view: switch to this stream. Multiview: add it to or remove it from the screens. */
  onPick: (stream: MockStream) => void;
};

/** The stream's icon: its place's flag when it has a country (the rail), else the place's initial. */
function Avatar({ stream, size = "md", flag = false }: { stream: MockStream; size?: "sm" | "md" | "lg"; flag?: boolean }) {
  const country = flag ? stream.country : null;
  return (
    <span
      aria-hidden="true"
      className={cn(styles.avatar, styles[`avatar-${size}`], country && styles.avatarFlag)}
      style={country ? ({ "--flag": `url(/flags/4x3/${country}.svg)` } as CSSProperties) : undefined}
    >
      {country ? null : initials(stream)}
    </span>
  );
}

/** The player before a click: the place and its local time, never an autoplaying stream. */
function Poster({ stream, now, loaded, onLoad }: { stream: MockStream; now: number | null; loaded: boolean; onLoad: () => void }) {
  return (
    <div className={styles.player}>
      {loaded ? (
        <p className={styles.playerNote}>The {stream.provider} player would play here. Mockup: nothing loads.</p>
      ) : (
        <>
          <span className={styles.badge}><Radio size={12} aria-hidden="true" /> Scheduled</span>
          <div className={styles.posterPlace}>
            <span className={styles.posterCity}>{stream.place ?? "Studio"}</span>
            <time className={styles.posterTime}>{localTime(stream.zone, now)}</time>
          </div>
          <button type="button" className={styles.playButton} onClick={onLoad}>
            <Play size={18} aria-hidden="true" /> Load {stream.provider} player
          </button>
        </>
      )}
    </div>
  );
}

/** Single or multiview switch, with what multiview is doing right now. */
function ScreenBar({ screens }: { screens: ScreenState }) {
  const waiting = screens.shown.filter((stream) => !screens.loaded.has(stream.key));
  return (
    <div className={styles.screenBar}>
      <div role="group" aria-label="Screens" className={styles.segmented}>
        <button type="button" aria-pressed={!screens.multi} onClick={() => screens.setMulti(false)}>
          <Square size={14} aria-hidden="true" /> Single
        </button>
        <button
          type="button"
          aria-pressed={screens.multi}
          aria-describedby={screens.canMulti ? undefined : "multiview-hint"}
          disabled={!screens.canMulti}
          onClick={() => screens.setMulti(true)}
        >
          <LayoutGrid size={14} aria-hidden="true" /> Multiview
        </button>
      </div>
      {screens.multi ? (
        <p className={styles.screenStatus}>
          {screens.shown.length} of {MAX_SCREENS} screens · Sound from{" "}
          <strong>{screens.audio.place ?? "Studio"}</strong>
        </p>
      ) : (
        <p id="multiview-hint" className={styles.screenStatus}>
          {screens.canMulti ? "Watch up to four streams of this hour at once." : "Multiview needs two or more streams this hour."}
        </p>
      )}
      {screens.multi && waiting.length > 1 && (
        <button type="button" className={styles.loadAll} onClick={() => screens.load(waiting.map((stream) => stream.key))}>
          <Play size={14} aria-hidden="true" /> Load all {waiting.length}
        </button>
      )}
    </div>
  );
}

/** One screen of the multiview: the place, its local time, and its own load, sound and remove controls. */
function Tile({ stream, screens, now }: { stream: MockStream; screens: ScreenState; now: number | null }) {
  const place = stream.place ?? "Studio";
  const hasSound = stream === screens.audio;
  const loaded = screens.loaded.has(stream.key);
  return (
    <div className={cn(styles.player, styles.tile, hasSound && styles.tileAudio)}>
      <div className={styles.tileTop}>
        <span className={styles.tilePlace}>{place}</span>
        <time className={styles.tileTime}>{localTime(stream.zone, now)}</time>
      </div>
      {loaded ? (
        <p className={styles.tileNote}>{stream.provider} player (mock)</p>
      ) : (
        <button
          type="button"
          className={styles.tileLoad}
          aria-label={`Load ${stream.provider} player for ${place}`}
          onClick={() => screens.load([stream.key])}
        >
          <Play size={16} aria-hidden="true" /> <span className={styles.tileLoadText}>{stream.provider}</span>
        </button>
      )}
      <div className={styles.tileControls}>
        <button
          type="button"
          className={styles.tileButton}
          aria-pressed={hasSound}
          aria-label={`Sound from ${place}`}
          title={hasSound ? "Sound is from this screen" : "Play sound from this screen"}
          onClick={() => screens.setAudio(stream)}
        >
          {hasSound ? <Volume2 size={16} aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />}
        </button>
        {screens.shown.length > 1 && (
          <button
            type="button"
            className={styles.tileButton}
            aria-label={`Remove ${place} from the view`}
            title="Remove from the view"
            onClick={() => screens.remove(stream)}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

/** The player area: the switch, then one poster or the multiview grid. */
function Screens({ screens, now }: { screens: ScreenState; now: number | null }) {
  const { audio } = screens;
  return (
    <div className={styles.screens}>
      <ScreenBar screens={screens} />
      {screens.multi ? (
        <div className={styles.multi} data-count={screens.shown.length}>
          {screens.shown.map((stream) => <Tile key={stream.key} stream={stream} screens={screens} now={now} />)}
        </div>
      ) : (
        <Poster stream={audio} now={now} loaded={screens.loaded.has(audio.key)} onLoad={() => screens.load([audio.key])} />
      )}
    </div>
  );
}

function ChatMessages() {
  return (
    <>
      <p className={styles.chatNote}>Sample messages (mock)</p>
      <ol className={styles.chatList}>
        {CHAT.map((line) => (
          <li key={line.user}>
            <span className={styles.chatUser}>{line.user}</span> {line.text}
          </li>
        ))}
      </ol>
      <div className={styles.chatInput}>
        <input aria-label="Send a message" placeholder="Chat loads from Twitch on click" disabled />
      </div>
    </>
  );
}

function StreamMeta({ stream, now }: { stream: MockStream; now: number | null }) {
  return (
    <>
      {stream.provider}
      {stream.place && <> · {stream.place} · {localTime(stream.zone, now)}</>}
    </>
  );
}

/* ── A · Channel (Twitch-style) ─────────────────────────────────────────── */

function Channel({ streams, now, screens, onPick }: VariantProps) {
  const current = screens.audio;
  return (
    <div className={styles.channel}>
      <nav aria-label="Streams" className={styles.channelRail}>
        <h2 className={styles.railHeading}>On now</h2>
        <p className={styles.railSlot}>{SLOT_TITLE}</p>
        <ul className={styles.railList}>
          {streams.map((stream) => (
            <li key={stream.key}>
              <button type="button" aria-pressed={screens.isOn(stream)} className={styles.railItem} onClick={() => onPick(stream)}>
                <Avatar stream={stream} flag />
                <span className={styles.railText}>
                  <span className={styles.railName}>{stream.label}</span>
                  <span className={styles.railMeta}><StreamMeta stream={stream} now={now} /></span>
                </span>
                {screens.multi && (
                  <span className={styles.railState} title={screens.isOn(stream) ? "On screen" : "Add to the view"}>
                    {screens.isOn(stream) ? <Check size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
        <h2 className={cn(styles.railHeading, styles.wideOnly)}>Up next</h2>
        <ul className={cn(styles.upNext, styles.wideOnly)}>
          {UP_NEXT.map((item) => (
            <li key={item.title}>
              <time>{slotTime(now, item.hours)}</time>
              <span>{item.title}</span>
            </li>
          ))}
        </ul>
      </nav>

      <div className={styles.channelMain}>
        <Screens screens={screens} now={now} />
        <div className={styles.infoBar}>
          <Avatar stream={current} size="lg" />
          <div className={styles.infoText}>
            <h2>{current.label}</h2>
            <p className={styles.muted}><StreamMeta stream={current} now={now} /></p>
            <ul className={styles.tags} aria-label="Tags">
              {current.place && <li>{current.place}</li>}
              <li>{current.provider}</li>
              <li>New Year</li>
            </ul>
          </div>
          <div className={styles.infoActions}>
            <span className={styles.statusText}>Scheduled</span>
            <a className={styles.buttonPrimary} href="https://www.twitch.tv/vanderfondi" target="_blank" rel="noopener noreferrer">
              Open on {current.provider} <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>

      <section className={styles.cards} aria-labelledby="channel-schedule">
          <h2 id="channel-schedule">Coming up</h2>
          <ul>
            {UP_NEXT.map((item) => (
              <li key={item.title} className={styles.card}>
                <time>{slotTime(now, item.hours)}</time>
                <strong>{item.title}</strong>
                <span className={styles.muted}>{item.places.join(" · ")}</span>
              </li>
            ))}
          </ul>
      </section>

      <aside className={styles.channelChat} aria-label="Chat">
        <div className={styles.chatHeader}><MessageSquare size={16} aria-hidden="true" /> Stream chat</div>
        <ChatMessages />
      </aside>
    </div>
  );
}

/* ── B · Stage (Kick-style) ─────────────────────────────────────────────── */

function Stage({ streams, now, screens, onPick }: VariantProps) {
  const current = screens.audio;
  const [tab, setTab] = useState<"about" | "schedule">("about");
  return (
    // Always dark: the room dims around the picture, whatever the site theme.
    <div className={cn("dark", styles.stage)}>
      <nav aria-label="Streams" className={styles.stageRail}>
        {streams.map((stream) => (
          <button
            key={stream.key}
            type="button"
            aria-pressed={screens.isOn(stream)}
            aria-label={stream.label}
            title={stream.label}
            className={styles.stageRailItem}
            onClick={() => onPick(stream)}
          >
            <Avatar stream={stream} flag />
            <span className={styles.stageRailPlace}>{stream.place ?? "Studio"}</span>
          </button>
        ))}
      </nav>

      <div className={styles.stageMain}>
        <ul className={styles.chips} aria-label="Places this hour">
          {streams.map((stream) => <li key={stream.key}>{stream.place ?? "Studio"}</li>)}
        </ul>
        <Screens screens={screens} now={now} />
        <div className={styles.stageStrip}>
          <Avatar stream={current} size="lg" />
          <div className={styles.infoText}>
            <h2>{current.label}</h2>
            <p className={styles.muted}><StreamMeta stream={current} now={now} /></p>
          </div>
          <div className={styles.stageActions}>
            <button type="button" className={styles.iconButton} aria-label="Share (mockup)"><Share2 size={16} aria-hidden="true" /></button>
            <a className={styles.buttonAccent} href="https://www.twitch.tv/vanderfondi" target="_blank" rel="noopener noreferrer">
              <Heart size={16} aria-hidden="true" /> Follow vanderfondi
            </a>
          </div>
        </div>
        <div role="tablist" aria-label="Channel" className={styles.stageTabs}>
          {(["about", "schedule"] as const).map((id) => (
            <button key={id} id={`stage-tab-${id}`} role="tab" aria-selected={tab === id} aria-controls="stage-panel" className={styles.stageTab} onClick={() => setTab(id)}>
              {id === "about" ? "About" : "Schedule"}
            </button>
          ))}
        </div>
        <div role="tabpanel" id="stage-panel" aria-labelledby={`stage-tab-${tab}`} className={styles.stagePanel}>
          {tab === "about" ? (
            <p>
              {SLOT_TITLE}. {streams.length} {streams.length === 1 ? "stream" : "streams"} this hour; pick one in the rail, or watch them together in multiview.
              The chat is always vanderfondi&rsquo;s.
            </p>
          ) : (
            <ol className={styles.stageSchedule}>
              {UP_NEXT.map((item) => (
                <li key={item.title}><time>{slotTime(now, item.hours)}</time> {item.title}</li>
              ))}
            </ol>
          )}
        </div>
      </div>

      <aside className={styles.stageChat} aria-label="Chat">
        <div className={styles.chatHeader}><MessageSquare size={16} aria-hidden="true" /> Chat</div>
        <ChatMessages />
      </aside>
    </div>
  );
}

/* ── C · Theater (YouTube-style) ────────────────────────────────────────── */

function Theater({ streams, now, screens, onPick }: VariantProps) {
  const current = screens.audio;
  const [chatOpen, setChatOpen] = useState(true);
  return (
    <div className={styles.theater}>
      <div className={styles.theaterMain}>
        <Screens screens={screens} now={now} />
        <h2 className={styles.theaterTitle}>{current.label}</h2>
        <div className={styles.theaterChannel}>
          <Avatar stream={current} size="lg" />
          <div className={styles.infoText}>
            <strong>vanderfondi</strong>
            <span className={styles.muted}>New Year&rsquo;s Eve broadcast</span>
          </div>
          <a className={styles.buttonPrimary} href="https://www.twitch.tv/vanderfondi" target="_blank" rel="noopener noreferrer">
            Open on {current.provider} <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        </div>
        <div className={styles.description}>
          <p className={styles.descriptionMeta}>
            <Radio size={14} aria-hidden="true" /> Scheduled · <StreamMeta stream={current} now={now} />
          </p>
          <p>{SLOT_TITLE}. Also this hour:</p>
          <ul className={styles.alsoList}>
            {streams.map((stream) => (
              <li key={stream.key}>
                <button type="button" aria-pressed={screens.isOn(stream)} className={styles.alsoItem} onClick={() => onPick(stream)}>
                  {stream.place ?? "Studio"}
                  <span className={styles.muted}> · {stream.provider}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className={styles.theaterSide}>
        <section className={styles.theaterChat} aria-labelledby="theater-chat">
          <button
            type="button"
            id="theater-chat"
            className={styles.chatToggle}
            aria-expanded={chatOpen}
            aria-controls="theater-chat-body"
            onClick={() => setChatOpen((open) => !open)}
          >
            <span>Live chat</span>
            <ChevronDown size={16} aria-hidden="true" className={cn(chatOpen && styles.flip)} />
          </button>
          {chatOpen && <div id="theater-chat-body" className={styles.theaterChatBody}><ChatMessages /></div>}
        </section>
        <section aria-labelledby="theater-next">
          <h2 id="theater-next" className={styles.sideHeading}>Up next</h2>
          <ul className={styles.thumbList}>
            {UP_NEXT.map((item) => (
              <li key={item.title} className={styles.thumbItem}>
                <div className={styles.thumb} aria-hidden="true">
                  <span>{item.places[0]}</span>
                  <time>{slotTime(now, item.hours)}</time>
                </div>
                <div className={styles.thumbText}>
                  <strong>{item.title}</strong>
                  <span className={styles.muted}>{item.places.join(" · ")}</span>
                  <span className={styles.muted}>Starts {slotTime(now, item.hours)}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
