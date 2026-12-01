//! Enterprise Work Management API — Axum implementation.
//!
//! The business API is the policy enforcement point; Pirahna AI Access is the
//! policy decision point. Authorization is fail-closed by default: requests are
//! denied unless AUTHZ_MODE=open is set for local development. Replace `authz`
//! with a call to Pirahna AI Access for real enforcement.
//!
//! Persistence: MongoDB when MONGO_URI is set (seeded on first start),
//! otherwise an in-memory store.

use std::collections::HashMap;
use std::sync::Arc;

use axum::{
    extract::{Path, Query, Request, State},
    http::StatusCode,
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get, patch, post},
    Json, Router,
};
use futures_util::TryStreamExt;
use mongodb::bson::{doc, Document};
use mongodb::{Client, Collection, Database};
use serde::{Deserialize, Serialize};
use serde_json::json;
use tokio::sync::Mutex as TokioMutex;

// ---- models (canonical contract) ----

#[derive(Clone, Serialize)]
struct Department {
    id: String,
    name: String,
}

#[derive(Clone, Serialize)]
struct Project {
    id: String,
    name: String,
    department_id: String,
    created_at: String,
}

#[derive(Clone, Serialize)]
struct WorkItem {
    id: String,
    project_id: String,
    title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    description: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    assignee: Option<String>,
    status: String,
    created_at: String,
}

#[derive(Clone, Serialize)]
struct Approval {
    id: String,
    work_item_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    requested_by: Option<String>,
    status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    decided_at: Option<String>,
}

// Required fields default to "" when missing, so the handlers' empty checks
// return the canonical 400 envelope instead of Axum's 422.
#[derive(Deserialize)]
struct ProjectInput {
    #[serde(default)]
    name: String,
    #[serde(default)]
    department_id: String,
}

#[derive(Deserialize)]
struct WorkItemInput {
    #[serde(default)]
    project_id: String,
    #[serde(default)]
    title: String,
    description: Option<String>,
}

#[derive(Deserialize)]
struct AssignInput {
    #[serde(default)]
    assignee: String,
}

#[derive(Deserialize)]
struct ApprovalInput {
    #[serde(default)]
    work_item_id: String,
}

#[derive(Deserialize)]
struct WorkItemsQuery {
    project_id: Option<String>,
}

// ---- errors ----

#[derive(Debug)]
enum StoreError {
    NotFound,
    Other(String),
}
fn new_id(prefix: &str) -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    let nanos = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
    format!("{prefix}-{nanos}")
}

fn now() -> String {
    chrono::Utc::now().to_rfc3339()
}

// ---- in-memory store ----

struct MemoryStore {
    seq: u32,
    departments: HashMap<String, Department>,
    projects: HashMap<String, Project>,
    work_items: HashMap<String, WorkItem>,
    approvals: HashMap<String, Approval>,
}

impl MemoryStore {
    fn new() -> Self {
        MemoryStore {
            seq: 1000,
            departments: HashMap::from([
                ("dep-eng".into(), Department { id: "dep-eng".into(), name: "Engineering".into() }),
                ("dep-ops".into(), Department { id: "dep-ops".into(), name: "Operations".into() }),
            ]),
            projects: HashMap::from([
                ("proj-1".into(), Project { id: "proj-1".into(), name: "Security Review".into(), department_id: "dep-eng".into(), created_at: "2026-01-05T09:00:00Z".into() }),
                ("proj-2".into(), Project { id: "proj-2".into(), name: "Data Platform".into(), department_id: "dep-eng".into(), created_at: "2026-01-12T09:00:00Z".into() }),
            ]),
            work_items: HashMap::from([
                ("wi-1".into(), WorkItem { id: "wi-1".into(), project_id: "proj-1".into(), title: "Review access controls".into(), description: None, assignee: None, status: "open".into(), created_at: "2026-01-06T09:00:00Z".into() }),
                ("wi-2".into(), WorkItem { id: "wi-2".into(), project_id: "proj-1".into(), title: "Add MCP endpoint".into(), description: None, assignee: Some("ana".into()), status: "in-progress".into(), created_at: "2026-01-06T10:00:00Z".into() }),
                ("wi-3".into(), WorkItem { id: "wi-3".into(), project_id: "proj-2".into(), title: "Backfill snapshots".into(), description: None, assignee: None, status: "open".into(), created_at: "2026-01-13T09:00:00Z".into() }),
            ]),
            approvals: HashMap::from([
                ("ap-1".into(), Approval { id: "ap-1".into(), work_item_id: "wi-2".into(), requested_by: Some("ana".into()), status: "pending".into(), decided_at: None }),
            ]),
        }
    }

