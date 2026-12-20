import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const farmer = {
  id: "000000000000000000000001",
  phoneNumber: "+919876543210",
  roles: ["FARMER"],
  permissions: ["farms:manage:self", "shops:discover:verified"],
  preferredLanguage: "en",
  accountStatus: "ACTIVE",
  phoneVerified: true,
  onboardingCompleted: true,
  requiresOnboarding: false,
  scope: "regular",
};

test("shop details are bilingual, responsive and accessible", async ({ page }) => {
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({ json: farmer }));
  await page.route("**/api/v1/shops/000000000000000000000001", (route) => route.fulfill({ json: {
    id: "000000000000000000000001", shopName: "Village Seeds", address: "Market road", villageCity: "Hisar", district: "Hisar", state: "Haryana", serviceCategories: ["SEEDS"], availability: "AVAILABLE", businessVerificationStatus: "VERIFIED", openingHours: [{ day: "MON", open: "09:00", close: "18:00", closed: false }], location: null,
  } }));
  for (const locale of ["hi", "en"]) {
    await page.goto(`/${locale}/farmer/shops/000000000000000000000001`);
    await expect(page.getByRole("heading", { name: "Village Seeds" })).toBeVisible();
    await expect(page.getByText(/09:00/)).toBeVisible();
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 820 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
  }
});

test("published shop directions omit farmer location and maps load only on request", async ({ page }) => {
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({ json: farmer }));
  await page.route("**/api/v1/shops/000000000000000000000001", (route) => route.fulfill({ json: {
    id: "000000000000000000000001", shopName: "Village Seeds", address: "Market road", villageCity: "Hisar", district: "Hisar", state: "Haryana", serviceCategories: ["SEEDS"], availability: "AVAILABLE", businessVerificationStatus: "VERIFIED", openingHours: [], location: { type: "Point", coordinates: [75.72, 29.15] },
  } }));
  let tiles = 0;
  await page.route("https://tile.openstreetmap.org/**", (route) => { tiles++; return route.abort(); });
  await page.goto("/en/farmer/shops/000000000000000000000001");
  const link = page.getByRole("link", { name: "Open directions in Google Maps" });
  await expect(link).toHaveAttribute("href", "https://www.google.com/maps/dir/?api=1&destination=29.15,75.72");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  expect(tiles).toBe(0);
  await page.getByRole("button", { name: "Load interactive map" }).click();
  await expect.poll(() => tiles).toBeGreaterThan(0);
  await expect(page.getByText("Map or address results are unavailable. Retry or use manual coordinates.")).toBeVisible();
});

test("nearby shops use a selected location and show only public details", async ({ page }) => {
  const queries: URL[] = [];
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({ json: farmer }));
  await page.route("**/api/v1/farms**", (route) => route.fulfill({ json: {
    items: [{ id: "farm-1", name: "North farm", village: "Hisar", latitude: 29.15, longitude: 75.72, status: "ACTIVE" }],
    total: 1, page: 1, pageSize: 50,
  } }));
  await page.route("**/api/v1/shops/nearby?**", (route) => {
    queries.push(new URL(route.request().url()));
    return route.fulfill({ json: { items: [{
      id: "shop-1", shopName: "Green Seeds", businessCategory: "AGRI_INPUTS", state: "Haryana",
      district: "Hisar", villageCity: "Hisar", address: "Market road", serviceCategories: ["SEEDS"],
      availability: "AVAILABLE", distanceMeters: 2400, businessVerificationStatus: "VERIFIED",
    }], total: 21, page: Number(new URL(route.request().url()).searchParams.get("page")), pageSize: 20, radiusKm: 10 } });
  });
  await page.goto("/en/farmer/shops");
  await expect(page.getByRole("heading", { name: "Nearby verified shops" })).toBeVisible();
  await expect(page.getByText("Green Seeds")).toHaveCount(0);
  await page.getByLabel("Latitude").fill("   ");
  await page.getByLabel("Longitude").fill("75.72");
  await page.getByRole("button", { name: "Find shops" }).click();
  await expect(page.getByText("Enter valid latitude and longitude values.")).toBeVisible();
  expect(queries).toHaveLength(0);
  await page.getByLabel("Use a saved farm").selectOption("farm-1");
  await expect(page.getByText("Green Seeds")).toBeVisible();
  await expect(page.getByText("About 2.4 km away")).toBeVisible();
  expect(queries.at(-1)?.searchParams.get("latitude")).toBe("29.15");
  await page.getByLabel("Service category").selectOption("SEEDS");
  await expect.poll(() => queries.at(-1)?.searchParams.get("serviceCategory")).toBe("SEEDS");
  await page.getByLabel("Search radius").selectOption("25");
  await expect.poll(() => queries.at(-1)?.searchParams.get("radiusKm")).toBe("25");
  await page.getByRole("button", { name: "Next" }).click();
  await expect.poll(() => queries.at(-1)?.searchParams.get("page")).toBe("2");
  await expect(page.getByText(/phone|licence|owner name/i)).toHaveCount(0);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 820 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width === 320 || width === 1440) {
      const result = await new AxeBuilder({ page }).analyze();
      expect(result.violations.map((item) => item.id)).toEqual([]);
    }
  }
});

