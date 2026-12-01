# Pirahna Portal (free tier)

The free, open tier of Pirahna: a portal where teams register their
**applications**, **agents**, and **environments** (the MDM registry). Data is
persisted to a single JSON file — no database required.

## What's included

- **Chat** — the portal assistant. In the free tier it returns a message
  directing users to an administrator for Enterprise Agent Runtime and
  Observability access.
- **MDM** — register and manage environments, agents, and apps.
- **Persistence** — a saved JSON file (`data.json`, or `PORTAL_DATA_FILE`).

## What's not included (Enterprise)

- **IDM** — roles, principals, and assignments (access control).
- **Agent Runtime** — running agents and sessions.
- **Observability** — monitoring agents in action.

## A starting point with two paths

This portal is intentionally a **starting point**, not a closed box:

- **Build it out yourself** — extend this free Chat + MDM baseline with your own
  services. It is Apache-2.0 and fully open.
- **Pivot to off-the-shelf components** — adopt the Enterprise Agent Runtime,
  IDM, and Observability as a managed SaaS (`https://app.pirahna.ai`) or a
  self-hosted enterprise deployment, standalone or as a bundle.

### Minimum viable use: MDM

A DevOps engineer managing the environments where agents and apps run needs MDM
from day one. The free portal covers this: register `dev`/`stg`/`prod`
environments, agents, and apps with JSON persistence and no identity setup. It
is the right fit when all team members need the same (open) access during
initial testing, before you introduce per-user IDM.

## Run locally

```bash
cd portal
npm install
npm start          # http://localhost:3100
```

Or via Docker Compose from the repo root:

```bash
docker compose up portal
```

## API

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/chat` | Returns the Enterprise Agent Runtime / Observability message |
| GET/POST | `/api/environments` | List / register environments |
| GET/PUT/DELETE | `/api/environments/:id` | Read / update / delete an environment |
| GET/POST | `/api/agents` | List / register agents |
| GET/PUT/DELETE | `/api/agents/:id` | Read / update / delete an agent |
| GET/POST | `/api/apps` | List / register apps |
| GET/PUT/DELETE | `/api/apps/:id` | Read / update / delete an app |

Data is written to `PORTAL_DATA_FILE` (default `./data.json`).
