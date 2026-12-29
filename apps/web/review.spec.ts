import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("http://127.0.0.1:8000/**", async (route) => {
    const url = route.request().url().replace(":8000", ":8021");
    if (url.endsWith("/health")) {
      const response = await route.fetch({ url });
      return route.fulfill({
        response,
        json: {
          ...(await response.json()),
          hosted: true,
          demo: false,
          supabase: true,
        },
      });
    }
    if (url.endsWith("/sky/scan"))
      return route.fulfill({
        json: {
          issue: "Garbage pile",
          local: true,
          material: "Dry waste",
          objects: [{ label: "Waste", box: [10, 10, 170, 130] }],
        },
      });
    await route.fulfill({ response: await route.fetch({ url }) });
  });
});
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "wait" });
});
test("Actual sign-in preserves all four portal choices", async ({ page }) => {
  await page.goto("/");
  for (const [role, title] of Object.entries({
    citizen: "Citizen",
    officer: "Municipal Officer",
    worker: "Field Worker",
    admin: "Government Administrator",
  })) {
    await page.getByLabel("Sign in by role").selectOption(role);
    const login = page.locator(".login");
    await expect(login.getByText(title, { exact: true })).toBeVisible();
    await expect(login.locator("input[type=email]")).toHaveValue("");
    await login.getByRole("button", { name: "Close" }).click();
  }
  await page.getByRole("button", { name: "Launch demo", exact: true }).click();
  await page.getByRole("button", { name: "Officer", exact: true }).click();
  await expect(page.locator(".roleTabs [aria-pressed=true]")).toHaveText(
    "Officer",
  );
  await page.getByLabel("Data source").selectOption("actual");
  await expect(
    page.locator(".login").getByText("Municipal Officer", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".roleTabs")).toHaveCount(0);
});
test("Six different scenes survive navigation and stay private per role", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 360;
    const paint = canvas.getContext("2d")!;
    let n = 0;
    const draw = () => {
      paint.fillStyle = n++ % 2 ? "#161616" : "#eeeeee";
      paint.fillRect(0, 0, 640, 360);
    };
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => {
        draw();
        setInterval(draw, 3000);
        return canvas.captureStream(20);
      },
    });
  });
  await page.goto("/");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await click("Launch demo");
  const camera = page.getByRole("button", { name: /Drone & webcam/ });
  await camera.click();
  await click("Start analysis");
  const list = page.getByLabel("Saved captures");
  await expect(list.locator("option")).toHaveCount(6, { timeout: 26000 });
  await click("Stop analysis");
  await list.selectOption({ index: 4 });
  await click("Discard");
  await expect(list.locator("option")).toHaveCount(5);
  await click("Officer");
  await click("Command Center");
  await click("Drone Intelligence");
  await page.getByLabel("Inspection source").selectOption("Webcam");
  await expect(list).toHaveCount(0);
  await click("Citizen");
  await camera.click();
  await expect(list.locator("option")).toHaveCount(5);
  await click("End guide");
});
