# Go + Gin implementation

Implements `contracts/openapi.yaml` with clean architecture (single-file Gin
app).

## Run

```bash
go run .                                    # with the Go toolchain
# or
docker build -t workflow-go .
docker run --rm -e AUTHZ_MODE=open -p 8081:8081 workflow-go
```

Authorization is fail-closed by default; set `AUTHZ_MODE=open` for local
development.
