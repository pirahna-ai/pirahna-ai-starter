# Contributing

The starter is a reference implementation that is intentionally small and
opinionated. Before contributing, check `docs/README.md` for the product plan
and `docs/REPOSITORY-LAYOUT.md` for the implementation blueprint and release
gates.

## Ground rules

- One canonical API contract. All four framework implementations (`apps/`)
  must implement the same operations, validation, pagination, status codes, and
  error envelope in `contracts/openapi.yaml`.
- One MCP server. The shared MCP server consumes the canonical contract, never
  direct database access.
- No secrets. Real credentials never enter the repository; use `.env.example`
  and documented environment variables only.
- No proprietary data. Seed data under `mongodb/seed/` must be synthetic.
- Keep the agent-runtime engine out of this repository; only configuration and
  integration interfaces belong under `agent-runtime/`.

## Development flow

1. Create an issue describing the change against a release gate or a doc.
2. Implement in the framework(s) affected and update the contract/tests in the
   same change.
3. Run `make verify` with at least one `STACK=` before opening a PR.

See `.github/ISSUE_TEMPLATE/` for templates.
