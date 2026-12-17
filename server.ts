import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";

const ROOT = import.meta.dir;
const PUBLIC_DIR = path.resolve(ROOT, "public");
const INDEX_FILE = path.join(PUBLIC_DIR, "index.html");
const DB_PATH = process.env.RHCSA_DB_PATH || path.join(ROOT, "data", "rhcsa-studio.sqlite");
const PORT = Number(process.env.PORT || 3000);
const HOST = "127.0.0.1";

mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH, { create: true });
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 4000;
  CREATE TABLE IF NOT EXISTS packs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    tasks TEXT NOT NULL DEFAULT '[]',
    scripts TEXT NOT NULL DEFAULT '{}',
    day_tags TEXT NOT NULL DEFAULT '[]',
    chapter_tags TEXT NOT NULL DEFAULT '[]',
    task_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS custom_tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    instructions TEXT NOT NULL,
    setup_commands TEXT NOT NULL DEFAULT '',
    check_command TEXT NOT NULL DEFAULT '',
    chapter INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

type PackRow = {
  id: string;
  name: string;
  description: string;
  tasks: string;
  scripts: string;
  day_tags: string;
  chapter_tags: string;
  task_count: number;
  created_at: string;
  updated_at: string;
};

type CustomRow = {
  id: string;
  title: string;
  instructions: string;
  setup_commands: string;
  check_command: string;
  chapter: number | null;
  created_at: string;
  updated_at: string;
};

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function safeJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function packFromRow(row: PackRow) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    tasks: safeJson<unknown[]>(row.tasks, []),
    scripts: safeJson<Record<string, string>>(row.scripts, {}),
    dayTags: safeJson<number[]>(row.day_tags, []),
    chapterTags: safeJson<number[]>(row.chapter_tags, []),
    taskCount: row.task_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function customFromRow(row: CustomRow) {
  return {
    id: row.id,
    title: row.title,
    instructions: row.instructions,
    setupCommands: row.setup_commands,
    checkCommand: row.check_command,
    chapter: row.chapter,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function readJsonBody(req: Request): Promise<Record<string, unknown>> {
  const raw = await req.text();
  if (raw.length > 2_000_000) throw new HttpError(413, "Request body is too large.");
  let body: unknown;
  try {
    body = JSON.parse(raw || "{}");
  } catch {
    throw new HttpError(400, "Request body must be valid JSON.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "Request body must be a JSON object.");
  }
  return body as Record<string, unknown>;
}

function requiredText(value: unknown, field: string, max: number): string {
  if (typeof value !== "string" || !value.trim()) throw new HttpError(400, `${field} is required.`);
  const text = value.trim();
  if (text.length > max) throw new HttpError(400, `${field} must be ${max} characters or fewer.`);
  return text;
}

function optionalText(value: unknown, field: string, max: number, fallback = ""): string {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== "string") throw new HttpError(400, `${field} must be a string.`);
  const text = value.trim();
  if (text.length > max) throw new HttpError(400, `${field} must be ${max} characters or fewer.`);
  return text;
}

function normalizeScripts(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "scripts must be an object with student, setup, and verify strings.");
  }
  const source = value as Record<string, unknown>;
  const scripts: Record<string, string> = {};
  for (const key of ["student", "setup", "verify"]) {
    const text = source[key];
    if (typeof text !== "string") throw new HttpError(400, `scripts.${key} must be a string.`);
    if (text.length > 900_000) throw new HttpError(413, `scripts.${key} is too large.`);
    scripts[key] = text;
  }
  return scripts;
}