    fn next_id(&mut self, prefix: &str) -> String {
        self.seq += 1;
        format!("{prefix}-{}", self.seq)
    }

    fn list_departments(&self) -> Result<Vec<Department>, StoreError> {
        let mut v: Vec<_> = self.departments.values().cloned().collect();
        v.sort_by(|a, b| a.id.cmp(&b.id));
        Ok(v)
    }
    fn get_department(&self, id: &str) -> Result<Department, StoreError> {
        self.departments.get(id).cloned().ok_or(StoreError::NotFound)
    }
    fn list_projects(&self) -> Result<Vec<Project>, StoreError> {
        let mut v: Vec<_> = self.projects.values().cloned().collect();
        v.sort_by(|a, b| a.id.cmp(&b.id));
        Ok(v)
    }
    fn get_project(&self, id: &str) -> Result<Project, StoreError> {
        self.projects.get(id).cloned().ok_or(StoreError::NotFound)
    }
    fn create_project(&mut self, name: String, department_id: String) -> Result<Project, StoreError> {
        let p = Project { id: self.next_id("proj"), name, department_id, created_at: now() };
        self.projects.insert(p.id.clone(), p.clone());
        Ok(p)
    }
    fn list_work_items(&self, project_id: Option<&str>) -> Result<Vec<WorkItem>, StoreError> {
        let mut v: Vec<_> = self
            .work_items
            .values()
            .filter(|w| project_id.map_or(true, |pid| w.project_id == pid))
            .cloned()
            .collect();
        v.sort_by(|a, b| a.id.cmp(&b.id));
        Ok(v)
    }
    fn get_work_item(&self, id: &str) -> Result<WorkItem, StoreError> {
        self.work_items.get(id).cloned().ok_or(StoreError::NotFound)
    }
    fn create_work_item(&mut self, project_id: String, title: String, description: Option<String>) -> Result<WorkItem, StoreError> {
        let w = WorkItem { id: self.next_id("wi"), project_id, title, description, assignee: None, status: "open".into(), created_at: now() };
        self.work_items.insert(w.id.clone(), w.clone());
        Ok(w)
    }
    fn assign_work_item(&mut self, id: &str, assignee: String) -> Result<WorkItem, StoreError> {
        let w = self.work_items.get_mut(id).ok_or(StoreError::NotFound)?;
        w.assignee = Some(assignee);
        Ok(w.clone())
    }
    fn list_approvals(&self) -> Result<Vec<Approval>, StoreError> {
        let mut v: Vec<_> = self.approvals.values().cloned().collect();
        v.sort_by(|a, b| a.id.cmp(&b.id));
        Ok(v)
    }
    fn create_approval(&mut self, work_item_id: String, requested_by: Option<String>) -> Result<Approval, StoreError> {
        let a = Approval { id: self.next_id("ap"), work_item_id, requested_by, status: "pending".into(), decided_at: None };
        self.approvals.insert(a.id.clone(), a.clone());
        Ok(a)
    }
    fn decide_approval(&mut self, id: &str, status: &str) -> Result<Approval, StoreError> {
        let a = self.approvals.get_mut(id).ok_or(StoreError::NotFound)?;
        a.status = status.into();
        a.decided_at = Some(now());
        Ok(a.clone())
    }
}

// ---- MongoDB store ----

/// Tags records written by this API implementation.
const SOURCE: &str = "rust-axum";

#[derive(Clone)]
struct MongoStore {
    db: Database,
}

impl MongoStore {
    async fn connect(uri: &str, db_name: &str) -> Result<Self, StoreError> {
        let client = Client::with_uri_str(uri).await.map_err(|e| StoreError::Other(e.to_string()))?;
        Ok(MongoStore { db: client.database(db_name) })
    }

