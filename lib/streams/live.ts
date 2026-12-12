import "server-only";

import { optionKey, type StreamOption } from "./domain";
import { ProviderHttpError, ProviderInvalidError, reportProviderError, type ProviderError } from "./provider-log";
import { parseChannelFeed, parseChannelLivePage, parseTwitchStreams, parseTwitchUsers, parseYouTubeVideos, type LiveInfo } from "./live-parse";
import { playlistStatus } from "./playlist-status";
import { fetchPublicText } from "./safe-fetch";
import { ttlCache } from "../ttl-cache";

// Provider status is optional: without credentials a provider is simply not
// asked, and the room keeps saying "scheduled", never "live". Results are
// cached per instance so viewers polling the room cannot exhaust API quotas.
const STATUS_TTL = 60_000;
const AVATAR_TTL = 24 * 60 * 60_000;
const TIMEOUT = 4_000;

type Cached<T> = { value: T; expires: number };
const statusCache = new Map<string, Cached<LiveInfo | null>>();
const avatarCache = new Map<string, Cached<string | null>>();
let twitchToken: Cached<string> | null = null;

const fresh = <T>(entry: Cached<T> | undefined | null) => entry && entry.expires > Date.now() ? entry : undefined;
const MAX_ENTRIES = 500;

/** Drop expired entries, then the oldest, so per-instance caches stay bounded. */
function prune<T>(cache: Map<string, Cached<T>>) {
  const now = Date.now();
  for (const [key, entry] of cache) if (entry.expires <= now) cache.delete(key);
  for (const key of cache.keys()) {
    if (cache.size <= MAX_ENTRIES) break;
    cache.delete(key);
  }
}
const chunks = <T>(items: T[], size: number) =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, index * size + size));

/** A failure is logged (once a minute per provider and stage) and rethrown: callers still read it as "unconfirmed". */
async function guarded<T>(provider: ProviderError["provider"], stage: string, call: () => Promise<T>) {
  try {
    return await call();
  } catch (error) {
    reportProviderError(provider, stage, error);
    throw error;
  }
}

async function getJson(url: string, init: RequestInit | undefined, provider: ProviderError["provider"], stage: string) {
  return guarded(provider, stage, async () => {
    const response = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT) });
    if (!response.ok) throw new ProviderHttpError(response.status);
    return await response.json() as unknown;
  });
}

async function twitchHeaders() {
  const id = process.env.TWITCH_CLIENT_ID;
  const secret = process.env.TWITCH_CLIENT_SECRET;
  if (!id || !secret) return null;
  if (!fresh(twitchToken)) {
    const body = new URLSearchParams({ client_id: id, client_secret: secret, grant_type: "client_credentials" });
    const json = await getJson("https://id.twitch.tv/oauth2/token", { method: "POST", body }, "twitch", "token") as Record<string, unknown>;
    if (typeof json.access_token !== "string" || typeof json.expires_in !== "number") {
      const error = new ProviderInvalidError("Twitch token");
      reportProviderError("twitch", "token", error);
      throw error;
    }
    // Renew a minute early so a request never carries an expiring token.
    twitchToken = { value: json.access_token, expires: Date.now() + (json.expires_in - 60) * 1_000 };
  }
  return { "Client-Id": id, Authorization: `Bearer ${twitchToken!.value}` };
}

async function twitchStatus(logins: string[]) {
  const result = new Map<string, LiveInfo>();
  const headers = await twitchHeaders();
  if (!headers || !logins.length) return null;
  for (const batch of chunks(logins, 100)) {
    const query = new URLSearchParams(batch.map((login) => ["user_login", login]));
    for (const [login, info] of parseTwitchStreams(await getJson(`https://api.twitch.tv/helix/streams?${query}`, { headers }, "twitch", "streams"))) {
      result.set(login, info);
    }
  }
  // Avatars are decoration: a failed lookup must not discard confirmed status.
  const missing = logins.filter((login) => !fresh(avatarCache.get(login)));
  for (const batch of chunks(missing, 100)) {
    try {
      const query = new URLSearchParams(batch.map((login) => ["login", login]));
      const avatars = parseTwitchUsers(await getJson(`https://api.twitch.tv/helix/users?${query}`, { headers }, "twitch", "users"));
      for (const login of batch) avatarCache.set(login, { value: avatars.get(login) ?? null, expires: Date.now() + AVATAR_TTL });
    } catch { /* retried on the next status refresh */ }
  }
  return new Map(logins.map((login) => {
    const avatar = avatarCache.get(login)?.value ?? undefined;
    return [login, { ...(result.get(login) ?? { live: false }), avatar }];
  }));
}

