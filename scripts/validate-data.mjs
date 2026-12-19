#!/usr/bin/env node
// 問題データの簡易バリデーション
// GitHub Actions / ローカル (npm run validate) から実行
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", "public", "data");

function loadJson(name) {
  const path = join(DATA_DIR, name);
  const raw = readFileSync(path, "utf8");
  return JSON.parse(raw);
}

const errors = [];
const push = (msg) => errors.push(msg);

// categories.json
const categories = loadJson("categories.json");
if (!Array.isArray(categories)) push("categories.json must be an array");
const categoryKeys = new Set();
for (const c of categories) {
  if (!c.key || typeof c.key !== "string") push(`category missing key: ${JSON.stringify(c)}`);
  if (!c.icon) push(`category "${c.key}" missing icon`);
  if (!c.description) push(`category "${c.key}" missing description`);
  if (categoryKeys.has(c.key)) push(`duplicate category key: ${c.key}`);
  categoryKeys.add(c.key);
}

// questions.json
const questions = loadJson("questions.json");
if (!Array.isArray(questions)) push("questions.json must be an array");
const ids = new Set();
for (const q of questions) {
  if (typeof q.id !== "number") push(`question missing numeric id: ${JSON.stringify(q).slice(0, 80)}`);
  if (ids.has(q.id)) push(`duplicate question id: ${q.id}`);
  ids.add(q.id);
  if (!categoryKeys.has(q.category)) push(`Q${q.id}: unknown category "${q.category}"`);
  if (q.difficulty !== "基本" && q.difficulty !== "応用") push(`Q${q.id}: difficulty must be "基本" or "応用" (got "${q.difficulty}")`);
  if (!q.question) push(`Q${q.id}: missing question text`);
  if (!Array.isArray(q.choices) || q.choices.length !== 4) push(`Q${q.id}: choices must be an array of 4`);
  if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) push(`Q${q.id}: answer must be integer 0-3 (got ${q.answer})`);
  if (!q.explanation) push(`Q${q.id}: missing explanation`);
}

// notes.json
const notes = loadJson("notes.json");
if (!Array.isArray(notes)) push("notes.json must be an array");
for (const n of notes) {
  if (!categoryKeys.has(n.category)) push(`note: unknown category "${n.category}" (title: ${n.title})`);
  if (!n.title) push(`note missing title (category: ${n.category})`);
  if (!n.content) push(`note "${n.title}" missing content`);
}

if (errors.length > 0) {
  console.error(`✗ validate-data.mjs: ${errors.length} error(s)`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(`✓ validate-data.mjs: ${categories.length} categories, ${questions.length} questions, ${notes.length} notes — OK`);
