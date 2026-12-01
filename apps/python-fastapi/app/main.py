"""Enterprise Work Management API — FastAPI implementation.

The business API is the policy enforcement point; Pirahna AI Access is the
policy decision point. Authorization here is fail-closed by default: requests
are denied unless AUTHZ_MODE=open is set for local development. Replace
`authorize` with a call to Pirahna AI Access for real enforcement.
"""

import os
import time
import uuid
from typing import Optional

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.exceptions import HTTPException as StarletteHTTPException

app = FastAPI(title="Enterprise Work Management API", version="0.1.0")


# ---- models (canonical contract) ----

class Department(BaseModel):
    id: str
    name: str


class Project(BaseModel):
    id: str
    name: str
    department_id: str
    created_at: str


class WorkItem(BaseModel):
    id: str
    project_id: str
    title: str
    description: Optional[str] = None
    assignee: Optional[str] = None
    status: str
    created_at: str


class Approval(BaseModel):
    id: str
    work_item_id: str
    requested_by: Optional[str] = None
    status: str
    decided_at: Optional[str] = None


class ProjectInput(BaseModel):
    name: str
    department_id: str


class WorkItemInput(BaseModel):
    project_id: str
    title: str
    description: Optional[str] = None


class AssignInput(BaseModel):
    assignee: str


class ApprovalInput(BaseModel):
    work_item_id: str


# ---- error envelope ----

def error(code: str, message: str, status: int) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": {"code": code, "message": message}})


ERROR_CODES = {403: "forbidden", 404: "not_found"}


@app.exception_handler(StarletteHTTPException)
async def handle_http_error(_: Request, exc: StarletteHTTPException) -> JSONResponse:
    return error(ERROR_CODES.get(exc.status_code, "error"), str(exc.detail), exc.status_code)


@app.exception_handler(RequestValidationError)
async def handle_validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    return error("validation_error", "invalid or missing request fields", 400)


# ---- seed data (canonical; mirrors mongodb/seed/seed.json) ----

SEED = {
    "departments": [
        {"_id": "dep-eng", "name": "Engineering"},
        {"_id": "dep-ops", "name": "Operations"},
    ],
    "projects": [
        {"_id": "proj-1", "name": "Security Review", "department_id": "dep-eng", "created_at": "2026-01-05T09:00:00Z"},
        {"_id": "proj-2", "name": "Data Platform", "department_id": "dep-eng", "created_at": "2026-01-12T09:00:00Z"},
    ],
    "work_items": [
        {"_id": "wi-1", "project_id": "proj-1", "title": "Review access controls", "status": "open", "created_at": "2026-01-06T09:00:00Z"},
        {"_id": "wi-2", "project_id": "proj-1", "title": "Add MCP endpoint", "assignee": "ana", "status": "in-progress", "created_at": "2026-01-06T10:00:00Z"},
        {"_id": "wi-3", "project_id": "proj-2", "title": "Backfill snapshots", "status": "open", "created_at": "2026-01-13T09:00:00Z"},
    ],
    "approvals": [
        {"_id": "ap-1", "work_item_id": "wi-2", "requested_by": "ana", "status": "pending"},
    ],
}


def now() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


# ---- in-memory store ----

