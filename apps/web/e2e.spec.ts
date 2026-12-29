import { test, expect } from "@playwright/test";
test("Kanpur response loop", async ({ page }) => {
  await page.route("http://127.0.0.1:8000/**", async (r) => {
    const response = await r.fetch({
      url: r.request().url().replace(":8000", ":8021"),
    });
    await r.fulfill({ response });
  });
  page.setDefaultTimeout(12000);
  await page.goto("/");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const clickTool = (name: string) =>
    page.getByRole("dialog").getByRole("button", { name, exact: true }).click();
  const shot = async (name: string) => {
    await page.waitForTimeout(450);
    await page.screenshot({
      path: "../../docs/" + name + ".png",
      fullPage: true,
    });
  };
  await page.getByLabel("Layers").waitFor();
  await page.getByLabel("Rainfall", { exact: true }).fill("0");
  await page.getByText("0 road closures", { exact: true }).waitFor();
  await page.getByLabel("Rainfall", { exact: true }).fill("65");
  await page.getByText("29 road closures", { exact: true }).waitFor();
  await click("Test an 85 mm storm");
  await expect(page.locator(".hospitalCount")).toHaveText([
    "0 of 2 hospitals reachable",
    "2 of 2 hospitals reachable",
  ]);
  await page.getByRole("button", { name: /After cleanup/ }).click();
  await page.getByText("22 road closures", { exact: true }).waitFor();
  await click("Reset to 65 mm");
  await page.getByText("29 road closures", { exact: true }).waitFor();
  await shot("kanpur");
  await page
    .getByRole("heading", { name: "Follow one report to resolution." })
    .waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("mobile");
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
  for (const [width, height] of [
    [768, 1024],
    [1280, 800],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await shot("storm-" + width);
  }
  await click("Launch demo");
  await click("Officer");
  await expect(
    page.getByRole("button", { name: "Officer", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await click("Copilot");
  await click("Compare wards");
  await click("Ask");
  await page.getByText(/Open by ward/).waitFor();
  await click("FutureLab");
  await click("Compare plans");
  await page
    .getByText("Equity", { exact: true })
    .first()
    .waitFor({ state: "attached" });
  await click("Compare");
  await shot("lab");
  await click("All tools");
  await page
    .locator(".toolDialog")
    .getByRole("button", { name: "CityGraph", exact: true })
    .click();
  await click("Build CityGraph");
  await page
    .getByText(/synthetic Kanpur grid/)
    .first()
    .waitFor();
  await click("All tools");
  await page.getByLabel("Search tools").fill("hotspot");
  await page
    .locator(".toolDialog")
    .getByRole("button", { name: "Pulse", exact: true })
    .click();
  await click("Find hotspots");
  await page
    .getByText(/synthetic Kanpur grid/)
    .first()
    .waitFor();
  await click("All tools");
  await page
    .locator(".toolDialog")
    .getByRole("button", { name: "Replay", exact: true })
    .click();
  await page.getByLabel("Event filter").waitFor();
  await click("Worker");
  await click("Administrator");
  await click("Admin");
  await page.getByText("Fleet availability").waitFor();
  await click("End guide");
  await page.setViewportSize({ width: 390, height: 844 });
  const login = async (n: string) => {
    await page
      .locator(".gateway button")
      .nth(["Citizen portal", "Command center", "Staff sign in"].indexOf(n))
      .click();
    await click("Continue");
    const casesBtn = page.getByRole("button", { name: "Cases", exact: true });
    const toggle = page.getByLabel("Toggle sidebar");
    await toggle.waitFor();
    if (!(await casesBtn.isVisible())) await toggle.click();
    await casesBtn.waitFor();
  };
  if (process.env.NAGAR_LIVE_TESTS === "1") {
    await page.locator(".gateway button").first().click();
    await click("Use Supabase email");
    await expect(page.getByLabel("Email", { exact: true })).toHaveValue("");
    await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
    await click("Return to demo");
    await click("Close");
  }
  await login("Citizen portal");
  await click("Report");
  await page
    .getByLabel("Description")
    .fill("Market entrance drain covered with bags");
  await page
    .getByLabel("Evidence photos")
    .setInputFiles(["../../docs/mobile.png", "../../docs/kanpur.png"]);
  await expect(page.getByLabel("Remove photo 2")).toBeVisible();
  await shot("voice");
  await click("Submit report");
  await page.getByText("Market entrance drain covered with bags").waitFor();
  const cid = (await page.locator("aside b").first().innerText()).split(" ")[0];
  const open = () =>
    page.locator("aside button").filter({ hasText: cid }).click();
  await click("Sign out");
  await page.setViewportSize({ width: 1440, height: 900 });
  await login("Command center");
  await shot("command");
  await open();
  await click("Under Review");
  await click("Verified");
  await page.getByRole("button", { name: "Assigned", exact: true }).waitFor();
  await click("All tools");
  await page
    .locator(".toolDialog")
    .getByRole("button", { name: "Simulate", exact: true })
    .click();
  await click("Run simulation");
  await page.getByText("Closed roads").waitFor();
  await shot("scenario");
  if (process.env.NAGAR_LIVE_TESTS === "1") {
    await click("Use today’s forecast");
    await expect(page.locator(".weather")).toContainText("°C", {
      timeout: 12000,
    });
    await click("Run simulation");
    await page.getByText("Closed roads").waitFor();
    await click("3D");
    await expect(page.locator(".geoLabel")).toContainText("Mapbox · Kanpur", {
      timeout: 25000,
    });
    await expect(page.locator(".mapboxgl-marker").first()).toBeVisible();
    await shot("geography");
    await click("2D");
    await page.route("https://api.mapbox.com/styles/**", (r) => r.abort());
    await click("3D");
    await expect(page.locator(".maptag")).toContainText("Mapbox unavailable", {
      timeout: 25000,
    });
  }
  await click("Cases");
  await open();
  await click("Assigned");
  await page.locator("aside b").filter({ hasText: "Assigned" }).waitFor();
  await click("Sign out");
  await page.setViewportSize({ width: 390, height: 844 });
  await login("Staff sign in");
  await open();
  await page.context().grantPermissions(["geolocation"]);
  await page
    .context()
    .setGeolocation({ longitude: 80.34, latitude: 26.47, accuracy: 10 });
  await click("Route from GPS");
  await page.getByText(/km · mapped streets/).waitFor();
  await click("Share work GPS");
  await page.getByText(/GPS shared at/).waitFor();
  await click("Stop sharing");
  await page.getByText("Offline pack", { exact: true }).click();
  const pass = crypto.randomUUID();
  await page.getByLabel("Pack passphrase").fill(pass);
  await click("Save pack");
  await page.getByText(/Pack ready/).waitFor();
  await page.context().setOffline(true);
  const desk = await page.context().newPage();
  await desk.goto("http://127.0.0.1:3021/field-offline.html");
  await desk.getByLabel("Passphrase").fill(pass);
  await desk.getByRole("button", { name: "Unlock" }).click();
  await desk
    .locator("article")
    .filter({ hasText: cid })
    .getByText("Start work")
    .click();
  await desk.getByText(/1 pending/).waitFor();
  await desk.close();
  const recovered = await page.context().newPage();
  await recovered.goto("http://127.0.0.1:3021/");
  await recovered.getByLabel("Passphrase").fill(pass);
  await recovered.getByRole("button", { name: "Unlock" }).click();
  await recovered.getByText(/1 pending/).waitFor();
  await recovered.close();
  await page.getByLabel("Pack passphrase").fill(pass);
  await click("Restore pack");
  await page.getByText(/Restored. Select Sync/).waitFor();
  await page.getByText("Offline pack", { exact: true }).click();

  await page.locator("input[type=file]").setInputFiles("../../docs/kanpur.png");
  await shot("worker");
  await click("Completed");
  await page.getByText(/2 pending/).waitFor();
  await page.context().setOffline(false);
  await page.getByText(/0 pending/).waitFor();
  await expect(page.getByLabel("Refresh")).toBeEnabled();
  await page.locator("aside b").filter({ hasText: "Completed" }).waitFor();
  await click("Sign out");
  await login("Command center");
  await open();
  await click("Citizen Verification");
  await page
    .locator("aside b")
    .filter({ hasText: "Citizen Verification" })
    .waitFor();
  await click("Sign out");
  await login("Citizen portal");
  await click("Cases");
  await open();
  await click("Resolved");
  await page.locator("aside b").filter({ hasText: "Resolved" }).waitFor();
  await click("Review photographs");
  await page.getByAltText("after").waitFor();
  await page.getByAltText("before2").waitFor();
  await page.getByText(/Different image files|Identical images/).waitFor();
  await shot("resolved");
  await click("Sign out");
  await login("Command center");
  await click("All tools");
  await page
    .locator(".toolDialog")
    .getByRole("button", { name: "Insights", exact: true })
    .click();
  await page.getByText("Ward cleanliness").waitFor();
  await shot("insights");
  await click("All tools");
  await page
    .locator(".toolDialog")
    .getByRole("button", { name: "Updates", exact: true })
    .click();
  await expect(page.locator("aside button").first()).toContainText("Resolved");
  await click("Sign out");
  await page.locator(".gateway button").last().click();
  await click("Continue");
  const adminBtn = page.getByRole("button", { name: "Admin", exact: true });
  await page.getByLabel("Toggle sidebar").waitFor();
  if (!(await adminBtn.isVisible()))
    await page.getByLabel("Toggle sidebar").click();
  await adminBtn.click();
  await page.getByText("Audit log").waitFor();
  await shot("admin");
  console.log(
    "Navigation ms",
    await page.evaluate(
      () => performance.getEntriesByType("navigation")[0].duration,
    ),
  );
});

test("pricing and Orvo comparison", async ({ page }) => {
  await page.goto("/pricing.html");
  await page.getByLabel("Team size").fill("3");
  await page.getByRole("button", { name: "Monthly" }).click();
  await expect(page.locator("output")).toContainText("$30");
  await page.getByText("Select Business").click();
  await expect(page.locator("output")).toContainText("$60");
  await page.goto("/orvo/style-explorer.html");
  await expect(page.locator("iframe:visible")).toHaveCount(3);
  await expect(
    page.frameLocator("iframe:visible").first().locator("h1"),
  ).toContainText("idea");
});

test("Voice needs confirmation and stops on ambiguity", async ({ page }) => {
  let confident = false;
  await page.route("http://127.0.0.1:8000/**", async (r) => {
    if (r.request().url().endsWith("/voice") && r.request().method() === "POST")
      return r.fulfill({
        json: {
          category: "Blocked drain",
          description: "Blocked drain near bus stand",
          confident,
        },
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    await r.fulfill({
      response: await r.fetch({
        url: r.request().url().replace(":8000", ":8021"),
      }),
    });
  });
  await page.addInitScript(() =>
    Object.defineProperty(window, "SpeechRecognition", {
      value: class {
        onresult?: (e: unknown) => void;
        onend?: () => void;
        start() {
          setTimeout(() => {
            this.onresult?.({ results: [[{ transcript: "Drain blocked" }]] });
            this.onend?.();
          }, 10);
        }
        abort() {}
      },
    }),
  );
  await page.goto("/");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const clickTool = (name: string) =>
    page.getByRole("dialog").getByRole("button", { name, exact: true }).click();
  await page.locator(".gateway button").first().click();
  await click("Continue");
  await click("Report");
  await page.getByLabel(/Allow Gemini/).check();
  await expect(page.getByLabel(/Auto-submit/)).toBeDisabled();
  await page.getByLabel(/I confirm/).check();
  await page.getByLabel(/Auto-submit/).check();
  await click("Speak");
  await expect(page.getByText(/Unclear issue/)).toBeVisible();
  confident = true;
  await click("Speak");
  await expect(
    page.getByText("Blocked drain near bus stand", { exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Submit report" })).toHaveCount(
    0,
  );
});

test("PS04 keypad to inspection, buses, signals and alarms", async ({
  page,
}) => {
  await page.route("http://127.0.0.1:8000/**", async (r) => {
    const response = await r.fetch({
      url: r.request().url().replace(":8000", ":8021"),
    });
    await r.fulfill({ response });
  });
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const shot = async (name: string) => {
    await page.waitForTimeout(350);
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(page.viewportSize()!.width);
    await page.screenshot({
      path: "../../docs/ps04/" + name + ".png",
      fullPage: true,
    });
  };
  page.setDefaultTimeout(11000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.name));
  await page.goto("/");
  await click("Launch demo");
  await click("Try keypad");
  await click("Start simulated call");
  await click("2");
  await page.getByText(/1 report, 2 track/).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("setu");
  for (const digit of "13314205191")
    await page
      .locator(".pad")
      .getByRole("button", { name: digit, exact: true })
      .click();
  await page.getByText(/Save your reference/).waitFor();
  await click("Officer");
  await expect(
    page.getByRole("button", { name: "Officer", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const ccBtn = page
    .getByRole("button", { name: "Command Center", exact: true })
    .first();
  if (!(await ccBtn.isVisible()))
    await page.getByLabel("Toggle sidebar").click();
  await ccBtn.click();
  await page.getByText("ARRIVALS AT").waitFor();
  await shot("transit-mobile");
  await page.setViewportSize({ width: 1440, height: 900 });
  await click("Check road access");
  await page.getByText(/Modeled waterlogging/).waitFor();
  await shot("transit");
  await page.getByRole("button", { name: "Command Center", exact: true }).hover();
  await click("Drone Intelligence");
  await click("Run simulation");
  await page.getByLabel("Mission replay").waitFor();
  await page
    .getByLabel("Observation")
    .fill("Plastic bags beside a blocked drain");
  await click("Submit for review");
  await click("Approve observation");
  await page
    .getByText(/· Approved/)
    .first()
    .waitFor();
  await shot("sky");
  await click("Pause simulation");
  await page.getByLabel("Mission replay").fill("10");
  await page.getByText(/SKY.*Replayed/).waitFor();
  await page.getByRole("button", { name: "Command Center", exact: true }).hover();
  await click("Citizen Grievances");
  await page.getByText("IVR", { exact: true }).waitFor();
  await shot("signal");
  await page.getByRole("button", { name: "Command Center", exact: true }).hover();
  await click("Alert Center");
  await page.getByLabel("Sound settings").click();
  await click("Test sound");
  await page.getByLabel("Sound settings").click();
  await click("Acknowledge");
  await page
    .getByText(/Acknowledged ·/)
    .first()
    .waitFor();
  await shot("alert");
  await page.getByLabel("Low bandwidth").check();
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("alert-mobile");
  expect(errors).toEqual([]);
});

test("Sky camera, global sound, navigation and case review", async ({
  page,
}) => {
  await page.route("http://127.0.0.1:8000/**", async (r) => {
    const response = await r.fetch({
      url: r.request().url().replace(":8000", ":8021"),
    });
    await r.fulfill({ response });
  });
  await page.addInitScript(() => {
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      document.documentElement.dataset.beeps = String(
        Number(document.documentElement.dataset.beeps || 0) + 1,
      );
      return start.call(this, when);
    };
  });
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/");
  await click("Launch demo");
  await click("Administrator");
  await click("Command Center");
  await page.getByRole("button", { name: "Command Center", exact: true }).hover();
  await click("Drone Intelligence");
  await click("Run simulation");
  await page.getByRole("button", { name: "Command Center", exact: true }).hover();
  await click("Citizen Grievances");
  await page.waitForTimeout(2400);
  await page.getByRole("button", { name: "Command Center", exact: true }).hover();
  await click("Drone Intelligence");
  await page.getByText("Simulator · Running").waitFor();
  expect(await page.locator("html").getAttribute("data-beeps")).toBeNull();
  await page.getByLabel("Inspection source").selectOption("Replay");
  await click("Enable sound");
  await click("Start analysis");
  await page.getByRole("button", { name: "Link evidence" }).waitFor();
  await page.getByAltText("Cropped candidate for litter review").waitFor();
  await expect
    .poll(() => page.locator("html").getAttribute("data-beeps"), {
      timeout: 16000,
    })
    .not.toBe("1");
  await page.locator(".skyToast").waitFor({ state: "hidden", timeout: 15000 });
  await page
    .locator(".skyDesk")
    .screenshot({ path: "../../docs/ps04/camera.png" });
  await click("Stop analysis");
  await click("Link evidence");
  await page.getByText(/matches · Approved/).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .locator(".skyDesk")
    .screenshot({ path: "../../docs/ps04/camera-mobile.png" });
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await click("Pause simulation");
  await click("Resume simulation");
  await click("Stop simulation");
  await click("Reset simulation");
  await page.getByLabel("Inspection source").selectOption("MP4");
  await page.locator('.skyDesk input[accept="video/mp4"]').setInputFiles({
    name: "bad.mp4",
    mimeType: "video/mp4",
    buffer: Buffer.from("corrupt"),
  });
  await click("Start analysis");
  await page
    .getByRole("alert")
    .filter({ hasText: /corrupt|source|supported/i })
    .first()
    .waitFor();
  const ended = page.waitForResponse((r) => r.url().endsWith("/guide/end"));
  await click("End guide");
  expect((await ended).ok()).toBeTruthy();
});

test("Role search, QR and rain tools", async ({ page }) => {
  await page.route("http://127.0.0.1:8000/**", async (r) =>
    r.fulfill({
      response: await r.fetch({
        url: r.request().url().replace(":8000", ":8021"),
      }),
    }),
  );
  await page.goto("/");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const clickTool = (name: string) =>
    page.getByRole("dialog").getByRole("button", { name, exact: true }).click();
  await click("Launch demo");
  await page.getByText("How can we help?").waitFor();
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await click("All tools");
  const search = page.getByLabel("Search tools");
  await search.fill("Rescue");
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "Rescue" }),
  ).toHaveCount(0);
  await search.fill("garbgae");
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "Schedule" }),
  ).toBeVisible();
  await search.fill("DEMO-001");
  await search.press("ArrowDown");
  await page.keyboard.press("Enter");
  await click("Report at this asset");
  await expect(
    page.getByRole("combobox", { name: "Category", exact: true }),
  ).toHaveValue("Blocked drain");
  await click("Officer");
  await click("Rescue");
  await click("Compare drains");
  await page.getByText(/Oldest feasible/).waitFor();
  await click("All tools");
  await click("Rain checks");
  await page.getByText(/Completed drain jobs/).waitFor();
  await click("Administrator");
  await click("Performance");
  await page.getByText("Audit history").waitFor();
});
