# Framework implementations

Each subdirectory implements the **same** business API from
`contracts/openapi.yaml` using a different framework. All four expose identical
operations, validation, pagination, status codes, and error envelopes, and all
are exercised by the same contract + authorization test suites.

| Directory | Framework | Pattern |
|---|---|---|
| `go-gin/` | Go + Gin | Clean architecture |
| `typescript-nestjs/` | TypeScript + NestJS | Modules + dependency injection |
| `python-fastapi/` | Python + FastAPI | Service/repository layers |
| `rust-axum/` | Rust + Axum | Modular async services |

Status: implemented. All four apps expose the same endpoints, error envelope,
and fail-closed authorization middleware (`AUTHZ_MODE=open` for local dev).
Persistence is the shared MongoDB when `MONGO_URI` is set (seeded once by
`mongodb/seed/`), with an in-memory fallback otherwise; every record carries a
`source` tag so writes from different framework APIs are distinguishable. Each
directory has its own Dockerfile.