    fn coll(&self, name: &str) -> Collection<Document> {
        self.db.collection(name)
    }

    fn s(d: &Document, key: &str) -> String {
        d.get_str(key).unwrap_or_default().to_string()
    }
    fn os(d: &Document, key: &str) -> Option<String> {
        d.get_str(key).ok().map(|s| s.to_string())
    }

    async fn list_departments(&self) -> Result<Vec<Department>, StoreError> {
        let mut cursor = self.coll("departments").find(doc! {}, None).await.map_err(|e| StoreError::Other(e.to_string()))?;
        let mut v = Vec::new();
        while let Some(d) = cursor.try_next().await.map_err(|e| StoreError::Other(e.to_string()))? {
            v.push(Department { id: Self::s(&d, "_id"), name: Self::s(&d, "name") });
        }
        v.sort_by(|a, b| a.id.cmp(&b.id));
        Ok(v)
    }
    async fn get_department(&self, id: &str) -> Result<Department, StoreError> {
        let d = self.coll("departments").find_one(doc! { "_id": id }, None).await.map_err(|e| StoreError::Other(e.to_string()))?;
        d.map(|x| Department { id: Self::s(&x, "_id"), name: Self::s(&x, "name") }).ok_or(StoreError::NotFound)
    }
    async fn list_projects(&self) -> Result<Vec<Project>, StoreError> {
        let mut cursor = self.coll("projects").find(doc! {}, None).await.map_err(|e| StoreError::Other(e.to_string()))?;
        let mut v = Vec::new();
        while let Some(d) = cursor.try_next().await.map_err(|e| StoreError::Other(e.to_string()))? {
            v.push(Project { id: Self::s(&d, "_id"), name: Self::s(&d, "name"), department_id: Self::s(&d, "department_id"), created_at: Self::s(&d, "created_at") });
        }
        v.sort_by(|a, b| a.id.cmp(&b.id));
        Ok(v)
    }
    async fn get_project(&self, id: &str) -> Result<Project, StoreError> {
        let d = self.coll("projects").find_one(doc! { "_id": id }, None).await.map_err(|e| StoreError::Other(e.to_string()))?;
        d.map(|x| Project { id: Self::s(&x, "_id"), name: Self::s(&x, "name"), department_id: Self::s(&x, "department_id"), created_at: Self::s(&x, "created_at") }).ok_or(StoreError::NotFound)
    }
    async fn create_project(&self, name: String, department_id: String) -> Result<Project, StoreError> {
        let p = Project { id: new_id("proj"), name, department_id, created_at: now() };
        self.coll("projects").insert_one(doc! { "_id": &p.id, "name": &p.name, "department_id": &p.department_id, "created_at": &p.created_at, "source": SOURCE }, None).await.map_err(|e| StoreError::Other(e.to_string()))?;
        Ok(p)
    }
    async fn list_work_items(&self, project_id: Option<&str>) -> Result<Vec<WorkItem>, StoreError> {
        let filter = match project_id {
            Some(pid) => doc! { "project_id": pid },
            None => doc! {},
        };
        let mut cursor = self.coll("work_items").find(filter, None).await.map_err(|e| StoreError::Other(e.to_string()))?;
        let mut v = Vec::new();
        while let Some(d) = cursor.try_next().await.map_err(|e| StoreError::Other(e.to_string()))? {
            v.push(WorkItem { id: Self::s(&d, "_id"), project_id: Self::s(&d, "project_id"), title: Self::s(&d, "title"), description: Self::os(&d, "description"), assignee: Self::os(&d, "assignee"), status: Self::s(&d, "status"), created_at: Self::s(&d, "created_at") });
        }
        v.sort_by(|a, b| a.id.cmp(&b.id));
        Ok(v)
    }
    async fn get_work_item(&self, id: &str) -> Result<WorkItem, StoreError> {
        let d = self.coll("work_items").find_one(doc! { "_id": id }, None).await.map_err(|e| StoreError::Other(e.to_string()))?;
        d.map(|x| WorkItem { id: Self::s(&x, "_id"), project_id: Self::s(&x, "project_id"), title: Self::s(&x, "title"), description: Self::os(&x, "description"), assignee: Self::os(&x, "assignee"), status: Self::s(&x, "status"), created_at: Self::s(&x, "created_at") }).ok_or(StoreError::NotFound)
    }
    async fn create_work_item(&self, project_id: String, title: String, description: Option<String>) -> Result<WorkItem, StoreError> {
        let w = WorkItem { id: new_id("wi"), project_id, title, description, assignee: None, status: "open".into(), created_at: now() };
        let mut d = doc! { "_id": &w.id, "project_id": &w.project_id, "title": &w.title, "status": &w.status, "created_at": &w.created_at, "source": SOURCE };
        if let Some(desc) = &w.description { d.insert("description", desc); }
        self.coll("work_items").insert_one(d, None).await.map_err(|e| StoreError::Other(e.to_string()))?;
        Ok(w)
    }
    async fn assign_work_item(&self, id: &str, assignee: String) -> Result<WorkItem, StoreError> {
        let res = self.coll("work_items").update_one(doc! { "_id": id }, doc! { "$set": { "assignee": &assignee } }, None).await.map_err(|e| StoreError::Other(e.to_string()))?;
        if res.matched_count == 0 {
            return Err(StoreError::NotFound);
        }
        self.get_work_item(id).await
    }
    async fn list_approvals(&self) -> Result<Vec<Approval>, StoreError> {
        let mut cursor = self.coll("approvals").find(doc! {}, None).await.map_err(|e| StoreError::Other(e.to_string()))?;
        let mut v = Vec::new();
        while let Some(d) = cursor.try_next().await.map_err(|e| StoreError::Other(e.to_string()))? {
            v.push(Approval { id: Self::s(&d, "_id"), work_item_id: Self::s(&d, "work_item_id"), requested_by: Self::os(&d, "requested_by"), status: Self::s(&d, "status"), decided_at: Self::os(&d, "decided_at") });
        }
        v.sort_by(|a, b| a.id.cmp(&b.id));
        Ok(v)
    }
    async fn create_approval(&self, work_item_id: String, requested_by: Option<String>) -> Result<Approval, StoreError> {
        let a = Approval { id: new_id("ap"), work_item_id, requested_by, status: "pending".into(), decided_at: None };
        let mut d = doc! { "_id": &a.id, "work_item_id": &a.work_item_id, "status": &a.status, "source": SOURCE };
        if let Some(rb) = &a.requested_by { d.insert("requested_by", rb); }
        self.coll("approvals").insert_one(d, None).await.map_err(|e| StoreError::Other(e.to_string()))?;
        Ok(a)
    }
    async fn decide_approval(&self, id: &str, status: &str) -> Result<Approval, StoreError> {
        let res = self.coll("approvals").update_one(doc! { "_id": id }, doc! { "$set": { "status": status, "decided_at": now() } }, None).await.map_err(|e| StoreError::Other(e.to_string()))?;
        if res.matched_count == 0 {
            return Err(StoreError::NotFound);
        }
        let d = self.coll("approvals").find_one(doc! { "_id": id }, None).await.map_err(|e| StoreError::Other(e.to_string()))?;
        d.map(|x| Approval { id: Self::s(&x, "_id"), work_item_id: Self::s(&x, "work_item_id"), requested_by: Self::os(&x, "requested_by"), status: Self::s(&x, "status"), decided_at: Self::os(&x, "decided_at") }).ok_or(StoreError::NotFound)
    }
}

