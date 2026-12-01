# Authorization

- The business API is the **policy enforcement point**; Pirahna AI Access is the
  **policy decision point**.
- Validate JWT issuer, audience, signature, and expiry; propagate the
  authenticated principal from MCP.
- Check action, resource, and environment against the actual resource context.
- Never trust roles or resource ownership supplied by the agent.
- Deny by default; fail closed when no valid decision is available.
- Apply identical enforcement to direct REST and MCP traffic.

The authorization model (roles, assignments, scopes, decisions) is defined in
`contracts/authorization.schema.json`. The full requirements specification is
available to maintainers; the public contract above is authoritative for the
starter.

## Enforcement modes

Every business API ships the same fail-closed middleware, controlled by two
environment variables:

| `AUTHZ_MODE` | Behavior |
|---|---|
| `open` | Bypass authorization (local development only). |
| `enforce` | Ask Pirahna AI Access (`AUTHZ_URL` + `POST /authorize`) for a real allow/deny decision. |
| *(unset)* | Deny every request (fail closed). |

With `AUTHZ_MODE=enforce`, the middleware:

1. Maps the HTTP request to the canonical MCP tool name from
   `contracts/tools.json` — for example `GET /projects` → `list_projects`,
   `POST /approvals/:id/approve` → `approve_request`.
2. Extracts the principal from the `X-Principal` header and forwards any
   `Authorization` bearer token.
3. Calls `POST {AUTHZ_URL}/authorize` with `{ tool, principalId }` and enforces
   the returned `allow` decision. A denial, an unreachable service, or an
   unparseable decision fails closed with `403`.

The access service verifies the caller's bearer JWT against the shared
`JWT_SECRET` and evaluates the principal's role assignments.
