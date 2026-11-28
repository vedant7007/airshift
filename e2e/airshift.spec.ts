import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";

const PLACE = {
  name: "New Delhi, Delhi, India",
  latitude: 28.61,
  longitude: 77.21,
  countryCode: "IN",
};
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

/** /api/places is the only route that would reach the network in sample mode, so the browser's request is answered here. */
async function stubPlaces(page: Page): Promise<void> {
  await page.route("**/api/places**", (route) => route.fulfill({ json: { places: [PLACE] } }));
}

const placeInput = (page: Page): Locator =>
  page.getByRole("combobox", { name: /where are you breathing/i });
const planTitle = (page: Page): Locator =>
  page.getByRole("heading", { level: 1, name: "New Delhi" });

/** Reads the "Total breathed in" figure of the breath ledger as a number of micrograms. */
async function ledgerTotal(page: Page): Promise<number> {
  const ledger = page.getByRole("region", { name: "Breath ledger" });
  const text = await ledger.locator("tfoot td").innerText();
  return Number(text.replace(/[^\d]/g, ""));
}

async function choosePlace(page: Page): Promise<void> {
  await placeInput(page).pressSequentially("New Delhi");
  await page.getByRole("option", { name: PLACE.name }).click();
  await expect(page.getByText(`Using ${PLACE.name} (28.61°, 77.21°).`)).toBeVisible();
}

async function planDay(page: Page): Promise<void> {
  await page.goto("/");
  await choosePlace(page);
  await page.getByRole("button", { name: /read my air/i }).click();
  await expect(planTitle(page)).toBeVisible();
}

async function expectNoAxeViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(
    results.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target) })),
  ).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await stubPlaces(page);
});

test("full journey: plan, shifted day, another day, edit and reload", async ({ page }) => {
  await planDay(page);
  await expect(page.locator("#plan-title")).toBeFocused();

  const usualTotal = await ledgerTotal(page);
  await page.getByRole("button", { name: "Your shifted day" }).click();
  await expect(page.getByRole("button", { name: "Your shifted day" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("img", { name: /^Smog clock, your shifted day/ })).toBeVisible();
  const saansTotal = await ledgerTotal(page);
  expect(usualTotal).toBeGreaterThan(0);
  expect(saansTotal).toBeLessThan(usualTotal);
  await expect(
    page.getByRole("region", { name: "Breath ledger" }).locator(".struck").first(),
  ).toBeVisible();

  const days = page.getByRole("group", { name: "Forecast day" }).getByRole("button");
  await expect(days).toHaveCount(3);
  const other = page
    .getByRole("group", { name: "Forecast day" })
    .locator('button[aria-pressed="false"]')
    .first();
  const label = await other.innerText();
  const eyebrow = page.getByText(/^Air ledger · /);
  const before = await eyebrow.innerText();
  await other.click();
  await expect(page.getByRole("button", { name: label, exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(eyebrow).not.toHaveText(before);
  await expect(page.locator("#plan-title")).toBeFocused();

  await page.getByRole("button", { name: "Edit household" }).click();
  await expect(placeInput(page)).toHaveValue(PLACE.name);
  await expect(page.getByText(`Using ${PLACE.name} (28.61°, 77.21°).`)).toBeVisible();
  await page.getByRole("button", { name: "Back to my plan" }).click();
  await expect(planTitle(page)).toBeVisible();
  await expect(page.getByRole("button", { name: label, exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.reload();
  await expect(planTitle(page)).toBeVisible();
  await expect(page.getByRole("button", { name: label, exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("form", { name: "Your household" })).toHaveCount(0);

  await page.getByRole("button", { name: "New place" }).click();
  await expect(placeInput(page)).toHaveValue("");
  await page.reload();
  await expect(placeInput(page)).toBeVisible();
  await expect(planTitle(page)).toHaveCount(0);
});

test("validation: submitting without a place focuses the error summary", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /read my air/i }).click();
  const summary = page.getByRole("alert").filter({ hasText: "One detail needs fixing" });
  await expect(summary).toBeVisible();
  await expect(summary).toBeFocused();
  const link = summary.getByRole("link", {
    name: "Choose a place from the list, or use your location.",
  });
  await expect(link).toHaveAttribute("href", "#field-place");
  await expect(placeInput(page)).toHaveAttribute("aria-invalid", "true");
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

test("keyboard only: search, choose, submit and switch the day view", async ({
  page,
  isMobile,
}) => {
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
  await expect(placeInput(page)).toHaveValue(PLACE.name);
  await expect(page.getByRole("listbox", { includeHidden: true })).toBeHidden();

  // Enter in the closed combobox submits the form.
  await page.keyboard.press("Enter");
  await expect(page.locator("#plan-title")).toBeFocused();

  const saans = page.getByRole("button", { name: "Your shifted day" });
  await tabTo(page, saans);
  await page.keyboard.press("Space");
  await expect(saans).toHaveAttribute("aria-pressed", "true");

  const question = page.getByRole("textbox", { name: "Your question" });
  await tabTo(page, question, 120);
  await expect(question).toBeFocused();
});

test("landing page has no WCAG A/AA violations", async ({ page }) => {
  await page.goto("/");
  await expect(placeInput(page)).toBeVisible();
  await expectNoAxeViolations(page);
});

test("plan page has no WCAG A/AA violations in either view", async ({ page }) => {
  await planDay(page);
  await page.getByText("Hour-by-hour forecast table").click();
  await expectNoAxeViolations(page);
  await page.getByRole("button", { name: "Your shifted day" }).click();
  await expectNoAxeViolations(page);
});

test("layout fits the viewport without horizontal page scroll", async ({ page }) => {
  await planDay(page);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
