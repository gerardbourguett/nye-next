import { editionYear } from "../lib/edition";
import { crossingYear, IDS, STREAMS } from "./fixtures";
import { expect, test } from "./test";

const year = editionYear(Date.now());
const crossings = (page: import("@playwright/test").Page) =>
  page.getByRole("list", { name: "Places on Earth, in the order midnight reaches them" }).locator(":scope > li");

test("lists every crossing into the edition and draws the map", async ({ page }) => {
  await page.goto("/road-to");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The Relay.");
  const count = await crossings(page).count();
  expect(count).toBeGreaterThan(30); // half- and quarter-hour offsets included
  await expect(page.getByText(`/ ${count} crossings`)).toBeVisible();
  await expect(page.getByRole("group", { name: new RegExp(`already in ${year}`) })).toBeVisible();
  await expect(crossings(page).first()).toContainText("+14:00");
  // The last inhabited midnight; UTC−12 has no listed place.
  await expect(crossings(page).last()).toContainText("Pago Pago");
});

test("finds a place and marks it in the crossing order", async ({ page }) => {
  await page.goto("/road-to");
  await page.getByLabel("Find a place").fill("sydney");
  await page.getByRole("button", { name: "Show crossing" }).click();
  await expect(page.locator("#crossing-660 strong", { hasText: "Sydney" })).toBeVisible();
  await expect(page.locator("#crossing-660")).toBeFocused();

  await page.getByLabel("Find a place").fill("Nowhere");
  await page.getByRole("button", { name: "Show crossing" }).click();
  await expect(page.getByText("No listed place matches.")).toHaveText("No listed place matches. Pick one from the list.");
});

test("remembers the viewer's chosen place across visits", async ({ page }) => {
  await page.goto("/road-to");
  // Santiago observes UTC−3 at New Year, from the device's timezone.
  await expect(page.locator("#crossing--180")).toContainText("You are here");
  await page.getByLabel("Celebrating somewhere else?").fill("Auckland");
  await page.getByRole("button", { name: "Set my place" }).click();
  await expect(page.locator("#crossing-780")).toContainText("You are here · Auckland");
  await page.reload();
  await expect(page.locator("#crossing-780")).toContainText("You are here · Auckland");
  await page.getByRole("button", { name: "Use my device’s timezone" }).click();
  await expect(page.locator("#crossing-780")).not.toContainText("You are here");
});

test("previews the night and links a crossing's stream to the viewing room", async ({ page }) => {
  // A month before the wave whose Sydney slot is still ahead.
  await page.goto(`/road-to?at=${new Date(Date.UTC(crossingYear(Date.now()) - 1, 11, 1)).toISOString()}&speed=1`);
  await expect(page.getByRole("status").filter({ hasText: "Preview" })).toContainText("Nothing here is live.");
  await expect(page.getByRole("link", { name: /#\d{4}Live/ })).toHaveAttribute("href", /^\/\?at=.*&speed=1$/);
  const link = page.locator("#crossing-660").getByRole("link", { name: STREAMS.sydney.label });
  // The preview's clock travels with the link, so the room shares the relay's time.
  await expect(link).toHaveAttribute("href", new RegExp(`^/watch\\?slot=${IDS.crossing}&stream=youtube%3A${STREAMS.sydney.id}&at=.+&speed=1$`));
  await link.click();
  await expect(page).toHaveURL(/\/watch\?slot=.*&at=/);
  await expect(page.getByRole("status").filter({ hasText: "Preview" })).toContainText("Nothing here is live.");
  await expect(page.getByRole("status").filter({ hasText: STREAMS.sydney.label }))
    .toContainText("It will be selected here when that slot begins.");
});

test("a preview at the end of the wave shows every crossing done", async ({ page }) => {
  await page.goto(`/road-to?at=${new Date(Date.UTC(year, 0, 1, 11, 59)).toISOString()}&speed=1`);
  await expect(page.getByRole("heading", { name: "The relay is complete" })).toBeVisible();
  const count = await crossings(page).count();
  await expect(page.getByText(`${count} / ${count} crossings`)).toBeVisible();
  await expect(crossings(page).last()).toContainText("Crossed");
});

test("the wave: a region is selectable by keyboard, lists its zones and jumps to its row", async ({ page }) => {
  await page.goto("/road-to");
  const wave = page.getByRole("region", { name: "The wave" });
  await expect(wave).toBeVisible();
  const region = wave.getByRole("button", { name: /^UTC\+14:00,/ });
  await region.focus();
  await page.keyboard.press("Enter");
  await expect(region).toHaveAttribute("aria-pressed", "true");
  // Every IANA zone of the band, with its flag.
  const zones = wave.getByRole("list", { name: "Zones at UTC+14:00" }).locator("li");
  expect(await zones.count()).toBeGreaterThan(0);
  await expect(zones.first().locator("img")).toHaveAttribute("src", /^\/flags\/4x3\/[a-z]{2}\.svg$/);
  await wave.getByRole("button", { name: "Show in crossing order" }).click();
  await expect(page.locator("#crossing-840")).toBeFocused();
  await expect(wave.getByText("Map: Heitordp, Wikimedia Commons")).toBeVisible();

  // One tab stop for the whole map: arrows move between regions.
  await region.focus();
  await page.keyboard.press("ArrowRight");
  await expect(wave.getByRole("button", { name: /^UTC\+13:45,/ })).toBeFocused();
  await page.keyboard.press("Home");
  await expect(region).toBeFocused();
  expect(await wave.locator("use[role=button][tabindex='0']").count()).toBe(1);
});

test("the wave's scrubber previews the map without touching the board", async ({ page }) => {
  // Mid-wave in a preview, so the test does not depend on today's date.
  await page.goto(`/road-to?at=${new Date(Date.UTC(year - 1, 11, 31, 23, 30)).toISOString()}&speed=1`);
  const wave = page.getByRole("region", { name: "The wave" });
  const overview = page.getByText(/\d+ \/ \d+ crossings/);
  const before = await overview.textContent();
  const listBefore = await crossings(page).first().textContent();
  const mapBefore = await wave.getByRole("group", { name: /World time zones/ }).getAttribute("aria-label");

  const scrubber = wave.getByRole("slider", { name: /Explore the night/ });
  await scrubber.focus();
  await expect(scrubber).toHaveAttribute("aria-describedby", "relay-scrub-hint");
  await page.keyboard.press("End"); // after the last midnight: every band crossed
  await expect(wave.getByText(/Previewing the map at/)).toBeVisible();
  await expect(wave.getByRole("group", { name: /World time zones/ })).not.toHaveAttribute("aria-label", mapBefore ?? "");
  // Real time stays: the overview and the crossing list do not move.
  await expect(overview).toHaveText(before ?? "");
  await expect(crossings(page).first()).toHaveText(listBefore ?? "");

  await wave.getByRole("button", { name: "Back to now" }).click();
  await expect(wave.getByText(/Previewing the map at/)).toHaveCount(0);
  await expect(wave.getByRole("group", { name: /World time zones/ })).toHaveAttribute("aria-label", mapBefore ?? "");
});
