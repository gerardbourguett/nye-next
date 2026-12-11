import AxeBuilder from "@axe-core/playwright";

import { editionTag, editionYear } from "../lib/edition";
import { IDS, STREAMS } from "./fixtures";
import { expect, test } from "./test";

const year = editionYear(Date.now());

for (const [path, current] of [["/", "Countdown"], ["/road-to", "The Relay"], ["/watch", "Viewing room"]] as const) {
  test(`${path} has the shared header, marks itself and hides the admin`, async ({ page }) => {
    await page.goto(path);
    const nav = page.getByRole("navigation", { name: "Site" });
    await expect(page.getByRole("banner").getByRole("link", { name: editionTag(year) })).toHaveAttribute("href", "/");
    await expect(nav.getByRole("link", { name: current })).toHaveAttribute("aria-current", "page");
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
    await expect(nav.getByRole("link", { name: "vanderfondi on Twitch" })).toHaveAttribute("href", "https://www.twitch.tv/vanderfondi");
    await expect(page.getByRole("link", { name: /admin/i })).toHaveCount(0);
  });
}

test("the header carries a preview's clock to every page", async ({ page }) => {
  await page.goto("/road-to?at=2027-06-01T15:00:00Z&speed=1");
  const nav = page.getByRole("navigation", { name: "Site" });
  for (const [name, path] of [["Countdown", "/"], ["Viewing room", "/watch"]] as const) {
    await expect(nav.getByRole("link", { name })).toHaveAttribute("href", new RegExp(`^${path.replace("/", "\\/")}\\?at=.*&speed=1$`));
  }
});

test("home shows what the schedule has on now around the world, and what is next", async ({ page }) => {
  await page.goto("/");
  const world = page.getByRole("region", { name: "Around the world" });
  await expect(world).toContainText("On the schedule now · Rehearsal on now (test)");
  // The place comes from the stream's zone; a stream without one is named by its label.
  await expect(world.getByRole("link", { name: /^From Sydney/ })).toHaveAttribute("href", `/watch?slot=${IDS.now}&stream=youtube_channel%3A${STREAMS.harbour.id}`);
  await expect(world.getByRole("link", { name: /^Stream Studio camera \(test\)/ })).toHaveAttribute("href", `/watch?slot=${IDS.now}&stream=twitch%3Astudio_cam`);
  await expect(world.getByRole("listitem").filter({ hasText: "Coming up next (test)" })).toBeVisible();
  // Never a live claim: only the room asks the providers.
  await expect(world.getByText("Live", { exact: true })).toHaveCount(0);
});

test("the countdown shows dashes, not zeros, before the clock is read", async ({ page }) => {
  // Scripts answered empty: the page stays as the server sent it, without a failed request in the console.
  await page.route("**/*.js", (route) => route.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
  await page.goto("/");
  await expect(page.getByRole("timer")).toContainText("––");
  await expect(page.getByRole("timer")).not.toContainText("00");
});

test("each edition carries its accent: 2028 is pink", async ({ page }) => {
  await page.goto("/?at=2027-06-01T15:00:00Z&speed=1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("#2028Live");
  await expect(page.getByRole("main")).toHaveClass(/\bedition-pink\b/);
  await page.goto(`/?at=${new Date(Date.UTC(2026, 5, 1)).toISOString()}&speed=1`);
  await expect(page.getByRole("main")).toHaveClass(/\bedition-emerald\b/);
});

test("the relay's quick access stays on screen and jumps to the crossing order", async ({ page }) => {
  await page.goto("/road-to");
  const jump = page.getByRole("navigation", { name: "Jump to" });
  await expect(jump.getByRole("link", { name: /^Next: / })).toBeVisible();
  await jump.getByRole("link", { name: "Crossing order" }).click();
  await expect(page).toHaveURL(/#crossing-order$/);
  await expect(jump).toBeInViewport();
  await expect(page.getByRole("heading", { name: "Crossing order" })).toBeInViewport();
});

test("an unknown address is a 404 about other New Years, and accessible", async ({ page, consoleErrors }) => {
  const response = await page.goto("/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lost between New Years");
  await expect(page.getByRole("heading", { name: "Other New Years" })).toBeVisible();
  for (const name of ["Lunar New Year", "Nowruz", "Enkutatash", "Rosh Hashanah"]) await expect(page.getByText(name, { exact: true })).toBeVisible();
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  await expect(page.getByRole("navigation", { name: "Site" }).locator('[aria-current="page"]')).toHaveCount(0);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"]).analyze();
  expect(violations.map((violation) => violation.id)).toEqual([]);
  // The browser logs the document's own 404; that one is expected.
  consoleErrors.splice(0, consoleErrors.length, ...consoleErrors.filter((error) => !/status of 404/.test(error)));
});

test("responses carry the security headers and no framework banner", async ({ request }) => {
  const response = await request.get("/");
  const headers = response.headers();
  expect(headers["x-powered-by"]).toBeUndefined();
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["content-security-policy"]).toBe("frame-ancestors 'self'");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["permissions-policy"]).toContain("camera=()");
});

test("the web manifest names the edition and its icons load", async ({ request, page }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ name: editionTag(year), start_url: "/", display: "standalone" });
  for (const icon of manifest.icons as { src: string }[]) {
    const image = await request.get(icon.src);
    expect([icon.src, image.status(), image.headers()["content-type"]]).toEqual([icon.src, 200, "image/png"]);
  }
  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  await expect(page.locator('meta[name="theme-color"]')).toHaveCount(2);
});
