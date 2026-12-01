# MongoDB

Shared MongoDB for the reference application. The same schemas and seed data
apply to all four framework implementations.

- `migrations/` — ordered schema migrations applied by `make setup`.
- `indexes/` — index definitions applied on startup.
- `seed/` — synthetic seed data (projects, work items, departments, approvals).

Seed data must be synthetic — never real enterprise data.
