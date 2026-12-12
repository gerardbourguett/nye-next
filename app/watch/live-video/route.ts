import { NextResponse } from "next/server";
import { optionKey, UUID, validProviderId } from "@/lib/streams/domain";
import { channelLiveVideo } from "@/lib/streams/live";
import { scheduledOptions } from "@/lib/streams/scheduled";
import { publicSchedule } from "@/lib/streams/server";
import { ttlCache } from "@/lib/ttl-cache";

export const dynamic = "force-dynamic";

const SHARED = "public, max-age=0, s-maxage=30, stale-while-revalidate=60";

/** The `youtube_channel` ids a published slot carries (empty for an unknown slot); 30 s, 256 slots, failures not remembered. */
const slotChannels = ttlCache(async (slotId: string): Promise<ReadonlySet<string>> => {
  const slot = (await publicSchedule(slotId)).slots.find((item) => item.id === slotId);
  return new Set((slot?.options ?? []).filter((option) => option.provider === "youtube_channel").map((option) => option.id));
}, 30_000, Date.now, 256);

/**
 * `?channel=UC…` → `{ videoId }`: the video that scheduled YouTube channel has live now, which the room embeds
 * (the channel-level embed no longer plays), or `{ videoId: null }` when it is not live. Only channels the
 * published schedule names are resolved, like `/watch/live`. A channel outside the current window (a deep link or
 * a preview) resolves when the optional `slot` id names a published slot that carries it. The answer is the same
 * for every visitor.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const channel = params.get("channel") ?? "";
  const slotId = params.get("slot") ?? "";
  const unknown = () => NextResponse.json({ error: "Unknown channel" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!validProviderId("youtube_channel", channel)) return unknown();
  if (!(await scheduledOptions()).has(optionKey({ provider: "youtube_channel", id: channel, label: channel }))) {
    if (!UUID.test(slotId)) return unknown();
    try {
      if (!(await slotChannels(slotId)).has(channel)) return unknown();
    } catch {
      return NextResponse.json({ error: "Unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
  }
  try {
    return NextResponse.json({ videoId: await channelLiveVideo(channel) }, { headers: { "Cache-Control": SHARED } });
  } catch {
    // Already logged as provider_error; a failure is not the same as "not live", and is not shared.
    return NextResponse.json({ error: "Unavailable" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
