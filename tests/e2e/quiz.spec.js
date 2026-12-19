const { test, expect } = require("@playwright/test");
const { waitForAppReady, setLocalStorageAndReload } = require("./helpers");

test.describe("対策問題", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/#quiz");
    await waitForAppReady(page);
  });

  test("1問解いて解説が表示される", async ({ page }) => {
    await page.locator("#quizCategory").selectOption("基礎理論");
    await page.getByRole("button", { name: "出題開始" }).click();

    await expect(page.locator("#quizArea")).toBeVisible();
    await expect(page.locator(".quiz-question")).not.toBeEmpty();
    await expect(page.locator(".quiz-choice")).toHaveCount(4);

    await page.locator(".quiz-choice").first().click();
    await page.getByRole("button", { name: "回答する" }).click();

    await expect(page.locator("#quizFeedback")).toBeVisible();
    await expect(page.locator(".feedback-title")).toBeVisible();
    await expect(page.locator("#nextQuestionBtn")).toBeVisible();
  });

  test("キーボードショートカット: 1キーで選択、Enterで回答", async ({ page }) => {
    await page.locator("#quizCategory").selectOption("基礎理論");
    await page.getByRole("button", { name: "出題開始" }).click();
    // ボタンからフォーカスを外す
    await page.locator("body").click({ position: { x: 5, y: 5 } });

    await page.keyboard.press("1");
    await expect(page.locator(".quiz-choice").first()).toHaveClass(/selected/);

    await page.keyboard.press("Enter");
    await expect(page.locator("#quizFeedback")).toBeVisible();
  });

  test("習得済み除外ONで、除外されていない分野のみ出題される", async ({ page }) => {
    // 法務以外を全て習得済みに
    const mastered = [
      "基礎理論", "アルゴリズム", "ハードウェア", "ソフトウェア",
      "データベース", "ネットワーク", "セキュリティ", "システム開発",
      "マネジメント", "ストラテジ",
    ];
    await setLocalStorageAndReload(page, {
      "fe-exam-prep:mastered": JSON.stringify(mastered),
    });
    await page.goto("/#quiz");
    await waitForAppReady(page);

    await expect(page.locator("#skipMasteredToggle")).toBeChecked();
    await page.locator("#quizCategory").selectOption("all");
    await page.getByRole("button", { name: "出題開始" }).click();

    // 残る分野は「法務」のみなので、全10問 (またはプール未満) 全部法務になる
    const tag = page.locator("#quizCategoryTag");
    await expect(tag).toHaveText("法務");
  });

  test("成績が localStorage に記録される", async ({ page }) => {
    await page.locator("#quizCategory").selectOption("基礎理論");
    await page.getByRole("button", { name: "出題開始" }).click();
    await page.locator(".quiz-choice").first().click();
    await page.getByRole("button", { name: "回答する" }).click();

    const stats = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("fe-exam-prep:stats") || "{}"),
    );
    expect(stats["基礎理論"]).toBeDefined();
    expect(stats["基礎理論"].total).toBe(1);
  });

  test("全問回答後、結果画面に問題別見直しが表示される", async ({ page }) => {
    await page.locator("#quizCategory").selectOption("基礎理論");
    await page.getByRole("button", { name: "出題開始" }).click();

    // 10問 (基礎理論のプールが10問未満なら1問減る) を回答
    for (let i = 0; i < 10; i++) {
      const choices = page.locator("#quizChoices .quiz-choice");
      if ((await choices.count()) === 0) break;
      await choices.first().click();
      await page.getByRole("button", { name: "回答する" }).click();
      const next = page.locator("#nextQuestionBtn");
      await expect(next).toBeVisible();
      await next.click();
    }

    // 結果画面と、問題別の見直しに details 要素が並ぶ
    await expect(page.locator("#quizResult")).toBeVisible();
    const items = page.locator("#quizResultReview .mock-review-item");
    const count = await items.count();
    expect(count).toBeGreaterThanOrEqual(1);
    // 各 details には Q番号 と 正解/不正解 ステータスが表示される
    await expect(items.first().locator(".review-no")).toContainText(/Q\d+/);
    await expect(items.first().locator(".review-status")).toContainText(/正解|不正解/);
  });
});
