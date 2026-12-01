# Architecture

The starter pairs a customer-hosted business API (any of the four framework
implementations) with one shared MCP server and the Pirahna AI SaaS management
plane (AI MDM, AI Access, Observability).

```
Customer environment (Docker Compose)
  Pirahna agent runtime  →  shared MCP server  →  selected business API  →  MongoDB

SaaS management plane
  UI  ·  AI MDM  ·  AI Access / AuthZ  ·  Observability
```

The business API is the **policy enforcement point**; Pirahna AI Access is the
**policy decision point**. The agent-runtime engine is internally managed and
is not distributed here.

See `docs/README.md` and `docs/REPOSITORY-LAYOUT.md` for the full plan.
