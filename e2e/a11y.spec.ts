import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { editionYear } from "../lib/edition";
import { adminSessionCookie } from "./fixtures";
import { expect, test } from "./test";

// WCAG 2.0/2.1 A and AA, plus axe's best practices, on every page in both colour schemes.
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"];

async function violations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return violations.map((violation) => ({
    rule: violation.id,
    impact: violation.impact,
    help: violation.help,
    // What axe measured (for contrast: the colours and the ratio), so a failure says what to change.
    targets: violation.nodes.slice(0, 4).map((node) => `${node.target.join(" ")} — ${node.any[0]?.message ?? node.failureSummary ?? ""}`),
  }));
}

// The night before the current edition's Jan 1, 22:00 UTC (19:00 in the test timezone): inside the home dial's window.
const DIAL_NIGHT = new Date(Date.UTC(editionYear(Date.now()) - 1, 11, 31, 22)).toISOString();

const PAGES: [name: string, path: string][] = [
  ["home", "/"],
  ["relay", "/road-to"],
  ["viewing room", "/watch"],
  ["home preview", `/?at=${DIAL_NIGHT}&speed=1`],
  ["admin sign-in", "/admin/login"],
  // The 2028 edition's pink accent, on the countdown and the relay.
  ["2028 home preview", "/?at=2027-06-01T15:00:00Z&speed=1"],
  ["2028 relay preview", "/road-to?at=2027-12-31T20:00:00Z&speed=1"],
];

// The relay pages carry roughly a thousand interactive SVG nodes (map regions, dial sectors and dots), and axe
// walks every one. On a cold start with all workers busy the first light-scheme run took 35-45 s (dark and warm runs
// take 10-20 s), past the 30 s default. test.slow() triples the timeout for just these tests; the assertions are unchanged.
const HEAVY = new Set(["relay", "home preview", "2028 relay preview"]);

for (const scheme of ["light", "dark"] as const) {
  test.describe(`${scheme} scheme`, () => {
    test.use({ colorScheme: scheme });

    for (const [name, path] of PAGES) {
      test(`${name} has no accessibility violations`, async ({ page }) => {
        test.slow(HEAVY.has(name), "axe walks about a thousand SVG nodes");
        await page.goto(path);
        // The dial loads on its own; audit it, not the page without it.
        if (name === "home preview") await expect(page.getByRole("group", { name: /Time-zone dial/ })).toBeVisible();
        await page.waitForLoadState("networkidle");
        expect(await violations(page)).toEqual([]);
      });
    }

    test("the viewing room with a stream selected has no accessibility violations", async ({ page }) => {
      await page.goto("/watch");
      await page.getByRole("complementary", { name: "On now" }).getByRole("button").nth(1).click();
      await page.waitForLoadState("networkidle");
      expect(await violations(page)).toEqual([]);
    });

    test("the relay with a place found has no accessibility violations", async ({ page }) => {
      test.slow();
      await page.goto("/road-to");
      await page.getByLabel(/find a place/i).fill("Sydney");
      await page.keyboard.press("Enter");
      await page.waitForLoadState("networkidle");
      expect(await violations(page)).toEqual([]);
    });

    test("the relay with a map region selected has no accessibility violations", async ({ page }) => {
      test.slow();
      await page.goto("/road-to");
      const region = page.getByRole("region", { name: "The wave" }).getByRole("button", { name: /^UTC\+14:00,/ });
      await region.focus();
      await page.keyboard.press("Enter");
      await page.waitForLoadState("networkidle");
      expect(await violations(page)).toEqual([]);
    });

    test("the home dial with a band selected has no accessibility violations", async ({ page }) => {
      test.slow();
      await page.goto(`/?at=${DIAL_NIGHT}&speed=1`);
      const sector = page.getByRole("group", { name: /Time-zone dial/ }).getByRole("button", { name: /^UTC\+14:00,/ });
      await sector.focus();
      await page.keyboard.press("Enter");
      await page.waitForLoadState("networkidle");
      expect(await violations(page)).toEqual([]);
    });

    test.describe("the schedule manager", () => {
      test.beforeEach(async ({ context }) => { await context.addCookies([adminSessionCookie()]); });

      test("has no accessibility violations", async ({ page }) => {
        await page.goto("/admin");
        await page.waitForLoadState("networkidle");
        expect(await violations(page)).toEqual([]);
      });
    });
  });
}
