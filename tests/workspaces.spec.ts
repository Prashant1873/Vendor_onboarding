import { test, expect } from "@playwright/test";
import { enter, seedOwnedRecords, services } from "./seed-private-records";
test("both workspaces share one browser identity and protect bookmarked cases", async ({
  context,
  page,
  browser,
}) => {
  const procurement = await context.newPage(),
    count = (await services().auth.listUsers()).users.length;
  const [a, b] = await Promise.all([
    enter(page),
    enter(procurement, "procurement"),
  ]);
  expect(a.uid).toBe(b.uid);
  expect((await services().auth.listUsers()).users.length).toBe(count + 1);
  await expect(
    procurement.getByRole("heading", { name: "No submitted applications yet" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Start application" }).click();
  await expect(
    page.getByRole("heading", { name: "Upload documents" }),
  ).toBeVisible();
  const id = page.url().split("/").pop()!,
    vendorPath = "/vendor/cases/" + id,
    procPath = "/procurement/cases/" + id;
  await procurement.goto(procPath);
  await expect(procurement.getByRole("heading", { name: "Application draft" })).toBeVisible();
  for (const [view, path, title] of [
    [page, vendorPath, "Upload documents"],
    [procurement, procPath, "Application draft"],
  ] as const) {
    await view.reload();
    await expect(view).toHaveURL(new RegExp(path + "$"));
    await expect(view.getByRole("heading", { name: title })).toBeVisible();
  }
  const seed = await seedOwnedRecords(a.uid);
  await procurement.goto("/procurement");
  await procurement
    .getByRole("link", { name: "Open case: Supplier unavailable", exact: true })
    .click();
  await expect(procurement).toHaveURL(new RegExp(`/procurement/cases/${seed.caseId}$`));
  await expect(procurement.getByRole("heading", { name: "Submitted application" })).toBeVisible();
  for (const path of ["/api/procurement/case", "/api/cases/" + id]) {
    const r = await procurement.request.post(path, {
      headers: b.headers,
      data: { status: "submitted" },
    });
    expect(r.status()).toBe(405);
  }
  expect(
    (
      await services()
        .db.doc("cases/" + id)
        .get()
    ).get("status"),
  ).toBe("draft");
  const separate = await browser.newPage({
    baseURL: process.env.PS2_TEST_ORIGIN,
  });
  try {
    expect((await enter(separate)).uid).not.toBe(a.uid);
    for (const path of [
      vendorPath,
      procPath,
      "/vendor/cases/00000000000000000000",
    ]) {
      await separate.goto(path);
      await expect(
        separate.getByText("This case is unavailable in this browser"),
      ).toBeVisible();
      await expect(separate.getByText(id)).toHaveCount(0);
      await expect(
        separate.getByRole("link", { name: "Open Vendor Portal" }),
      ).toHaveAttribute("href", "/vendor");
    }
    await services().auth.deleteUser(a.uid);
    await page.reload();
    await expect(
      page.getByText("This case is unavailable in this browser"),
    ).toBeVisible();
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(
      page.getByText("This case is unavailable in this browser"),
    ).toBeVisible();
  } finally {
    await separate.close();
  }
});
