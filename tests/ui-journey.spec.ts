import { expect, test, type Locator, type Page } from "@playwright/test";
import { writeFile } from "node:fs/promises";

async function activate(control: Locator, keyboard: boolean) {
  if (keyboard) {
    await control.focus();
    await control.press("Enter");
  } else {
    await control.click();
  }
}

async function chooseFolder(page: Page, trigger: Locator, folder: number, keyboard: boolean) {
  await activate(trigger, keyboard);
  const chooser = page.getByRole("dialog", { name: "Vendor’s Desktop" });
  await expect(chooser.getByRole("button", { name: "Vendor 1" })).toBeFocused();
  await activate(chooser.getByRole("button", { name: `Vendor ${folder}` }), keyboard);
  return chooser;
}

async function expectReflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => innerWidth),
  );
}

for (const width of [390, 768, 1440]) {
  test(`guided welcome through procurement evidence at ${width}px`, async ({ page }, testInfo) => {
    test.slow();
    const keyboard = width !== 1440;
    const correction = width === 390;
    const capture = async (screen: string) => {
      await expectReflow(page);
      if (width !== 768) await page.screenshot({
        path: testInfo.outputPath(screen + ".png"),
        fullPage: true,
        animations: "disabled",
      });
    };
    await page.setViewportSize({ width, height: 900 });
    if (correction) await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator(width === 1440 ? ".document-stack[data-live=true]" : ".document-stack img")).toBeVisible();
    if (correction) {
      await page.keyboard.press("Tab");
      const theme = page.getByRole("button", { name: "Light theme" });
      await expect(theme).toBeFocused();
      await page.keyboard.press("Space");
      await expect(theme).toHaveAttribute("aria-pressed", "true");
    }
    await capture("welcome");
    if (width === 1440) {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(page.locator(".document-stack img")).toBeVisible();
      await capture("welcome-still");
      await page.emulateMedia({ reducedMotion: "no-preference" });
    }

    if (correction) {
      await activate(page.getByRole("link", { name: "Open Procurement Workspace" }), keyboard);
      await expect(page.getByRole("heading", { name: "No submitted applications yet" })).toBeVisible();
      await capture("procurement-empty");
      await page.goto("/");
    }

    let allowLoad: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => { allowLoad = resolve; });
    if (correction) await page.route("**/api/vendor/draft", async (route) => {
      if (route.request().method() === "GET") await gate;
      await route.continue();
    });
    const guestRequest = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/vendor/draft");
    await activate(page.getByRole("link", { name: "Open Vendor Portal" }), keyboard);
    if (correction) {
      await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
      await expect(page.getByText("Loading workspace…")).toBeVisible();
      await capture("vendor-loading");
      allowLoad?.();
    }
    const authorization = await (await guestRequest).headerValue("authorization");
    expect(authorization).toBeTruthy();
    const headers = { authorization: authorization! };
    await activate(page.getByRole("button", { name: "Start application" }), keyboard);
    const upload = page.getByRole("button", { name: "Upload Document" });
    await expect(upload).toBeEnabled();
    await expect(page.locator('[aria-current="step"]')).toHaveText("Upload documents");
    await expect(page.getByRole("button", { name: "Submit for review" })).toHaveCount(0);
    await expect(page.getByLabel("GSTIN", { exact: true })).toHaveCount(0);
    await capture("upload");
    const chooser = await chooseFolder(page, upload, correction ? 3 : 1, keyboard);
    await expect(chooser.getByRole("checkbox").first()).toBeFocused();
    await chooser.getByRole("checkbox").first().check();
    await expect(chooser.getByRole("status")).toHaveText("1 selected");
    await activate(chooser.getByRole("button", { name: "Back to folders" }), keyboard);
    const folder = chooser.getByRole("button", { name: `Vendor ${correction ? 3 : 1}` });
    await expect(folder).toBeFocused();
    await capture("desktop");
    await activate(folder, keyboard);
    await expect(chooser.getByRole("checkbox").first()).not.toBeChecked();
    await expect(chooser.getByRole("button", { name: "Use selected files" })).toBeDisabled();
    await capture("chooser");
    for (const checkbox of await chooser.getByRole("checkbox").all()) {
      if (keyboard) {
        await checkbox.focus();
        await checkbox.press("Space");
      } else await checkbox.check();
    }
    await activate(chooser.getByRole("button", { name: "Use selected files" }), keyboard);
    await expect(chooser).toBeHidden();
    await expect(upload).toBeFocused();
    await activate(page.getByRole("button", { name: "Review details" }), keyboard);
    await expect(page.getByRole("heading", { name: "Review details" })).toBeFocused();
    await expect(page.getByRole("button", { name: "Upload Document" })).toHaveCount(0);
    await expect(page.locator('[aria-current="step"]')).toHaveText("Review details");
    await capture("review");

    const caseId = new URL(page.url()).pathname.split("/").at(-1)!;
    const casePath = `/api/cases/${caseId}`;
    let submitCount = 0;
    page.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).pathname === casePath + "/submit") submitCount++;
    });
    await page.route("**/recover", (route) => route.fulfill({ status: 200, json: { state: "active" } }));
    await activate(page.getByRole("button", { name: "Submit for review" }), keyboard);
    await expect(page.getByRole("heading", { name: "Evidence processing" })).toBeFocused();
    await expect(page.getByRole("region", { name: "Live timeline" })).toBeVisible();
    await expect(page.locator('[aria-current="step"]')).toHaveText("Decision");
    await capture("processing");
    await page.unroute("**/recover");
    await expect(page.getByRole("heading", { name: correction ? "Pending" : "Approved" })).toBeVisible();
    expect(submitCount).toBe(1);
    const readRecord = async () => (await (await page.request.get(casePath, { headers })).json()).case;
    const initial = await readRecord();

    if (correction) {
      await expect(page.getByRole("button", { name: "Replace document", exact: true })).toBeVisible();
      await capture("decision-pending");
      await activate(page.getByRole("button", { name: "Replace document", exact: true }), keyboard);
      const replace = page.getByRole("button", { name: "Replace document: Cancelled cheque.pdf" });
      await expect(replace).toBeVisible();
      await expect(page.getByRole("button", { name: "Resubmit" })).toHaveCount(0);
      const replacement = await chooseFolder(page, replace, 3, keyboard);
      await replacement.getByRole("radio", { name: "Bank letter for Vendor 3.pdf" }).press("Space");
      await page.route("**/intake?file=*", (route) => route.request().method() === "PUT"
        ? route.fulfill({ status: 400, json: { error: "Upload rejected. Try again." } })
        : route.continue());
      await activate(replacement.getByRole("button", { name: "Use selected files" }), keyboard);
      const retry = page.getByRole("button", { name: "Retry Bank letter for Vendor 3.pdf" });
      await expect(retry).toBeVisible();
      await capture("upload-error");
      await page.unroute("**/intake?file=*");
      await activate(retry, keyboard);
      await activate(page.getByRole("button", { name: "Review changes" }), keyboard);
      await expect(page.getByRole("heading", { name: "Review changes" })).toBeFocused();
      await expect(page.getByRole("list", { name: "Changed items" })).toHaveText("Bank letter for Vendor 3.pdf");
      await capture("review-correction");
      await activate(page.getByRole("button", { name: "Resubmit" }), keyboard);
      await expect(page.getByRole("heading", { name: "Approved" })).toBeVisible();
      expect(submitCount).toBe(2);
    }

    await capture("decision");
    const current = await readRecord();
    if (correction) expect(current.revisionId).not.toBe(initial.revisionId);
    const run = await (await page.request.get(`${casePath}/runs/${current.runId}`, { headers })).json();
    expect(run.decision.status).toBe("Approved");
    const filename = correction ? "Bank letter for Vendor 3.pdf" : "PAN card.pdf";
    const source = run.revision.files.find((file: { name: string }) => file.name === filename);
    expect(source).toBeTruthy();

    await page.goto("/procurement");
    const supplier = page.getByRole("link", { name: /Open case: Marigold Components/ });
    await expect(supplier).toBeVisible();
    await capture("procurement");
    await activate(supplier, keyboard);
    await expect(page.getByRole("heading", { name: "Approved" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Findings" })).toBeHidden();
    await activate(page.getByText("Findings and evidence", { exact: true }), keyboard);
    const findings = page.getByRole("heading", { name: "Findings" });
    const evidence = page.getByRole("tabpanel", { name: "Evidence" });
    await expect(findings).toBeVisible();
    if (width < 1100) {
      await expect(evidence).toBeHidden();
      const findingsTab = page.getByRole("tab", { name: "Findings" });
      await findingsTab.focus();
      await findingsTab.press("ArrowRight");
      await expect(page.getByRole("tab", { name: "Evidence" })).toBeFocused();
    } else {
      await expect(evidence).toBeVisible();
      expect((await evidence.boundingBox())!.x).toBeLessThan((await findings.boundingBox())!.x);
    }
    const row = evidence.getByRole("listitem").filter({ has: page.getByText(filename, { exact: true }) });
    const openPage = row.getByRole("button", { name: "Page 1", exact: true });
    const preview = page.waitForResponse((response) => new URL(response.url()).pathname === `${casePath}/files/${source.id}`);
    await activate(openPage, keyboard);
    const response = await preview;
    expect(response.ok()).toBeTruthy();
    const target = Object.fromEntries(new URL(response.url()).searchParams);
    expect(target).toEqual({ run: current.runId, revision: current.revisionId, generation: source.generation, page: "1" });
    await expect(page.getByRole("heading", { name: filename + " · Page 1" })).toBeFocused();
    const image = page.getByRole("img", { name: filename + ", page 1" });
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
    const original = page.getByRole("link", { name: "Open source document" });
    await expect(original).toHaveAttribute("href", /#page=1$/);
    expect((await original.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await capture("procurement-evidence");
    if (width >= 1100) {
      const start = await page.evaluate(() => window.scrollY);
      await page.evaluate(() => window.scrollBy(0, 900));
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(start + 600);
      await expect(image).toBeInViewport({ ratio: 0.95 });
      await expect(page.getByRole("button", { name: "Close source" })).toBeInViewport();
    } else {
      await expect(evidence).toHaveCSS("position", "static");
    }
    await activate(page.getByRole("button", { name: "Close source" }), keyboard);
    await expect(openPage).toBeFocused();
    await writeFile(testInfo.outputPath("source.json"), JSON.stringify({
      caseId, filename, ...target, status: run.decision.status,
      ...(correction ? { priorRevision: initial.revisionId, priorRun: initial.runId } : {}),
    }, null, 2));
  });
}
