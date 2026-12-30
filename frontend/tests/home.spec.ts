import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import hi from "../messages/home/hi.json";
import en from "../messages/home/en.json";
import twinHi from "../messages/twin/hi.json";
import twinEn from "../messages/twin/en.json";
import demandHi from "../messages/demand/hi.json";
import demandEn from "../messages/demand/en.json";
import profitHi from "../messages/profit/hi.json";
import profitEn from "../messages/profit/en.json";

test("selected public route and hovered route have distinct states", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.goto("/en/services");
  const selected = page.locator('header nav a[href="/en/services"]:visible');
  const hovered = page.locator('header nav a[href="/en/farmers"]:visible');
  await expect(selected).toHaveAttribute("aria-current", "page");
  await hovered.hover();
  await expect(hovered).not.toHaveAttribute("aria-current", "page");
  await expect.poll(async () => hovered.evaluate((link) => getComputedStyle(link, "::after").transform)).toBe("matrix(1, 0, 0, 1, -3, 0)");
  await expect.poll(async () => selected.evaluate((link) => getComputedStyle(link, "::after").transform)).toBe("matrix(1, 0, 0, 1, 0, 0)");
  expect(await hovered.evaluate((link) => getComputedStyle(link, "::after").height)).toBe("6px");
  expect(await selected.evaluate((link) => getComputedStyle(link, "::after").height)).toBe("3px");
});

