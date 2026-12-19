const { test, expect } = require("@playwright/test");
const { waitForAppReady, setLocalStorageAndReload } = require("./helpers");

test.describe("模擬試験", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/#mock");
    await waitForAppReady(page);
  });

  test("開始すると試験UIと問題グリッドが表示される", async ({ page }) => {
    await page.getByRole("button", { name: "模擬試験を開始する" }).click();
    await expect(page.locator("#mockArea")).toBeVisible();
    await expect(page.locator("#mockTimer")).toHaveText(/\d{2}:\d{2}/);
    const cells = page.locator(".mock-grid-cell");
    expect(await cells.count()).toBeGreaterThan(0);
    await expect(cells.first()).toHaveClass(/current/);
  });

  test("タイマーが減る", async ({ page }) => {
    await page.getByRole("button", { name: "模擬試験を開始する" }).click();
    const t1 = (await page.locator("#mockTimer").textContent()).trim();
    await page.waitForTimeout(1500);
    const t2 = (await page.locator("#mockTimer").textContent()).trim();
    expect(t2).not.toBe(t1);
  });

  test("選択肢を選ぶと回答済みカウントが増えグリッドに反映される", async ({ page }) => {
    await page.getByRole("button", { name: "模擬試験を開始する" }).click();
    await page.locator("#mockChoices .quiz-choice").first().click();
    await expect(page.locator("#mockAnsweredText")).toContainText("回答済み 1");
    await expect(page.locator(".mock-grid-cell").first()).toHaveClass(/answered/);
  });

  test("キーボード: 1で選択、→で次へ、←で戻る", async ({ page }) => {
    await page.getByRole("button", { name: "模擬試験を開始する" }).click();
    await page.locator("body").click({ position: { x: 5, y: 5 } });

    await page.keyboard.press("2");
    await expect(page.locator("#mockChoices .quiz-choice").nth(1)).toHaveClass(/selected/);

    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#mockProgressText")).toContainText("問題 2 /");

    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("#mockProgressText")).toContainText("問題 1 /");
    // 戻った時に選択が維持されている
    await expect(page.locator("#mockChoices .quiz-choice").nth(1)).toHaveClass(/selected/);
  });

  test("中断で intro に戻る", async ({ page }) => {
    await page.getByRole("button", { name: "模擬試験を開始する" }).click();
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "中断" }).click();
    await expect(page.locator("#mockIntro")).toBeVisible();
    await expect(page.locator("#mockArea")).toBeHidden();
  });

  test("試験中にナビクリックすると確認ダイアログが出る (キャンセルで留まる)", async ({ page }) => {
    await page.getByRole("button", { name: "模擬試験を開始する" }).click();
    await expect(page.locator("#mockArea")).toBeVisible();

    page.once("dialog", (d) => d.dismiss());
    await page.locator(`.nav-link[data-nav="home"]`).click();
    // 模擬試験UIがまだ表示されたまま
    await expect(page.locator("#mockArea")).toBeVisible();
  });

  test("採点して履歴が localStorage に積まれる", async ({ page }) => {
    await page.getByRole("button", { name: "模擬試験を開始する" }).click();
    // 1問だけ答えて採点 (未回答確認ダイアログは accept)
    await page.locator("#mockChoices .quiz-choice").first().click();
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "採点する" }).click();

    await expect(page.locator("#mockResult")).toBeVisible();
    await expect(page.locator("#mockResultScore")).toHaveText(/\d+ \/ \d+ \(\d+%\)/);

    const hist = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("fe-exam-prep:mockHistory") || "[]"),
    );
    expect(hist.length).toBe(1);
    expect(hist[0]).toHaveProperty("score");
    expect(hist[0]).toHaveProperty("pct");
    expect(hist[0]).toHaveProperty("elapsed");
  });

  test("履歴があれば intro に受験履歴セクションが表示される", async ({ page }) => {
    const sample = [{
      date: new Date().toISOString(),
      score: 15,
      total: 20,
      pct: 75,
      elapsed: 1200,
      unanswered: 0,
      timeOver: false,
      breakdown: { "基礎理論": { total: 20, correct: 15 } },
    }];
    await setLocalStorageAndReload(page, {
      "fe-exam-prep:mockHistory": JSON.stringify(sample),
    });
    await page.goto("/#mock");
    await waitForAppReady(page);

    const section = page.locator("#mockHistorySection");
    await expect(section).toBeVisible();
    await expect(page.locator(".mock-history-item")).toHaveCount(1);
    await expect(page.locator(".mock-history-score")).toContainText("15 / 20 (75%)");
    await expect(page.locator(".mock-history-score")).toHaveClass(/pass/);
  });
});
