#!/usr/bin/env node
// ============================================================
// 問題生成スクリプト (Claude API 使用)
// ------------------------------------------------------------
// 使用例:
//   export ANTHROPIC_API_KEY=sk-ant-...
//   node scripts/generate-questions.mjs 基礎理論 30
//   node scripts/generate-questions.mjs アルゴリズム 30 --dry-run
//
// オプション:
//   --dry-run            出力するが questions.json には書き込まない
//   --model <id>         デフォルト: claude-sonnet-5-5
//   --output <path>      デフォルト: ./public/data/questions.json
//
// コスト目安 (Sonnet): 30問 ≈ $0.10 / 3000問 ≈ $10
// ============================================================
import Anthropic from "@anthropic-ai/sdk";
import { readFileSync, writeFileSync } from "node:fs";

const argv = process.argv.slice(2);
const CATEGORY = argv[0];
const COUNT = parseInt(argv[1] || "10", 10);
const DRY_RUN = argv.includes("--dry-run");
const MODEL = getOpt(argv, "--model") || "claude-sonnet-5-5";
const OUTPUT = getOpt(argv, "--output") || "./public/data/questions.json";

if (!CATEGORY || !COUNT) {
  console.error("Usage: node scripts/generate-questions.mjs <category> <count> [--dry-run] [--model <id>] [--output <path>]");
  console.error("Categories: 基礎理論 アルゴリズム ハードウェア ソフトウェア データベース ネットワーク セキュリティ システム開発 マネジメント ストラテジ 法務");
  process.exit(1);
}

if (!process.env.ANTHROPIC_API_KEY) {
  console.error("ANTHROPIC_API_KEY 環境変数を設定してください。");
  process.exit(1);
}

function getOpt(a, name) {
  const i = a.indexOf(name);
  return i >= 0 && i + 1 < a.length ? a[i + 1] : null;
}

// ----- 既存問題の読み込み -----
const existing = JSON.parse(readFileSync(OUTPUT, "utf8"));
const existingByCat = existing.filter((q) => q.category === CATEGORY);
const existingQuestionTexts = new Set(existing.map((q) => q.question.trim()));
const nextId = existing.reduce((m, q) => Math.max(m, q.id), 0) + 1;

console.log(`[INFO] Category: ${CATEGORY}`);
console.log(`[INFO] Existing in this category: ${existingByCat.length}`);
console.log(`[INFO] Target: generate ${COUNT} new questions`);
console.log(`[INFO] Model: ${MODEL}`);
console.log(`[INFO] Dry run: ${DRY_RUN}`);

// ----- プロンプト構築 -----
const SYSTEM = `あなたは基本情報技術者試験 (FE: Fundamental Information Technology Engineer Examination) の問題作成者です。
過去問の文面をコピーせず、同じ知識領域をカバーする**類似問題**をゼロから作成します。
出力は厳密な JSON 配列のみ。前置き・説明・コードフェンス禁止。`;

const sampleTitles = existingByCat
  .slice(-30)
  .map((q) => `- ${q.question}`)
  .join("\n");

const USER = `分野「${CATEGORY}」から ${COUNT} 問の4択問題を作成してください。

要件:
- JSON配列のみ出力
- 各要素は以下の形式:
  { "category": "${CATEGORY}", "difficulty": "基本" | "応用", "question": "問題文", "choices": ["ア選択肢", "イ選択肢", "ウ選択肢", "エ選択肢"], "answer": 0-3の整数, "explanation": "80〜150文字の解説" }
- 難易度は概ね基本6割・応用4割
- 選択肢はちゃんと紛らわしいものを入れる (明らかに間違いなものばかりはNG)
- 既存の問題と同じ文面にしないこと
- 試験範囲を広くカバーする (特定テーマに偏らない)

既存の問題 (参考・重複回避用):
${sampleTitles || "(なし)"}

出力は JSON 配列 ${COUNT} 要素のみ:`;

// ----- API 呼び出し -----
const client = new Anthropic();

console.log(`[INFO] Calling Anthropic API...`);
const resp = await client.messages.create({
  model: MODEL,
  max_tokens: Math.min(16000, COUNT * 500),
  system: SYSTEM,
  messages: [
    { role: "user", content: USER },
    { role: "assistant", content: "[" },  // prefill で JSON 開始を強制
  ],
});

const rawText = resp.content.map((c) => c.text).join("");
const fullText = "[" + rawText;
const lastBracket = fullText.lastIndexOf("]");
if (lastBracket < 0) {
  console.error("[ERROR] 応答に閉じ括弧 ] が無い。Claude の出力:");
  console.error(fullText);
  process.exit(1);
}
const jsonText = fullText.slice(0, lastBracket + 1);

let generated;
try {
  generated = JSON.parse(jsonText);
} catch (err) {
  console.error("[ERROR] JSON パース失敗:", err.message);
  console.error("--- Claude の出力 ---");
  console.error(jsonText);
  process.exit(1);
}

console.log(`[INFO] Received ${generated.length} questions from API`);

// ----- バリデーション + dedupe -----
const errors = [];
const kept = [];
let dedupedCount = 0;

for (const q of generated) {
  const issues = [];
  if (q.category !== CATEGORY) issues.push(`category mismatch: ${q.category}`);
  if (q.difficulty !== "基本" && q.difficulty !== "応用") issues.push(`difficulty: ${q.difficulty}`);
  if (typeof q.question !== "string" || !q.question.trim()) issues.push("empty question");
  if (!Array.isArray(q.choices) || q.choices.length !== 4) issues.push("choices must be 4");
  if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) issues.push(`answer: ${q.answer}`);
  if (typeof q.explanation !== "string" || !q.explanation.trim()) issues.push("empty explanation");

  if (issues.length > 0) {
    errors.push(`skip: ${issues.join(", ")} / "${(q.question || "").slice(0, 40)}"`);
    continue;
  }
  if (existingQuestionTexts.has(q.question.trim())) {
    dedupedCount += 1;
    continue;
  }
  existingQuestionTexts.add(q.question.trim());
  kept.push(q);
}

console.log(`[INFO] Validated: ${kept.length} / Rejected: ${errors.length} / Deduped: ${dedupedCount}`);
if (errors.length) errors.forEach((e) => console.log(`  ${e}`));

if (kept.length === 0) {
  console.log("[WARN] 追加できる問題がありませんでした。");
  process.exit(0);
}

// ----- ID 付与 + 保存 -----
const withIds = kept.map((q, i) => ({ id: nextId + i, ...q }));
if (DRY_RUN) {
  console.log("[DRY-RUN] 以下を追加予定 (書き込まない):");
  console.log(JSON.stringify(withIds, null, 2));
  process.exit(0);
}

const combined = [...existing, ...withIds];
writeFileSync(OUTPUT, JSON.stringify(combined, null, 2) + "\n", "utf8");
console.log(`[OK] ${withIds.length} 問追加。合計 ${combined.length} 問 → ${OUTPUT}`);
