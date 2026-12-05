import { editionTag, editionYear } from "../lib/edition";
import { expect, test } from "./test";

test("counts down to the current edition", async ({ page }) => {
  const year = editionYear(Date.now());
  await page.goto("/");
  await expect(page).toHaveTitle(editionTag(year));
  await expect(page.getByRole("timer", { name: `Remaining time until January 1, ${year}` })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: `Progress of the year ${year - 1}` })).toBeVisible();
  await page.getByRole("link", { name: "See the relay" }).click();
  await expect(page).toHaveURL(/\/road-to$/);
});

test("after the viewer's own midnight, says the new year is here until the wave ends", async ({ page }) => {
  const year = editionYear(Date.now());
  // 05:00 UTC on January 1: past midnight in Santiago (UTC−3), before the wave ends at 12:00 UTC.
  await page.clock.install({ time: new Date(Date.UTC(year, 0, 1, 5)) });
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText(`It’s ${year} here. Midnight is still crossing the planet.`);
});

test("a preview counts down from the simulated instant, keeps it out of search and carries it on", async ({ page }) => {
  const year = editionYear(Date.now());
  // Two days before the edition's January 1, viewer-local.
  const at = new Date(year, 0, 1, 0, 0, 0).getTime() - 2 * 86_400_000;
  await page.goto(`/?at=${new Date(at).toISOString()}&speed=1`);
  await expect(page.getByRole("status").filter({ hasText: "Preview" })).toContainText("Nothing here is live.");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page).toHaveTitle(`${editionTag(year)} (preview)`);
  await expect(page.getByRole("timer")).toContainText("01");
  await expect(page.getByRole("link", { name: "Enter the viewing room" })).toHaveAttribute("href", /^\/watch\?at=.*&speed=1$/);
  await page.getByRole("link", { name: "Back to real time" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("Nothing here is live.")).toHaveCount(0);
});

test("a preview past midnight says the new year is here, then moves on to the next edition", async ({ page }) => {
  const year = editionYear(Date.now());
  await page.goto(`/?at=${new Date(Date.UTC(year, 0, 1, 5)).toISOString()}&speed=1`);
  await expect(page.getByRole("status").filter({ hasText: "It’s" })).toHaveText(`It’s ${year} here. Midnight is still crossing the planet.`);
  await page.goto(`/?at=${new Date(Date.UTC(year, 0, 1, 13)).toISOString()}&speed=1`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`#${year + 1}`);
  // The tab names the simulated edition too, not the real one.
  await expect(page).toHaveTitle(`${editionTag(year + 1)} (preview)`);
});

test("/health reports a readable schedule and a fresh catalog, without secrets", async ({ request }) => {
  const response = await request.get("/health");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(await response.json()).toEqual({ status: "ok", schedule: "ok", catalog: "ok", catalogAgeHours: 0 });
});

