import { test, expect, chromium } from "@playwright/test";
import { indianFormats } from "../src/i18n/format";
import { localizedPath } from "../src/i18n/navigation";
import { messages } from "../src/config/messages";

test("Indian numeric and time formats", () => {
  for (const locale of ["hi", "en"] as const) {
    const formats = indianFormats(locale);
    expect(formats.number(125000)).toBe("1,25,000");
    expect(formats.rupees(125000)).toBe("₹1,25,000");
    expect(formats.percent(0.125)).toBe("12.5%");
    const date = new Date("2026-12-13T19:00:00Z");
    expect(formats.date(date)).toMatch(
      locale === "hi" ? /14 दिसं?बर 2026|14 दिसम्बर 2026/ : /14 December 2026/,
    );
    expect(formats.time(date)).toMatch(/12:30|00:30/);
    expect(formats.relative(0)).toBe(locale === "hi" ? "आज" : "today");
    expect(date.toISOString()).toBe("2026-12-13T19:00:00.000Z");
  }
  expect(
    localizedPath("en", "/hi/farmer/dashboard", "lang=hi&topic=care"),
  ).toBe("/en/farmer/dashboard?topic=care");
});

test("root defaults to Hindi, honors legacy links and rejects unknown routes", async ({
  request,
}) => {
  const first = await request.get("/?topic=trade", {
    headers: { "Accept-Language": "en-IN" },
    maxRedirects: 0,
  });
  expect(first.status()).toBe(307);
  expect(first.headers().location).toMatch(/\/hi\?topic=trade$/);
  expect((await request.get("/favicon.ico")).status()).toBe(200);
  expect((await request.get("/?lang=en&topic=care")).url()).toMatch(
    /\/en\?topic=care$/,
  );
  expect((await request.get("/")).url()).toMatch(/\/en$/);
  for (const path of ["/hi/login", "/hi/account", "/en/login", "/en/account"]) {
    expect((await request.get(path, { maxRedirects: 0 })).status()).toBe(200);
  }
  for (const path of [
    "/fr",
    "/hi/unknown",
    "/en/unknown",
    "/fr/test",
    "/fr/login",
  ]) {
    expect((await request.get(path, { maxRedirects: 0 })).status()).toBe(404);
  }
  expect((await request.get("/hi?lang=en")).url()).toMatch(/\/hi\?lang=en$/);
  expect((await request.get("/")).url()).toMatch(/\/hi$/);
});

test("locale documents, metadata and translated content", async ({
  page,
  baseURL,
}) => {
  for (const locale of ["hi", "en"] as const) {
    const { landing: t, seo } = messages[locale];
    const response = await page.goto("/" + locale);
    expect(response?.status()).toBe(200);
    expect(await response?.text()).toContain('<html lang="' + locale + '"');
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page).toHaveTitle(seo.title);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      t.description,
    );
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute(
      "content",
      locale + "_IN",
    );
    const origin = process.env.SITE_ORIGIN ?? baseURL;
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      origin + "/" + locale,
    );
    for (const code of ["hi", "en", "x-default"]) {
      await expect(
        page.locator('link[hreflang="' + code + '"]'),
      ).toHaveAttribute("href", origin + "/" + (code === "en" ? "en" : "hi"));
    }
    const main = await page.locator("main").textContent();
    for (const text of [
      t.intro,
      t.status,
      t.farmerIntro,
      ...t.farmerBenefits,
      t.retailerIntro,
      ...t.retailerBenefits,
      t.work,
      ...t.steps.flat(),
      ...t.principleList.flat(),
      ...t.questions.flat(),
      ...Object.values(t.modules).flat(),
      ...Object.values(t.filters),
    ]) {
      expect(main).toContain(text);
    }
    const publicText = main?.replaceAll(/Krishiora [A-Za-z]+/g, "");
    expect(publicText).not.toMatch(
      locale === "hi" ? /[a-zA-Z]/ : /[\u0900-\u097f]/,
    );
  }
});

test("mobile keyboard switch preserves the page, query, anchor and history", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (["warning", "error"].includes(msg.type())) errors.push(msg.text());
  });
  const suffix = "?topic=trade&ref=a&ref=b#services";
  const logo = page.getByRole("banner").locator("a").first();
  await page.goto("/hi" + suffix);
  await expect(logo).toHaveAccessibleName(messages.hi.brand.name);
  await page
    .getByRole("banner")
    .getByRole("link", { name: "English" })
    .press("Enter");
  await expect(page).toHaveURL(
    (url) => url.pathname + url.search + url.hash === "/en" + suffix,
  );
  await expect(logo).toHaveAccessibleName(messages.en.brand.name);
  await expect(page.locator("#services article")).toHaveCount(3);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.goBack();
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await page.goForward();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page
    .getByRole("contentinfo")
    .getByRole("link", { name: "हिन्दी" })
    .click();
  await expect(page).toHaveURL(
    (url) => url.pathname + url.search + url.hash === "/hi" + suffix,
  );
  await expect(logo).toHaveAccessibleName(messages.hi.brand.name);
  expect(errors).toEqual([]);
});

test("saved choice survives a browser restart and explicit URLs win", async ({
  baseURL,
}, info) => {
  const launch = () =>
    chromium.launchPersistentContext(info.outputPath("locale-profile"), {
      baseURL,
      channel: info.project.use.channel,
    });
  const first = await launch();
  try {
    const page = await first.newPage();
    await page.goto("/");
    await expect(page).toHaveURL(/\/hi$/);
    await page
      .getByRole("banner")
      .getByRole("link", { name: "English" })
      .click();
    await expect(page).toHaveURL(/\/en$/);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  } finally {
    await first.close();
  }
  const second = await launch();
  try {
    const page = await second.newPage();
    await page.goto("/");
    await expect(page).toHaveURL(/\/en$/);
    await page.goto("/hi");
    await page.goto("/");
    await expect(page).toHaveURL(/\/hi$/);
  } finally {
    await second.close();
  }
});
