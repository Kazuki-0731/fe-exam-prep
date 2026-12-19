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

## 問題の大量生成 (Claude API)

AI (Claude) で過去問類似を分野別に生成するスクリプトを用意しています。IPA や既存過去問サイトからの転載ではなく、AI が同じ知識領域の**類似問題をゼロから生成**するので著作権的にクリーンです。

### 準備

[Anthropic Console](https://console.anthropic.com) で API キーを取得して環境変数に入れておきます:

```bash
export ANTHROPIC_API_KEY=sk-ant-...
```

### 単一分野の生成

```bash
# 基礎理論を30問追加
npm run generate 基礎理論 30

# dry-run (出力だけ見て書き込まない)
npm run generate 基礎理論 30 -- --dry-run

# モデル指定 (デフォルトは claude-sonnet-5-5)
npm run generate 基礎理論 30 -- --model claude-haiku-4-5-20251001
```

### 全分野一括生成

```bash
# 各分野30問 → 計330問
npm run generate:all 30

# 各分野280問 → 計3080問 (目標: 3000問超え)
npm run generate:all 280
```

### コスト目安 (Sonnet 5.5)

| 目標問題数 | API コスト | 所要時間 |
|---|---|---|
| 300問 | 約 $1-2 | 10分 |
| 1,000問 | 約 $4-6 | 30-40分 |
| 3,000問 | 約 $12-18 | 1-2時間 |

Haiku 4.5 を使えばコストは 1/5 程度になりますが、問題の質は Sonnet の方が高めです。

### 生成後の運用

1. `npm run validate` で JSON スキーマチェック
2. `npm test` で E2E 全グリーン確認
3. `git add public/data/questions.json && git commit` で記録
4. `git push` で Cloudflare Workers に自動デプロイ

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