class MemoryStore:
    def __init__(self) -> None:
        self._seq = 1000
        self.departments: dict[str, Department] = {
            d["_id"]: Department(id=d["_id"], name=d["name"]) for d in SEED["departments"]
        }
        self.projects: dict[str, Project] = {
            p["_id"]: Project(id=p["_id"], name=p["name"], department_id=p["department_id"], created_at=p["created_at"])
            for p in SEED["projects"]
        }
        self.work_items: dict[str, WorkItem] = {
            w["_id"]: WorkItem(
                id=w["_id"], project_id=w["project_id"], title=w["title"],
                description=w.get("description"), assignee=w.get("assignee"),
                status=w["status"], created_at=w["created_at"],
            )
            for w in SEED["work_items"]
        }
        self.approvals: dict[str, Approval] = {
            a["_id"]: Approval(
                id=a["_id"], work_item_id=a["work_item_id"], requested_by=a.get("requested_by"),
                status=a["status"], decided_at=a.get("decided_at"),
            )
            for a in SEED["approvals"]
        }

    def next_id(self, prefix: str) -> str:
        self._seq += 1
        return f"{prefix}-{self._seq}"

    def list_departments(self) -> list[Department]:
        return list(self.departments.values())

    def get_department(self, id: str) -> Optional[Department]:
        return self.departments.get(id)

    def list_projects(self) -> list[Project]:
        return list(self.projects.values())

    def get_project(self, id: str) -> Optional[Project]:
        return self.projects.get(id)

    def create_project(self, name: str, department_id: str) -> Project:
        p = Project(id=self.next_id("proj"), name=name, department_id=department_id, created_at=now())
        self.projects[p.id] = p
        return p

    def list_work_items(self, project_id: Optional[str] = None) -> list[WorkItem]:
        items = list(self.work_items.values())
        if project_id:
            items = [w for w in items if w.project_id == project_id]
        return items

    def get_work_item(self, id: str) -> Optional[WorkItem]:
        return self.work_items.get(id)

    def create_work_item(self, project_id: str, title: str, description: Optional[str]) -> WorkItem:
        w = WorkItem(id=self.next_id("wi"), project_id=project_id, title=title, description=description, status="open", created_at=now())
        self.work_items[w.id] = w
        return w

    def assign_work_item(self, id: str, assignee: str) -> Optional[WorkItem]:
        w = self.work_items.get(id)
        if w is None:
            return None
        w.assignee = assignee
        return w

    def list_approvals(self) -> list[Approval]:
        return list(self.approvals.values())

    def create_approval(self, work_item_id: str, requested_by: str) -> Approval:
        a = Approval(id=self.next_id("ap"), work_item_id=work_item_id, requested_by=requested_by, status="pending")
        self.approvals[a.id] = a
        return a

    def decide_approval(self, id: str, status: str) -> Optional[Approval]:
        a = self.approvals.get(id)
        if a is None:
            return None
        a.status = status
        a.decided_at = now()
        return a


# ---- MongoDB store ----

# Tags records written by this API implementation.
SOURCE = "python-fastapi"


