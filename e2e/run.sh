#!/usr/bin/env bash
# e2e/.env を読み込んで maestro を実行する。引数なしで全フロー、引数ありでそのパス（フロー or ディレクトリ）を実行。
# 例: bash e2e/run.sh e2e/flows/list/IT-LIST-010_*.yaml
set -euo pipefail
cd "$(dirname "$0")/.."
ENV_FILE="${ENV_FILE:-e2e/.env}"
args=()
while IFS= read -r line || [ -n "$line" ]; do
  line="${line%$'\r'}"
  case "$line" in '' | \#*) continue ;; esac
  args+=(-e "$line")
done < "$ENV_FILE"
targets=("$@")
[ ${#targets[@]} -eq 0 ] && targets=(e2e/flows)
mkdir -p tests/evidence tests/reports
maestro test "${args[@]}" --format junit --output tests/reports/junit.xml \
  --test-output-dir tests/evidence "${targets[@]}"
