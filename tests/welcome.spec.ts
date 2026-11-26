import { test, expect } from "@playwright/test";
for (const width of [390, 768, 1440])
  test("welcome navigation and illustration at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const vendor = page.getByRole("link", { name: "Open Vendor Portal" }),
      procurement = page.getByRole("link", {
        name: "Open Procurement Workspace",
      });
    const art = page.locator(".document-stack"),
      note = page.getByText(
        "No sign-in needed. Both workspaces share this browser’s demo.",
      );
    await expect(note).toBeVisible();
    await expect(page.getByText("Submit vendor documents and see the evidence behind each decision.")).toBeVisible();
    const bounds = (await art.boundingBox())!,
      copy = (await note.boundingBox())!;
    if (width < 1024) {
      expect(bounds.y).toBeGreaterThan(copy.y + copy.height);
      await expect(art.locator("canvas")).toHaveCount(0);
      await expect(art.locator("img")).toBeVisible();
    } else {
      expect(bounds.x).toBeGreaterThan(copy.x + copy.width);
      await expect(art).toHaveAttribute("data-live", "true");
    }
    expect(
      await art
        .locator("img")
        .evaluate(
          (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
        ),
    ).toBe(true);
    await page.screenshot({ path: test.info().outputPath("welcome.png") });
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Light theme" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(vendor).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("heading", { name: "Vendor Portal", exact: true }),
    ).toBeVisible();
    await page.goto("/");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(procurement).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("heading", { name: "Procurement Workspace", exact: true }),
    ).toBeVisible();
    await expect(page.locator("input")).toHaveCount(0);
  });
test("live illustration respects motion changes, resize and graphics loss", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const art = page.locator(".document-stack"),
    bounds = await art.boundingBox();
  await expect(art.locator("img")).toBeVisible();
  await expect(art.locator("canvas")).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(art).toHaveAttribute("data-live", "true");
  expect(await art.boundingBox()).toEqual(bounds);
  await art
    .locator("canvas")
    .evaluate((canvas: HTMLCanvasElement) =>
      canvas
        .getContext("webgl2")
        ?.getExtension("WEBGL_lose_context")
        ?.loseContext(),
    );
  await expect(art.locator("img")).toBeVisible();
  await page.setViewportSize({ width: 768, height: 900 });
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(art).toHaveCount(1);
  await expect(
    page.getByRole("link", { name: "Open Vendor Portal" }),
  ).toBeVisible();
});
test("blocked WebGL and fonts leave both guest workspaces usable by keyboard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.route("**/*.{woff,woff2}", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator(".document-stack img")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open Procurement Workspace" }),
  ).toHaveAttribute("href", "/procurement");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Open Vendor Portal" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Start application" })).toBeVisible();
  await page.goto("/");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Open Procurement Workspace" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: "Open Vendor Portal" })).toBeVisible();
});
