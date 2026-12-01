#!/usr/bin/env bash
# MCP suite: the shared MCP server exposes and executes the canonical tools.
# Usage: run.sh <mcp_base_url>   (e.g. http://localhost:8080)
set -u
MCP_BASE="${1:-http://localhost:8080}"
DIR="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck disable=SC1091
source "$DIR/lib.sh"

say "== mcp: $MCP_BASE =="

check "GET /health -> 200" 200 GET "$MCP_BASE/health"

resp="$(curl -s -X POST "$MCP_BASE/mcp" -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}')"
count="$(printf '%s' "$resp" | python3 -c 'import sys,json; print(len(json.load(sys.stdin).get("result",{}).get("tools",[])))' 2>/dev/null || echo 0)"
if [ "$count" -eq 13 ]; then ok "tools/list returns 13 tools"; else bad "tools/list count ($count, want 13)"; fi

resp="$(curl -s -X POST "$MCP_BASE/mcp" -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"list_projects","arguments":{}}}')"
if printf '%s' "$resp" | grep -qF 'Security Review'; then
  ok "tools/call list_projects returns seed data"
else
  bad "tools/call list_projects missing seed data"
fi

summary
