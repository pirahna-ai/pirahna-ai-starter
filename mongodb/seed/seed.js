// Canonical synthetic seed for the reference application.
//
// Runs automatically by the MongoDB image on first initialization
// (docker-entrypoint-initdb.d), or by hand with:
//   mongosh "mongodb://localhost:27017/workflow" seed.js
//
// Applications do NOT seed themselves: this shared script is the single source
// of seed data. Every record is tagged with `source` so writes from different
// framework APIs are distinguishable (seed records use `source: "seed"`).

function readSeed() {
  const fs = require('fs');
  const candidates = ["seed.json", "/docker-entrypoint-initdb.d/seed.json"];
  for (const p of candidates) {
    try {
      const raw = fs.readFileSync(p, "utf8");
      if (raw && raw.trim()) return JSON.parse(raw);
    } catch (e) {
      // try the next candidate
    }
  }
  throw new Error("seed.json not found");
}

const DB_NAME = "workflow";
const target = db.getSiblingDB(DB_NAME);
const seed = readSeed();

for (const [collection, docs] of Object.entries(seed)) {
  const col = target.getCollection(collection);
  for (const doc of docs) {
    col.replaceOne({ _id: doc._id }, doc, { upsert: true });
  }
}

print(`seeded ${DB_NAME}: ` +
  ["departments", "projects", "work_items", "approvals"]
    .map((c) => `${c}=${target.getCollection(c).countDocuments()}`)
    .join(", "));
