// 共通ヘルパー
const { expect } = require("@playwright/test");

// アプリの初期化完了 (data-app-ready="true") を待つ
async function waitForAppReady(page) {
  await expect(page.locator("html")).toHaveAttribute("data-app-ready", "true");
}

// localStorage を特定の値にセットしてから reload
async function setLocalStorageAndReload(page, kv) {
  await page.evaluate((entries) => {
    for (const [k, v] of entries) {
      localStorage.setItem(k, v);
    }
  }, Object.entries(kv));
  await page.reload();
  await waitForAppReady(page);
}

module.exports = { waitForAppReady, setLocalStorageAndReload };
