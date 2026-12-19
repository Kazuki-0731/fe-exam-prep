const { test, expect } = require("@playwright/test");
const { waitForAppReady } = require("./helpers");

test.describe("Smoke / ナビゲーション", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await waitForAppReady(page);
  });

  test("ホームが表示される", async ({ page }) => {
    await expect(page.locator(".hero-title")).toContainText("基本情報技術者試験");
    await expect(page.getByText("合格へのロードマップ")).toBeVisible();
  });

  test("全ページに遷移できる", async ({ page }) => {
    const transitions = [
      { nav: "対策問題", expect: "対策問題" },
      { nav: "模擬試験", expect: "模擬試験" },
      { nav: "分野別",   expect: "分野別学習" },
      { nav: "学習ノート", expect: "学習ノート" },
      { nav: "成績",     expect: "学習成績" },
      { nav: "ホーム",   expect: "基本情報技術者試験" },
    ];
    for (const t of transitions) {
      await page.locator(`.nav-link[data-nav]`).filter({ hasText: t.nav }).click();
      await expect(page.locator(".view.active h1, .view.active h2").first()).toContainText(t.expect);
    }
  });

  test("データが11分野ロードされる", async ({ page }) => {
    await page.locator(`.nav-link[data-nav="category"]`).click();
    await expect(page.locator(".category-card")).toHaveCount(11);
    await expect(page.locator(".category-card").filter({ hasText: "基礎理論" })).toBeVisible();
    await expect(page.locator(".category-card").filter({ hasText: "法務" })).toBeVisible();
  });

  test("学習ノートが表示される", async ({ page }) => {
    await page.locator(`.nav-link[data-nav="notes"]`).click();
    const cards = page.locator(".note-card");
    expect(await cards.count()).toBeGreaterThanOrEqual(10);
  });
});
