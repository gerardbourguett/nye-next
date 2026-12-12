import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { ProviderHttpError, ProviderInvalidError, reportProviderError, resetProviderLog } from "../../lib/streams/provider-log";

beforeEach(resetProviderLog);

test("a provider failure becomes one structured line without secrets", () => {
  const lines: string[] = [];
  const write = (line: string) => lines.push(line);
  assert.equal(reportProviderError("twitch", "token", new ProviderHttpError(401), 0, write), true);
  assert.deepEqual(JSON.parse(lines[0]), { event: "provider_error", provider: "twitch", stage: "token", status: 401, reason: "http" });
  reportProviderError("twitch", "streams", new ProviderInvalidError("secret-looking text"), 0, write);
  reportProviderError("twitch", "users", new SyntaxError("Unexpected token in client_secret=abc"), 0, write);
  reportProviderError("youtube", "videos", Object.assign(new Error("timed out key=AIza"), { name: "TimeoutError" }), 0, write);
  reportProviderError("youtube", "feed", new TypeError("fetch failed"), 0, write);
  assert.deepEqual(lines.slice(1).map((line) => JSON.parse(line).reason), ["invalid", "invalid", "timeout", "network"]);
  assert.ok(lines.every((line) => !/secret|abc|AIza|fetch failed/.test(line)), lines.join("\n"));
});

test("one provider and stage logs at most once a minute", () => {
  const lines: string[] = [];
  const write = (line: string) => lines.push(line);
  const error = new ProviderHttpError(500);
  assert.equal(reportProviderError("twitch", "token", error, 1_000, write), true);
  assert.equal(reportProviderError("twitch", "token", error, 60_999, write), false);
  assert.equal(reportProviderError("twitch", "streams", error, 2_000, write), true);
  assert.equal(reportProviderError("youtube", "token", error, 2_000, write), true);
  assert.equal(reportProviderError("twitch", "token", error, 61_000, write), true);
  assert.equal(lines.length, 4);
});
