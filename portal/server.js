// Pirahna free-tier portal — single Node app serving the portal UI and the
// MDM registry (environments / agents / apps) with JSON-file persistence.
//
// The free tier is intentionally open: anyone can register applications,
// agents, and environments. IDM (access control), the Agent Runtime, and
// Observability are Enterprise features and are not included here.

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

const PORT = Number(process.env.PORT || 3100);
const DATA_FILE = process.env.PORTAL_DATA_FILE || path.join(__dirname, 'data.json');

const SEED = {
  environments: [
    {
      id: 'local',
      name: 'Local',
      kind: 'Local',
      network: 'Localhost',
      note: 'Your local machine.',
      targets: 'dev',
      registered: new Date().toISOString()
    }
  ],
  agents: [],
  apps: []
};

function ensureDir() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
}

function load() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    ensureDir();
    const seed = JSON.parse(JSON.stringify(SEED));
    fs.writeFileSync(DATA_FILE, JSON.stringify(seed, null, 2));
    return seed;
  }
}

let db = load();

function save() {
  ensureDir();
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
}

const ENTERPRISE_MESSAGE =
  'This workspace runs the free Pirahna tier, where you can register your ' +
  'applications, agents, and environments. To activate the Enterprise Agent ' +
  'Runtime and Observability — and to monitor your agents in action — please ' +
  'speak to an administrator about upgrading your workspace.';

function normalizeId(kind, body) {
  if (body.id) return body.id;
  if (kind === 'agents') {
    return String(body.handle || body.name || kind).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  }
  return String(body.name || kind).toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

const KINDS = ['environments', 'agents', 'apps'];

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'pirahna-portal' }));

// Chat: the free tier does not run agents — it points users at the Enterprise
// Agent Runtime + Observability.
app.post('/api/chat', (_req, res) => {
  res.json({ reply: ENTERPRISE_MESSAGE });
});

for (const kind of KINDS) {
  app.get(`/api/${kind}`, (_req, res) => res.json(db[kind] || []));

  app.get(`/api/${kind}/:id`, (req, res) => {
    const entry = (db[kind] || []).find((e) => e.id === req.params.id);
    if (!entry) return res.status(404).json({ error: `${kind} entry not found.` });
    res.json(entry);
  });

  app.post(`/api/${kind}`, (req, res) => {
    const body = req.body || {};
    if (!body.name) {
      return res.status(400).json({ error: 'name is required.' });
    }
    body.id = normalizeId(kind, body);
    db[kind] = db[kind] || [];
    db[kind].unshift(body);
    save();
    res.status(201).json(body);
  });

  app.put(`/api/${kind}/:id`, (req, res) => {
    const list = db[kind] || [];
    const idx = list.findIndex((e) => e.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: `${kind} entry not found.` });
    const updated = { ...list[idx], ...(req.body || {}), id: req.params.id };
    list[idx] = updated;
    save();
    res.json(updated);
  });

  app.delete(`/api/${kind}/:id`, (req, res) => {
    const list = db[kind] || [];
    const idx = list.findIndex((e) => e.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: `${kind} entry not found.` });
    const [removed] = list.splice(idx, 1);
    save();
    res.json(removed);
  });
}

// Static frontend.
app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
  console.log(`pirahna-portal listening on http://localhost:${PORT} (data: ${DATA_FILE})`);
});
