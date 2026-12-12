import assert from "node:assert/strict";
import test from "node:test";
import { parseChannelFeed, parseChannelLivePage, parseTwitchStreams, parseTwitchUsers, parseYouTubeVideos } from "../../lib/streams/live-parse";
import { MAIN_CHANNEL, twitchChatUrl, youtubeChatUrl } from "../../lib/streams/domain";

test("Twitch streams: live entries keyed by login, sized thumbnails, unsafe fields dropped", () => {
  const parsed = parseTwitchStreams({ data: [
    { user_login: "VanderFondi", type: "live", title: " New Year ", viewer_count: 1234, started_at: "2026-12-31T22:00:00Z",
      thumbnail_url: "https://static-cdn.jtvnw.net/previews-ttv/live_user_vanderfondi-{width}x{height}.jpg" },
    { user_login: "other", type: "live", viewer_count: -5, thumbnail_url: "https://evil.example/x.jpg", started_at: "nope" },
    { user_login: "rerun", type: "" },
    null, "junk",
  ] });
  assert.deepEqual(parsed.get("vanderfondi"), { live: true, title: "New Year", viewers: 1234,
    startedAt: "2026-12-31T22:00:00.000Z", thumbnail: "https://static-cdn.jtvnw.net/previews-ttv/live_user_vanderfondi-640x360.jpg" });
  assert.deepEqual(parsed.get("other"), { live: true, title: undefined, viewers: undefined, startedAt: undefined, thumbnail: undefined });
  assert.equal(parsed.has("rerun"), false);
  assert.equal(parseTwitchStreams({}).size, 0);
  assert.equal(parseTwitchStreams(null).size, 0);
});

test("Twitch users: only provider-hosted avatars", () => {
  const avatars = parseTwitchUsers({ data: [
    { login: "a", profile_image_url: "https://static-cdn.jtvnw.net/jtv_user_pictures/a.png" },
    { login: "b", profile_image_url: "http://static-cdn.jtvnw.net/b.png" },
  ] });
  assert.equal(avatars.get("a"), "https://static-cdn.jtvnw.net/jtv_user_pictures/a.png");
  assert.equal(avatars.has("b"), false);
});

test("YouTube videos: live only when YouTube says so, viewers only while live", () => {
  const videos = parseYouTubeVideos({ items: [
    { id: "M7lc1UVf-VE", snippet: { title: "Fireworks", liveBroadcastContent: "live" },
      liveStreamingDetails: { concurrentViewers: "5000", actualStartTime: "2026-12-31T12:30:00Z" } },
    { id: "aaaaaaaaaaa", snippet: { title: "Replay", liveBroadcastContent: "none" }, liveStreamingDetails: { concurrentViewers: "9" } },
    { id: "bad id" },
  ] });
  assert.deepEqual(videos.get("M7lc1UVf-VE"), { live: true, title: "Fireworks", viewers: 5000,
    startedAt: "2026-12-31T12:30:00.000Z", thumbnail: "https://i.ytimg.com/vi/M7lc1UVf-VE/hqdefault_live.jpg", videoId: "M7lc1UVf-VE" });
  assert.equal(videos.get("aaaaaaaaaaa")?.live, false);
  assert.equal(videos.get("aaaaaaaaaaa")?.viewers, undefined);
  assert.equal(videos.size, 2);
});

test("channel feeds yield unique recent video IDs only", () => {
  const xml = "<feed><entry><yt:videoId>M7lc1UVf-VE</yt:videoId></entry><entry><yt:videoId>M7lc1UVf-VE</yt:videoId></entry>"
    + "<entry><yt:videoId>bad</yt:videoId></entry><entry><yt:videoId>aaaaaaaaaaa</yt:videoId></entry></feed>";
  assert.deepEqual(parseChannelFeed(xml), ["M7lc1UVf-VE", "aaaaaaaaaaa"]);
});

test("chat embeds are built from validated IDs and hostnames only", () => {
  assert.equal(twitchChatUrl(MAIN_CHANNEL, "example.com", false), "https://www.twitch.tv/embed/vanderfondi/chat?parent=example.com");
  assert.equal(twitchChatUrl(MAIN_CHANNEL, "example.com", true), "https://www.twitch.tv/embed/vanderfondi/chat?parent=example.com&darkpopout=");
  assert.equal(youtubeChatUrl("M7lc1UVf-VE", "example.com"), "https://www.youtube.com/live_chat?v=M7lc1UVf-VE&embed_domain=example.com");
  assert.throws(() => twitchChatUrl("../x", "example.com", false));
  assert.throws(() => twitchChatUrl(MAIN_CHANNEL, "evil.com/x", false));
  assert.throws(() => youtubeChatUrl("short", "example.com"));
});

import { readHlsPlaylist, readMpd } from "../../lib/streams/live-parse";

test("HLS playlists: live until ended, masters name a variant, anything else is invalid", () => {
  const media = (extra: string) => `#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:6\n#EXT-X-MEDIA-SEQUENCE:100\n#EXTINF:6.0,\nseg100.ts\n${extra}`;
  assert.deepEqual(readHlsPlaylist(media("")), { state: "live" });
  assert.deepEqual(readHlsPlaylist(media("#EXT-X-ENDLIST\n")), { state: "ended" });
  assert.deepEqual(readHlsPlaylist(media("").replace("#EXT-X-VERSION:3", "#EXT-X-PLAYLIST-TYPE:VOD")), { state: "ended" });
  assert.deepEqual(readHlsPlaylist(`﻿#EXTM3U\r\n#EXT-X-STREAM-INF:BANDWIDTH=800000\r\nlow/index.m3u8\r\n#EXT-X-STREAM-INF:BANDWIDTH=2000000\r\nhigh/index.m3u8\r\n`),
    { state: "master", variant: "low/index.m3u8" });
  for (const text of ["", "<html>not a playlist</html>", "#EXTM3U\n", "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\n", "#EXTM3U\n#EXT-X-VERSION:3\n"]) {
    assert.deepEqual(readHlsPlaylist(text), { state: "invalid" }, JSON.stringify(text));
  }
});

