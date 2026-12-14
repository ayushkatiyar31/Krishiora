import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import hi from "../messages/home/hi.json";
import en from "../messages/home/en.json";

for (const [locale, content] of [
  ["hi", hi],
  ["en", en],
] as const) {
  test(`homepage navigation, filters and disclosures in ${locale}`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error" || message.type() === "warning")
        errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => {
      if (response.status() >= 400) errors.push(response.url());
    });
    await page.goto(locale === "hi" ? "/" : "/?lang=en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      content.headline.join(" "),
    );
    const entries = page.locator("#services article");
    await expect(entries).toHaveCount(9);
    for (const [key, [title, description]] of Object.entries(content.modules)) {
      const card = entries.filter({ hasText: title });
      await expect(card.getByText(description, { exact: true })).toBeVisible();
      await expect(card.getByText(content.upcoming)).toBeVisible();
      await expect(
        card.getByText("Krishiora " + key[0].toUpperCase() + key.slice(1)),
      ).toBeVisible();
    }
    const header = page.getByRole("banner");
    const menu = header.locator("summary");
    for (const width of [320, 360, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      if (width < 1024) {
        await menu.click();
        await expect(header.getByRole("navigation")).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(menu).toBeFocused();
        await menu.click();
      }
      await header
        .getByRole("link", { name: content.services, exact: true })
        .click();
      await expect(page).toHaveURL(/#services$/);
      if (width < 1024)
        await expect(header.getByRole("navigation")).toBeHidden();
      await expect(entries.first()).toBeInViewport();
      expect(
        await page
          .locator("#services button,main a")
          .evaluateAll((nodes) =>
            nodes.every((n) => n.getBoundingClientRect().height >= 44),
          ),
      ).toBe(true);
    }
    for (const [name, id] of [
      [content.farmerCta, "farmers"],
      [content.retailerCta, "retailers"],
    ]) {
      await page.getByRole("link", { name, exact: true }).click();
      await expect(page.locator("#" + id)).toBeInViewport();
    }
    await page.getByRole("link", { name: content.retailerCtaMore }).click();
    await expect(page.locator("#joining")).toBeVisible();
    await header.getByRole("link", { name: content.about }).click();
    await expect(page.locator("#about")).toBeInViewport();
    const totals = { plan: 2, care: 2, trade: 3, manage: 2, all: 9 };
    for (const key of ["plan", "care", "trade", "manage", "all"] as const) {
      const filter = page.getByRole("link", {
        name: content.filters[key],
        exact: true,
      });
      await filter.click();
      await expect(filter).toHaveAttribute("aria-current", "true");
      await expect(entries).toHaveCount(totals[key]);
    }
    await expect(page.getByText(content.modules.twin[1])).toBeVisible();
    await page.getByRole("link", { name: content.faq }).click();
    await expect(page.locator("#faq details")).toHaveCount(8);
    for (const [question, answer] of content.questions) {
      const summary = page.getByText(question, { exact: true });
      const body = page.getByText(answer, { exact: true });
      if (!(await body.isVisible())) await summary.press("Enter");
      await expect(body).toBeVisible();
      await summary.press("Space");
      await expect(body).toBeHidden();
    }
    await page.getByRole("link", { name: content.back }).click();
    await expect(page).toHaveURL(/#top$/);
    const other = locale === "hi" ? en : hi;
    await header.getByRole("link", { name: other.language }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      other.headline.join(" "),
    );
    expect(errors).toEqual([]);
  });
}

test("homepage works without JavaScript and falls back to Hindi", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ javaScriptEnabled: false, baseURL });
  await page.goto("/?lang=unknown");
  await expect(page.getByText(hi.farmerCta)).toBeVisible();
  await expect(page.getByText(hi.modules.twin[1])).toBeVisible();
  await page.getByRole("link", { name: hi.filters.trade }).click();
  await expect(page.locator("#services article")).toHaveCount(3);
  await expect(page.getByText(hi.modules.connect[0])).toBeVisible();
  await page.close();
});

test("homepage accessibility", async ({ page }) => {
  await page.goto("/");
  const report = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    report.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
  ).toEqual([]);
});
