# Repository implementation blueprint

```text
enterprise-ai-starter/
├── README.md
├── LICENSE
├── NOTICE
├── CONTRIBUTING.md
├── SECURITY.md
├── .env.example
├── compose.yaml
├── Makefile
├── apps/
│   ├── go-gin/
│   ├── typescript-nestjs/
│   ├── python-fastapi/
│   └── rust-axum/
├── mcp-server/
├── agent-runtime/
│   ├── config/
│   └── integration/
├── contracts/
│   ├── openapi.yaml
│   ├── tools.json
│   ├── resources.json
│   ├── authorization.schema.json
│   └── schemas/
├── pirahna/
│   ├── application.json
│   ├── environments.json
│   ├── roles.json
│   └── registration/
├── mongodb/
│   ├── migrations/
│   ├── indexes/
│   └── seed/
├── examples/
│   ├── existing-api/
│   └── multi-application/
├── scripts/
│   ├── setup
│   ├── verify
│   └── reset-demo
├── tests/
│   ├── contract/
│   ├── authorization/
│   ├── mcp/
│   ├── interoperability/
│   └── e2e/
├── docs/
│   ├── architecture.md
│   ├── quickstart.md
│   ├── existing-applications.md
│   ├── authorization.md
│   ├── agent-runtime.md
│   ├── observability.md
│   └── enterprise-adoption.md
└── .github/
    ├── workflows/
    └── ISSUE_TEMPLATE/
```

## Implementation requirements

- One canonical API contract; each framework implements the same operations, validation, pagination, status codes and error envelope. Use shared fixtures and stable IDs.
- Compose starts MongoDB, one selected API and one MCP server. Keep a persistent shared volume; use a stable API network alias. Provide health checks and explicit destructive reset.
- MCP uses the canonical API contract, not direct database access. No per-language MCP forks.
- The Pirahna agent runtime is an internally managed engine, not a required external client. The public starter exposes configuration and integration interfaces, not the internal engine source. Provide supported configuration and secure session connectivity; verify actual runtime placement before implementation.
- Registration is idempotent and tenant-scoped. Use actual Pirahna APIs, not invented endpoints. Store secrets outside source control.
- Application roles are custom and mapped to verified identities. Enforce resource-level access for both direct API and agent calls. Test cross-tenant and cross-resource denial, token expiry and policy service failure.
- Emit correlated audit events and traces; redact secrets and sensitive payloads. Document exactly what leaves the customer environment, including LLM traffic.
- CI runs the same contract suite against every framework, tests MCP compatibility, verifies persistence across stack switches and scans dependencies and images.

## Adoption and expansion

| Stage | Product activation | Measurement |
|---|---|---|
| Developer | First healthy local stack | Setup completion and elapsed time |
| Application | First registered app and authorized MCP action | Activated applications |
| Team | Second user and custom role | Active users per organization |
| Portfolio | Second independent application | Applications per organization |
| Enterprise | Centralized governance and support | Paid conversion and expansion revenue |

Measure SaaS activation with transparent, minimized telemetry; do not require hidden local tracking. Provide a bring-your-own-API tutorial and a two-application demo early. Keep core starter code useful without paid upgrades; define actual free account limits separately.

## Release gates

1. Four frameworks pass identical contract and authorization tests.
2. One MCP server works against all four without tool changes.
3. A developer completes setup and an allowed/denied agent workflow from a clean machine.
4. An existing API integrates without replacing its framework or database.
5. Two distinct applications appear in one organization with separate roles and audit records.
6. Security, license, SaaS data boundary and failure-mode reviews are complete.

This is a proposed layout, not an implemented repository. Confirm real account URLs, authentication contracts, agent-runtime placement, license and free-tier terms before publishing.