test.describe("the dial", () => {
  const year = editionYear(Date.now());
  const dial = (page: import("@playwright/test").Page) => page.getByRole("group", { name: /Time-zone dial/ });

  test("appears on the viewer's Dec 31, follows the preview and links to the relay row", async ({ page }) => {
    // 17:00 on Dec 31 in Santiago (UTC−3).
    await page.goto(`/?at=${new Date(Date.UTC(year - 1, 11, 31, 20)).toISOString()}&speed=1`);
    await expect(dial(page)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Midnight is crossing the planet" })).toBeVisible();
    const sector = dial(page).getByRole("button", { name: /^UTC\+14:00,/ });
    await sector.focus();
    await page.keyboard.press("Enter");
    // Only the selected band's dots are exposed; the other ~400 stay presentational.
    expect(await dial(page).getByRole("button").count()).toBeLessThan(80);
    await sector.focus();
    await page.keyboard.press("ArrowRight");
    await expect(dial(page).getByRole("button", { name: /^UTC\+13:45,/ })).toBeFocused();
    await sector.focus();
    const link = page.getByRole("link", { name: /See UTC\+14:00 in the crossing order/ });
    await expect(link).toHaveAttribute("href", /^\/road-to\?at=.*&speed=1#crossing-840$/);
    await link.click();
    await expect(page).toHaveURL(/\/road-to\?at=.*#crossing-840$/);
    // The hash names a real row of the crossing list.
    await expect(page.locator("#crossing-840")).toBeVisible();
  });

  test("is absent before the viewer's Dec 31, even when the server sent the data", async ({ page }) => {
    const bandsSent = (page: import("@playwright/test").Page) => page.locator("main").getAttribute("data-dial-bands");
    // Outside the server's window: nothing is sent at all.
    await page.goto(`/?at=${new Date(Date.UTC(year - 1, 11, 20)).toISOString()}&speed=1`);
    await expect(page.getByRole("timer")).toBeVisible();
    expect(await bandsSent(page)).toBe("0");
    await expect(dial(page)).toHaveCount(0);
    // Dec 30, 12:00 UTC is Dec 30 in Santiago: the server sends the bands, the viewer's own date declines them.
    await page.goto(`/?at=${new Date(Date.UTC(year - 1, 11, 30, 12)).toISOString()}&speed=1`);
    await expect(page.getByRole("timer")).toBeVisible();
    expect(Number(await bandsSent(page))).toBeGreaterThan(30);
    await expect(dial(page)).toHaveCount(0);
  });

  test("is there until the wave ends at 12:00 UTC on Jan 1, and gone after", async ({ page }) => {
    await page.goto(`/?at=${new Date(Date.UTC(year, 0, 1, 11, 59)).toISOString()}&speed=1`);
    await expect(dial(page)).toBeVisible();
    // The edition hands over: the next edition's window has not opened.
    await page.goto(`/?at=${new Date(Date.UTC(year, 0, 1, 12)).toISOString()}&speed=1`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(`#${year + 1}`);
    expect(await page.locator("main").getAttribute("data-dial-bands")).toBe("0");
    await expect(dial(page)).toHaveCount(0);
  });

  test("a tab opened before the window asks again, a bounded number of times, once the window opens", async ({ page }) => {
    test.slow(); // many fake-clock jumps, each followed by a short real wait
    // The server runs on real time (outside the window), so every answer carries no bands: the retries must stop by themselves.
    let requests = 0;
    page.on("request", (request) => { const url = new URL(request.url()); if (url.pathname === "/" && url.searchParams.has("_rsc")) requests += 1; });
    await page.clock.install({ time: new Date(Date.UTC(year - 1, 11, 30, 9, 59, 50)) });
    await page.goto("/");
    await expect(page.getByRole("timer")).toBeVisible();
    await page.clock.runFor(5_000);
    expect(requests, "nothing is requested before the window opens").toBe(0);
    await page.clock.runFor(35_000); // the window opened 10 s after the start; the first attempt follows within 20 s
    await expect.poll(() => requests).toBeGreaterThanOrEqual(1);
    // Each jump fires the pending retry once; five attempts is the most there ever are.
    for (let step = 0; step < 8; step++) {
      await page.clock.fastForward(61_000);
      await page.waitForTimeout(250);
    }
    expect(requests).toBeGreaterThanOrEqual(3);
    expect(requests).toBeLessThanOrEqual(5);
    const settled = requests;
    for (let step = 0; step < 3; step++) {
      await page.clock.fastForward(61_000);
      await page.waitForTimeout(250);
    }
    expect(requests, "no loop once the attempts are used").toBe(settled);
  });

  test("is absent in real time outside the window", async ({ page }) => {
    await page.clock.install({ time: new Date(Date.UTC(year - 1, 11, 4, 12)) });
    await page.goto("/");
    await expect(page.getByRole("timer")).toBeVisible();
    await expect(dial(page)).toHaveCount(0);
  });
});