for (const [locale, content] of [
  ["hi", hi],
  ["en", en],
] as const) {
  test(`homepage navigation, filters and disclosures in ${locale}`, async ({
    page,
  }) => {
    test.setTimeout(120000);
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
    await expect(page.locator("main .service-card")).toHaveCount(3);
    await expect(
      page.locator(
        "main #faq,main #services,main #about,main #farmers,main #retailers",
      ),
    ).toHaveCount(0);
    await expect(page.getByText(content.highlights)).toBeVisible();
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
      if (width < 1024) await page.keyboard.press("Escape");
      const left = await page
        .locator("header a")
        .first()
        .evaluate((a) => a.getBoundingClientRect().left);
      expect(
        Math.abs((await page.locator("h1").boundingBox())!.x - left),
      ).toBeLessThan(2);
      expect(left).toBeLessThanOrEqual(Math.max(16, width * 0.06));
      expect(
        await page
          .locator("#services button,main a")
          .evaluateAll((nodes) =>
            nodes.every((n) => n.getBoundingClientRect().height >= 44),
          ),
      ).toBe(true);
    }
    await page.setViewportSize({ width: 320, height: 760 });
    await menu.click();
    await header
      .getByRole("link", { name: content.services, exact: true })
      .press("Enter");
    await expect(page).toHaveURL("/" + locale + "/services");
    await expect(header.getByRole("navigation")).toBeHidden();
    await expect(entries.first()).toBeInViewport();
    await page.waitForLoadState("load");
    await page.goBack({ waitUntil: "commit" });
    await expect(page.locator("h1")).toHaveText(content.headline.join(" "));
    await page.setViewportSize({ width: 1440, height: 850 });
    for (const [name, id] of [
      [content.farmerCta, "farmers"],
      [content.retailerCta, "retailers"],
    ]) {
      await page.getByRole("link", { name, exact: true }).click();
      await expect(page).toHaveURL("/" + locale + "/" + id);
      await expect(page.locator("#" + id)).toBeInViewport();
      await expect(
        page.locator("header nav:visible [aria-current=page]"),
      ).toHaveAttribute("href", "/" + locale + "/" + id);
      await expect(
        page.locator("main a[href*='login?audience=']"),
      ).toHaveAttribute(
        "href",
        "/" + locale + "/login?audience=" + id.slice(0, -1),
      );
      if (id === "farmers") {
        await page.waitForLoadState("load");
        await page.goBack({ waitUntil: "commit" });
        await expect(page).toHaveURL("/" + locale);
      }
    }
    await page.getByRole("link", { name: content.retailerCtaMore }).click();
    await expect(page.locator("#joining")).toBeVisible();
    await header.getByRole("link", { name: content.about }).click();
    await expect(page.locator("#about")).toBeInViewport();
    await header
      .getByRole("link", { name: content.services, exact: true })
      .click();
    await expect(entries).toHaveCount(9);
    for (const [key, [title, description]] of Object.entries(content.modules)) {
      if (key === "profit") {
        const copy = locale === "hi" ? profitHi : profitEn;
        const profit = entries.filter({ hasText: copy.title });
        await expect(profit.getByRole("link", { name: copy.open, exact: true })).toHaveAttribute("href", `/${locale}/farmer/profit`);
        await expect(profit.getByText(copy.intro, { exact: true })).toBeVisible();
        await expect(profit.getByText(content.upcoming, { exact: true })).toHaveCount(0);
        continue;
      }
      if (key === "demand") {
        const copy = locale === "hi" ? demandHi : demandEn;
        const demand = entries.filter({ hasText: copy.title });
        await expect(demand.getByRole("link", { name: copy.open, exact: true })).toHaveAttribute("href", `/${locale}/farmer/demand`);
        await expect(demand.getByText(copy.intro, { exact: true })).toBeVisible();
        await expect(demand.getByText(content.upcoming, { exact: true })).toHaveCount(0);
        continue;
      }
      if (key === "twin") {
        const copy = locale === "hi" ? twinHi : twinEn;
        const twin = entries.filter({ hasText: copy.title });
        await expect(twin.getByRole("link", { name: copy.open, exact: true })).toHaveAttribute("href", `/${locale}/farmer/twin`);
        await expect(twin.getByText(copy.invitation, { exact: true })).toBeVisible();
        await expect(twin.getByText(copy.availability, { exact: true })).toBeVisible();
        await expect(twin.getByText(content.upcoming, { exact: true })).toHaveCount(0);
        continue;
      }
      if (key === "saathi") {
        const assistant = entries.filter({ hasText: content.saathiDiscovery.title });
        await expect(assistant.getByText(content.saathiDiscovery.description, { exact: true })).toBeVisible();
        await expect(assistant.getByRole("link", { name: content.saathiDiscovery.open, exact: true })).toHaveAttribute("href", `/${locale}/farmer/saathi`);
        await expect(assistant.getByText(content.upcoming, { exact: true })).toHaveCount(0);
        continue;
      }
      const card = entries.filter({ hasText: title });
      await expect(card.getByText(description, { exact: true })).toBeVisible();
      await expect(card.getByText(content.upcoming)).toBeVisible();
      await expect(
        card.getByText("Krishiora " + key[0].toUpperCase() + key.slice(1)),
      ).toBeVisible();
    }
    const bazaar = entries.filter({ hasText: "Krishiora Bazaar" });
    await bazaar.hover();
    await expect
      .poll(() =>
        bazaar.locator("svg").evaluate((icon) => {
          const style = getComputedStyle(icon);
          const tint = document.createElement("span");
          tint.style.backgroundColor = "var(--color-tint)";
          document.body.append(tint);
          const expected = getComputedStyle(tint).backgroundColor;
          tint.remove();
          return (
            style.backgroundColor === expected && style.stroke !== expected
          );
        }),
      )
      .toBe(true);
    const totals = { plan: 2, care: 2, trade: 3, manage: 2, all: 9 };
    for (const key of ["plan", "care", "trade", "manage", "all"] as const) {
      const filter = page.getByRole("link", {
        name: content.filters[key],
        exact: true,
      });
      await filter.click();
      await expect(filter).toHaveAttribute("aria-current", "true");
      await expect(entries).toHaveCount(totals[key]);
      await expect(page).toHaveURL(
        "/" + locale + "/services?topic=" + key + "#services",
      );
    }
    await expect(page.getByText((locale === "hi" ? twinHi : twinEn).invitation, { exact: true })).toBeVisible();
    await page.getByRole("link", { name: content.faq }).click();
    await expect(page).toHaveURL("/" + locale + "/about#faq");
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
    await header.getByRole("link", { name: content.top, exact: true }).click();
    await expect(page).toHaveURL("/" + locale);
    await expect(page.locator("h1")).toHaveText(content.headline.join(" "));
    const other = locale === "hi" ? en : hi;
    await expect(
      header.getByRole("link", { name: other.language }),
    ).toHaveAttribute("href", locale === "hi" ? "/en" : "/hi");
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
  await page.getByRole("link", { name: hi.filters.all, exact: true }).click();
  await expect(page.getByRole("link", { name: twinHi.open, exact: true })).toHaveAttribute("href", "/hi/farmer/twin");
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

for (const [locale, copy] of [
  ["hi", hi],
  ["en", en],
] as const) {
  test(
    "public page layouts and keyboard access " + locale,
    async ({ page, baseURL }) => {
      test.setTimeout(120000);
      await page.emulateMedia({ reducedMotion: "reduce" });
      for (const path of [
        "services",
        "farmers",
        "retailers",
        "about",
      ] as const) {
        const url = "/" + locale + "/" + path;
        await page.goto(url);
        await expect(page.locator("h1")).toHaveCount(1);
        await expect(page.locator("link[rel=canonical]")).toHaveAttribute(
          "href",
          (process.env.SITE_ORIGIN ?? baseURL) + url,
        );
        await expect(page.locator(".site-enter")).toHaveCSS(
          "animation-name",
          "none",
        );
        for (const width of [320, 768, 1024, 1440]) {
          await page.setViewportSize({ width, height: 820 });
          await page.evaluate(() => document.fonts.ready);
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          ).toBe(true);
          if (width >= 1024)
            await expect(
              page.locator("header nav:visible [aria-current=page]"),
            ).toHaveText(copy[path]);
        }
        const details = {
          farmers: [
            copy.farmerIntro,
            ...copy.farmerBenefits,
            copy.farmerChecklist,
          ],
          retailers: [
            copy.retailerIntro,
            ...copy.retailerBenefits,
            copy.retailerChecklist,
          ],
          about: [
            ...copy.steps.flat(),
            ...copy.principleList.flat(),
            ...copy.questions.flat(),
          ],
          services: [...(locale === "hi" ? [profitHi.title, profitHi.intro, profitHi.open] : [profitEn.title, profitEn.intro, profitEn.open]), copy.status, ...Object.entries(copy.modules).filter(([key]) => key !== "saathi" && key !== "twin" && key !== "demand" && key !== "profit").flatMap(([, value]) => value), ...Object.values(copy.saathiDiscovery), ...(locale === "hi" ? [demandHi.title, demandHi.intro, demandHi.open] : [demandEn.title, demandEn.intro, demandEn.open]), ...(locale === "hi" ? [twinHi.invitation, twinHi.availability, twinHi.open] : [twinEn.invitation, twinEn.availability, twinEn.open])],
        }[path];
        const main = await page.locator("main").textContent();
        for (const text of details) expect(main).toContain(text);
        const result = await new AxeBuilder({ page }).analyze();
        expect(
          result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
        ).toEqual([]);
      }
    },
  );
}
test("homepage shortcuts open the correct guide without losing the shared header", async ({
  page,
}) => {
  await page.goto("/en");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: en.skip })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  for (const topic of ["plan", "care", "trade"] as const) {
    const card = page.locator(
      'main .service-card a[href="/en/services?topic=' + topic + '"]',
    );
    await card.press("Enter");
    await expect(page).toHaveURL("/en/services?topic=" + topic);
    await expect(page.locator("#services article")).toHaveCount(
      topic === "trade" ? 3 : 2,
    );
    await expect(
      page.getByRole("link", { name: en.filters[topic], exact: true }),
    ).toHaveAttribute("aria-current", "true");
    await page.goBack();
    await expect(page).toHaveURL("/en");
    await expect(page.locator("h1")).toHaveText(en.headline.join(" "));
    await expect(page.locator("main .service-card")).toHaveCount(3);
  }
  await page.goto("/hi?topic=plan&ref=saved#services");
  await expect(page).toHaveURL("/hi/services?topic=plan&ref=saved#services");
});
test("services language change preserves filter and history", async ({
  page,
}) => {
  await page.goto("/hi/services?topic=trade#services");
  await page.locator("header a[lang=en]").press("Enter");
  await expect(page).toHaveURL("/en/services?topic=trade#services");
  await expect(page.locator("#services article")).toHaveCount(3);
  await page.goBack();
  await expect(page).toHaveURL("/hi/services?topic=trade#services");
  await page.goForward();
  await expect(page).toHaveURL("/en/services?topic=trade#services");
  await page.goto("/");
  await expect(page).toHaveURL("/en");
});