// ---- store dispatch ----

#[derive(Clone)]
enum Store {
    Memory(Arc<TokioMutex<MemoryStore>>),
    Mongo(MongoStore),
}

impl Store {
    async fn list_departments(&self) -> Result<Vec<Department>, StoreError> {
        match self { Store::Memory(m) => m.lock().await.list_departments(), Store::Mongo(m) => m.list_departments().await }
    }
    async fn get_department(&self, id: &str) -> Result<Department, StoreError> {
        match self { Store::Memory(m) => m.lock().await.get_department(id), Store::Mongo(m) => m.get_department(id).await }
    }
    async fn list_projects(&self) -> Result<Vec<Project>, StoreError> {
        match self { Store::Memory(m) => m.lock().await.list_projects(), Store::Mongo(m) => m.list_projects().await }
    }
    async fn get_project(&self, id: &str) -> Result<Project, StoreError> {
        match self { Store::Memory(m) => m.lock().await.get_project(id), Store::Mongo(m) => m.get_project(id).await }
    }
    async fn create_project(&self, name: String, department_id: String) -> Result<Project, StoreError> {
        match self { Store::Memory(m) => m.lock().await.create_project(name, department_id), Store::Mongo(m) => m.create_project(name, department_id).await }
    }
    async fn list_work_items(&self, project_id: Option<String>) -> Result<Vec<WorkItem>, StoreError> {
        match self { Store::Memory(m) => m.lock().await.list_work_items(project_id.as_deref()), Store::Mongo(m) => m.list_work_items(project_id.as_deref()).await }
    }
    async fn get_work_item(&self, id: &str) -> Result<WorkItem, StoreError> {
        match self { Store::Memory(m) => m.lock().await.get_work_item(id), Store::Mongo(m) => m.get_work_item(id).await }
    }
    async fn create_work_item(&self, project_id: String, title: String, description: Option<String>) -> Result<WorkItem, StoreError> {
        match self { Store::Memory(m) => m.lock().await.create_work_item(project_id, title, description), Store::Mongo(m) => m.create_work_item(project_id, title, description).await }
    }
    async fn assign_work_item(&self, id: &str, assignee: String) -> Result<WorkItem, StoreError> {
        match self { Store::Memory(m) => m.lock().await.assign_work_item(id, assignee), Store::Mongo(m) => m.assign_work_item(id, assignee).await }
    }
    async fn list_approvals(&self) -> Result<Vec<Approval>, StoreError> {
        match self { Store::Memory(m) => m.lock().await.list_approvals(), Store::Mongo(m) => m.list_approvals().await }
    }
    async fn create_approval(&self, work_item_id: String, requested_by: Option<String>) -> Result<Approval, StoreError> {
        match self { Store::Memory(m) => m.lock().await.create_approval(work_item_id, requested_by), Store::Mongo(m) => m.create_approval(work_item_id, requested_by).await }
    }
    async fn decide_approval(&self, id: &str, status: &str) -> Result<Approval, StoreError> {
        match self { Store::Memory(m) => m.lock().await.decide_approval(id, status), Store::Mongo(m) => m.decide_approval(id, status).await }
    }
}

