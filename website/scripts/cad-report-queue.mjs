#!/usr/bin/env node
import { execFile } from "node:child_process";
import { mkdtemp, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs, promisify } from "node:util";

// 100 reports including up to 2000 characters each in expected, actual and triage_note.
const MAX_BYTES = 5 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 20_000;
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
const REPO = fileURLToPath(new URL("../..", import.meta.url));
const run = promisify(execFile);

function dateValid(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

function timestampValid(value) {
  return typeof value === "string" && TIMESTAMP.test(value) && Number.isFinite(Date.parse(value));
}

function uuidValid(value) {
  return typeof value === "string" && UUID.test(value);
}

/** Oldest open reports first. A date is optional so yesterday's unresolved reports remain visible. */
export function queueQuery({ day, status = "new", limit = "20", afterCreatedAt, afterId } = {}) {
  const count = Number(limit);
  if (!/^\d+$/.test(limit) || !Number.isInteger(count) || count < 1 || count > 100) throw new Error("Počet hlášení musí být 1 až 100.");
  if (day !== undefined && !dateValid(day)) throw new Error("Datum musí být platný den ve tvaru YYYY-MM-DD.");
  if (status !== "new" && status !== "triaged") throw new Error("Filtr stavu musí být new nebo triaged.");
  if ((afterCreatedAt !== undefined || afterId !== undefined) && (!timestampValid(afterCreatedAt) || !uuidValid(afterId))) {
    throw new Error("Kurzor musí obsahovat platný čas vytvoření i ID hlášení.");
  }
  return { p_day: day ?? null, p_status: status, p_limit: count, p_after_created_at: afterCreatedAt ?? null, p_after_id: afterId ?? null };
}

/** Service credentials only travel to the explicitly configured Supabase project, with no redirects. */
export async function fetchQueue(projectRef, key, query, fetcher = fetch) {
  if (!/^[a-z0-9]{20}$/.test(projectRef)) throw new Error("Zadejte referenci projektu Supabase v CAD_FEEDBACK_PROJECT_REF.");
  if (!key) throw new Error("Pro RPC chybí soukromý klíč CAD_FEEDBACK_SUPABASE_KEY.");
  const headers = { apikey: key, "content-type": "application/json", accept: "application/json" };
  if (key.split(".").length === 3) headers.authorization = `Bearer ${key}`;
  let response;
  try {
    response = await fetcher(`https://${projectRef}.supabase.co/rest/v1/rpc/cad_agent_report_queue`, {
      method: "POST",
      headers,
      body: JSON.stringify(query),
      redirect: "error",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new Error("Frontu Supabase se nepodařilo načíst.");
  }
  if (!response.ok) throw new Error(`Čtení fronty Supabase selhalo (HTTP ${response.status}).`);
  if (Number(response.headers.get("content-length")) > MAX_BYTES) throw new Error("Odpověď fronty je příliš velká.");
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body ?? []) {
    length += chunk.byteLength;
    if (length > MAX_BYTES) throw new Error("Odpověď fronty je příliš velká.");
    chunks.push(chunk);
  }
  return parseQueue(Buffer.concat(chunks).toString("utf8"));
}

async function postgresQueue(service, query) {
  // All parameters are validated by queueQuery. The text passed to psql never contains a report or a credential.
  const literal = (value, type) => value === null ? `null::${type}` : `'${value}'::${type}`;
  const args = [literal(query.p_day, "date"), literal(query.p_status, "text"), query.p_limit, literal(query.p_after_created_at, "timestamptz"), literal(query.p_after_id, "uuid")];
  const sql = `select coalesce(json_agg(q order by q.created_at, q.id), '[]'::json) from public.cad_agent_report_queue(${args.join(", ")}) as q`;
  let stdout;
  try {
    ({ stdout } = await run("psql", ["-XAt", "-w", "-v", "ON_ERROR_STOP=1", "-c", sql], {
      env: { ...process.env, PGSERVICE: service, PGCLIENTENCODING: "UTF8" },
      timeout: REQUEST_TIMEOUT_MS,
      maxBuffer: MAX_BYTES,
    }));
  } catch {
    throw new Error("Čtení fronty přes psql selhalo. Zkontrolujte připojení služby a oprávnění čtecí role.");
  }
  return parseQueue(stdout);
}

function parseQueue(text) {
  if (Buffer.byteLength(text) > MAX_BYTES) throw new Error("Odpověď fronty je příliš velká.");
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Odpověď fronty nemá platný formát JSON.");
  }
}

function boundedText(value, max) {
  return typeof value === "string" && value.trim().length > 0 && [...value].length <= max;
}

/** Preserve only documented report fields. Text remains data for a maintainer to read. */
export function createInbox(rows, query) {
  if (!Array.isArray(rows) || rows.length > query.p_limit) throw new Error("Odpověď fronty má neplatnou strukturu.");
  const reports = [];
  const skippedIds = [];
  let skippedCount = 0;
  for (const row of rows) {
    const report = row?.report;
    if (!uuidValid(row?.id) || !timestampValid(row.created_at) || row.status !== query.p_status ||
        !["bug", "blocker", "friction"].includes(report?.kind) || !["cli", "browser", "http"].includes(report.source) ||
        !boundedText(report.version, 120) || !boundedText(report.operation, 400) || !boundedText(report.expected, 2000) || !boundedText(report.actual, 2000)) {
      skippedCount++;
      if (uuidValid(row?.id)) skippedIds.push(row.id);
      continue;
    }
    const { kind, source, version, operation, expected, actual, code, step, duration_ms } = report;
    reports.push({
      id: row.id,
      created_at: row.created_at,
      report: {
        kind, source, version, operation, expected, actual,
        ...(boundedText(code, 120) ? { code } : {}),
        ...(Number.isInteger(step) && step >= 1 && step <= 1_000_000 ? { step } : {}),
        ...(Number.isInteger(duration_ms) && duration_ms >= 0 && duration_ms <= 86_400_000 ? { duration_ms } : {}),
      },
    });
  }
  const last = rows.findLast((row) => uuidValid(row?.id) && timestampValid(row.created_at));
  return {
    schema: 1,
    day: query.p_day,
    status: query.p_status,
    reports,
    skippedCount,
    skippedIds,
    nextCursor: last && rows.length === query.p_limit ? { createdAt: last.created_at, id: last.id } : null,
  };
}

async function privateDirectory(dir) {
  if (!dir || !path.isAbsolute(dir)) throw new Error("Zadejte absolutní cestu CAD_FEEDBACK_DIR k soukromé složce mimo repozitář.");
  const canonical = await realpath(dir).catch(() => null);
  if (!canonical) throw new Error("Nejdřív založte soukromou složku pro frontu.");
  const repo = await realpath(REPO);
  const relative = path.relative(repo, canonical);
  if (relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative))) {
    throw new Error("Fronta musí zůstat mimo pracovní kopii repozitáře.");
  }
  const inside = await run("git", ["-C", canonical, "rev-parse", "--is-inside-work-tree"]).then(
    ({ stdout }) => stdout.trim() === "true",
    (error) => {
      if (error.code !== 128) throw error;
      return false;
    },
  );
  if (inside) throw new Error("Fronta musí zůstat mimo pracovní kopie Git.");
  const info = await stat(canonical);
  if (!info.isDirectory() || (process.platform !== "win32" && (info.mode & 0o077) !== 0)) {
    throw new Error("Složka fronty musí být soukromá (oprávnění 0700).");
  }
  return canonical;
}

