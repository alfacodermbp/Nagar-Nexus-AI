import { test, expect } from "@playwright/test";

test.skip(
  process.env.NAGAR_GATE !== "1",
  "Production UI with loopback identity fixtures",
);
test("Gateway respects database roles and tab boundaries", async ({
  page,
  context,
  request,
}) => {
  let identity = "citizen",
    expired = false;
  const sessions = new Map<string, string>();
  for (const role of ["citizen", "officer", "worker", "admin"]) {
    const response = await request.post(
      "http://127.0.0.1:8021/api/v1/auth/login",
      { data: { name: role, password: "Kanpur!2026" } },
    );
    expect(response.ok()).toBeTruthy();
    sessions.set(role, (await response.json()).token);
  }
  await context.route("**/auth/v1/**", async (route) => {
    const user = {
      id: identity,
      email: "test@example.invalid",
      app_metadata: {},
      user_metadata: {},
      aud: "authenticated",
    };
    await route.fulfill({
      json: {
        access_token: "fixture-" + identity,
        expires_in: 3600,
        token_type: "bearer",
        refresh_token: "local-only",
        user,
      },
    });
  });
  await context.route("http://127.0.0.1:8000/**", async (route) => {
    const url = route.request().url().replace(":8000", ":8021");
    if (url.endsWith("/health"))
      return route.fulfill({
        json: {
          hosted: true,
          supabase: true,
          demo: false,
          categories: ["Road litter"],
        },
      });
    if (expired)
      return route.fulfill({ status: 401, json: { detail: "expired" } });
    if (url.endsWith("/sky/scan"))
      return route.fulfill({
        json: {
          issue: "Garbage pile",
          local: true,
          sceneScore: 0.87,
          visible: "Check scene",
          objects: [],
        },
      });
    const id = route.request().headers().authorization?.split("fixture-")[1];
    const response = await route.fetch({
      url,
      headers: { ...route.request().headers(), authorization: "Bearer " + sessions.get(id) },
    });
    await route.fulfill({ response });
  });
  await page.addInitScript(() => {
    const paint = document.createElement("canvas");
    paint.width = 640;
    paint.height = 360;
    const ctx = paint.getContext("2d")!;
    let n = 0;
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => {
        const draw = () => {
          const k = 70 + 5 * (Math.floor(n++ / 12) % 3);
          ctx.fillStyle = "rgb(" + k + "," + k + "," + k + ")";
          ctx.fillRect(0, 0, 640, 360);
          ctx.fillStyle = "#fff";
          for (let i = 0; i < 640; i += 17) ctx.fillRect(i, 0, 5, 360);
          ctx.fillStyle="#151515";ctx.fillRect(40+160*(Math.floor(n/12)%3),30,98,230);
        };
        draw();
        setInterval(draw, 80);
        return paint.captureStream(15);
      },
    });
  });
  await page.goto("/");
  await expect(page.getByText("Launch demo")).toHaveCount(0);
  const login = async (role: string) => {
    await page.getByLabel("Sign in by role").selectOption(role);
    await page.locator(".login input[type=email]").fill("test@example.invalid");
    await page
      .locator(".login input[type=password]")
      .fill("local-test-password");
    await page
      .locator(".login")
      .getByRole("button", { name: "Continue" })
      .click();
  };
  await login("admin");
  await expect(page.locator(".login")).toContainText("does not match");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  for (const role of sessions.keys()) {
    identity = role;
    await login(role);
    await expect(page.locator(".rolePill")).toHaveText(role);
    await page.reload();
    await expect(page.locator(".rolePill")).toHaveText(role);
    if (role === "citizen") {
      const other = await context.newPage();
      await other.goto("/?role=admin#officer");
      await expect(other.locator(".accessGate")).toBeVisible();
      await other.close();
      await page.getByRole("button", { name: /Drone & webcam/ }).click();
      const start = page.getByRole("button", { name: "Start analysis" });
      await expect(start).toBeDisabled();
      await page.getByLabel(/I authorize/).check();
      await start.click();
      await expect(page.getByAltText("Evidence 3")).toBeVisible({
        timeout: 18000,
      });
      await page
        .getByRole("button", { name: "New report", exact: true })
        .first()
        .click();
      await expect(page.getByLabel("Remove photo 3")).toBeVisible();
      await page.getByLabel(/I confirm the pin/).check();
      await page.getByRole("button", { name: /Auto-submit these/ }).click();
      await page.getByRole("button", { name: /Cancel automatic/ }).click();
      await page
        .getByRole("button", { name: "Submit report", exact: true })
        .click();
      await expect(page.getByText(/Report received · KN-/)).toBeVisible({
        timeout: 10000,
      });
      expired = true;
      await page.getByLabel("Refresh", { exact: true }).click();
    } else await page.getByLabel("Sign out").click();
    await expect(page.locator(".accessGate")).toBeVisible();
    expired = false;
    await page.reload();
    await expect(page.locator(".accessGate")).toBeVisible();
    await expect(page.locator(".rolePill")).toHaveCount(0);
  }
  await context.unrouteAll({ behavior: "wait" });
});
