import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { ui as t } from "../messages/en.json";
import { ui as h, brand } from "../messages/hi.json";

const production = process.env.TEST_PRODUCTION === "1";
const widths = [320, 360, 390, 768, 1024, 1440];

test("homepage and preview availability", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    brand.tagline,
  );
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBe(width);
  }
  const response = await page.goto("/design-system");
  expect(response?.status()).toBe(production ? 404 : 200);
  await expect(page.getByRole("heading", { name: t.title })).toHaveCount(
    production ? 0 : 1,
  );
});

test.describe("component preview", () => {
  test.skip(production, "development only");
  test.beforeEach(async ({ page }) => {
    await page.goto("/design-system");
    await expect(page.getByRole("heading", { level: 2 })).toHaveCount(14);
  });

  test("responsive layouts and actual fonts", async ({ page }) => {
    const session = await page.context().newCDPSession(page);
    await session.send("DOM.enable");
    await session.send("CSS.enable");
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      expect(
        await page.evaluate(() =>
          Array.from(
            document.querySelectorAll("main section, main button, main label"),
          )
            .filter((el) => el.scrollWidth > el.clientWidth + 1)
            .map((el) => el.textContent),
        ),
      ).toEqual([]);
    }
    const { root } = await session.send("DOM.getDocument");
    for (const [selector, family] of [
      ["main h1", "Inter"],
      ["main h1 + p", "Noto Sans Devanagari"],
    ]) {
      const { nodeId } = await session.send("DOM.querySelector", {
        nodeId: root.nodeId,
        selector,
      });
      const { fonts } = await session.send("CSS.getPlatformFontsForNode", {
        nodeId,
      });
      expect(
        fonts.some(
          (font) => font.familyName.includes(family) && font.glyphCount > 0,
        ),
      ).toBe(true);
    }
  });
  test("buttons, fields and errors", async ({ page }) => {
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await expect(button(t.busy)).toBeDisabled();
    await expect(button(t.disabled)).toBeDisabled();
    await button(t.buttons[0]).click();
    await expect(page.locator("#part-4 output")).toContainText("1");
    await page.getByPlaceholder(h.hint).fill("कृषिओरा");
    await expect(page.getByText(h.required)).toHaveCount(0);
    await button(h.show).click();
    await expect(page.getByLabel(h.password, { exact: true })).toHaveAttribute(
      "type",
      "text",
    );
    await button(h.hide).click();
    await page.getByRole("switch").click();
    await expect(page.getByRole("switch")).toBeChecked();
    await button(h.retry).click();
    await expect(page.getByText(h.success)).toBeVisible();
  });
  test("keyboard tabs, menu, toast and focus restoration", async ({ page }) => {
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await page.getByRole("tab").first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab").last()).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByRole("tabpanel")).toContainText(t.type[0]);
    await button(t.menu).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitem").first()).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("menuitem", { name: t.reset })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#part-10 output")).toContainText("0");
    await button(t.toast).click();
    await expect(page.getByText(t.saved).first()).toBeVisible();
    await button(t.close).click();
    await expect(button(t.close)).toHaveCount(0);
  });
  test("small screen dialogs trap focus and support dismissal", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    for (const name of [t.dialog, t.sheet, t.confirm]) {
      const trigger = page.getByRole("button", { name, exact: true });
      await trigger.focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole(
        name === t.confirm ? "alertdialog" : "dialog",
      );
      await expect(dialog).toBeVisible();
      expect(
        await dialog.evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth &&
            el.getBoundingClientRect().right <= innerWidth,
        ),
      ).toBe(true);
      await page.keyboard.press("Tab");
      await expect(dialog.locator(":focus")).toHaveCount(1);
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await expect(trigger).toHaveCSS("outline-style", "solid");
    }
  });
  test("automated WCAG A and AA checks including contrast", async ({
    page,
  }) => {
    const results = await new AxeBuilder({ page })
      .include("main")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      results.violations.map((v) => [
        v.id,
        v.nodes.map((n) => [n.target, n.failureSummary]),
      ]),
    ).toEqual([]);
  });
});