function normalizePack(body: Record<string, unknown>, existing?: ReturnType<typeof packFromRow>) {
  const name = requiredText(body.name ?? existing?.name, "Pack name", 120);
  const description = optionalText(body.description ?? existing?.description, "Description", 600, "");
  const rawTasks = body.tasks ?? existing?.tasks;
  if (!Array.isArray(rawTasks)) throw new HttpError(400, "tasks must be an array.");
  if (rawTasks.length > 200) throw new HttpError(400, "A pack can contain at most 200 tasks.");
  const tasks = rawTasks.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new HttpError(400, `tasks[${index}] must be an object.`);
    }
    const task = item as Record<string, unknown>;
    if (typeof task.taskId !== "string" || typeof task.uid !== "string") {
      throw new HttpError(400, `tasks[${index}] needs a taskId and uid.`);
    }
    return task;
  });
  if (JSON.stringify(tasks).length > 600_000) throw new HttpError(413, "Task data is too large.");
  const scripts = normalizeScripts(body.scripts ?? existing?.scripts);
  const numberArray = (value: unknown, field: string): number[] => {
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value) || value.some((n) => !Number.isFinite(Number(n)))) {
      throw new HttpError(400, `${field} must be an array of numbers.`);
    }
    return [...new Set(value.map(Number).filter((n) => n > 0 && n < 1000))].sort((a, b) => a - b);
  };
  const dayTags = numberArray(body.dayTags ?? existing?.dayTags, "dayTags");
  const chapterTags = numberArray(body.chapterTags ?? existing?.chapterTags, "chapterTags");
  return { name, description, tasks, scripts, dayTags, chapterTags, taskCount: tasks.length };
}

function normalizeCustom(body: Record<string, unknown>, existing?: ReturnType<typeof customFromRow>) {
  const title = requiredText(body.title ?? existing?.title, "Title", 120);
  const instructions = requiredText(body.instructions ?? existing?.instructions, "Instructions", 6000);
  const setupCommands = optionalText(body.setupCommands ?? existing?.setupCommands, "Setup commands", 20000, "");
  const checkCommand = optionalText(body.checkCommand ?? existing?.checkCommand, "Check command", 20000, "");
  let chapter: number | null = existing?.chapter ?? null;
  if (body.chapter !== undefined) {
    if (body.chapter === null || body.chapter === "" || body.chapter === "none") {
      chapter = null;
    } else {
      const n = Number(body.chapter);
      if (!Number.isInteger(n) || n < 1 || n > 23) throw new HttpError(400, "Chapter must be between 1 and 23.");
      chapter = n;
    }
  }
  return { title, instructions, setupCommands, checkCommand, chapter };
}

function getPack(id: string) {
  const row = db.query<PackRow, [string]>("SELECT * FROM packs WHERE id = ?").get(id);
  if (!row) throw new HttpError(404, "Lab pack not found.");
  return packFromRow(row);
}

function getCustom(id: string) {
  const row = db.query<CustomRow, [string]>("SELECT * FROM custom_tasks WHERE id = ?").get(id);
  if (!row) throw new HttpError(404, "Custom task not found.");
  return customFromRow(row);
}