#[derive(Clone)]
struct AppState {
    store: Store,
}

// ---- error envelope ----

fn error(status: StatusCode, code: &str, message: &str) -> Response {
    (status, Json(json!({ "error": { "code": code, "message": message } }))).into_response()
}

fn map_list<T: Serialize>(r: Result<Vec<T>, StoreError>) -> Response {
    match r {
        Ok(v) => Json(v).into_response(),
        Err(StoreError::NotFound) => error(StatusCode::NOT_FOUND, "not_found", "not found"),
        Err(StoreError::Other(e)) => error(StatusCode::INTERNAL_SERVER_ERROR, "internal_error", &e),
    }
}

fn map_one<T: Serialize>(r: Result<T, StoreError>, not_found: &str) -> Response {
    match r {
        Ok(v) => Json(v).into_response(),
        Err(StoreError::NotFound) => error(StatusCode::NOT_FOUND, "not_found", not_found),
        Err(StoreError::Other(e)) => error(StatusCode::INTERNAL_SERVER_ERROR, "internal_error", &e),
    }
}

/// Like `map_one`, but a successful create returns 201.
fn map_created<T: Serialize>(r: Result<T, StoreError>, not_found: &str) -> Response {
    let created = r.is_ok();
    let mut response = map_one(r, not_found);
    if created {
        *response.status_mut() = StatusCode::CREATED;
    }
    response
}

// ---- authorization middleware (fail-closed) ----