async function main() {
  const { values } = parseArgs({ options: {
    day: { type: "string" },
    status: { type: "string" },
    limit: { type: "string" },
    "after-created-at": { type: "string" },
    "after-id": { type: "string" },
  } });
  const query = queueQuery({ day: values.day, status: values.status, limit: values.limit, afterCreatedAt: values["after-created-at"], afterId: values["after-id"] });
  const dir = await privateDirectory(process.env.CAD_FEEDBACK_DIR);
  const service = process.env.CAD_FEEDBACK_PGSERVICE;
  const rows = service ? await postgresQueue(service, query) : await fetchQueue(process.env.CAD_FEEDBACK_PROJECT_REF, process.env.CAD_FEEDBACK_SUPABASE_KEY, query);
  const inbox = createInbox(rows, query);
  const temp = await mkdtemp(path.join(dir, ".queue-"));
  try {
    const file = path.join(temp, "queue.json");
    await writeFile(file, `${JSON.stringify(inbox, null, 2)}\n`, { flag: "wx", mode: 0o600 });
    await rename(file, path.join(dir, "queue.json"));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
  console.log(`Hlášení uložena do soukromé fronty. Počet ${inbox.reports.length}, přeskočeno ${inbox.skippedCount}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : "Načtení fronty selhalo.");
    process.exitCode = 1;
  });
}