test("shops handle empty responses, failures, and both languages", async ({ page }) => {
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({ json: farmer }));
  await page.route("**/api/v1/farms**", (route) => route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 50 } }));
  let fail = false;
  await page.route("**/api/v1/shops/nearby?**", (route) => fail
    ? route.fulfill({ status: 503, json: { code: "DATABASE_UNAVAILABLE" } })
    : route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 20, radiusKm: 10 } }));
  await page.goto("/hi/farmer/shops");
  await expect(page.locator("h1")).toContainText("दुकान");
  await page.getByLabel("अक्षांश").fill("29.15");
  await page.getByLabel("देशांतर").fill("75.72");
  await page.getByRole("button", { name: /दुकान.*खोज/ }).click();
  await expect(page.getByText(/कोई.*दुकान/)).toBeVisible();
  fail = true;
  await page.getByLabel("खोज की दूरी").selectOption("25");
  await expect(page.getByText("दुकानें नहीं खुल सकीं। फिर से कोशिश करें।")).toBeVisible();
  await page.goto("/en/farmer/shops");
  await expect(page.locator("h1")).toHaveText("Nearby verified shops");
});

test("shop discovery requires farmer authorization", async ({ page }) => {
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({ json: { ...farmer, roles: ["RETAILER"], permissions: ["retailer-profile:read:self"] } }));
  await page.goto("/en/farmer/shops");
  await expect(page.getByRole("heading", { name: "You do not have permission to access this page." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nearby verified shops" })).toHaveCount(0);
});

test("denied browser location leaves manual search available", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", { configurable: true, value: {
      getCurrentPosition: (_success: unknown, failure: (error: { code: number }) => void) => failure({ code: 1 }),
    } });
  });
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({ json: farmer }));
  await page.route("**/api/v1/farms**", (route) => route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 50 } }));
  await page.goto("/en/farmer/shops");
  await page.getByRole("button", { name: "Use my current location" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Location access was denied" })).toBeVisible();
  await expect(page.getByLabel("Latitude")).toBeVisible();
  await expect(page.getByLabel("Longitude")).toBeVisible();
});

test("retailer can save a permission-based location through the owner API", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 29.15, longitude: 75.72 });
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({ json: {
    ...farmer, roles: ["RETAILER"], permissions: ["retailer-profile:read:self", "retailer-profile:update:self"],
  } }));
  let shopVersion = 2;
  let location: { latitude: number; longitude: number } | null = null;
  await page.route("**/api/v1/onboarding/retailer/shop", (route) => route.fulfill({ json: {
    profile: { shopName: "Green Seeds", businessCategory: "AGRI_INPUTS", contactNumber: "+919876543210",
      state: "Haryana", district: "Hisar", villageCity: "Hisar", pinCode: "125001", address: "Market road",
      productCategories: ["SEEDS"], businessVerificationStatus: "VERIFIED", profileVersion: 2 },
    shop: { openingHours: [], serviceCategories: ["SEEDS"], availability: "AVAILABLE", publicVisible: false,
      location, shopVersion },
  } }));
  await page.route("**/api/v1/onboarding/retailer/shop/location", (route) => {
    expect(route.request().method()).toBe("PUT");
    expect(route.request().headers()["x-krishiora-csrf"]).toBe("1");
    const body = route.request().postDataJSON();
    expect(body).toEqual({ latitude: 29.15, longitude: 75.72, shopVersion: 2 });
    location = { latitude: body.latitude, longitude: body.longitude };
    shopVersion++;
    return route.fulfill({ json: { shopVersion, publicVisible: false } });
  });
  await page.goto("/en/retailer/management");
  await expect(page.getByRole("heading", { name: "Shop location" })).toBeVisible();
  await page.getByRole("button", { name: "Use my current location" }).click();
  await expect(page.getByLabel("Latitude")).toHaveValue("29.15");
  await page.getByRole("button", { name: "Save shop location" }).click();
  await expect(page.getByText("Location saved. Your shop is hidden until you enable public visibility again.")).toBeVisible();
  expect(location).toEqual({ latitude: 29.15, longitude: 75.72 });
});

test("retailer address search and map picker fail safely", async ({ page }) => {
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({ json: { ...farmer, roles: ["RETAILER"], permissions: ["retailer-profile:read:self"] } }));
  await page.route("**/api/v1/onboarding/retailer/shop", (route) => route.fulfill({ json: {
    profile: { shopName: "Shop", contactNumber: "+919876543210", state: "Haryana", district: "Hisar", villageCity: "Hisar", address: "Market", pinCode: "125001", productCategories: [], businessVerificationStatus: "VERIFIED", profileVersion: 1 },
    shop: { openingHours: [], serviceCategories: [], availability: "AVAILABLE", publicVisible: false, location: null, shopVersion: 1 },
  } }));
  let searches = 0;
  await page.route("https://photon.komoot.io/**", (route) => { searches++; expect(route.request().headers().cookie).toBeUndefined(); return route.fulfill({ json: { features: [{ geometry: { coordinates: [75.72, 29.15] }, properties: { name: "Hisar", country: "India" } }] } }); });
  await page.route("https://tile.openstreetmap.org/**", (route) => route.abort());
  await page.goto("/en/retailer/management");
  await page.getByLabel("Search village, town or shop address").fill("Hisar");
  expect(searches).toBe(0);
  await page.getByRole("button", { name: "Search address", exact: true }).click();
  await page.getByRole("button", { name: "Hisar, India" }).click();
  await expect(page.getByLabel("Latitude")).toHaveValue("29.15");
  await page.getByRole("button", { name: "Load interactive map" }).click();
  await expect(page.getByText("Map or address results are unavailable. Retry or use manual coordinates.")).toBeVisible();
  await page.setViewportSize({ width: 320, height: 820 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.getByLabel("Longitude")).toBeEditable();
});
