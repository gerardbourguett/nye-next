// A provider that fails leaves the room saying "Scheduled", which looks the same as "not live". One
// structured line per failure (searchable as `provider_error`, like `request_error`) makes a wrong or
// expired credential visible in the logs. Nothing identifying goes in it: no client ID, secret, token,
// key, query string or error text, only which provider and stage failed and how.

export type ProviderErrorReason = "http" | "timeout" | "invalid" | "network";
export type ProviderError = { provider: "twitch" | "youtube"; stage: string; status: number | null; reason: ProviderErrorReason };

const THROTTLE_MS = 60_000;
const lastLogged = new Map<string, number>();

/** What a failed provider call tells the logs, from the error it threw. */
export function classifyProviderError(error: unknown): { status: number | null; reason: ProviderErrorReason } {
  if (error instanceof ProviderHttpError) return { status: error.status, reason: "http" };
  if (error instanceof ProviderInvalidError || error instanceof SyntaxError) return { status: null, reason: "invalid" };
  const name = error instanceof Error ? error.name : "";
  return { status: null, reason: name === "TimeoutError" || name === "AbortError" ? "timeout" : "network" };
}

export class ProviderHttpError extends Error {
  constructor(readonly status: number) { super(`HTTP ${status}`); }
}
export class ProviderInvalidError extends Error {}

/** Logs at most once a minute per provider and stage on this instance. Returns whether it logged. */
export function reportProviderError(
  provider: ProviderError["provider"], stage: string, error: unknown,
  now: number = Date.now(), write: (line: string) => void = (line) => console.warn(line),
) {
  const key = `${provider}:${stage}`;
  const last = lastLogged.get(key);
  if (last !== undefined && now - last < THROTTLE_MS) return false;
  lastLogged.set(key, now);
  const { status, reason } = classifyProviderError(error);
  write(JSON.stringify({ event: "provider_error", provider, stage, status, reason }));
  return true;
}

/** For tests: forget what was logged. */
export function resetProviderLog() { lastLogged.clear(); }
