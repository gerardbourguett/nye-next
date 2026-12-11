"use client";

import { ArrowUpRight, ChevronDown, Heart, MessageSquare, Play, Radio, Share2 } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";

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

type MockStream = { key: string; label: string; place: string | null; zone: string | null; provider: "Twitch" | "YouTube" | "HLS" | "Web" };

/** One hour's lineup, in the order the admin would enter it. The selector shows 1 to 4 of them. */
const STREAMS: MockStream[] = [
  { key: "tokyo", label: "Shibuya crossing (mock)", place: "Tokyo", zone: "Asia/Tokyo", provider: "Twitch" },
  { key: "seoul", label: "Bosingak bell (mock)", place: "Seoul", zone: "Asia/Seoul", provider: "YouTube" },
  { key: "studio", label: "vanderfondi studio (mock)", place: null, zone: null, provider: "Twitch" },
  { key: "palau", label: "Koror waterfront (mock)", place: "Palau", zone: "Pacific/Palau", provider: "HLS" },
];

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
  const [selected, setSelected] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({});

  const streams = STREAMS.slice(0, count);
  const current = streams[Math.min(selected, count - 1)];
  const pick = (index: number) => {
    setSelected(index);
    setLoaded(false);
  };
  const props: VariantProps = { streams, current, now, loaded, onLoad: () => setLoaded(true), onPick: pick };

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
            Three layouts for <code>/watch</code>. Placeholder programming: every stream, message and schedule row is a
            mock, not the real lineup. Local times are real.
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

type VariantProps = {
  streams: MockStream[];
  current: MockStream;
  now: number | null;
  loaded: boolean;
  onLoad: () => void;
  onPick: (index: number) => void;
};

function Avatar({ stream, size = "md" }: { stream: MockStream; size?: "sm" | "md" | "lg" }) {
  return <span aria-hidden="true" className={cn(styles.avatar, styles[`avatar-${size}`])}>{initials(stream)}</span>;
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

function Channel({ streams, current, now, loaded, onLoad, onPick }: VariantProps) {
  return (
    <div className={styles.channel}>
      <nav aria-label="Streams" className={styles.channelRail}>
        <h2 className={styles.railHeading}>On now</h2>
        <p className={styles.railSlot}>{SLOT_TITLE}</p>
        <ul className={styles.railList}>
          {streams.map((stream, index) => (
            <li key={stream.key}>
              <button type="button" aria-pressed={stream === current} className={styles.railItem} onClick={() => onPick(index)}>
                <Avatar stream={stream} />
                <span className={styles.railText}>
                  <span className={styles.railName}>{stream.label}</span>
                  <span className={styles.railMeta}><StreamMeta stream={stream} now={now} /></span>
                </span>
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
        <Poster stream={current} now={now} loaded={loaded} onLoad={onLoad} />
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

function Stage({ streams, current, now, loaded, onLoad, onPick }: VariantProps) {
  const [tab, setTab] = useState<"about" | "schedule">("about");
  return (
    // Always dark: the room dims around the picture, whatever the site theme.
    <div className={cn("dark", styles.stage)}>
      <nav aria-label="Streams" className={styles.stageRail}>
        {streams.map((stream, index) => (
          <button
            key={stream.key}
            type="button"
            aria-pressed={stream === current}
            aria-label={stream.label}
            title={stream.label}
            className={styles.stageRailItem}
            onClick={() => onPick(index)}
          >
            <Avatar stream={stream} />
            <span className={styles.stageRailPlace}>{stream.place ?? "Studio"}</span>
          </button>
        ))}
      </nav>

      <div className={styles.stageMain}>
        <ul className={styles.chips} aria-label="Places this hour">
          {streams.map((stream) => <li key={stream.key}>{stream.place ?? "Studio"}</li>)}
        </ul>
        <Poster stream={current} now={now} loaded={loaded} onLoad={onLoad} />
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
              {SLOT_TITLE}. {streams.length} {streams.length === 1 ? "stream" : "streams"} this hour; pick one in the rail.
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

function Theater({ streams, current, now, loaded, onLoad, onPick }: VariantProps) {
  const [chatOpen, setChatOpen] = useState(true);
  return (
    <div className={styles.theater}>
      <div className={styles.theaterMain}>
        <Poster stream={current} now={now} loaded={loaded} onLoad={onLoad} />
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
            {streams.map((stream, index) => (
              <li key={stream.key}>
                <button type="button" aria-pressed={stream === current} className={styles.alsoItem} onClick={() => onPick(index)}>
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
