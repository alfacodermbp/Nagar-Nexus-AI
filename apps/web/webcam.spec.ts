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
  await page.getByLabel("Analysis mode").selectOption("can");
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

test("civic scan prompts review and clears stale alerts", async ({ page }) => {
  await page.addInitScript(() => {
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      const d = document.documentElement.dataset;
      d.alarms = String(Number(d.alarms || 0) + 1);
      d.audioState = this.context.state;
      return start.call(this, when);
    };
  });
  const scenes = [
    "Garbage pile",
    "Waterlogging",
    "Blocked drain",
    "Overflowing bin",
    "Clear",
    "Uncertain",
    "Unavailable",
    "Garbage pile",
  ];
  let count = 0;
  await page.route("http://127.0.0.1:8000/**", async (route) => {
    const url = route.request().url().replace(":8000", ":8021");
    if (url.endsWith("/sky/scan")) {
      expect(route.request().postDataJSON().consent).toBe(true);
      await route.fulfill({
        json: {
          issue: scenes[count++],
          visible: "Sample frame",
        },
      });
      return;
    }
    await route.fulfill({ response: await route.fetch({ url }) });
  });
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await page.goto("/");
  await click("Launch demo");
  await click("Officer");
  await click("Command Center");
  await page.getByRole("button", { name: "Command Center", exact: true }).hover();
  await click("Drone Intelligence");
  await page.getByLabel("Inspection source").selectOption("Webcam");
  await page.getByLabel("Analysis mode").selectOption("scene");
  await click("Start analysis");
  await expect(page.locator(".scanResult")).toContainText("Garbage pile", {
    timeout: 15000,
  });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page
      .locator(".skyDesk")
      .screenshot({ path: "../../.vercel/scan-" + width + ".png" });
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await expect(page.locator("html")).toHaveAttribute("data-alarms", "1");
  await expect(page.locator("html")).toHaveAttribute(
    "data-audio-state",
    "running",
  );
  for (let i = 1; i < scenes.length; i++) {
    if (i === 7) await click("Mute alerts");
    await click("Scan now");
    await expect(page.locator(".scanResult")).toContainText(scenes[i]);
    await expect(page.locator(".cameraAlarm")).toHaveCount(
      i < 4 || i === 7 ? 1 : 0,
    );
    await expect(page.locator("html")).toHaveAttribute(
      "data-alarms",
      String(Math.min(i + 1, 4)),
    );
  }
  await click("Stop analysis");
  await expect(page.locator(".scanResult")).toHaveCount(0);
  const closed = page.waitForResponse((r) => r.url().endsWith("/guide/end"));
  await click("End guide");
  await closed;
  await page.unrouteAll({ behavior: "wait" });
});

test("Waste-only capture downloads a crop and queues a scoped report", async ({
  page,
}) => {
  let seen = 0;
  await page.route("http://127.0.0.1:8000/**", async (route) => {
    const url = route.request().url().replace(":8000", ":8021");
    if (url.endsWith("/sky/scan")) {
      const objects = [
        { label: "Person", box: [0, 0, 80, 80] },
        { label: "Car", box: [90, 0, 90, 90] },
      ];
      if (seen++) objects.push({ label: "Waste", box: [120, 90, 180, 120] });
      await route.fulfill({
        json: {
          issue: seen === 1 ? "Clear" : "Discarded litter",
          material: "Metal",
          visible: "Synthetic test",
          objects,
        },
      });
    } else await route.fulfill({ response: await route.fetch({ url }) });
  });
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await page.goto("/");
  await click("Launch demo");
  await click("Officer");
  await click("Command Center");
  await click("Drone Intelligence");
  await page.getByLabel("Inspection source").selectOption("Webcam");
  await page.getByLabel("Analysis mode").selectOption("scene");
  await page.getByLabel("Auto-download waste crops").check();
  await click("Start analysis");
  await expect(page.locator(".scanResult")).toContainText("Clear", {
    timeout: 12000,
  });
  await expect(page.locator(".captureReview")).toHaveCount(0);
  const save = page.waitForEvent("download");
  await click("Scan now");
  expect((await save).suggestedFilename()).toMatch(/Webcam-Metal.*jpg/);
  await expect(page.locator(".captureReview")).toContainText("Dry · Metal");
  await click("Scan now");
  await expect(page.locator(".captureReview")).toHaveCount(1);
  await click("Stop analysis");
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 920 });
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page
      .locator(".skyDesk")
      .screenshot({ path: "../../.vercel/waste-" + width + ".png" });
  }
  await page.locator(".captureReview select").last().selectOption("KN-206");
  await click("Send for officer review");
  await expect(
    page.getByRole("button", { name: "Link evidence" }),
  ).toBeVisible();
  await expect(page.locator(".skyDesk")).toContainText(
    "Discarded litter · Metal",
  );
  const end = page.waitForResponse((r) => r.url().endsWith("/guide/end"));
  await click("End guide");
  await end;
  await page.unrouteAll({ behavior: "wait" });
});
