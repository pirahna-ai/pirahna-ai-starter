#!/usr/bin/env bash
# Interoperability suite: persistence + source tagging across a stack switch.
# Writes via `go`, switches to `python`, reads back and checks the source tag.
set -euo pipefail
DIR="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck disable=SC1091
source "$DIR/lib.sh"

say "== interoperability (persistence across stack switches) =="

docker compose --profile go --profile typescript --profile python --profile rust down -v >/dev/null 2>&1 || true

say "-- writing via go --"
docker compose --profile go up -d --build >/dev/null
wait_for_http "http://localhost:8081/projects" 120
check "POST /projects via go -> 201" 201 POST "http://localhost:8081/projects" '{"name":"Interop Project","department_id":"dep-ops"}'
docker compose --profile go down >/dev/null

say "-- reading via python --"
docker compose --profile python up -d --build >/dev/null
wait_for_http "http://localhost:8081/projects" 120
check_json "python sees go's record" "http://localhost:8081/projects" 'any(p.get("name") == "Interop Project" for p in d)'

say "-- source tag check --"
tag="$(docker compose --profile python exec -T mongodb mongosh --quiet mongodb://localhost:27017/workflow \
  --eval 'const p = db.projects.findOne({name:"Interop Project"}); print(p ? p.source : "missing")' 2>/dev/null)"
if [ "$tag" = "go-gin" ]; then ok "record tagged source=go-gin"; else bad "source tag ($tag, want go-gin)"; fi

docker compose --profile python down >/dev/null

summary
