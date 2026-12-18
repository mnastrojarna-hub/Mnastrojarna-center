import assert from "node:assert/strict";
import test from "node:test";
import { CAD_PROJECT_REF, CAD_PUBLISHABLE_KEY, createInbox, fetchQueue, fetchQueueToken, queueQuery, readMode, setStatusToken } from "./cad-report-queue.mjs";

const firstId = "4e3b2a1c-51f0-424a-a232-03e741404b82";
const secondId = "6acea3e1-51f0-424a-a232-03e741404b82";
const at = "2026-12-05T05:30:01.123456+00:00";
const report = { kind: "bug", source: "cli", version: "test", operation: "native operation", expected: "valid", actual: "failed", duration_ms: 86_400_000 };

test("queue defaults to open backlog and keeps microsecond cursor precision", () => {
  assert.deepEqual(queueQuery(), { p_day: null, p_status: "new", p_limit: 20, p_after_created_at: null, p_after_id: null });
  assert.equal(queueQuery({ status: "triaged", afterCreatedAt: at, afterId: secondId }).p_after_created_at, at);
  assert.throws(() => queueQuery({ day: "2026-02-31" }), /platný den/);
  assert.throws(() => queueQuery({ limit: "101" }), /1 až 100/);
  assert.throws(() => queueQuery({ afterId: firstId }), /Kurzor/);
});

test("inbox keeps legitimate rows, skips malformed text and strips admin fields", () => {
  const inbox = createInbox([
    { id: firstId, created_at: at, status: "new", triage_note: "private note", report: { ...report, foreign: "hidden payload" } },
    { id: secondId, created_at: at, status: "new", report: { ...report, actual: "x".repeat(2001) } },
  ], queueQuery({ limit: "2" }));
  assert.deepEqual(inbox.reports, [{ id: firstId, created_at: at, report }]);
  assert.equal(inbox.skippedCount, 1);
  assert.deepEqual(inbox.skippedIds, [secondId]);
  assert.deepEqual(inbox.nextCursor, { createdAt: at, id: secondId });
  assert.doesNotMatch(JSON.stringify(inbox), /private note|hidden payload/);
});

test("RPC credentials are only sent to the configured Supabase project", async () => {
  const ref = "qoquknfrhhahlmwznvff";
  const query = queueQuery({ status: "triaged" });
  let calls = 0;
  const mock = async (url, init) => {
    calls++;
    assert.equal(url, `https://${ref}.supabase.co/rest/v1/rpc/cad_agent_report_queue`);
    assert.equal(init.redirect, "error");
    assert.equal(init.headers.apikey, "mock.jwt.token");
    assert.equal(init.headers.authorization, "Bearer mock.jwt.token");
    assert.deepEqual(JSON.parse(init.body), query);
    return Response.json([]);
  };
  assert.deepEqual(await fetchQueue(ref, "mock.jwt.token", query, mock), []);
  await assert.rejects(() => fetchQueue("https://other.invalid", "mock.jwt.token", query, mock));
  assert.equal(calls, 1);
});

test("token mode: publishable key only, header from the environment unless CAD_FEEDBACK_READER_TOKEN is given", async () => {
  const query = queueQuery();
  const seen = [];
  const mock = async (url, init) => {
    seen.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    assert.equal(init.redirect, "error");
    return Response.json([{ id: firstId, created_at: at, status: "new", report }]);
  };
  // bez hodnoty v env: hlavičku doplní proxy prostředí, skript ji nenastaví
  const rows = await fetchQueueToken(CAD_PROJECT_REF, CAD_PUBLISHABLE_KEY, query, undefined, mock);
  assert.equal(rows.length, 1);
  assert.equal(seen[0].url, `https://${CAD_PROJECT_REF}.supabase.co/rest/v1/rpc/cad_agent_report_queue_token`);
  assert.equal(seen[0].headers.apikey, CAD_PUBLISHABLE_KEY);
  assert.equal(seen[0].headers.authorization, undefined);
  assert.equal("x-cad-reader-token" in seen[0].headers, false);
  assert.deepEqual(seen[0].body, query);
  // s hodnotou v env: pošle ji v hlavičce
  const token = "t".repeat(40);
  await fetchQueueToken(CAD_PROJECT_REF, CAD_PUBLISHABLE_KEY, query, token, mock);
  assert.equal(seen[1].headers["x-cad-reader-token"], token);
  // tajný klíč, krátký token a cizí projekt odmítne dřív, než cokoli pošle
  await assert.rejects(() => fetchQueueToken(CAD_PROJECT_REF, "sb_secret_x", query, undefined, mock), /veřejný klíč/);
  await assert.rejects(() => fetchQueueToken(CAD_PROJECT_REF, CAD_PUBLISHABLE_KEY, query, "short", mock), /32 až 256/);
  await assert.rejects(() => fetchQueueToken("https://other.invalid", CAD_PUBLISHABLE_KEY, query, undefined, mock));
  assert.equal(seen.length, 2);
  const inbox = createInbox(rows, query);
  assert.equal(inbox.reports.length, 1);
});

