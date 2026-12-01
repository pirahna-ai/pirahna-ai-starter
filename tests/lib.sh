#!/usr/bin/env bash
# Shared helpers for the Enterprise AI Starter test suites.
# Source this from a run.sh; it defines check/check_json/ok/bad/summary and
# tracks pass/fail counters.

set -u

PASS=0
FAIL=0

say() { printf '%s\n' "$*"; }
ok()  { PASS=$((PASS + 1)); printf '  \033[32mPASS\033[0m %s\n' "$*"; }
bad() { FAIL=$((FAIL + 1)); printf '  \033[31mFAIL\033[0m %s\n' "$*"; }

# check <description> <expected_status> <method> <url> [json_body]
check() {
  local desc="$1" expect="$2" method="$3" url="$4" body="${5:-}"
  local code
  if [ -n "$body" ]; then
    code="$(curl -s -o /dev/null -w '%{http_code}' -X "$method" -H 'Content-Type: application/json' -d "$body" "$url")"
  else
    code="$(curl -s -o /dev/null -w '%{http_code}' -X "$method" "$url")"
  fi
  if [ "$code" = "$expect" ]; then
    ok "$desc"
  else
    bad "$desc (HTTP $code, want $expect)"
  fi
}

# check_json <description> <url> <python_bool_expr_over_d>
check_json() {
  local desc="$1" url="$2" expr="$3"
  local body
  body="$(curl -s "$url")"
  if printf '%s' "$body" | python3 -c "import sys,json; d=json.load(sys.stdin); sys.exit(0 if ($expr) else 1)" 2>/dev/null; then
    ok "$desc"
  else
    bad "$desc"
  fi
}

# wait_for_http <url> [tries]
wait_for_http() {
  local url="$1" tries="${2:-90}"
  local i
  for i in $(seq 1 "$tries"); do
    if curl -s -o /dev/null "$url"; then return 0; fi
    sleep 1
  done
  return 1
}

# stack_dir <stack> -> directory under apps/
stack_dir() {
  case "${1:-go}" in
    go)         printf 'go-gin' ;;
    typescript) printf 'typescript-nestjs' ;;
    python)     printf 'python-fastapi' ;;
    rust)       printf 'rust-axum' ;;
    *)          printf '%s' "$1" ;;
  esac
}

# summary -> exit 0 if all checks passed, 1 otherwise
summary() {
  printf '\n== %d passed, %d failed ==\n' "$PASS" "$FAIL"
  [ "$FAIL" -eq 0 ]
}