test("DASH manifests: dynamic means live, static is a recording, other text is invalid", () => {
  assert.deepEqual(readMpd('<?xml version="1.0"?><MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="dynamic" minimumUpdatePeriod="PT2S"></MPD>'), { state: "live" });
  assert.deepEqual(readMpd('<MPD type="static" mediaPresentationDuration="PT1H"></MPD>'), { state: "ended" });
  assert.deepEqual(readMpd("<mpd:MPD type='dynamic'></mpd:MPD>"), { state: "live" });
  assert.deepEqual(readMpd('<MPD></MPD>'), { state: "ended" });
  assert.deepEqual(readMpd("<html></html>"), { state: "invalid" });
  // Only the document's own MPD element counts.
  assert.deepEqual(readMpd('<?xml version="1.0"?>\n<!-- example: <MPD type="dynamic"> -->\n<MPD type="static"></MPD>'), { state: "ended" });
  assert.deepEqual(readMpd('<!-- <MPD type="dynamic"> --><MPD type="dynamic"></MPD>'), { state: "live" });
  assert.deepEqual(readMpd('<html><body><MPD type="dynamic"></MPD></body></html>'), { state: "invalid" });
  assert.deepEqual(readMpd('<![CDATA[<MPD type="dynamic">]]><MPD></MPD>'), { state: "ended" });
  assert.deepEqual(readMpd('<MPD xsi:type="dynamic" mytype="dynamic"></MPD>'), { state: "ended" });
  assert.deepEqual(readMpd('<MPD data-x=">" type="dynamic"></MPD>'), { state: "live" });
  assert.deepEqual(readMpd('\uFEFF<?xml version="1.0"?><!DOCTYPE MPD><mpd:MPD xmlns:mpd="urn:x" type=\'dynamic\'/>'), { state: "live" });
  assert.deepEqual(readMpd(""), { state: "invalid" });
});

test("a channel's live page: live, offline (channel canonical) or unknown (unreadable)", () => {
  const page = (link: string) => `<!DOCTYPE html><html><head><title>x</title>${link}</head><body></body></html>`;
  const live = (id: string) => ({ kind: "live", videoId: id });
  assert.deepEqual(parseChannelLivePage(page('<link rel="canonical" href="https://www.youtube.com/watch?v=4t4AQ15yj1M">')), live("4t4AQ15yj1M"));
  assert.deepEqual(parseChannelLivePage(page('<link href="https://youtube.com/watch?v=4t4AQ15yj1M&amp;feature=x" rel="canonical" />')), live("4t4AQ15yj1M"));
  assert.deepEqual(parseChannelLivePage(page("<link rel='canonical' href='https://www.youtube.com/watch?v=abc_DEF-123'>")), live("abc_DEF-123"));
  // Offline: the canonical stays the channel's own youtube.com address.
  for (const href of ["https://www.youtube.com/channel/UCSJ4gkVC6NrvII8umztf0Ow", "https://www.youtube.com/@LofiGirl",
    "https://www.youtube.com/c/LofiGirl", "https://www.youtube.com/user/lofigirl"]) {
    assert.deepEqual(parseChannelLivePage(page(`<link rel="canonical" href="${href}">`)), { kind: "offline" }, href);
  }
  // Unknown: anything else is a page that could not be read, never "not live".
  for (const href of ["https://www.youtube.com/watch?v=short", "https://www.youtube.com/watch?v=4t4AQ15yj1M12", "https://www.youtube.com/watch",
    "https://evil.example/watch?v=4t4AQ15yj1M", "https://evil.example/channel/UCSJ4gkVC6NrvII8umztf0Ow", "https://www.youtube.com.evil.example/watch?v=4t4AQ15yj1M",
    "http://www.youtube.com/watch?v=4t4AQ15yj1M", "https://www.youtube.com/live/4t4AQ15yj1M", "https://www.youtube.com/", "javascript:alert(1)", "not a url"]) {
    assert.deepEqual(parseChannelLivePage(page(`<link rel="canonical" href="${href}">`)), { kind: "unknown" }, href);
  }
  // No canonical, other links, a lookalike attribute, an empty page and a consent interstitial say nothing.
  assert.deepEqual(parseChannelLivePage(page('<link rel="alternate" href="https://www.youtube.com/watch?v=4t4AQ15yj1M">')), { kind: "unknown" });
  assert.deepEqual(parseChannelLivePage(page('<link data-rel="canonical" href="https://www.youtube.com/watch?v=4t4AQ15yj1M">')), { kind: "unknown" });
  assert.deepEqual(parseChannelLivePage(page('<link rel="canonical" data-href="https://www.youtube.com/watch?v=4t4AQ15yj1M">')), { kind: "unknown" });
  assert.deepEqual(parseChannelLivePage(page("")), { kind: "unknown" });
  assert.deepEqual(parseChannelLivePage(""), { kind: "unknown" });
  assert.deepEqual(parseChannelLivePage('<html><head><title>Before you continue to YouTube</title><link rel="canonical" href="https://consent.youtube.com/m?continue=x"></head></html>'), { kind: "unknown" });
  assert.deepEqual(parseChannelLivePage('<html><head><title>Before you continue</title></head><body><form action="https://consent.youtube.com/save"></form></body></html>'), { kind: "unknown" });
});
