# Shared MCP server

One MCP server serves all four framework implementations. It consumes the
canonical tool catalog (`contracts/tools.json`, mounted at `TOOLS_PATH`) and
proxies each tool call to the selected API over REST — never direct database
access.

Authorization follows the shared contract: the MCP server forwards the caller's
identity (`Authorization` / `X-Principal`) and the API is the policy enforcement
point (Pirahna AI Access is the policy decision point). See `docs/authorization.md`.

## Environment

| Var | Default | Purpose |
|---|---|---|
| `PORT` | `8080` | HTTP port (Streamable HTTP at `/mcp`) |
| `TOOLS_PATH` | `/app/tools.json` | Canonical tool catalog |
| `API_BASE_URL` | `http://app:8081` | Selected framework API |

## Run

```bash
docker compose --profile go up -d mcp-server   # app must be up too (make up STACK=go)
curl http://localhost:8080/health
```

No per-language MCP forks.
