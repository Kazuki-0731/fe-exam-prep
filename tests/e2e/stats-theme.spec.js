const { test, expect } = require("@playwright/test");
const { waitForAppReady, setLocalStorageAndReload } = require("./helpers");

test.describe("成績ページ", () => {
  test("空の時はガイド文言が表示される", async ({ page }) => {
    await page.goto("/#stats");
    await waitForAppReady(page);
    await expect(page.locator(".stats-empty")).toBeVisible();
    await expect(page.locator("#statTotal")).toHaveText("0");
  });

  test("成績データがあれば分野別に表示される", async ({ page }) => {
    const stats = {
      "基礎理論": { total: 5, correct: 3 },
      "法務": { total: 4, correct: 4 },
    };
    await page.goto("/");
    await setLocalStorageAndReload(page, {
      "fe-exam-prep:stats": JSON.stringify(stats),
    });
    await page.goto("/#stats");
    await waitForAppReady(page);

    await expect(page.locator("#statTotal")).toHaveText("9");
    await expect(page.locator("#statCorrect")).toHaveText("7");
    await expect(page.locator("#statRate")).toContainText("%");

    const rows = page.locator(".stat-row");
    await expect(rows).toHaveCount(2);
  });

  test("リセットで成績がクリアされる", async ({ page }) => {
    await page.goto("/");
    await setLocalStorageAndReload(page, {
      "fe-exam-prep:stats": JSON.stringify({ "基礎理論": { total: 1, correct: 1 } }),
    });
    await page.goto("/#stats");
    await waitForAppReady(page);

    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "成績をリセット" }).click();
    await expect(page.locator(".stats-empty")).toBeVisible();
  });
});

test.describe("テーマ切替", () => {
  test("クリックで data-theme がトグルされ、localStorage に保存される", async ({ page }) => {
    await page.goto("/");
    await waitForAppReady(page);

    await page.getByRole("button", { name: /テーマ切替/ }).click();
    const theme1 = await page.evaluate(() =>
      document.documentElement.getAttribute("data-theme"),
    );
    expect(["light", "dark"]).toContain(theme1);

    await page.getByRole("button", { name: /テーマ切替/ }).click();
    const theme2 = await page.evaluate(() =>
      document.documentElement.getAttribute("data-theme"),
    );
    expect(theme2).not.toBe(theme1);

    const stored = await page.evaluate(() => localStorage.getItem("fe-exam-prep:theme"));
    expect(stored).toBe(theme2);
  });
});
