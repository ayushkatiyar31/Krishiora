import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AdminDashboard } from "../src/features/dashboard/admin-dashboard";
import { messages } from "../src/config/messages";
import hi from "../messages/admin/hi.json";
import en from "../messages/admin/en.json";

for (const locale of ["hi", "en"] as const) {
  test("admin route stays closed in " + locale, async ({ page, request }) => {
    const path = "/" + locale + "/admin/dashboard";
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByText({ hi, en }[locale].title)).toHaveCount(0);
    const denied = await request.get(path + "?role=ADMIN&preview=1", {
      headers: { "X-Role": "ADMIN" },
    });
    expect(denied.status()).toBe(404);
    expect(await denied.text()).not.toContain({ hi, en }[locale].auditNote);
  });
}

test("isolated admin layout in both languages", async ({ page }) => {
  // Reuse the application styles only. This document exists solely inside this test page.
  await page.goto("/hi");
  const styles = await page
    .locator('link[rel="stylesheet"]')
    .evaluateAll((links) => links.map((link) => link.outerHTML).join(""));
  expect(styles).toBeTruthy();
  for (const locale of ["hi", "en"] as const) {
    const other = locale === "hi" ? "en" : "hi";
    const content = renderToStaticMarkup(
      createElement(AdminDashboard, {
        locale,
        languageHref: "/__layout_fixture/" + other,
      }),
    );
    await page.route("**/__layout_fixture/" + locale, (route) =>
      route.fulfill({
        contentType: "text/html; charset=utf-8",
        body:
          '<!doctype html><html lang="' +
          locale +
          '"><head><title>' +
          { hi, en }[locale].title +
          "</title>" +
          styles +
          "</head><body>" +
          content +
          "</body></html>",
      }),
    );
  }
  await page.goto("/__layout_fixture/hi");
  for (const locale of ["hi", "en"] as const) {
    const copy = { hi, en }[locale];
    await expect(page.locator("h1")).toHaveText(copy.title);
    await expect(page.locator("main h3")).toHaveCount(9);
    await expect(
      page.getByText(messages[locale].landing.upcoming, { exact: true }),
    ).toHaveCount(9);
    await expect(page.locator("form,button,main a,table")).toHaveCount(0);
    for (const width of [320, 360, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            Array.from(document.links).every(
              (a) => a.getBoundingClientRect().height >= 44,
            ),
        ),
      ).toBe(true);
      await expect(page.locator("nav")).toHaveCSS(
        "position",
        width >= 1024 ? "sticky" : "fixed",
      );
      if (width === 320 || width === 1440)
        expect(
          (await new AxeBuilder({ page }).analyze()).violations.map(
            (v) => v.id,
          ),
        ).toEqual([]);
    }
    for (const id of ["people", "operations", "platform"]) {
      await page.locator('nav a[href="#' + id + '"]').press("Enter");
      await expect(page.locator("#" + id)).toBeFocused();
    }
    if (locale === "hi") await page.locator("header a[lang=en]").click();
  }
});
