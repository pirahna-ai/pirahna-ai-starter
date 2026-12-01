// Shared MCP server for the Enterprise AI Starter.
//
// It reads the canonical tool catalog (`contracts/tools.json`, mounted at
// TOOLS_PATH) and proxies each tool call to the selected framework API over
// REST — never direct database access. The API is the policy enforcement
// point; this server forwards the caller's identity and lets the API decide.
import express from "express";
import type { Request, Response } from "express";
import fs from "node:fs";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const PORT = Number(process.env.PORT || 8080);
const API_BASE_URL = (process.env.API_BASE_URL || "http://app:8081").replace(/\/+$/, "");
const TOOLS_PATH = process.env.TOOLS_PATH || "/app/tools.json";

interface Endpoint {
  name: string;
  method: string;
  path: string;
  category: string;
  auth: string;
  mutating: boolean;
  params?: string[];
  required?: string[];
  description?: string;
}

const catalog = JSON.parse(fs.readFileSync(TOOLS_PATH, "utf8")) as { endpoints?: Endpoint[] };
const endpoints: Endpoint[] = catalog.endpoints ?? [];

/** Extract `:tokens` from an express-style path, e.g. /projects/:id -> ["id"]. */
function pathParams(e: Endpoint): string[] {
  return (e.path.match(/:([A-Za-z0-9_-]+)/g) ?? []).map((t) => t.slice(1));
}

/** Non-path params: query string (GET/DELETE) or JSON body (POST/PATCH). */
function queryOrBodyParams(e: Endpoint): string[] {
  const pps = new Set(pathParams(e));
  return (e.params ?? []).filter((p) => !pps.has(p));
}

function buildDescription(e: Endpoint): string {
  const parts: string[] = [];
  if (e.description) parts.push(e.description);
  parts.push(`${e.method} ${e.path}`);
  parts.push(`Category: ${e.category}`);
  if (e.mutating) parts.push("Mutating: true");
  return parts.join("\n");
}

function buildInputSchema(e: Endpoint): Record<string, unknown> {
  const properties: Record<string, { type: string }> = {};
  const required: string[] = [];
  for (const p of pathParams(e)) {
    properties[p] = { type: "string" };
    required.push(p);
  }
  for (const p of queryOrBodyParams(e)) {
    properties[p] = { type: "string" };
  }
  for (const r of e.required ?? []) {
    if (!required.includes(r)) required.push(r);
  }
  const schema: Record<string, unknown> = { type: "object", properties };
  if (required.length) schema["required"] = required;
  return schema;
}

const byName = new Map(endpoints.map((e) => [e.name, e]));

async function callEndpoint(e: Endpoint, args: Record<string, unknown>, forward: Record<string, string>): Promise<{ content: unknown[]; isError: boolean }> {
  let urlPath = e.path;
  for (const p of pathParams(e)) {
    const v = args[p];
    if (v === undefined || v === null || v === "") {
      throw new Error(`Missing required path parameter '${p}' (tool: ${e.name})`);
    }
    urlPath = urlPath.replace(`:${p}`, encodeURIComponent(String(v)));
  }
  const method = e.method.toLowerCase();
  const provided: Record<string, string> = {};
  for (const p of queryOrBodyParams(e)) {
    const v = args[p];
    if (v !== undefined && v !== null && v !== "") provided[p] = String(v);
  }

  const url = new URL(`${API_BASE_URL}${urlPath}`);
  let body: string | undefined;
  if (["get", "delete", "head"].includes(method)) {
    for (const [k, v] of Object.entries(provided)) url.searchParams.set(k, v);
  } else {
    body = Object.keys(provided).length ? JSON.stringify(provided) : undefined;
  }

  const headers: Record<string, string> = { "content-type": "application/json", ...forward };
  const resp = await fetch(url.toString(), { method: method.toUpperCase(), headers, body });
  const text = await resp.text();
  let parsed: unknown = text;
  try {
    parsed = JSON.parse(text);
  } catch {
    // keep raw text
  }
  return {
    content: [{ type: "text" as const, text: typeof parsed === "string" ? parsed : JSON.stringify(parsed, null, 2) }],
    isError: !resp.ok,
  };
}

function createServer(): Server {
  const server = new Server({ name: "workflow-mcp", version: "0.1.0" }, { capabilities: { tools: {} } });

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: endpoints.map((e) => ({
      name: e.name,
      description: buildDescription(e),
      inputSchema: buildInputSchema(e),
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request, extra) => {
    const endpoint = byName.get(request.params.name);
    if (!endpoint) {
      return { content: [{ type: "text" as const, text: `Unknown tool: ${request.params.name}` }], isError: true };
    }
    const requestInfo = (extra as { requestInfo?: { headers?: Record<string, string | string[]> } })?.requestInfo;
    const headers = requestInfo?.headers ?? {};
    // Forward caller identity so the API can enforce authorization.
    const forward: Record<string, string> = {};
    const auth = headers["authorization"] ?? headers["Authorization"];
    if (auth) forward["authorization"] = Array.isArray(auth) ? auth[0] : auth;
    const principal = headers["x-principal"] ?? headers["X-Principal"];
    if (principal) forward["x-principal"] = Array.isArray(principal) ? principal[0] : principal;

    try {
      return await callEndpoint(endpoint, (request.params.arguments ?? {}) as Record<string, unknown>, forward);
    } catch (err) {
      return { content: [{ type: "text" as const, text: `Error: ${(err as Error).message}` }], isError: true };
    }
  });

  return server;
}

const app = express();
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "workflow-mcp", tools: endpoints.length, api: API_BASE_URL });
});

app.post("/mcp", async (req: Request, res: Response) => {
  const server = createServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on("close", () => {
    transport.close();
    server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

app.listen(PORT, () => {
  console.log(`workflow-mcp listening on :${PORT}/mcp (${endpoints.length} tools) -> ${API_BASE_URL}`);
});
