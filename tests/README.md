# Tests

Shell-driven suites run against a running stack (see `scripts/verify`). Shared
helpers live in `lib.sh`.

- `contract/run.sh <api>` — the same contract assertions for any framework:
  lists, reads, creates, assignment, approval decisions, and the 404/400 error
  envelopes.
- `authorization/run.sh <stack> <api>` — open-mode allow + fail-closed 403.
- `mcp/run.sh <mcp>` — MCP `tools/list` + `tools/call`.
- `interoperability/run.sh` — write via `go`, switch to `python`, read back, and
  check the `source` tag.
- `e2e/run.sh <mcp>` — the agent workflow (list → create → assign → submit →
  approve) via MCP.

The cross-tenant/cross-resource and token-expiry denial cases depend on a real
Pirahna AI Access decision point; they activate once `AUTHZ_MODE` points at it.
