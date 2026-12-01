#!/usr/bin/env bash
# E2E suite: the "try the business application" agent workflow via MCP.
#   list -> create -> assign -> submit -> approve
# The denied leg (an identity without the approver role) requires a real
# Pirahna AI Access decision point; the fail-closed path is covered by
# tests/authorization.
# Usage: run.sh <mcp_base_url>
set -u
MCP_BASE="${1:-http://localhost:8080}"
DIR="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck disable=SC1091
source "$DIR/lib.sh"

say "== e2e: $MCP_BASE =="

mcp_ok() {
  local desc="$1" name="$2" args="${3:-}"
  [ -n "$args" ] || args='{}'
  local resp
  resp="$(curl -s -X POST "$MCP_BASE/mcp" -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/call\",\"params\":{\"name\":\"$name\",\"arguments\":$args}}")"
  if printf '%s' "$resp" | python3 -c 'import sys,json; r=json.load(sys.stdin).get("result",{}); sys.exit(0 if not r.get("isError") else 1)' 2>/dev/null; then
    ok "$desc"
  else
    bad "$desc"
  fi
}

resp="$(curl -s -X POST "$MCP_BASE/mcp" -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"list_projects","arguments":{}}}')"
if printf '%s' "$resp" | grep -qF 'Security Review'; then ok "list projects I can access"; else bad "list projects"; fi

mcp_ok "create a work item in my project" create_work_item '{"project_id":"proj-1","title":"E2E work item"}'
mcp_ok "assign an existing work item" assign_work_item '{"id":"wi-3","assignee":"bea"}'
mcp_ok "submit a work item for approval" submit_for_approval '{"work_item_id":"wi-2"}'
mcp_ok "approve a request" approve_request '{"id":"ap-1"}'

summary
