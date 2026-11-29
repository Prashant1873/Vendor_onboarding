import { expect, test } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

// Chromium's tabs API applies real browser zoom, including a narrower layout viewport.
test("guided intake, procurement evidence, and case recovery at 200% browser zoom", async ({
  playwright,
}, testInfo) => {
  test.slow();
  const extension = testInfo.outputPath("zoom-control");
  await mkdir(extension, { recursive: true });
  await writeFile(
    path.join(extension, "manifest.json"),
    JSON.stringify({
      manifest_version: 3,
      name: "Local zoom check",
      version: "1.0.0",
      permissions: ["tabs"],
      background: { service_worker: "worker.js" },
    }),
  );
  await writeFile(
    path.join(extension, "worker.js"),
    "chrome.runtime.onInstalled.addListener(() => {});",
  );
  const context = await playwright.chromium.launchPersistentContext("", {
    channel: "chromium",
    viewport: null,
    baseURL: process.env.PS2_TEST_ORIGIN,
    args: [
      "--window-size=1440,900",
      "--disable-extensions-except=" + extension,
      "--load-extension=" + extension,
    ],
  });
  try {
    const page = await context.newPage();
    await page.goto("/");
    const worker =
      context.serviceWorkers()[0] ||
      (await context.waitForEvent("serviceworker"));
    const width = await page.evaluate(() => innerWidth);
    const factor = await worker.evaluate(async (origin) => {
      type Tabs = {
        query(filter: { url: string }): Promise<{ id: number }[]>;
        setZoom(id: number, factor: number): Promise<void>;
        getZoom(id: number): Promise<number>;
      };
      const { tabs } = (globalThis as unknown as { chrome: { tabs: Tabs } })
        .chrome;
      const [tab] = await tabs.query({ url: origin + "/*" });
      await tabs.setZoom(tab.id, 2);
      return tabs.getZoom(tab.id);
    }, process.env.PS2_TEST_ORIGIN!);
    expect(factor).toBe(2);
    await expect
      .poll(() => page.evaluate(() => innerWidth))
      .toBeLessThanOrEqual(Math.ceil(width / 2));
    await expect(page.locator(".document-stack img")).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Light theme" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Open Vendor Portal" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("button", { name: "Start application" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Start application" }).click();
    const upload = page.getByRole("button", { name: "Upload Document" });
    await expect(upload).toBeEnabled();
    await upload.focus();
    await page.keyboard.press("Enter");
    const chooser = page.getByRole("dialog", { name: "Vendor’s Desktop" });
    await expect(chooser).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(chooser).not.toBeVisible();
    await expect(upload).toBeFocused();
    await page.getByRole("button", { name: "Workspace navigation" }).click();
    await page
      .getByRole("navigation")
      .getByRole("link", { name: "Procurement Workspace" })
      .click();
    await expect(
      page.getByRole("link", { name: "Open case: New application" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Workspace navigation" }).click();
    await page.getByRole("navigation").getByRole("link", { name: "Vendor Portal" }).click();
    await page.getByRole("link", { name: "Continue application" }).click();
    await upload.click();
    await chooser.getByRole("button", { name: "Vendor 1" }).click();
    for (const checkbox of await chooser.getByRole("checkbox").all()) await checkbox.check();
    await chooser.getByRole("button", { name: "Use selected files" }).click();
    await page.getByRole("button", { name: "Review details" }).press("Enter");
    await expect(page.getByRole("heading", { name: "Review details" })).toBeFocused();
    await page.getByRole("button", { name: "Submit for review" }).press("Enter");
    await expect(page.getByRole("heading", { name: "Approved" })).toBeVisible();
    await page.goto("/procurement");
    await page.getByRole("link", { name: /Open case: Marigold/ }).click();
    await expect(page.getByRole("heading", { name: "Approved" })).toBeVisible();
    await page.getByText("Findings and evidence", { exact: true }).press("Enter");
    const tabs = page.getByRole("tablist", { name: "Evidence and findings" });
    await expect(tabs).toBeVisible();
    await tabs.getByRole("tab", { name: "Evidence" }).press("Enter");
    await page.getByRole("tabpanel", { name: "Evidence" }).getByRole("listitem")
      .filter({ hasText: "PAN card.pdf" }).getByRole("button", { name: "Page 1", exact: true }).click();
    await expect(page.getByRole("heading", { name: "PAN card.pdf · Page 1" })).toBeFocused();
    await expect(page.getByRole("img", { name: "PAN card.pdf, page 1" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => innerWidth),
    );
    await page.goto("/procurement/cases/00000000000000000000");
    await page.getByRole("link", { name: "Open Vendor Portal" }).click();
    await expect(
      page.getByRole("heading", { name: "Vendor Portal" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  } finally {
    await context.close();
  }
});
