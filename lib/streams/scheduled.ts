import "server-only";

import { MAIN_CHANNEL, optionKey, type StreamOption } from "./domain";
import { publicSchedule } from "./server";

const SCHEDULE_TTL = 30_000;

// Only streams the published schedule names (plus the broadcast's own
// channel) may reach a provider, so arbitrary IDs cannot spend API quota.
let scheduled: { options: Map<string, StreamOption>; expires: number } | null = null;
export async function scheduledOptions() {
  if (!scheduled || scheduled.expires <= Date.now()) {
    const options = new Map<string, StreamOption>();
    const main: StreamOption = { provider: "twitch", id: MAIN_CHANNEL, label: MAIN_CHANNEL };
    options.set(optionKey(main), main);
    try {
      for (const slot of (await publicSchedule()).slots) for (const option of slot.options) options.set(optionKey(option), option);
    } catch { /* main channel only until the schedule can be read */ }
    scheduled = { options, expires: Date.now() + SCHEDULE_TTL };
  }
  return scheduled.options;
}
