import { expect, test } from "@playwright/test";

test("retailer verification page is authenticated and bilingual", async ({ page }) => {
  await page.route("**/api/v1/auth/me", (route) =>
    route.fulfill({
      json: {
        id: "000000000000000000000001",
        phoneNumber: "+919876543210",
        roles: ["RETAILER"],
        permissions: ["retailer-profile:update:self", "retailer-profile:read:self"],
        preferredLanguage: "en",
        accountStatus: "ACTIVE",
        phoneVerified: true,
        onboardingCompleted: true,
        requiresOnboarding: false,
        scope: "regular",
      },
    }),
  );
  await page.route("**/api/v1/onboarding/retailer/verification", (route) =>
    route.fulfill({ json: { status: "UNVERIFIED", licences: [], documents: [] } }),
  );
  await page.goto("/en/retailer/verification");
  await expect(page.getByRole("heading", { name: "Business and licence verification" })).toBeVisible();
  await expect(page.getByText("Not submitted")).toBeVisible();
  await page.goto("/hi/retailer/verification");
  await expect(page.getByRole("heading", { name: "कारोबार और लाइसेंस सत्यापन" })).toBeVisible();
});

test("admin verification dashboard requires privileged session and renders applications", async ({ page }) => {
  await page.route("**/api/v1/admin-auth/me", (route) =>
    route.fulfill({ json: { user: { id: "000000000000000000000002", fullName: "Admin", preferredLanguage: "en", role: "ADMIN" } } }),
  );
  await page.route("**/api/v1/admin/retailer-verifications**", (route) =>
    route.fulfill({
      json: {
        items: [{
          id: "000000000000000000000003",
          status: "PENDING",
          legalName: "Example Retail",
          reviewVersion: 0,
          profile: { shopName: "Example Shop" },
          licences: [],
          documents: [],
          statusHistory: [],
        }],
        page: 1,
        total: 1,
      },
    }),
  );
  await page.goto("/en/admin/retailer-verifications");
  await expect(page.getByRole("heading", { name: "Retailer verification" })).toBeVisible();
  await expect(page.getByText("Example Shop")).toBeVisible();
});

test("unauthenticated admin verification route redirects to sign-in", async ({ page }) => {
  await page.route("**/api/v1/admin-auth/me", (route) => route.fulfill({ status: 401, json: { code: "AUTHENTICATION_REQUIRED" } }));
  await page.route("**/api/v1/admin-auth/refresh", (route) => route.fulfill({ status: 401, json: { code: "AUTHENTICATION_REQUIRED" } }));
  await page.goto("/en/admin/retailer-verifications");
  await expect(page).toHaveURL(/\/en\/admin\/login$/);
});
