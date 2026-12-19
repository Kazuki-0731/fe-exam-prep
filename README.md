# fe-exam-prep

基本情報技術者試験 (Fundamental Information Technology Engineer Examination / **FE**) の対策学習サイト。
CBT方式に対応し、**習得済み分野をスキップして要対策分野に集中できる** のが特徴です。

🌐 **Live**: https://fe-exam-prep.charisma-engineer.workers.dev

- 分野別の対策問題 (1問ずつ即時解説)
- タイマー付き模擬試験 (一括採点 + 分野別振り返り + 受験履歴)
- 学習ノート (重要用語・公式のまとめ)
- 分野別の正答率トラッキング
- 習得済み分野をユーザがチェックして出題から除外
- ダークモード対応

**すべて静的サイト** です。サーバサイドの永続化は一切ありません。
ユーザの状態 (習得済みチェック / 正答率 / 模擬試験履歴) は全てブラウザの `localStorage` に保存されます。

## 構成

```
fe-exam-prep/
├── public/                  ← Cloudflare Pages のビルド出力
│   ├── index.html
│   ├── styles.css
│   ├── app.js
│   └── data/                ← 問題データ (fetch される)
│       ├── questions.json
│       ├── categories.json
│       └── notes.json
├── scripts/
│   └── validate-data.mjs    ← JSON のスキーマチェック
├── .github/workflows/
│   └── validate.yml         ← PR 時に validate-data.mjs を実行
├── wrangler.jsonc
├── package.json
└── README.md
```

## ローカル開発

```bash
# 静的サーバで配信 (Python 3)
npm run dev
# → http://localhost:8765

# データバリデーション
npm run validate
```

## 問題の追加・修正

問題データは `public/data/questions.json` にあります。1問 = 1オブジェクト:

```json
{
  "id": 42,
  "category": "ネットワーク",
  "difficulty": "基本",
  "question": "...",
  "choices": ["ア選択肢", "イ選択肢", "ウ選択肢", "エ選択肢"],
  "answer": 1,
  "explanation": "..."
}
```

- `id`: 全問でユニーク
- `category`: `categories.json` に存在するキー
- `difficulty`: `"基本"` または `"応用"`
- `answer`: 正解の選択肢インデックス (0-3)

追加/修正したら Pull Request を送ってください。CI が `validate-data.mjs` を実行し、スキーマ違反があれば落ちます。

## デプロイ (Cloudflare Workers + Static Assets)

静的ファイルは Cloudflare Workers の **Static Assets** 機能で配信します。
`wrangler.jsonc` の `assets.directory` が `./public` を指しているため、Worker スクリプトは不要です。

### 初回セットアップ
1. Cloudflare Dashboard → Workers & Pages → **Create** → Workers (または "Create an app")
2. **Connect to Git** でこのリポジトリを選択
3. ビルド設定:
   - **Build command**: (空欄)
   - **Deploy command**: `npx wrangler deploy`
   - **Preview command**: `npx wrangler deploy`
   - **Enable Preview builds**: ON
4. Deploy

以降は `main` ブランチへの push で自動デプロイ、Pull Request で preview URL (`*.workers.dev`) が払い出されます。

### CLI からの手動デプロイ
```bash
npx wrangler deploy
```

## ライセンス

学習目的の非公式コンテンツです。問題文・解説は過去問の内容を参考にしていますが、本サイト独自に作成しています。
