# Multi-application example

A two-application demo showing separate roles and audit records within one
organization.

- `crm-application.json` — a second application (`crm-api`) in the same org,
  with its own environment and role set.
- `crm-roles.json` — `crm-reader` and `crm-operator`, scoped to CRM operations.

The reference app (`workflow-api`, in `pirahna/`) and the CRM app are registered
in the same organization but keep independent role definitions and audit
records. Grant an identity `crm-reader` and confirm it cannot invoke
`list_projects`, then grant `api-reader` and confirm it cannot invoke
`list_contacts` — cross-application denial in both directions.