async function youtubeVideos(ids: string[]) {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key || !ids.length) return null;
  const result = new Map<string, LiveInfo>();
  for (const batch of chunks(ids, 50)) {
    const query = new URLSearchParams({ part: "snippet,liveStreamingDetails", id: batch.join(","), key });
    for (const [id, info] of parseYouTubeVideos(await getJson(`https://www.googleapis.com/youtube/v3/videos?${query}`, undefined, "youtube", "videos"))) {
      result.set(id, info);
    }
  }
  return result;
}

/** A channel's live video: its public feed's recent uploads, checked with one cheap videos.list call. */
async function youtubeChannel(channelId: string): Promise<LiveInfo | null> {
  if (!process.env.YOUTUBE_API_KEY) return null;
  const feed = await guarded("youtube", "feed", async () => {
    const response = await fetch(`https://www.youtube.com/feeds/videos.xml?${new URLSearchParams({ channel_id: channelId })}`,
      { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT) });
    if (!response.ok) throw new ProviderHttpError(response.status);
    return response.text();
  });
  const videos = await youtubeVideos(parseChannelFeed(feed));
  return [...(videos?.values() ?? [])].find((info) => info.live) ?? { live: false };
}

const LIVE_PAGE_MAX_BYTES = 1_000_000;

/** The channel's own live page, read up to its `</head>` (where the canonical link is) and no further. */
async function readLivePage(channelId: string) {
  const response = await fetch(`https://www.youtube.com/channel/${channelId}/live`, {
    cache: "no-store", signal: AbortSignal.timeout(TIMEOUT),
    // SOCS=CAI is the generic "consent answered" cookie, not tied to anyone; it only spares a consent page.
    headers: { "Accept-Language": "en-US,en;q=0.9", Accept: "text/html", Cookie: "SOCS=CAI" },
  });
  if (!response.ok || !response.body) throw new ProviderHttpError(response.status);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let html = "";
  let size = 0;
  try {
    while (size < LIVE_PAGE_MAX_BYTES && !/<\/head>/i.test(html)) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      html += decoder.decode(value, { stream: true });
    }
  } finally {
    void reader.cancel().catch(() => undefined);
  }
  return html;
}

/**
 * The video a scheduled YouTube channel has live right now, or null when the channel's page says it is not live (a page that cannot be read throws). With an API key the
 * status check's answer is used when it finds a live video; otherwise (or when it finds none) the channel's
 * public live page is read. Remembered per instance for 30 s; failures are not remembered.
 */
export const channelLiveVideo = ttlCache(async (channelId: string): Promise<string | null> => {
  const info = await youtubeChannel(channelId).catch(() => null);
  if (info?.live && info.videoId) return info.videoId;
  return guarded("youtube", "live_page", async () => {
    const page = parseChannelLivePage(await readLivePage(channelId));
    // A page that cannot be read (consent, bot check, new layout) is a failure, never "not live".
    if (page.kind === "unknown") throw new ProviderInvalidError("unreadable live page");
    return page.kind === "live" ? page.videoId : null;
  });
}, 30_000, Date.now, 64);

/**
 * Confirmed status for each option a provider could answer for. Options a
 * provider cannot answer (no credentials, an error) are left out entirely.
 */
export async function liveStatus(options: readonly StreamOption[]): Promise<Record<string, LiveInfo>> {
  prune(statusCache);
  prune(avatarCache);
  const result: Record<string, LiveInfo> = {};
  const pending = options.filter((option) => {
    const cached = fresh(statusCache.get(optionKey(option)));
    if (!cached) return true;
    if (cached.value) result[optionKey(option)] = cached.value;
    return false;
  });
  const remember = (option: StreamOption, info: LiveInfo | null | undefined) => {
    statusCache.set(optionKey(option), { value: info ?? null, expires: Date.now() + STATUS_TTL });
    if (info) result[optionKey(option)] = info;
  };

  const twitch = pending.filter((option) => option.provider === "twitch");
  const videos = pending.filter((option) => option.provider === "youtube");
  const channels = pending.filter((option) => option.provider === "youtube_channel");
  const streams = pending.filter((option) => option.provider === "hls" || option.provider === "dash");
  await Promise.all([
    // An unreachable stream host is remembered as unknown too, so polling cannot hammer it.
    ...streams.map((option) => playlistStatus(option, (url) => fetchPublicText(url, TIMEOUT)).then(
      (info) => remember(option, info),
      () => remember(option, null))),
    twitchStatus(twitch.map((option) => option.id)).then(
      (found) => found && twitch.forEach((option) => remember(option, found.get(option.id))),
      () => undefined),
    youtubeVideos(videos.map((option) => option.id)).then(
      (found) => found && videos.forEach((option) => remember(option, found.get(option.id) ?? { live: false })),
      () => undefined),
    ...channels.map((option) => youtubeChannel(option.id).then(
      (info) => info && remember(option, info),
      () => undefined)),
  ]);
  return result;
}
