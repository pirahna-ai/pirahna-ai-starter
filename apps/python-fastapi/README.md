# Python + FastAPI implementation

Implements `contracts/openapi.yaml` with service and repository layers.

## Run

```bash
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8081
# or
docker build -t workflow-fastapi .
docker run --rm -e AUTHZ_MODE=open -p 8081:8081 workflow-fastapi
```

Authorization is fail-closed by default; set `AUTHZ_MODE=open` for local
development.