/// Map an HTTP request to the canonical MCP tool name (contracts/tools.json).
fn tool_for_request(method: &str, path: &str) -> String {
    let segs: Vec<&str> = path.trim_matches('/').split('/').filter(|s| !s.is_empty()).collect();
    let n = segs.len();
    let one = n == 1;
    let two = n == 2;
    let three = n == 3;
    match method {
        "GET" => {
            if one {
                match segs[0] {
                    "departments" => return "list_departments".to_string(),
                    "projects" => return "list_projects".to_string(),
                    "work-items" => return "list_work_items".to_string(),
                    "approvals" => return "list_approvals".to_string(),
                    _ => {}
                }
            }
            if two {
                match segs[0] {
                    "departments" => return "get_department".to_string(),
                    "projects" => return "get_project".to_string(),
                    "work-items" => return "get_work_item".to_string(),
                    _ => {}
                }
            }
        }
        "POST" => {
            if one {
                match segs[0] {
                    "projects" => return "create_project".to_string(),
                    "work-items" => return "create_work_item".to_string(),
                    "approvals" => return "submit_for_approval".to_string(),
                    _ => {}
                }
            }
            if three && segs[0] == "approvals" {
                match segs[2] {
                    "approve" => return "approve_request".to_string(),
                    "reject" => return "reject_request".to_string(),
                    _ => {}
                }
            }
        }
        "PATCH" => {
            if three && segs[0] == "work-items" && segs[2] == "assignee" {
                return "assign_work_item".to_string();
            }
        }
        _ => {}
    }
    String::new()
}

/// Ask Pirahna AI Access (POST /authorize) for a decision. Errors deny (fail-closed).
async fn enforce(method: &str, path: &str, principal: &str, auth_header: Option<&str>) -> Result<(), String> {
    let base = std::env::var("AUTHZ_URL")
        .map(|v| v.trim_end_matches('/').to_string())
        .unwrap_or_default();
    if base.is_empty() {
        return Err("authorization service not configured".to_string());
    }
    let tool = tool_for_request(method, path);
    if tool.is_empty() {
        return Err("no authorization mapping for this request".to_string());
    }
    let payload = serde_json::json!({ "tool": tool, "principalId": principal }).to_string();
    let mut builder = reqwest::Client::new()
        .post(format!("{base}/authorize"))
        .header("content-type", "application/json")
        .body(payload);
    if let Some(auth) = auth_header {
        builder = builder.header("authorization", auth.to_string());
    }
    let resp = builder
        .send()
        .await
        .map_err(|_| "authorization service unavailable (fail-closed)".to_string())?;
    if !resp.status().is_success() {
        return Err("authorization service error (fail-closed)".to_string());
    }
    let text = resp
        .text()
        .await
        .map_err(|_| "invalid authorization response (fail-closed)".to_string())?;
    let decision: serde_json::Value =
        serde_json::from_str(&text).map_err(|_| "invalid authorization response (fail-closed)".to_string())?;
    let allow = decision.get("allow").and_then(|v| v.as_bool()).unwrap_or(false);
    if !allow {
        let reason = decision
            .get("reason")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .unwrap_or("denied by policy");
        return Err(reason.to_string());
    }
    Ok(())
}

async fn authz(req: Request, next: Next) -> Response {
    if std::env::var("AUTHZ_MODE").unwrap_or_default() == "open" {
        return next.run(req).await;
    }
    if std::env::var("AUTHZ_MODE").unwrap_or_default() == "enforce" {
        let method = req.method().to_string();
        let path = req.uri().path().to_string();
        let principal = req
            .headers()
            .get("x-principal")
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
            .to_string();
        let auth = req
            .headers()
            .get("authorization")
            .and_then(|v| v.to_str().ok())
            .map(|s| s.to_string());
        match enforce(&method, &path, &principal, auth.as_deref()).await {
            Ok(()) => return next.run(req).await,
            Err(reason) => return error(StatusCode::FORBIDDEN, "forbidden", &reason),
        }
    }
    error(StatusCode::FORBIDDEN, "forbidden", "authorization not configured (fail-closed)")
}

// ---- handlers ----

