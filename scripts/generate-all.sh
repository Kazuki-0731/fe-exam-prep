#!/usr/bin/env bash
# ============================================================
# 全分野で問題を一括生成
# ------------------------------------------------------------
# 使用例:
#   export ANTHROPIC_API_KEY=sk-ant-...
#   ./scripts/generate-all.sh 30         # 各分野30問 × 11分野 = 330問
#   ./scripts/generate-all.sh 100        # 各分野100問 × 11分野 = 1100問
#
# 3000問目安: ./scripts/generate-all.sh 280  (約3080問)
# ============================================================
set -euo pipefail

COUNT="${1:-30}"
CATEGORIES=(
  "基礎理論"
  "アルゴリズム"
  "ハードウェア"
  "ソフトウェア"
  "データベース"
  "ネットワーク"
  "セキュリティ"
  "システム開発"
  "マネジメント"
  "ストラテジ"
  "法務"
)

echo "[INFO] 各分野 $COUNT 問を順次生成します..."
echo ""

for cat in "${CATEGORIES[@]}"; do
  echo "============================================================"
  echo "  $cat"
  echo "============================================================"
  node scripts/generate-questions.mjs "$cat" "$COUNT" || {
    echo "[WARN] $cat で失敗。次へ進みます。"
  }
  echo ""
  # レートリミット対策で少し待つ
  sleep 2
done

echo "[OK] 全分野完了。node scripts/validate-data.mjs で検証してください。"
