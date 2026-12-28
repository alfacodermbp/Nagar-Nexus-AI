import { test, expect } from "@playwright/test";
test("Judge tour stays accessible and uses the same guide", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.name));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.type());
  });
  await page.route("http://127.0.0.1:8000/**", async (r) =>
    r.fulfill({
      response: await r.fetch({
        url: r.request().url().replace(":8000", ":8021"),
      }),
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Launch demo", exact: true }).click();
  const open = page.getByRole("button", { name: "Judge evidence" });
  await open.click();
  const d = page.getByRole("dialog", { name: /Judge evidence/ });
  for (const width of [1440, 375, 320]) {
    await page.setViewportSize({ width, height: 810 });
    await expect(d).toBeVisible();
    expect(
      await d.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.screenshot({ path: "../../.vercel/evidence-" + width + ".png" });
  }
  await d.getByText(/Kochi Metro · archived/).click();
  await d.getByRole("textbox").fill("aluva");
  await expect(d.getByText(/^aluva$/i)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await open.click();
  await d.getByText(/Route waste trucks/).click();
  await expect(
    page.getByRole("button", { name: "Plan street routes" }),
  ).toBeVisible();
  const ended = page.waitForResponse((r) => r.url().endsWith("/guide/end"));
  await page.getByText("End guide", { exact: true }).click();
  expect((await ended).ok()).toBeTruthy();
  await page.unrouteAll({ behavior: "wait" });
  expect(errors).toEqual([]);
});
