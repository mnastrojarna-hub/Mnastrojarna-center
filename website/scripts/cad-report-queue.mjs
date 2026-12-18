#!/usr/bin/env node
import { execFile } from "node:child_process";
import { mkdtemp, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs, promisify } from "node:util";
import { ensureEnvProxy } from "./cad-report-proxy.mjs";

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

/** Projekt CAD a jeho veřejný (publishable) klíč – smí být v repozitáři (src/cad/live/config.ts). */
export const CAD_PROJECT_REF = "qoquknfrhhahlmwznvff";
export const CAD_PUBLISHABLE_KEY = "sb_publishable_l6RdTX8RH5Akf3q7EwreKA_E2_H3G8B";
const TOKEN_HEADER = "x-cad-reader-token";

/**
 * Úzké čtení fronty čtecím tokenem (migrace 20261211120000, vlna 25): veřejný klíč + hlavička `x-cad-reader-token`.
 * Hlavičku obvykle doplní prostředí (síťová tajemství proxy, request_credential) – skript ji pošle sám jen tehdy, když
 * dostane hodnotu v CAD_FEEDBACK_READER_TOKEN. Tajný (service) klíč se nepoužívá a do požadavku nikdy nejde.
 */
export async function fetchQueueToken(projectRef, publishableKey, query, readerToken, fetcher = fetch) {
  return parseQueue(await tokenRpc(projectRef, publishableKey, "cad_agent_report_queue_token", query, readerToken, fetcher));
}

/** stav hlášení tokenem: jen dopředu new → triaged → resolved | dismissed (kontroluje i databáze) */
export async function setStatusToken(projectRef, publishableKey, { id, status, note }, readerToken, fetcher = fetch) {
  if (!uuidValid(id)) throw new Error("ID hlášení musí být UUID.");
  if (!["triaged", "resolved", "dismissed"].includes(status)) throw new Error("Stav musí být triaged, resolved nebo dismissed.");
  if (note !== undefined && (typeof note !== "string" || [...note].length > 2000)) throw new Error("Poznámka může mít nejvýš 2000 znaků.");
  const text = await tokenRpc(projectRef, publishableKey, "cad_agent_set_report_status_token", { p_report_id: id, p_status: status, p_note: note ?? null }, readerToken, fetcher);
  const out = parseQueue(text);
  if (out?.id !== id || out?.status !== status) throw new Error("Databáze nepotvrdila změnu stavu.");
  return out;
}

/**
 * Vlna 25 kolo 16 (hlas, HL16-8): opakování hlášení tokenem – `cad_agent_report_repeats_token` (migrace kvót). Příjem
 * stejný otisk (druh, verze, zdroj, kód, příkaz) nad 10 za den jen započte (`suppressed`); páteční úloha tak vidí, kolikrát
 * se chyba opakovala, i když se další hlášení neuložila. Řádky nesou jen den, první ID otisku a počty – žádný text.
 */
export function cleanRepeats(rows) {
  if (!Array.isArray(rows)) throw new Error("Odpověď opakování musí být pole.");
  const n = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
  return rows
    .filter((r) => r && typeof r === "object" && dateValid(r.day) && uuidValid(r.first_report_id) && n(r.stored) !== null && n(r.suppressed) !== null)
    .map((r) => ({ day: r.day, first_report_id: r.first_report_id, stored: r.stored, suppressed: r.suppressed, ...(timestampValid(r.last_seen) ? { last_seen: r.last_seen } : {}) }));
}

export async function fetchRepeatsToken(projectRef, publishableKey, day, readerToken, fetcher = fetch) {
  if (day !== undefined && day !== null && !dateValid(day)) throw new Error("Zadejte platný den ve tvaru RRRR-MM-DD.");
  return cleanRepeats(parseQueue(await tokenRpc(projectRef, publishableKey, "cad_agent_report_repeats_token", { p_day: day ?? null }, readerToken, fetcher)));
}

