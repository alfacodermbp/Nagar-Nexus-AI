import { test, expect } from "@playwright/test";

const file = process.env.SKY_TEST_CAMERA;
test.skip(!file, "Set SKY_TEST_CAMERA to a local 30 fps Y4M capture");
test.use({
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      "--use-file-for-fake-video-capture=" + file,
    ],
  },
});
test("webcam preview stays live under backpressure", async ({ page }) => {
  let inflight = 0,
    peak = 0,
    completed = 0;
  await page.route("http://127.0.0.1:8000/**", async (route) => {
    const url = route.request().url().replace(":8000", ":8021"),
      sample = url.endsWith("/frame");
    if (sample) {
      inflight++;
      peak = Math.max(peak, inflight);
      await page.waitForTimeout(1600);
    }
    const response = await route.fetch({ url });
    if (sample) {
      completed++;
      inflight--;
    }
    await route.fulfill({ response });
  });
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await page.goto("/");
  await click("Launch demo");
  await click("Officer");
  await expect(
    page.getByRole("button", { name: "Officer", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".roleTabs")).toHaveCSS("display", "flex");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".roleTabs")).toHaveCSS("display", "grid");
  expect(
    await page.locator(".roleBar").evaluate((el) => el.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page
    .locator(".roleBar")
    .screenshot({ path: "../../.vercel/roles-phone.png" });
  await page.setViewportSize({ width: 1440, height: 920 });
  await page
    .locator(".roleBar")
    .screenshot({ path: "../../.vercel/roles-wide.png" });
  await click("Command Center");
  await click("Drone Intelligence");
  await page.getByLabel("Inspection source").selectOption("Webcam");
  await click("Start analysis");
  const v = page.locator(".skyScreen video");
  await expect.poll(() => inflight).toBe(1);
  const fps = await v.evaluate(
    (video) =>
      new Promise<number>((resolve) => {
        let count = 0;
        const start = performance.now();
        function step() {
          count++;
          const ms = performance.now() - start;
          if (ms < 3600)
            (video as HTMLVideoElement).requestVideoFrameCallback(step);
          else resolve((1000 * count) / ms);
        }
        step();
      }),
  );
  console.log(
    "Preview FPS",
    fps.toFixed(1),
    "completed",
    completed,
    "peak",
    peak,
  );
  expect(fps).toBeGreaterThan(15);
  expect(completed).toBeGreaterThan(0);
  expect(peak).toBe(1);
  await click("Stop analysis");
  await expect.poll(() => inflight).toBe(0);
  expect(
    await v.evaluate((el) => (el as HTMLVideoElement).srcObject),
  ).toBeNull();
  const ended = page.waitForResponse((r) => r.url().endsWith("/guide/end"));
  await click("End guide");
  await ended;
});
