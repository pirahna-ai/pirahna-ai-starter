# Registration

Idempotent, tenant-scoped registration payloads published to Pirahna AI during
`make setup`. Each payload references the canonical metadata in `pirahna/` and
is safe to re-run.

Templates:

- `application-registration.json` — registers `pirahna/application.json` and
  `pirahna/environments.json`.
- `environment-registration.json` — registers `pirahna/environments.json`.
- `role-registration.json` — publishes `pirahna/roles.json` as custom roles.

These are templates only: substitute the real Pirahna AI registration endpoints
and the account token from `.env`. Do not invent endpoints. Keep secrets out of
source control.
