import { test, expect } from "@playwright/test";

const waste = process.env.SKY_WASTE_CAMERA;
test.skip(!waste, "Set SKY_WASTE_CAMERA to a Y4M waste clip");
test.use({
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      "--use-file-for-fake-video-capture=" + waste,
    ],
  },
});
test("Citizen camera creates a new report with evidence", async ({ page }) => {
  await page.route("http://127.0.0.1:8000/**", async (route) => {
    const url = route.request().url().replace(":8000", ":8021");
    await route.fulfill({ response: await route.fetch({ url }) });
  });
  await page.goto("/");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await click("Launch demo");
  await page.getByRole("button", { name: /Drone & webcam/ }).click();
  await expect(page.getByLabel("Analysis mode")).toHaveCount(0);
  await click("Start analysis");
  await click("New report");
  await expect(page.getByText(/Evidence · 1/)).toBeVisible();
  await expect(page.getByLabel("Description")).toHaveValue(
    new RegExp(String(new Date().getUTCFullYear()) + "-"),
  );
  await click("Submit report");
  await expect(page.getByText(/Report received · KN-/)).toBeVisible();
  await expect(page.locator(".roleTabs [aria-pressed=true]")).toHaveText(
    "Citizen",
  );
  await expect(page.getByText(/Awaiting review/).first()).toBeVisible();
  const ended = page.waitForResponse((r) => r.url().endsWith("/guide/end"));
  await click("End guide");
  expect((await ended).ok()).toBeTruthy();
  await page.unrouteAll({ behavior: "wait" });
});
