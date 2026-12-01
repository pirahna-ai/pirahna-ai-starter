# Existing application integration (bring your own API)

Connect an existing business API without replacing its framework or database.
This mirrors `docs/existing-applications.md` step by step.

## Steps

1. **Register the application and environments** in AI MDM — publish metadata
   shaped like `pirahna/application.json` and `pirahna/environments.json`.
2. **Map operations to custom roles** in AI Access — publish `pirahna/roles.json`
   (tool names = your operations).
3. **Add the authorization middleware** at the API boundary. The middleware
   calls the decision point for every request and fails closed:

   ```text
   principal <- verified JWT (issuer, audience, signature, expiry)
   decision  <- POST /authorize { principal, action, resource, environment }
   if no valid decision: deny (403)
   ```

   The decision contract is `contracts/authorization.schema.json`. Never trust
   roles or resource ownership supplied by the client or an agent.
4. **Expose selected capabilities through MCP** — add your operations to a tool
   catalog shaped like `contracts/tools.json`; the shared `mcp-server/` proxies
   them to your API.
5. **Connect the agent runtime** — provide `agent-runtime/config/runtime.example.json`
   pointing at your API and MCP server.
6. **Enable scoped telemetry and validate** an allowed and a denied operation.

You keep your own framework and database; only the authorization middleware and
MCP exposure are added.
