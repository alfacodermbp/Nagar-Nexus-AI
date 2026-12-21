import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
for (const width of [390, 1440]) {
  test("Orvo Studio " + width, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/orvo");
    const click = (name: string) =>
      page.getByRole("button", { name, exact: true }).click();
    const check = async () =>
      expect(
        await page.evaluate(() => document.body.scrollWidth),
      ).toBeLessThanOrEqual(width);
    await check();
    if (width === 390) await click("Menu");
    await page.getByRole("link", { name: "Apps", exact: true }).click();
    await expect(page.locator(".sample")).toHaveCount(2);
    await page.locator(".sample").first().click();
    const preview = page.frameLocator("iframe");
    await preview.locator("input").first().check();
    await expect(preview.locator("output")).toContainText("1 / 4");
    await page.locator("#headline").fill("My new launch");
    await expect(preview.locator("h1")).toHaveText("My new launch");
    await click("Phone");
    await click("Save locally");
    await page.reload();
    await page.locator("#resume").click();
    await expect(page.locator("#headline")).toHaveValue("My new launch");
    await click("Close editor");
    await page.locator(".sample").last().click();
    await expect(preview.locator("output")).toHaveText("$689.00");
    await preview.locator("input").first().fill("10");
    await expect(preview.locator("output")).toHaveText("$279.00");
    await click("Reset demo");
    await expect(preview.locator("output")).toHaveText("$689.00");
    const file = page.waitForEvent("download");
    await page.locator("#export").click();
    expect((await file).suggestedFilename()).toBe("orvo-project.html");
    const standalone = await page.context().newPage();
    await standalone.setContent(
      await readFile(await (await file).path(), "utf8"),
    );
    await standalone.locator("input").first().fill("0");
    await expect(standalone.locator("output")).toHaveText("$269.00");
    await standalone.close();
    await page.locator("#editor [data-help]").click();
    const brief = page.waitForEvent("download");
    await page.locator("#download").click();
    expect((await brief).suggestedFilename()).toBe("orvo-review.txt");
    await click("Close help");
    await click("Close editor");
    await page.locator(".sample").first().click();
    await preview.locator("summary").first().click();
    await expect(preview.locator("details p").first()).toBeVisible();
    await click("Close editor");
    await page.locator("header [data-start]").click();
    await page.locator("#title").fill("My brand");
    await page.locator("#prompt").fill("Simple botanical website");
    await page.route("**/orvo/generate", (r) =>
      r.fulfill({ status: 503, body: "{}" }),
    );
    await page.locator("#generate").click();
    await expect(page.locator("#notice")).toContainText("unavailable");
    await page.locator("#local").click();
    await expect(preview.locator("h1")).toHaveText("My brand");
    await check();
    expect(errors).toEqual([]);
  });
}
