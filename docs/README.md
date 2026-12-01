# Pirahna AI — Enterprise AI Starter

## Your own enterprise agent platform. Out of the box.

Build AI-ready business applications using Go, TypeScript, Python or Rust. Connect existing business APIs to AI agents through MCP, manage application metadata and access centrally, and observe agent activity through Pirahna AI.

**Build locally. Deploy anywhere. Govern centrally.**

## Choose your starting point

| Start here | What you get |
|---|---|
| Build a new application | A containerized business API with shared contracts and MongoDB |
| Connect an existing application | MCP and authorization integration without rewriting business logic |
| Establish an agent platform | Integrated agent runtime, AI MDM, AI Access and observability |

## Reference architecture

```mermaid
flowchart TB
  subgraph SaaS[ Pirahna AI SaaS management plane ]
    UI[Agent workspace and management UI]
    MDM[AI MDM]
    ACCESS[AI Access / AuthZ]
    OBS[Observability]
  end
  subgraph Customer[ Customer environment / Docker Compose ]
    RUNTIME[Pirahna AI Agent Runtime]
    MCP[Shared MCP server]
    API[Selected business API implementation]
    DB[(Shared MongoDB)]
    RUNTIME --> MCP --> API --> DB
  end
  UI -. Secure session connectivity .-> RUNTIME
  API -->|Authorization request| ACCESS
  ACCESS -->|Allow or deny| API
  API -. Resource metadata .-> MDM
  RUNTIME -. Configured telemetry .-> OBS
  API -. Audit events .-> OBS
```

The runtime placement shown is a proposed local deployment profile; use the supported Pirahna agent-runtime integration and secure connectivity mechanism. Business APIs and MongoDB remain customer-hosted. Metadata, authorization context, agent inputs and configured telemetry may cross the SaaS boundary; review data handling before connecting sensitive workloads.

The Pirahna AI Agent Runtime is the internally managed execution engine powering the integrated agent workspace. The starter provides supported integration and configuration interfaces; the engine is not distributed as part of the open-source starter.

## Frameworks

| Language | Initial framework | Pattern |
|---|---|---|
| Go | Gin | Clean architecture |
| TypeScript | NestJS | Modular services and dependency injection |
| Python | FastAPI | Service and repository layers |
| Rust | Axum | Modular asynchronous services |

All implementations expose the same OpenAPI contract, use the same MongoDB schemas and seed data, enforce the same authorization semantics and work with one MCP server. Additional frameworks can be added without changing the business contract.

## Quick start

Target: first authorized agent interaction within ten minutes. The commands below specify the intended starter interface and must be implemented and tested before publication.

Prerequisites: Docker with Compose, Git, Make, a free Pirahna AI and AI Access account, and supported model access for the Pirahna agent runtime.

```bash
git clone https://github.com/pirahna-ai/enterprise-ai-starter.git
cd enterprise-ai-starter
cp .env.example .env
make setup
make up STACK=go
make verify
```

Use `STACK=typescript`, `STACK=python` or `STACK=rust` to select another implementation. Preserve the MongoDB volume when switching stacks. Run `make down` to stop services without deleting data.

Setup should guide you through account authentication, application and environment registration, role and resource publication, and secure agent connectivity. Open the Pirahna workspace, select the registered application and start an agent session.

## Try the business application

The reference application is a work-management service with projects, work items, departments and approvals. Seeded synthetic data lets you explore realistic workflows without using enterprise data.

Try asking the integrated agent:

- List the projects I can access.
- Create a work item in my project.
- Assign an existing work item to a team member.
- Submit a work item for approval.
- Approve a request using an identity without approval permissions.

The last request must be denied. Inspect the corresponding authorization decision and agent activity in Pirahna AI. Repeat using an appropriately authorized identity.

## Authorization by design

The business API is the policy enforcement point. Pirahna AI Access is the policy decision point. Validate JWT issuer, audience, signature and expiry; propagate the authenticated principal from MCP; check action, resource and environment against the actual resource context. Never trust roles or resource ownership supplied by the agent. Deny unauthorized requests and fail closed when no valid decision is available. Apply identical enforcement to direct REST and MCP traffic.

## Connect an existing application

1. Register your application and environments in AI MDM.
2. Map business operations and resources to custom application roles in AI Access.
3. Integrate the authorization middleware at the API boundary.
4. Expose selected business capabilities through MCP.
5. Connect the application to the integrated Pirahna agent runtime.
6. Enable scoped telemetry and validate allowed and denied operations.

You do not need to replace your application framework or database.

## Grow from one application to an enterprise platform

Start with a single developer and a local application. Invite teammates, register additional applications and environments, and reuse authorization and observability patterns across teams. Centralize portfolio visibility and governance while retaining application ownership within each business unit.

The reference code is intended to be open source. Pirahna AI and AI Access provide the SaaS management experience; account limits, model costs and enterprise commercial terms are separate.

## Documentation

- [Architecture](docs/architecture.md)
- [Quick start](docs/quickstart.md)
- [Existing application integration](docs/existing-applications.md)
- [Authorization](docs/authorization.md)
- [Agent runtime integration](docs/agent-runtime.md)
- [Observability and data boundaries](docs/observability.md)
- [Enterprise adoption](docs/enterprise-adoption.md)
- [Contributing](CONTRIBUTING.md)
- [Security](SECURITY.md)

## Project status

Reference implementation plan. Framework availability, onboarding time, security properties and deployment readiness must be validated before making production claims.

## License

Proposed: Apache-2.0 for original starter code, subject to owner approval and third-party license review. Pirahna SaaS is separately licensed.