class MongoStore:
    def __init__(self, uri: str, db_name: str = "workflow") -> None:
        from pymongo import MongoClient

        self.client = MongoClient(uri, serverSelectionTimeoutMS=5000)
        self.db = self.client[db_name]

    def _dep(self, doc: dict) -> Department:
        return Department(id=doc["_id"], name=doc["name"])

    def _proj(self, doc: dict) -> Project:
        return Project(id=doc["_id"], name=doc["name"], department_id=doc["department_id"], created_at=doc["created_at"])

    def _wi(self, doc: dict) -> WorkItem:
        return WorkItem(
            id=doc["_id"], project_id=doc["project_id"], title=doc["title"],
            description=doc.get("description"), assignee=doc.get("assignee"),
            status=doc["status"], created_at=doc["created_at"],
        )

    def _ap(self, doc: dict) -> Approval:
        return Approval(
            id=doc["_id"], work_item_id=doc["work_item_id"], requested_by=doc.get("requested_by"),
            status=doc["status"], decided_at=doc.get("decided_at"),
        )

    def list_departments(self) -> list[Department]:
        return [self._dep(d) for d in self.db.departments.find().sort("_id", 1)]

    def get_department(self, id: str) -> Optional[Department]:
        d = self.db.departments.find_one({"_id": id})
        return self._dep(d) if d else None

    def list_projects(self) -> list[Project]:
        return [self._proj(d) for d in self.db.projects.find().sort("_id", 1)]

    def get_project(self, id: str) -> Optional[Project]:
        p = self.db.projects.find_one({"_id": id})
        return self._proj(p) if p else None

    def create_project(self, name: str, department_id: str) -> Project:
        doc = {"_id": f"proj-{uuid.uuid4().hex[:8]}", "name": name, "department_id": department_id, "created_at": now(), "source": SOURCE}
        self.db.projects.insert_one(doc)
        return self._proj(doc)

    def list_work_items(self, project_id: Optional[str] = None) -> list[WorkItem]:
        q = {"project_id": project_id} if project_id else {}
        return [self._wi(d) for d in self.db.work_items.find(q).sort("_id", 1)]

    def get_work_item(self, id: str) -> Optional[WorkItem]:
        w = self.db.work_items.find_one({"_id": id})
        return self._wi(w) if w else None

    def create_work_item(self, project_id: str, title: str, description: Optional[str]) -> WorkItem:
        doc = {"_id": f"wi-{uuid.uuid4().hex[:8]}", "project_id": project_id, "title": title, "status": "open", "created_at": now(), "source": SOURCE}
        if description:
            doc["description"] = description
        self.db.work_items.insert_one(doc)
        return self._wi(doc)

    def assign_work_item(self, id: str, assignee: str) -> Optional[WorkItem]:
        res = self.db.work_items.update_one({"_id": id}, {"$set": {"assignee": assignee}})
        if res.matched_count == 0:
            return None
        return self.get_work_item(id)

    def list_approvals(self) -> list[Approval]:
        return [self._ap(d) for d in self.db.approvals.find().sort("_id", 1)]

    def create_approval(self, work_item_id: str, requested_by: str) -> Approval:
        doc = {"_id": f"ap-{uuid.uuid4().hex[:8]}", "work_item_id": work_item_id, "requested_by": requested_by, "status": "pending", "source": SOURCE}
        self.db.approvals.insert_one(doc)
        return self._ap(doc)

    def decide_approval(self, id: str, status: str) -> Optional[Approval]:
        res = self.db.approvals.update_one({"_id": id}, {"$set": {"status": status, "decided_at": now()}})
        if res.matched_count == 0:
            return None
        a = self.db.approvals.find_one({"_id": id})
        return self._ap(a) if a else None


# ---- store selection ----

if os.getenv("MONGO_URI"):
    store = MongoStore(os.environ["MONGO_URI"], os.getenv("MONGO_DB", "workflow"))
else:
    store = MemoryStore()


# ---- authorization (fail-closed) ----

def tool_for_request(method: str, path: str) -> str:
    """Map an HTTP request to the canonical MCP tool name (contracts/tools.json)."""
    segs = [s for s in path.strip("/").split("/") if s]
    n = len(segs)
    m = method.upper()
    if m == "GET":
        if n == 1:
            return {
                "departments": "list_departments",
                "projects": "list_projects",
                "work-items": "list_work_items",
                "approvals": "list_approvals",
            }.get(segs[0], "")
        if n == 2:
            return {
                "departments": "get_department",
                "projects": "get_project",
                "work-items": "get_work_item",
            }.get(segs[0], "")
    if m == "POST":
        if n == 1:
            return {
                "projects": "create_project",
                "work-items": "create_work_item",
                "approvals": "submit_for_approval",
            }.get(segs[0], "")
        if n == 3 and segs[0] == "approvals":
            return {"approve": "approve_request", "reject": "reject_request"}.get(segs[2], "")
    if m == "PATCH":
        if n == 3 and segs[0] == "work-items" and segs[2] == "assignee":
            return "assign_work_item"
    return ""