async function handleApi(req: Request, url: URL): Promise<Response> {
  const method = req.method.toUpperCase();
  const pathname = url.pathname;

  if (pathname === "/api/health" && method === "GET") {
    return json({ ok: true, service: "rhcsa-cloud-lab-studio", version: "1.0.0", time: new Date().toISOString() });
  }

  // ---- Saved lab packs -------------------------------------------------
  if (pathname === "/api/packs") {
    if (method === "GET") {
      const rows = db.query<PackRow, []>("SELECT * FROM packs ORDER BY updated_at DESC").all();
      return json({ packs: rows.map(packFromRow) });
    }
    if (method === "POST") {
      const body = await readJsonBody(req);
      const data = normalizePack(body);
      const now = new Date().toISOString();
      const id = `pack_${crypto.randomUUID()}`;
      db.query(
        `INSERT INTO packs (id, name, description, tasks, scripts, day_tags, chapter_tags, task_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        data.name,
        data.description,
        JSON.stringify(data.tasks),
        JSON.stringify(data.scripts),
        JSON.stringify(data.dayTags),
        JSON.stringify(data.chapterTags),
        data.taskCount,
        now,
        now
      );
      return json({ pack: getPack(id) }, 201);
    }
    throw new HttpError(405, "Method not allowed.");
  }

  const packMatch = pathname.match(/^\/api\/packs\/([A-Za-z0-9_-]+)$/);
  if (packMatch) {
    const id = packMatch[1];
    if (method === "GET") return json({ pack: getPack(id) });
    if (method === "PUT" || method === "PATCH") {
      const existing = getPack(id);
      const body = await readJsonBody(req);
      const data = normalizePack(body, existing);
      const now = new Date().toISOString();
      db.query(
        `UPDATE packs SET name = ?, description = ?, tasks = ?, scripts = ?, day_tags = ?, chapter_tags = ?, task_count = ?, updated_at = ? WHERE id = ?`
      ).run(
        data.name,
        data.description,
        JSON.stringify(data.tasks),
        JSON.stringify(data.scripts),
        JSON.stringify(data.dayTags),
        JSON.stringify(data.chapterTags),
        data.taskCount,
        now,
        id
      );
      return json({ pack: getPack(id) });
    }
    if (method === "DELETE") {
      getPack(id);
      db.query("DELETE FROM packs WHERE id = ?").run(id);
      return json({ ok: true, id });
    }
    throw new HttpError(405, "Method not allowed.");
  }

  // ---- Custom task library ---------------------------------------------
  if (pathname === "/api/custom-tasks") {
    if (method === "GET") {
      const rows = db.query<CustomRow, []>("SELECT * FROM custom_tasks ORDER BY updated_at DESC").all();
      return json({ customTasks: rows.map(customFromRow) });
    }
    if (method === "POST") {
      const body = await readJsonBody(req);
      const data = normalizeCustom(body);
      const now = new Date().toISOString();
      const id = `ct_${crypto.randomUUID()}`;
      db.query(
        `INSERT INTO custom_tasks (id, title, instructions, setup_commands, check_command, chapter, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(id, data.title, data.instructions, data.setupCommands, data.checkCommand, data.chapter, now, now);
      return json({ customTask: getCustom(id) }, 201);
    }
    throw new HttpError(405, "Method not allowed.");
  }

  const customMatch = pathname.match(/^\/api\/custom-tasks\/([A-Za-z0-9_-]+)$/);
  if (customMatch) {
    const id = customMatch[1];
    if (method === "GET") return json({ customTask: getCustom(id) });
    if (method === "PUT" || method === "PATCH") {
      const existing = getCustom(id);
      const body = await readJsonBody(req);
      const data = normalizeCustom(body, existing);
      const now = new Date().toISOString();
      db.query(
        `UPDATE custom_tasks SET title = ?, instructions = ?, setup_commands = ?, check_command = ?, chapter = ?, updated_at = ? WHERE id = ?`
      ).run(data.title, data.instructions, data.setupCommands, data.checkCommand, data.chapter, now, id);
      return json({ customTask: getCustom(id) });
    }
    if (method === "DELETE") {
      getCustom(id);
      db.query("DELETE FROM custom_tasks WHERE id = ?").run(id);
      return json({ ok: true, id });
    }
    throw new HttpError(405, "Method not allowed.");
  }

  throw new HttpError(404, "API route not found.");
}

function staticHeaders(pathname: string): Headers {
  const headers = new Headers({
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "SAMEORIGIN",
    "Cache-Control": "no-cache",
  });
  if (pathname.endsWith(".html") || pathname === "/") {
    headers.set(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'"
    );
  }
  return headers;
}

async function serveStatic(req: Request, url: URL): Promise<Response> {
  const method = req.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }

  let rel: string;
  try {
    rel = decodeURIComponent(url.pathname);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  if (rel.includes("\0")) return new Response("Bad request", { status: 400 });
  rel = rel.replace(/^\/+/, "");
  if (!rel) rel = "index.html";

  const target = path.resolve(PUBLIC_DIR, rel);
  if (target !== PUBLIC_DIR && !target.startsWith(PUBLIC_DIR + path.sep)) {
    return new Response("Forbidden", { status: 403 });
  }

  const file = Bun.file(target);
  if (await file.exists()) {
    return new Response(method === "HEAD" ? null : file, { headers: staticHeaders(target) });
  }

  // Missing files with an extension are real 404s; other routes fall back to the SPA shell.
  if (path.extname(rel)) return new Response("Not found", { status: 404 });
  return new Response(method === "HEAD" ? null : Bun.file(INDEX_FILE), {
    headers: staticHeaders("index.html"),
  });
}

async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url);
  try {
    if (url.pathname.startsWith("/api/")) return await handleApi(req, url);
    return await serveStatic(req, url);
  } catch (error) {
    if (error instanceof HttpError) {
      return json({ error: error.message }, error.status);
    }
    console.error("[server] Unhandled error:", error);
    return json({ error: "Unexpected server error." }, 500);
  }
}

const server = Bun.serve({ port: PORT, hostname: HOST, fetch: handle });
console.log(`RHCSA Cloud Lab & Bootcamp Studio`);
console.log(`  URL:      http://${HOST}:${server.port}`);
console.log(`  Database: ${DB_PATH}`);