async fn list_departments(State(state): State<AppState>) -> Response {
    map_list(state.store.list_departments().await)
}
async fn get_department(State(state): State<AppState>, Path(id): Path<String>) -> Response {
    map_one(state.store.get_department(&id).await, "department not found")
}
async fn list_projects(State(state): State<AppState>) -> Response {
    map_list(state.store.list_projects().await)
}
async fn get_project(State(state): State<AppState>, Path(id): Path<String>) -> Response {
    map_one(state.store.get_project(&id).await, "project not found")
}
async fn create_project(State(state): State<AppState>, Json(body): Json<ProjectInput>) -> Response {
    if body.name.is_empty() || body.department_id.is_empty() {
        return error(StatusCode::BAD_REQUEST, "validation_error", "name and department_id are required");
    }
    map_created(state.store.create_project(body.name, body.department_id).await, "project not found")
}
async fn list_work_items(State(state): State<AppState>, Query(q): Query<WorkItemsQuery>) -> Response {
    map_list(state.store.list_work_items(q.project_id).await)
}
async fn get_work_item(State(state): State<AppState>, Path(id): Path<String>) -> Response {
    map_one(state.store.get_work_item(&id).await, "work item not found")
}
async fn create_work_item(State(state): State<AppState>, Json(body): Json<WorkItemInput>) -> Response {
    if body.project_id.is_empty() || body.title.is_empty() {
        return error(StatusCode::BAD_REQUEST, "validation_error", "project_id and title are required");
    }
    map_created(state.store.create_work_item(body.project_id, body.title, body.description).await, "work item not found")
}
async fn assign_work_item(State(state): State<AppState>, Path(id): Path<String>, Json(body): Json<AssignInput>) -> Response {
    if body.assignee.is_empty() {
        return error(StatusCode::BAD_REQUEST, "validation_error", "assignee is required");
    }
    map_one(state.store.assign_work_item(&id, body.assignee).await, "work item not found")
}
async fn list_approvals(State(state): State<AppState>) -> Response {
    map_list(state.store.list_approvals().await)
}
async fn create_approval(State(state): State<AppState>, Json(body): Json<ApprovalInput>) -> Response {
    if body.work_item_id.is_empty() {
        return error(StatusCode::BAD_REQUEST, "validation_error", "work_item_id is required");
    }
    map_created(state.store.create_approval(body.work_item_id, None).await, "approval not found")
}
async fn approve(State(state): State<AppState>, Path(id): Path<String>) -> Response {
    map_one(state.store.decide_approval(&id, "approved").await, "approval not found")
}
async fn reject(State(state): State<AppState>, Path(id): Path<String>) -> Response {
    map_one(state.store.decide_approval(&id, "rejected").await, "approval not found")
}

#[tokio::main]
async fn main() {
    let store = match std::env::var("MONGO_URI") {
        Ok(uri) => {
            let db = std::env::var("MONGO_DB").unwrap_or_else(|_| "workflow".into());
            match MongoStore::connect(&uri, &db).await {
                Ok(m) => {
                    println!("using MongoDB (db={db})");
                    Store::Mongo(m)
                }
                Err(e) => {
                    eprintln!("mongodb connect failed: {:?}", e);
                    std::process::exit(1);
                }
            }
        }
        Err(_) => {
            println!("using in-memory store (set MONGO_URI for MongoDB)");
            Store::Memory(Arc::new(TokioMutex::new(MemoryStore::new())))
        }
    };

    let state = AppState { store };
    let app = Router::new()
        .route("/departments", get(list_departments))
        .route("/departments/:id", get(get_department))
        .route("/projects", get(list_projects).post(create_project))
        .route("/projects/:id", get(get_project))
        .route("/work-items", get(list_work_items).post(create_work_item))
        .route("/work-items/:id", get(get_work_item))
        .route("/work-items/:id/assignee", patch(assign_work_item))
        .route("/approvals", get(list_approvals).post(create_approval))
        .route("/approvals/:id/approve", post(approve))
        .route("/approvals/:id/reject", post(reject))
        .layer(middleware::from_fn(authz))
        .with_state(state);

    let port = std::env::var("PORT").unwrap_or_else(|_| "8081".into());
    let listener = tokio::net::TcpListener::bind(format!("0.0.0.0:{port}")).await.unwrap();
    println!("work-management (rust-axum) listening on :{port}");
    axum::serve(listener, app).await.unwrap();
}