async def authorize(request: Request, x_principal: Optional[str] = Header(default=None)) -> str:
    if os.getenv("AUTHZ_MODE") == "open":
        return x_principal or ""
    if os.getenv("AUTHZ_MODE") == "enforce":
        base = os.getenv("AUTHZ_URL", "").rstrip("/")
        if not base:
            raise HTTPException(status_code=403, detail="authorization service not configured")
        tool = tool_for_request(request.method, request.url.path)
        if not tool:
            raise HTTPException(status_code=403, detail="no authorization mapping for this request")
        headers = {"Content-Type": "application/json"}
        auth = request.headers.get("authorization")
        if auth:
            headers["Authorization"] = auth
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.post(
                    f"{base}/authorize",
                    json={"tool": tool, "principalId": x_principal or ""},
                    headers=headers,
                )
        except httpx.HTTPError:
            raise HTTPException(status_code=403, detail="authorization service unavailable (fail-closed)")
        if resp.status_code != 200:
            raise HTTPException(status_code=403, detail="authorization service error (fail-closed)")
        try:
            decision = resp.json()
        except ValueError:
            raise HTTPException(status_code=403, detail="invalid authorization response (fail-closed)")
        if not decision.get("allow"):
            raise HTTPException(status_code=403, detail=decision.get("reason") or "denied by policy")
        return x_principal or ""
    raise HTTPException(status_code=403, detail="authorization not configured (fail-closed)")


# ---- routes ----

@app.get("/departments", response_model=list[Department])
async def list_departments(_: str = Depends(authorize)):
    return store.list_departments()


@app.get("/departments/{id}", response_model=Department)
async def get_department(id: str, _: str = Depends(authorize)):
    d = store.get_department(id)
    if d is None:
        raise HTTPException(status_code=404, detail="department not found")
    return d


@app.get("/projects", response_model=list[Project])
async def list_projects(_: str = Depends(authorize)):
    return store.list_projects()


@app.get("/projects/{id}", response_model=Project)
async def get_project(id: str, _: str = Depends(authorize)):
    p = store.get_project(id)
    if p is None:
        raise HTTPException(status_code=404, detail="project not found")
    return p


@app.post("/projects", response_model=Project, status_code=201)
async def create_project(body: ProjectInput, _: str = Depends(authorize)):
    return store.create_project(body.name, body.department_id)


@app.get("/work-items", response_model=list[WorkItem])
async def list_work_items(project_id: Optional[str] = None, _: str = Depends(authorize)):
    return store.list_work_items(project_id)


@app.get("/work-items/{id}", response_model=WorkItem)
async def get_work_item(id: str, _: str = Depends(authorize)):
    w = store.get_work_item(id)
    if w is None:
        raise HTTPException(status_code=404, detail="work item not found")
    return w


@app.post("/work-items", response_model=WorkItem, status_code=201)
async def create_work_item(body: WorkItemInput, _: str = Depends(authorize)):
    return store.create_work_item(body.project_id, body.title, body.description)


@app.patch("/work-items/{id}/assignee", response_model=WorkItem)
async def assign_work_item(id: str, body: AssignInput, _: str = Depends(authorize)):
    w = store.assign_work_item(id, body.assignee)
    if w is None:
        raise HTTPException(status_code=404, detail="work item not found")
    return w


@app.get("/approvals", response_model=list[Approval])
async def list_approvals(_: str = Depends(authorize)):
    return store.list_approvals()


@app.post("/approvals", response_model=Approval, status_code=201)
async def create_approval(body: ApprovalInput, principal: str = Depends(authorize)):
    return store.create_approval(body.work_item_id, principal)


@app.post("/approvals/{id}/approve", response_model=Approval)
async def approve_request(id: str, _: str = Depends(authorize)):
    a = store.decide_approval(id, "approved")
    if a is None:
        raise HTTPException(status_code=404, detail="approval not found")
    return a


@app.post("/approvals/{id}/reject", response_model=Approval)
async def reject_request(id: str, _: str = Depends(authorize)):
    a = store.decide_approval(id, "rejected")
    if a is None:
        raise HTTPException(status_code=404, detail="approval not found")
    return a
