#!/usr/bin/env bash
# Contract suite: the same assertions run against any framework API.
# Usage: run.sh <base_url>
set -u
BASE="${1:-http://localhost:8081}"
DIR="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck disable=SC1091
source "$DIR/lib.sh"

say "== contract: $BASE =="

# lists
check "GET /departments -> 200" 200 GET "$BASE/departments"
check "GET /projects -> 200" 200 GET "$BASE/projects"
check "GET /work-items -> 200" 200 GET "$BASE/work-items"
check "GET /approvals -> 200" 200 GET "$BASE/approvals"

# single reads
check "GET /projects/proj-1 -> 200" 200 GET "$BASE/projects/proj-1"
check "GET /departments/dep-eng -> 200" 200 GET "$BASE/departments/dep-eng"
check "GET /work-items/wi-1 -> 200" 200 GET "$BASE/work-items/wi-1"

# filtered list
check_json "GET /work-items?project_id=proj-1 contains wi-1" "$BASE/work-items?project_id=proj-1" 'any(w.get("id") == "wi-1" for w in d)'

# 404 + error envelope
check "GET /projects/nope -> 404" 404 GET "$BASE/projects/nope"
check_json "404 envelope has code=not_found" "$BASE/projects/nope" 'd["error"]["code"] == "not_found"'

# creates
check "POST /projects -> 201" 201 POST "$BASE/projects" '{"name":"Contract Project","department_id":"dep-ops"}'
check "POST /work-items -> 201" 201 POST "$BASE/work-items" '{"project_id":"proj-1","title":"Contract WI"}'
check "POST /approvals -> 201" 201 POST "$BASE/approvals" '{"work_item_id":"wi-2"}'

# assignment
check "PATCH /work-items/wi-3/assignee -> 200" 200 PATCH "$BASE/work-items/wi-3/assignee" '{"assignee":"bea"}'

# validation errors
check "POST /projects missing name -> 400" 400 POST "$BASE/projects" '{"department_id":"dep-ops"}'
check "POST /work-items missing title -> 400" 400 POST "$BASE/work-items" '{"project_id":"proj-1"}'
check "POST /approvals missing work_item_id -> 400" 400 POST "$BASE/approvals" '{}'

# approval decisions
check "POST /approvals/ap-1/approve -> 200" 200 POST "$BASE/approvals/ap-1/approve"
check "POST /approvals/ap-1/reject -> 200" 200 POST "$BASE/approvals/ap-1/reject"

summary
