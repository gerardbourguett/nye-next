"use client";

import { useEffect, useState } from "react";
import { providerUrl, validProviderId, youtubeEmbedUrl, type StreamOption } from "@/lib/streams/domain";
import styles from "@/components/streams/surface.module.css";

type Resolution = { state: "finding" } | { state: "live"; videoId: string } | { state: "offline" } | { state: "error" };

// A channel's live video lasts as long as the broadcast, so a minute is safe and spares moving the sound
// in multiview (which reloads the player) from asking again. "Try again" always asks the server.
const REMEMBER_MS = 60_000;
const known = new Map<string, { videoId: string; expires: number }>();
const remembered = (channel: string) => {
  const entry = known.get(channel);
  return entry && entry.expires > Date.now() ? entry.videoId : null;
};

async function resolveLiveVideo(channel: string, slotId: string, signal: AbortSignal): Promise<Resolution> {
  try {
    const response = await fetch(`/watch/live-video?${new URLSearchParams({ channel, slot: slotId })}`,
      { credentials: "omit", signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]) });
    if (!response.ok) return { state: "error" };
    const value: unknown = await response.json();
    if (!value || typeof value !== "object" || !("videoId" in value)) return { state: "error" };
    if (value.videoId === null) return { state: "offline" };
    if (typeof value.videoId !== "string" || !validProviderId("youtube", value.videoId)) return { state: "error" };
    known.set(channel, { videoId: value.videoId, expires: Date.now() + REMEMBER_MS });
    return { state: "live", videoId: value.videoId };
  } catch {
    return { state: "error" };
  }
}

/**
 * A YouTube channel's player. It only exists once the viewer asked for it: it then asks this site for the
 * channel's current live video and embeds that video. Without one it says so and offers the channel itself.
 */
export function ChannelPlayer({ slotId, option, play }: { slotId: string; option: StreamOption; play?: { muted: boolean } }) {
  const channel = option.id;
  const [result, setResult] = useState<Resolution>(() => {
    const videoId = remembered(channel);
    return videoId ? { state: "live", videoId } : { state: "finding" };
  });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (remembered(channel)) return;
    const controller = new AbortController();
    void resolveLiveVideo(channel, slotId, controller.signal).then((next) => { if (!controller.signal.aborted) setResult(next); });
    return () => controller.abort();
  }, [channel, slotId, attempt]);

  if (result.state === "live") {
    const muted = play?.muted ?? false;
    return <iframe key={muted ? "muted" : "sound"} src={youtubeEmbedUrl(result.videoId, play)}
      title={`${option.label} on YouTube${play && muted ? " (muted)" : ""}`}
      allow={play ? "autoplay; fullscreen; encrypted-media; picture-in-picture" : "fullscreen; encrypted-media; picture-in-picture"}
      allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />;
  }
  return <div className={styles.playerMessage} role="status">
    {result.state === "finding"
      ? <p>Finding {option.label}&apos;s live video…</p>
      : <>
        <p>{result.state === "offline"
          ? `${option.label} is not live on YouTube right now.`
          : "The live video could not be found right now."}</p>
        <button type="button" className={styles.button} onClick={() => {
          known.delete(channel);
          setResult({ state: "finding" });
          setAttempt((count) => count + 1);
        }}>Try again</button>{" "}
        <a className={styles.button} href={providerUrl(option)} target="_blank" rel="noopener noreferrer">Open on YouTube</a>
      </>}
  </div>;
}
