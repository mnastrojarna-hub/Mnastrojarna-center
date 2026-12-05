import assert from "node:assert/strict";
import test from "node:test";
import { createInbox, fetchQueue, queueQuery } from "./cad-report-queue.mjs";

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
