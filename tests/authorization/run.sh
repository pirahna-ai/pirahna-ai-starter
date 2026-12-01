#!/usr/bin/env bash
# Authorization suite: open-mode allow + fail-closed deny.
# Usage: run.sh <stack> <base_url>
set -u
STACK="${1:-go}"
BASE="${2:-http://localhost:8081}"
DIR="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck disable=SC1091
source "$DIR/lib.sh"

say "== authorization: $STACK =="

# 1. The running stack is AUTHZ_MODE=open -> requests succeed.
check "open-mode GET /projects -> 200" 200 GET "$BASE/projects"

# 2. Fail-closed: same app, no AUTHZ_MODE, in-memory store (no Mongo needed).
docker rm -f authz-closed >/dev/null 2>&1 || true
if ! docker image inspect "pirahna-starter-app:$STACK" >/dev/null 2>&1; then
  docker build -q -t "pirahna-starter-app:$STACK" "$DIR/../apps/$(stack_dir "$STACK")" >/dev/null
fi
docker run -d --rm --name authz-closed -p 18090:8081 "pirahna-starter-app:$STACK" >/dev/null
sleep 3
check "closed-mode GET /projects -> 403" 403 GET "http://localhost:18090/projects"
check_json "403 envelope has code=forbidden" "http://localhost:18090/projects" 'd["error"]["code"] == "forbidden"'
docker rm -f authz-closed >/dev/null 2>&1 || true

summary
