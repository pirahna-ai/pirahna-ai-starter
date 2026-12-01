# Agent runtime integration

Integration interfaces for connecting the reference application to the Pirahna
agent runtime: MCP registration, secure session connectivity, and telemetry.

## `mcp-registration.example.json`

Describes the MCP server the runtime should connect to and the OAuth flow it
uses:

- `server` — the shared MCP server (`streamable-http` at `/mcp`).
- `oauth` — authorization/token endpoints and scope (`mcp:customer`). The
  callback is hosted by the authenticated gateway (never a local loopback).
- `connectivity` — secure session connectivity to the gateway-owned callback.

## Integration contract

1. Register the MCP server with its OAuth endpoints.
2. Associate the OAuth state with the authenticated user's worker.
3. Forward the authorization code to the worker's MCP callback; verify state,
   expiry, and worker ownership.
4. Validate the complete tool pipeline (authenticate → discover → invoke →
   execute → interpret), not just connection status.

See `docs/agent-runtime.md`, `docs/authorization.md`, and
`docs/observability.md`.
