#!/bin/bash
# TypeScript / JavaScript ファイル編集後に ESLint で検査するフック
# 警告のみ(ブロックはしない)。指摘がある場合は exit 2 で Claude にフィードバックする。

# stdinから全データを読む
INPUT=$(cat)

# 編集されたファイルパスを取り出す(python に依存せず node で JSON を読む)
FILE_PATH=$(printf '%s' "$INPUT" | node -e '
let s = "";
process.stdin.on("data", (c) => (s += c));
process.stdin.on("end", () => {
  try { process.stdout.write(JSON.parse(s).tool_input?.file_path ?? ""); } catch { }
});' 2>/dev/null)

# .ts / .tsx / .js / .jsx でなければ何もしない
if [[ ! "$FILE_PATH" =~ \.(ts|tsx|js|jsx)$ ]]; then
    exit 0
fi

# ファイルが存在しなければ何もしない
if [[ ! -f "$FILE_PATH" ]]; then
    exit 0
fi

# プロジェクトに ESLint が導入されていなければ何もしない(初期化前など)
PROJECT_DIR="${CLAUDE_PROJECT_DIR:-.}"
if [[ ! -x "$PROJECT_DIR/node_modules/.bin/eslint" && ! -f "$PROJECT_DIR/node_modules/.bin/eslint.cmd" ]]; then
    exit 0
fi

# ESLint で検査(型チェックは重いため、ここでは行わず tsc --noEmit を CI / テスト前に実行する)
LINT_OUTPUT=$(cd "$PROJECT_DIR" && npx --no-install eslint --no-warn-ignored "$FILE_PATH" 2>&1)
if [ $? -ne 0 ]; then
    echo "[lint-check] Lint issues in $FILE_PATH:" >&2
    echo "$LINT_OUTPUT" >&2
    exit 2
fi

exit 0
