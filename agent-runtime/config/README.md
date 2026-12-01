# Agent runtime configuration

Configuration the Pirahna agent runtime consumes to connect to the reference
application and its MCP server.

The agent-runtime engine is internally managed and is **not** distributed in
this repository. This directory only carries the supported configuration and
integration interfaces.

## `runtime.example.json`

| Key | Purpose |
|---|---|
| `runtime.id` / `version` | Stable identifier for the runtime instance |
| `application.id` / `base_url` | The business API the agent calls (alias `app:8081` in compose) |
| `mcp.server_url` / `transport` | The shared MCP server (`streamable-http` at `/mcp`) |
| `mcp.auth` | OAuth token source (`PIRAHNA_API_TOKEN`) |
| `model` | Managed model provider (engine-side, not customer-hosted) |
| `session.storage` | Durable session storage (Azure Files share) |
| `session.max_replicas_per_user` | One active worker per user |
| `telemetry` | Correlated events, secret redaction on |

Copy to a deployment location and substitute `${PIRAHNA_SESSION_SHARE}` and the
`PIRAHNA_API_TOKEN` environment. Never commit real tokens. See
`docs/agent-runtime.md` and `docs/observability.md`.
