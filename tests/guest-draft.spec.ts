import { test, expect } from "@playwright/test";
import { enter, services, privateCache } from "./seed-private-records";
test("concurrent tabs restore one principal and one durable draft", async ({
  context,
  page,
  browser,
}) => {
  const other = await context.newPage();
  const before = (await services().auth.listUsers()).users.length;
  const [a, b] = await Promise.all([enter(page), enter(other)]);
  expect(a.uid).toBe(b.uid);
  expect((await services().auth.listUsers()).users.length).toBe(before + 1);
  await expect(
    page.getByRole("button", { name: "Start application" }),
  ).toBeVisible();
  const [res1, res2] = await Promise.all([
    page.request.post("/api/vendor/draft", {
      headers: a.headers,
      data: { ownerUid: "different", status: "submitted" },
    }),
    other.request.post("/api/vendor/draft", { headers: b.headers }),
  ]);
  const { draft } = await res1.json();
  expect(await res2.json()).toEqual({ draft });
  privateCache(res1.headers());
  const saved = await services()
    .db.doc("cases/" + draft.id)
    .get();
  expect(saved.get("ownerUid")).toBe(a.uid);
  expect(saved.get("status")).toBe("draft");
  await page.reload();
  await page.getByRole("link", { name: "Continue application" }).click();
  await expect(page).toHaveURL(new RegExp(`/vendor/cases/${draft.id}$`));
  await expect(page.getByRole("heading", { name: "Upload documents" })).toBeVisible();
  const isolated = await browser.newContext({
    baseURL: process.env.PS2_TEST_ORIGIN,
  });
  try {
    const fresh = await isolated.newPage();
    expect((await enter(fresh)).uid).not.toBe(a.uid);
    await expect(
      fresh.getByRole("button", { name: "Start application" }),
    ).toBeVisible();
  } finally {
    await isolated.close();
  }
  for (const headers of [{}, { authorization: "Bearer invalid" }]) {
    const denied = await page.request.post("/api/vendor/draft", {
      headers: headers as Record<string, string>,
    });
    expect(denied.status()).toBe(401);
    privateCache(denied.headers());
  }
});
for (const feature of ["locks", "storage"])
  test("fresh guest needs " + feature, async ({ page }) => {
    const before = (await services().auth.listUsers()).users.length;
    await page.addInitScript((feature) => {
      if (feature === "locks")
        Object.defineProperty(navigator, "locks", { value: undefined });
      else
        Storage.prototype.setItem = () => {
          throw new DOMException("Blocked", "SecurityError");
        };
    }, feature);
    let signups = 0;
    page.on("request", (r) => {
      if (r.url().includes("accounts:signUp")) signups++;
    });
    await page.goto("/vendor");
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(
      "Use an up-to-date browser with site storage enabled to open this demo",
    );
    expect(signups).toBe(0);
    expect((await services().auth.listUsers()).users.length).toBe(before);
  });
test("a transient API failure can be retried", async ({ page }) => {
  await page.route(
    "**/api/vendor/draft",
    (route) => route.fulfill({ status: 503, body: "{}" }),
    { times: 1 },
  );
  await page.goto("/vendor");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page.getByRole("button", { name: "Start application" }),
  ).toBeVisible();
});

test("retry restores a failed anonymous bootstrap and reuses it without Web Locks", async ({
  page,
}) => {
  const before = (await services().auth.listUsers()).users.length;
  await page.route("**/accounts:signUp?*", (route) => route.abort(), {
    times: 1,
  });
  await page.goto("/vendor");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page.getByRole("button", { name: "Start application" }),
  ).toBeVisible();
  expect((await services().auth.listUsers()).users.length).toBe(before + 1);
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "locks", { value: undefined }),
  );
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Start application" }),
  ).toBeVisible();
  expect((await services().auth.listUsers()).users.length).toBe(before + 1);
});

test("one forced token refresh recovers an unauthorized response", async ({
  page,
}) => {
  let requests = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/vendor/draft") requests++;
  });
  await page.route(
    "**/api/vendor/draft",
    (route) => route.fulfill({ status: 401, body: "{}" }),
    { times: 1 },
  );
  await page.goto("/vendor");
  await expect(
    page.getByRole("button", { name: "Start application" }),
  ).toBeVisible();
  expect(requests).toBe(2);
});