async function tokenRpc(projectRef, publishableKey, fn, body, readerToken, fetcher) {
  if (!/^[a-z0-9]{20}$/.test(projectRef)) throw new Error("Zadejte referenci projektu Supabase v CAD_FEEDBACK_PROJECT_REF.");
  if (typeof publishableKey !== "string" || !publishableKey.startsWith("sb_publishable_")) {
    throw new Error("Režim tokenu používá jen veřejný klíč sb_publishable_….");
  }
  const headers = { apikey: publishableKey, "content-type": "application/json", accept: "application/json" };
  if (readerToken) {
    if (!/^[\x21-\x7e]{32,256}$/.test(readerToken)) throw new Error("Čtecí token musí mít 32 až 256 viditelných znaků ASCII.");
    headers[TOKEN_HEADER] = readerToken;
  }
  let response;
  try {
    response = await fetcher(`https://${projectRef}.supabase.co/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new Error("Frontu Supabase se nepodařilo načíst.");
  }
  if (response.status === 401 || response.status === 403) throw new Error(`Čtecí token chybí nebo neplatí (HTTP ${response.status}). Doplňte hlavičku ${TOKEN_HEADER} v prostředí.`);
  if (!response.ok) throw new Error(`Volání ${fn} selhalo (HTTP ${response.status}).`);
  if (Number(response.headers.get("content-length")) > MAX_BYTES) throw new Error("Odpověď fronty je příliš velká.");
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body ?? []) {
    length += chunk.byteLength;
    if (length > MAX_BYTES) throw new Error("Odpověď fronty je příliš velká.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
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

/**
 * Režim čtení: `pg` (CAD_FEEDBACK_PGSERVICE), `key` (CAD_FEEDBACK_SUPABASE_KEY, role čtenáře) nebo `token` (výchozí:
 * veřejný klíč + čtecí token v hlavičce, kterou doplní prostředí). CAD_FEEDBACK_MODE=token vynutí token i při jiných proměnných.
 */
export function readMode(env) {
  if (env.CAD_FEEDBACK_MODE === "token") return "token";
  if (env.CAD_FEEDBACK_PGSERVICE) return "pg";
  if (env.CAD_FEEDBACK_SUPABASE_KEY) return "key";
  return "token";
}

async function main() {
  // vlna 25 kolo 3: HTTPS_PROXY / https_proxy z prostředí (proxy Claude Code doplní čtecí token) – cad-report-proxy.mjs
  const proxy = await ensureEnvProxy();
  if (proxy.mode === "reexec") {
    process.exitCode = proxy.status;
    return;
  }
  const { values } = parseArgs({ options: {
    day: { type: "string" },
    status: { type: "string" },
    limit: { type: "string" },
    "after-created-at": { type: "string" },
    "after-id": { type: "string" },
    // změna stavu tokenem: --set-status triaged|resolved|dismissed --id <uuid> [--note "…"]
    "set-status": { type: "string" },
    id: { type: "string" },
    note: { type: "string" },
    // kolo 16 (hlas, HL16-8): opakování (potlačená hlášení stejného otisku) do repeats.json v soukromé složce
    repeats: { type: "boolean" },
  } });
  const env = process.env;
  const mode = readMode(env);
  const ref = env.CAD_FEEDBACK_PROJECT_REF ?? CAD_PROJECT_REF;
  const pub = env.CAD_FEEDBACK_PUBLISHABLE_KEY ?? CAD_PUBLISHABLE_KEY;
  if (values["set-status"] !== undefined) {
    if (mode !== "token") throw new Error("Změna stavu z tohoto skriptu je jen v režimu tokenu (jinak cad_agent_set_report_status přes psql).");
    const out = await setStatusToken(ref, pub, { id: values.id, status: values["set-status"], note: values.note }, env.CAD_FEEDBACK_READER_TOKEN);
    console.log(`Stav hlášení ${out.id}: ${out.status}.`);
    return;
  }
  if (values.repeats) {
    if (mode !== "token") throw new Error("Opakování z tohoto skriptu jen v režimu tokenu (jinak cad_agent_report_repeats přes psql).");
    const rows = await fetchRepeatsToken(ref, pub, values.day, env.CAD_FEEDBACK_READER_TOKEN);
    const rdir = await privateDirectory(env.CAD_FEEDBACK_DIR);
    const rtemp = await mkdtemp(path.join(rdir, ".repeats-"));
    try {
      const file = path.join(rtemp, "repeats.json");
      await writeFile(file, `${JSON.stringify({ day: values.day ?? null, repeats: rows }, null, 2)}\n`, { flag: "wx", mode: 0o600 });
      await rename(file, path.join(rdir, "repeats.json"));
    } finally {
      await rm(rtemp, { recursive: true, force: true });
    }
    console.log(`Opakování uložena do soukromé složky (repeats.json). Otisků ${rows.length}, potlačeno celkem ${rows.reduce((a, r) => a + r.suppressed, 0)}.`);
    return;
  }
  const query = queueQuery({ day: values.day, status: values.status, limit: values.limit, afterCreatedAt: values["after-created-at"], afterId: values["after-id"] });
  const dir = await privateDirectory(env.CAD_FEEDBACK_DIR);
  const rows = mode === "pg" ? await postgresQueue(env.CAD_FEEDBACK_PGSERVICE, query)
    : mode === "key" ? await fetchQueue(env.CAD_FEEDBACK_PROJECT_REF, env.CAD_FEEDBACK_SUPABASE_KEY, query)
    : await fetchQueueToken(ref, pub, query, env.CAD_FEEDBACK_READER_TOKEN);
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
