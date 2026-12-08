import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("full overview, filtered CSV, sharing, history and empty state", async ({
  page,
  baseURL,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(baseURL!);
  await expect(
    page.getByText("₹6,94,80,952", { exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByText("₹628.91", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Outlet performance" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByLabel("HSR Layout", { exact: true }).check();
  await page.getByLabel("Delivery", { exact: true }).check();
  await page.getByLabel("SwiggyPay", { exact: true }).check();
  await page.getByLabel("Menu category").selectOption("Sides");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await page.getByRole("button", { name: /17 Jun 2025/ }).click();
  await page.getByLabel("Start date").fill("2025-10-24");
  await page.getByLabel("End date").fill("2025-11-03");
  await page.getByRole("button", { name: "Apply dates" }).click();
  await expect(page.locator(".stats article").first()).toContainText("₹9,582");
  await expect(page.locator(".stats article").nth(1)).toContainText("37");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const file = await downloading;
  const data = await readFile((await file.path())!, "utf8");
  const sums = data
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((r) => r.split(",").slice(-4))
    .reduce(
      (a, r) => [a[0] + Number(r[0]), a[1] + Number(r[1]), a[2] + Number(r[2])],
      [0, 0, 0],
    );
  expect(sums).toEqual([9582, 78, 49]);
  await page.reload();
  await expect(page.locator(".stats article").first()).toContainText("₹9,582");
  expect(
    await page
      .getByRole("link", { name: "Save view", exact: true })
      .getAttribute("href"),
  ).toContain("view=");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page.locator(".stats")).toContainText("3,00,000");
  await page.goBack();
  await expect(page.locator(".stats article").first()).toContainText("₹9,582");
  const empty = new URL(baseURL!);
  empty.search = "kind=Dine-In&settlement=SwiggyPay";
  await page.goto(empty.href);
  await expect(
    page.getByRole("heading", { name: "No sales match these filters" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Export CSV" })).toBeDisabled();
  expect(errors).toEqual([]);
});
test("mobile layout, sorting, pagination, keyboard filters and evidence", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(baseURL!);
  await expect(
    page.getByRole("heading", { name: "Outlet performance" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Filters", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: "Apply filters" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Apply filters" })).toHaveCount(
    0,
  );
  await page.getByText("See supporting figures").click();
  await expect(page.getByText(/68.1%/)).toBeVisible();
  await page.getByRole("button", { name: "Next menu page" }).click();
  await expect(page.locator(".pager")).toContainText("9–16");
  await page.getByRole("button", { name: "Units", exact: true }).click();
  await expect(page.locator(".pager")).toContainText("1–8");
});
