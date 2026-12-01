# Architecture diagram

Agent-readable Mermaid source for the Pirahna AI architecture. This diagram is
embedded as an image in the root `README.md`; this file is the canonical,
diff-able, machine-readable form.

```mermaid
flowchart TB
  subgraph USERS["Users & Agents"]
    AGENTS["AI Agents<br/>(Muse, DeepSeek, ...)"]
    HUMANS["Human Users<br/>(Web UI / CLI)"]
    CLIENTS["Service Clients<br/>(API / JWT / OAuth)"]
  end

  ACCESS["Pirahna AI Access Control (IDM)<br/>Authentication • Authorization • Policy Engine • Token (JWT/OAuth)<br/>SSO (Entra, OIDC) • RBAC / ABAC"]

  subgraph PLATFORM["Pirahna AI Platform"]
    direction LR
    MDM["AI MDM<br/>(Model-Driven Management)<br/>• Tool & Endpoint Registry<br/>• Metadata & Catalogs<br/>• Versioning & Environments<br/>• Scope / Resource Catalog<br/>(tools.json, resources.json)"]
    OBS["Observability<br/>(Agent & Tool Insights)<br/>• Agent Sessions & Campaigns<br/>• Tool Call Traces & Logs<br/>• Performance & Usage (tokens, latency)<br/>• Health & Alerts<br/>• Audit & Reporting"]
    IDM["IDM<br/>(Identity & Access Management)<br/>• Identities (Users & Agents)<br/>• Roles & Principals<br/>• Assignments (Principal → Role → Scope)<br/>• Policy Enforcement (Allow / Deny)<br/>• Token & Session Management"]
    AIRT["AI Runtime<br/>(Agent Execution Engine)<br/>• Tool Calls<br/>• Agent Sessions<br/>• Campaigns<br/>• Model Access<br/>• Sandboxed Workers"]
  end

  subgraph INTERFACES["MCP & Tools + Business APIs"]
    direction LR
    subgraph MCPTOOLS["MCP & Tools"]
      direction TB
      REG["Tool Registry<br/>(from endpoints.json)"]
      OAUTH["OAuth 2.1 Handshake<br/>(401 → discovery → token)"]
      HOOKS["Authz Hooks<br/>(MCP_AUTHZ_ENABLED, ...)"]
      REG --> OAUTH --> HOOKS
    end
    APIS["Business APIs<br/>• Endpoint Surface (scanner, orders, ...)<br/>• Session / User Token<br/>(/agent-runtime/session-token)<br/>• REST Access (user-scoped)"]
    MCPTOOLS <--> APIS
  end

  subgraph EXEC["Execution & Resources"]
    direction LR
    RUNTIME["Agent Runtime<br/>(tool calls, sessions, campaigns)"]
    ENV["Environments<br/>(dev / stg / prod)"]
    DATA["Data / State<br/>(Mongo, SQL, Logs)"]
    EXT["External Systems<br/>(Brokers, Exchanges, Market Data)"]
  end

  USERS --> ACCESS --> PLATFORM
  PLATFORM <--> INTERFACES
  INTERFACES --> EXEC
```

## Layers

1. **Users & Agents** — AI agents (Muse, DeepSeek, …), human
   users (web UI / CLI), and service clients (API / JWT / OAuth). Every caller
   resolves to a principal.
2. **Pirahna AI Access Control (IDM)** — authentication, authorization, the
   policy engine, and token management, with SSO (Entra, OIDC) and RBAC/ABAC.
3. **Pirahna AI Platform** — the SaaS management plane: AI MDM, Observability,
   IDM, and AI Runtime.
4. **MCP & Tools + Business APIs** — the interface layer: Streamable HTTP MCP
   with tool registry, OAuth 2.1 handshake, and authz hooks, alongside the
   customer-hosted business APIs.
5. **Execution & Resources** — the agent runtime, environments (dev/stg/prod),
   data/state (Mongo, SQL, logs), and external systems (brokers, exchanges,
   market data).