test("token mode: 401/403 explains the missing header, status change only forward", async () => {
  const deny = async () => new Response("", { status: 401 });
  await assert.rejects(() => fetchQueueToken(CAD_PROJECT_REF, CAD_PUBLISHABLE_KEY, queueQuery(), undefined, deny), /x-cad-reader-token/);
  const calls = [];
  const ok = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return Response.json({ id: firstId, status: "triaged", reviewed_at: at });
  };
  assert.equal((await setStatusToken(CAD_PROJECT_REF, CAD_PUBLISHABLE_KEY, { id: firstId, status: "triaged", note: "reprodukováno" }, undefined, ok)).status, "triaged");
  assert.equal(calls[0].url, `https://${CAD_PROJECT_REF}.supabase.co/rest/v1/rpc/cad_agent_set_report_status_token`);
  assert.deepEqual(calls[0].body, { p_report_id: firstId, p_status: "triaged", p_note: "reprodukováno" });
  await assert.rejects(() => setStatusToken(CAD_PROJECT_REF, CAD_PUBLISHABLE_KEY, { id: firstId, status: "new" }, undefined, ok), /triaged, resolved nebo dismissed/);
  await assert.rejects(() => setStatusToken(CAD_PROJECT_REF, CAD_PUBLISHABLE_KEY, { id: "x", status: "triaged" }, undefined, ok), /UUID/);
  await assert.rejects(() => setStatusToken(CAD_PROJECT_REF, CAD_PUBLISHABLE_KEY, { id: firstId, status: "resolved" }, undefined, ok), /nepotvrdila/);
  assert.equal(calls.length, 2);
});

test("read mode defaults to the token and never needs a secret key", () => {
  assert.equal(readMode({}), "token");
  assert.equal(readMode({ CAD_FEEDBACK_PGSERVICE: "svc" }), "pg");
  assert.equal(readMode({ CAD_FEEDBACK_SUPABASE_KEY: "k" }), "key");
  assert.equal(readMode({ CAD_FEEDBACK_MODE: "token", CAD_FEEDBACK_SUPABASE_KEY: "k" }), "token");
});

test("token mode: repeats (kolo 16, HL16-8) read cad_agent_report_repeats_token and keep only counts", async () => {
  const { fetchRepeatsToken } = await import("./cad-report-queue.mjs");
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify([
      { day: "2026-12-18", first_report_id: firstId, stored: 10, suppressed: 7, last_seen: at, actual: "hidden text" },
      { day: "nope", first_report_id: secondId, stored: 1, suppressed: 1 },
    ]), { status: 200 });
  };
  const rows = await fetchRepeatsToken(CAD_PROJECT_REF, CAD_PUBLISHABLE_KEY, "2026-12-18", undefined, fetcher);
  assert.deepEqual(rows, [{ day: "2026-12-18", first_report_id: firstId, stored: 10, suppressed: 7, last_seen: at }]);
  assert.equal(calls[0].url, `https://${CAD_PROJECT_REF}.supabase.co/rest/v1/rpc/cad_agent_report_repeats_token`);
  assert.deepEqual(JSON.parse(calls[0].init.body), { p_day: "2026-12-18" });
  assert.equal(calls[0].init.headers.apikey, CAD_PUBLISHABLE_KEY);
  await assert.rejects(fetchRepeatsToken(CAD_PROJECT_REF, CAD_PUBLISHABLE_KEY, "2026-02-31", undefined, fetcher), /platný den/);
});
