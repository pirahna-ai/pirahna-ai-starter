// 001_init — create the base collections and their lookup indexes.
// Idempotent: safe to re-run.

const db = db.getSiblingDB("workflow");

for (const name of ["departments", "projects", "work_items", "approvals"]) {
  db.createCollection(name);
}

db.projects.createIndex({ department_id: 1 });
db.work_items.createIndex({ project_id: 1 });
db.work_items.createIndex({ assignee: 1 });
db.approvals.createIndex({ work_item_id: 1 });
