// Usage: node scripts/measure.mjs <deployed URL> [screenshot path]
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
const base = process.argv[2];
if (!base) throw Error("Provide the dashboard URL");
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
try {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const page = await ctx.newPage();
  await page.goto(base, { waitUntil: "commit" });
  await page.locator(".recharts-area-curve").first().waitFor();
  await page.getByText("AI reading note").waitFor();
  const ready = await page.evaluate(() => performance.now());
  await page.evaluate(() => document.fonts.ready);
  const network = await page.evaluate(() => {
    const a = [
      ...performance.getEntriesByType("navigation"),
      ...performance.getEntriesByType("resource"),
    ];
    return {
      bytes: a.reduce((s, r) => s + (r.transferSize || 0), 0),
      monthly: a.filter((r) => /\/data\/\d{4}-\d{2}\./.test(r.name)).length,
    };
  });
  if (process.argv[3]) {
    await mkdir(dirname(process.argv[3]), { recursive: true });
    await page.screenshot({ path: process.argv[3] });
  }
  async function pick(name) {
    await page.getByRole("button", { name: /^Filters/ }).click();
    await page.getByLabel(name, { exact: true }).check();
    const ready = page.waitForFunction(
      () =>
        document.querySelector(".stats article:nth-child(2) strong")
          ?.textContent !== undefined &&
        document.querySelector(".stats article:nth-child(2) strong")
          ?.textContent === window.expectedOrders,
    );
    const start = performance.now();
    await page.getByRole("button", { name: "Apply filters" }).click();
    await ready;
    return Math.round(performance.now() - start);
  }
  await page.evaluate(() => {
    window.expectedOrders = "19,834";
  });
  const coldFilter = await pick("HSR Layout");
  await page.evaluate(() => {
    window.expectedOrders = "46,453";
  });
  const cachedFilter = await pick("Koramangala");
  console.log(
    JSON.stringify({
      browser: browser.version(),
      overviewMs: Math.round(ready),
      ...network,
      coldFilterMs: coldFilter,
      cachedFilterMs: cachedFilter,
    }),
  );
} finally {
  await browser.close();
}
