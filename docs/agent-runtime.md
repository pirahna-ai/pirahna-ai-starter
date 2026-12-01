# Agent runtime integration

The Pirahna agent runtime is an internally managed engine. The starter exposes
only configuration and integration interfaces under `agent-runtime/`:

- `config/` — runtime configuration consumed to connect to the app + MCP server.
- `integration/` — secure session connectivity and MCP registration.

The engine source is not distributed as part of the open-source starter.
