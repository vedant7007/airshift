import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";

const PLACE = {
  name: "New Delhi, Delhi, India",
  latitude: 28.61,
  longitude: 77.21,
  countryCode: "IN",
};
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

/** Place search would reach the network even in sample mode, so the browser's request is answered here. */
async function stubPlaces(page: Page): Promise<void> {
  await page.route("**/api/places?**", (route) => route.fulfill({ json: { places: [PLACE] } }));
}

const placeInput = (page: Page): Locator =>
  page.getByRole("combobox", { name: "Where do you live?" });
const planTitle = (page: Page): Locator =>
  page.getByRole("heading", { level: 1, name: "New Delhi" });
const submitButton = (page: Page): Locator =>
  page.getByRole("button", { name: /plan my cleaner day/i });
const ledger = (page: Page): Locator =>
  page.getByRole("region", { name: "The numbers, activity by activity" });

/** Reads the "Total breathed in" figure of the ledger as a number of micrograms. */
async function ledgerTotal(page: Page): Promise<number> {
  const text = await ledger(page).locator("tfoot td").innerText();
  return Number(text.replace(/[^\d]/g, ""));
}

async function choosePlace(page: Page): Promise<void> {
  await placeInput(page).pressSequentially("New Delhi");
  await page.getByRole("option", { name: PLACE.name }).click();
  await expect(page.getByText(PLACE.name, { exact: true }).first()).toBeVisible();
}

async function planDay(page: Page): Promise<void> {
  await page.goto("/");
  await choosePlace(page);
  await submitButton(page).click();
  await expect(planTitle(page)).toBeVisible();
}

async function expectNoAxeViolations(page: Page): Promise<void> {
  // Contrast is measured on settled colours, not mid-way through an entrance animation.
  // Endless decorative loops (the live dot) are ignored.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (animation) =>
          animation.playState !== "running" ||
          animation.effect?.getTiming().iterations === Number.POSITIVE_INFINITY,
      ),
  );
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(
    results.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target) })),
  ).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await stubPlaces(page);
});

test("full journey: live air, plan, another day, edit and reload", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "Know when the air is safe to step out." }),
  ).toBeVisible();
  await choosePlace(page);
  const card = page.getByRole("region", { name: "Air right now" });
  await expect(card.getByText("Best time to be outside")).toBeVisible();
  await expect(card.getByRole("img", { name: /^PM2.5 for each hour of today/ })).toBeVisible();

  await submitButton(page).click();
  await expect(planTitle(page)).toBeVisible();
  await expect(page.locator("#plan-title")).toBeFocused();
  await expect(page.getByText(/% less$/).first()).toBeVisible();
  await expect(page.getByRole("list", { name: "Shifted day" })).toBeVisible();
  expect(await ledgerTotal(page)).toBeGreaterThan(0);
  await expect(ledger(page).locator(".struck").first()).toBeVisible();

  const days = page.getByRole("group", { name: "Forecast day" }).getByRole("button");
  await expect(days).toHaveCount(3);
  const other = page
    .getByRole("group", { name: "Forecast day" })
    .locator('button[aria-pressed="false"]')
    .first();
  const label = await other.innerText();
  const dateLine = page.getByText(/^Your cleaner day · /);
  const before = await dateLine.innerText();
  await other.click();
  await expect(page.getByRole("button", { name: label, exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(dateLine).not.toHaveText(before);
  await expect(page.locator("#plan-title")).toBeFocused();

  await page.getByRole("button", { name: "Edit routine" }).click();
  await expect(page.getByRole("heading", { name: "Edit your usual day" })).toBeVisible();
  await page.getByRole("button", { name: "← Back to my plan" }).click();
  await expect(planTitle(page)).toBeVisible();

  await page.reload();
  await expect(planTitle(page)).toBeVisible();
  await expect(page.getByRole("button", { name: label, exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.getByRole("button", { name: "Start over" }).click();
  await expect(placeInput(page)).toHaveValue("");
  await page.reload();
  await expect(placeInput(page)).toBeVisible();
  await expect(planTitle(page)).toHaveCount(0);
});

test("uses the platform's city guess, marked as approximate", async ({ page }) => {
  await page.setExtraHTTPHeaders({
    "x-vercel-ip-city": "New%20Delhi",
    "x-vercel-ip-country": "IN",
    "x-vercel-ip-latitude": "28.61",
    "x-vercel-ip-longitude": "77.21",
  });
  await page.goto("/");
  await expect(page.getByText("New Delhi, India", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Approximate, from your internet connection/)).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Air right now" }).getByText("Best time to be outside"),
  ).toBeVisible();
});

test("validation: submitting without a place links to the place search", async ({ page }) => {
  await page.goto("/");
  await submitButton(page).click();
  const summary = page.getByRole("alert").filter({ hasText: "One detail needs fixing" });
  await expect(summary).toBeVisible();
  await expect(summary).toBeFocused();
  const link = summary.getByRole("link", {
    name: "Choose a place from the list, or use your location.",
  });
  await expect(link).toHaveAttribute("href", "#field-place");
  await link.click();
  await expect(page).toHaveURL(/#field-place$/);
  await expect(placeInput(page)).toBeFocused();
});

/** Presses Tab until the target has focus, failing after a bounded number of steps. */
async function tabTo(page: Page, target: Locator, limit = 60): Promise<void> {
  for (let step = 0; step < limit; step += 1) {
    if (await target.evaluate((node) => node === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error("target never received focus");
}

test("keyboard only: search, choose, plan and reach the assistant", async ({ page, isMobile }) => {
  test.skip(isMobile, "Hardware keyboard journey runs on the desktop project.");
  await page.goto("/");
  await tabTo(page, placeInput(page));
  await page.keyboard.type("New Delhi");
  const option = page.getByRole("option", { name: PLACE.name });
  await expect(option).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect(option).toHaveAttribute("aria-selected", "true");
  await expect(placeInput(page)).toHaveAttribute(
    "aria-activedescendant",
    (await option.getAttribute("id")) ?? "",
  );
  await page.keyboard.press("Enter");
  await expect(page.getByText(PLACE.name, { exact: true }).first()).toBeVisible();

  await tabTo(page, submitButton(page), 120);
  await page.keyboard.press("Enter");
  await expect(page.locator("#plan-title")).toBeFocused();

  const question = page.getByRole("textbox", { name: "Your question" });
  await tabTo(page, question, 120);
  await expect(question).toBeFocused();
});

test("landing page has no WCAG A/AA violations, before and after choosing a place", async ({
  page,
}) => {
  await page.goto("/");
  await expect(placeInput(page)).toBeVisible();
  await expectNoAxeViolations(page);
  await choosePlace(page);
  await expect(page.getByText("Best time to be outside")).toBeVisible();
  await expectNoAxeViolations(page);
});

test("plan page has no WCAG A/AA violations", async ({ page }) => {
  await planDay(page);
  await page.getByText("Hour-by-hour forecast table").click();
  await expectNoAxeViolations(page);
});

test("layout fits the viewport without horizontal page scroll", async ({ page }) => {
  await planDay(page);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
