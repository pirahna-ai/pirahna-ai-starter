# Scripts

- `setup` — first-time setup: prerequisites, `.env`, stack start, and
  registration guidance.
- `verify` — reset demo data, bring up a stack, and run the contract +
  authorization + MCP + e2e suites. Usage: `./scripts/verify go`.
- `reset-demo` — destructive reset (removes the MongoDB volume; the next
  `make up` re-seeds from `mongodb/seed`).

Registration still requires the real Pirahna AI registration APIs — the
payloads under `pirahna/registration/` are templates.
