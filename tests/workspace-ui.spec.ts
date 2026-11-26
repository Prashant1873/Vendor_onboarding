import { test, expect, type Locator, type Page } from "@playwright/test";
import { enter, services } from "./seed-private-records";
function luminance(rgb: string) {
  const values = rgb
    .match(/\d+(?:\.\d+)?/g)!
    .slice(0, 3)
    .map((n) => Number(n) / 255)
    .map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4));
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
}
function contrast(a: string, b: string) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
async function tabTo(page: Page, locator: Locator) {
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    if (await locator.evaluate((el) => el === document.activeElement)) return;
  }
  throw Error("Control unreachable by keyboard");
}
for (const width of [390, 768, 1440])
  test(
    "workspace keyboard, contrast and draft controls at " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const { uid } = await enter(page);
      const start = page.getByRole("button", { name: "Start application" });
      await expect(start).toBeVisible();
      await tabTo(page, start);
      const style = await start.evaluate((el) => {
        const s = getComputedStyle(el),
          parent = getComputedStyle(el.parentElement!);
        return {
          height: el.clientHeight + 2,
          font: s.fontFamily,
          outline: s.outlineWidth,
          color: s.color,
          bg: s.backgroundColor,
          ring: s.outlineColor,
          panel: parent.backgroundColor,
        };
      });
      expect(style.height).toBeGreaterThanOrEqual(44);
      expect(style.font).toContain("IBM Plex Mono");
      expect(style.outline).toBe("2px");
      expect(contrast(style.color, style.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(style.ring, style.panel)).toBeGreaterThanOrEqual(3);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await start.evaluate((el: HTMLButtonElement) => {
        el.click();
        el.click();
      });
      await expect(
        page.getByRole("heading", { name: "Upload documents" }),
      ).toBeVisible();
      expect(
        (
          await services()
            .db.collection("cases")
            .where("ownerUid", "==", uid)
            .get()
        ).size,
      ).toBe(1);
      if (width < 1024) {
        const menu = page.getByRole("button", { name: "Workspace navigation" });
        await tabTo(page, menu);
        await page.keyboard.press("Enter");
        await expect(menu).toHaveAttribute("aria-expanded", "true");
        await page.keyboard.press("Enter");
        await page.keyboard.press("Enter");
      }
      const nav = page
        .getByRole("navigation")
        .getByRole("link", { name: "Procurement Workspace" });
      await tabTo(page, nav);
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("heading", { name: "No submitted applications yet" }),
      ).toBeVisible();
      await page.goto("/procurement/cases/00000000000000000000");
      const recovery = page.getByRole("link", { name: "Open Vendor Portal" });
      await expect(recovery).toBeVisible();
      await tabTo(page, recovery);
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("link", { name: "Continue application" }),
      ).toBeVisible();
    },
  );

test("theme persists at phone width and keeps the step labels aligned", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await enter(page);
  const root = page.locator("html");
  const theme = page.getByRole("button", { name: "Light theme" });
  await expect(root).toHaveCSS("color-scheme", "dark");
  await tabTo(page, theme);
  await page.keyboard.press("Space");
  await expect(theme).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(root).toHaveCSS("color-scheme", "light");
  await expect(theme).toHaveAttribute("aria-pressed", "true");

  const start = page.getByRole("button", { name: "Start application" });
  await tabTo(page, start);
  const colors = await start.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      ink: style.color,
      fill: style.backgroundColor,
      focus: style.outlineColor,
      surface: getComputedStyle(element.parentElement!).backgroundColor,
    };
  });
  expect(contrast(colors.ink, colors.fill)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(colors.focus, colors.surface)).toBeGreaterThanOrEqual(3);
  await page.keyboard.press("Enter");

  const steps = page.getByRole("list", { name: "Application progress" });
  await expect(steps.getByRole("listitem")).toHaveCount(3);
  const positions = await steps.getByRole("listitem").evaluateAll((items) =>
    items.map((item) => item.getBoundingClientRect().top));
  expect(new Set(positions).size).toBe(1);
  expect(await root.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(320);

  const icon = await page.locator('link[rel="icon"]').getAttribute("href");
  expect(icon).toBeTruthy();
  const response = await page.request.get(icon!);
  expect(response.ok()).toBe(true);
  expect(response.headers()["content-type"]).toContain("image/svg+xml");
  await theme.click();
  await expect(root).toHaveCSS("color-scheme", "dark");
});
