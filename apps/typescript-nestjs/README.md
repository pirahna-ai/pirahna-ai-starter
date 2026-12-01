# TypeScript + NestJS implementation

Implements `contracts/openapi.yaml` with modules and dependency injection.

## Run

```bash
npm install
npm run build && npm start                  # port 8081
# or
docker build -t workflow-nest .
docker run --rm -e AUTHZ_MODE=open -p 8081:8081 workflow-nest
```

Authorization is fail-closed by default; set `AUTHZ_MODE=open` for local
development.
