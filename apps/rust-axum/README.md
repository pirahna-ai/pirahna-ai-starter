# Rust + Axum implementation

Implements `contracts/openapi.yaml` with modular asynchronous services.

## Run

```bash
cargo run                                  # port 8081
# or
docker build -t workflow-axum .
docker run --rm -e AUTHZ_MODE=open -p 8081:8081 workflow-axum
```

Authorization is fail-closed by default; set `AUTHZ_MODE=open` for local
development.
