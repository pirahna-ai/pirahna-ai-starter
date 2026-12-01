# Contracts / Schemas

This directory holds JSON schemas referenced by the OpenAPI contract and the
authorization contract. Keep them machine-readable and versioned together with
`contracts/openapi.yaml` and `contracts/authorization.schema.json`.

Included:

- `work-item.schema.json` — the canonical work-item document schema.
- `approval.schema.json` — the canonical approval document schema.

Each framework implementation must validate request/response bodies against the
same schemas so the contract suite (`tests/contract`) is cross-framework.
