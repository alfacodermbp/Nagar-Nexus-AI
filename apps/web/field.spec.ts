import { test, expect } from "@playwright/test";
test("Portal demos skip authentication and open the selected role", async ({
  page,
}) => {
  const auth: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/auth/")) auth.push(r.method());
  });
  await page.route("http://127.0.0.1:8000/**", async (r) =>
    r.fulfill({
      response: await r.fetch({
        url: r.request().url().replace(":8000", ":8021"),
      }),
    }),
  );
  await page.goto("/");
  for (const [i, role] of [
    "Citizen",
    "Officer",
    "Worker",
    "Administrator",
  ].entries()) {
    await page.locator(".gateway button").nth(i).click();
    await page.locator(".login input[type=password]").fill("");
    await page
      .getByRole("button", { name: "Try demo without signing in" })
      .click();
    await expect(page.locator('.roleTabs [aria-pressed="true"]')).toHaveText(
      role,
      { timeout: 15000 },
    );
    const end = page.waitForResponse((r) => r.url().endsWith("/guide/end"));
    await page.getByText("End guide", { exact: true }).click();
    expect((await end).ok()).toBeTruthy();
  }
  expect(auth).toEqual([]);
});
test("Street fleet, sensor alert and storm review", async ({ page }) => {
  await page.route("http://127.0.0.1:8000/**", async (route) =>
    route.fulfill({
      response: await route.fetch({
        url: route.request().url().replace(":8000", ":8021"),
      }),
    }),
  );
  page.setDefaultTimeout(12000);
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.name));
  await page.goto("/");
  await click("Launch demo");
  await click("Officer");
  await click("Street routes");
  await click("Plan street routes");
  await expect(page.getByText(/return included/)).toBeVisible();
  await click("Bins");
  await click("92%");
  await expect(
    page
      .locator("article")
      .filter({ hasText: "DEMO-003" })
      .getByText(/Submitted/),
  ).toBeVisible();
  await click("Storm");
  await click("Assess risk");
  await expect(page.getByText("Response plan · modeled grid")).toBeVisible();
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.screenshot({
      path: "../../.vercel/storm-new-" + width + ".png",
      fullPage: true,
    });
  }
  await expect(
    page.getByText(/Inspect first · No pre-storm route/),
  ).toBeVisible();
  await click("Inspect this case");
  await expect(page.getByLabel("Inspection case")).toHaveValue("KN-206");
  await expect(page.getByText("Offline Bluetooth receiver ↗")).toBeVisible();
  await page
    .getByRole("button", { name: "Command Center", exact: true })
    .hover();
  await click("Smart Transit");
  await page.getByLabel("From stop").selectOption({ index: 1 });
  await page.getByLabel("To stop").selectOption({ index: 1 });
  await expect(
    page.getByRole("button", { name: /→ .*IST/ }).first(),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
test("Receiver replay works offline after initial visit", async ({
  page,
  context,
}) => {
  await page.goto("/receiver/index.html");
  await expect(page.getByText(/Ready offline/)).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  const frame = {
    at: 1,
    x: 80.32,
    y: 26.47,
    speed: 5,
    battery: 50,
    altitude: 40,
  };
  await page.locator("#file").setInputFiles({
    name: "sample.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify([frame, { ...frame, at: 2 }])),
  });
  await expect(page.locator("#count")).toHaveText("2");
  await page.getByText("Clear", { exact: true }).click();
  await page.locator("#file").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify([frame, frame])),
  });
  await expect(page.locator("#count")).toHaveText("0");
});
