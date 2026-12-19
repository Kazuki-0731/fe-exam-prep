const { test, expect } = require("@playwright/test");
const { waitForAppReady } = require("./helpers");

test.describe("習得済みチェック (分野別)", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/#category");
    await waitForAppReady(page);
  });

  test("チェックするとオレンジ枠が付き、localStorage に保存される", async ({ page }) => {
    const target = page.locator(".mastered-checkbox").filter({ hasText: "基礎理論" });
    await expect(target).not.toHaveClass(/checked/);

    await target.locator("input").check();
    await expect(target).toHaveClass(/checked/);

    // 対応する分野カードにもオレンジ枠クラス
    const card = page.locator(".category-card").filter({ hasText: "基礎理論" });
    await expect(card).toHaveClass(/category-card-mastered/);
    await expect(card.locator(".category-badge")).toContainText("習得済み");

    // localStorage に保存
    const raw = await page.evaluate(() => localStorage.getItem("fe-exam-prep:mastered"));
    expect(JSON.parse(raw)).toContain("基礎理論");
  });

  test("リロードしてもチェック状態が保持される", async ({ page }) => {
    await page
      .locator(".mastered-checkbox")
      .filter({ hasText: "ネットワーク" })
      .locator("input")
      .check();

    await page.reload();
    await waitForAppReady(page);

    const target = page.locator(".mastered-checkbox").filter({ hasText: "ネットワーク" });
    await expect(target).toHaveClass(/checked/);
    await expect(target.locator("input")).toBeChecked();
  });

  test("「全て解除」でクリアされる", async ({ page }) => {
    // 事前に2つチェック
    await page.locator(".mastered-checkbox").filter({ hasText: "基礎理論" }).locator("input").check();
    await page.locator(".mastered-checkbox").filter({ hasText: "法務" }).locator("input").check();
    await expect(page.locator(".category-card-mastered")).toHaveCount(2);

    await page.getByRole("button", { name: "全て解除" }).click();
    await expect(page.locator(".category-card-mastered")).toHaveCount(0);

    const raw = await page.evaluate(() => localStorage.getItem("fe-exam-prep:mastered"));
    expect(JSON.parse(raw)).toEqual([]);
  });

  test("「全てチェック」は確認ダイアログで承認したときのみ反映される", async ({ page }) => {
    page.once("dialog", (d) => d.dismiss());
    await page.getByRole("button", { name: "全てチェック" }).click();
    await expect(page.locator(".category-card-mastered")).toHaveCount(0);

    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "全てチェック" }).click();
    await expect(page.locator(".category-card-mastered")).toHaveCount(11);
  });
});
