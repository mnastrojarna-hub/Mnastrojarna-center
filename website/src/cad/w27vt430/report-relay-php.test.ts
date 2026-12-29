/** Příjem hlášení na webu (public/cad/report/index.php) proti místní náhradě databáze: PHP z PATH, jen místní porty. */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { submitCadIssue, type CadIssueRequest } from "../issue-report";

const PHP = spawnSync("php", ["-r", "echo extension_loaded('curl')?1:0;"], { encoding: "utf8" }).stdout === "1";
const FILE = path.resolve(__dirname, "../../../public/cad/report/index.php");
const ID = "11111111-2222-4333-8444-555555555555";
const report: CadIssueRequest = { p_request_id: ID, p_report: { kind: "bug", source: "cli", version: "zkouska", operation: "díra 8", expected: "ok", actual: "chyba" } };

describe.skipIf(!PHP)("hlášení přes web", () => {
  let kid: ChildProcess;
  let db: http.Server;
  let base = "";
  let answer: { status: number; body: string } = { status: 200, body: JSON.stringify({ id: ID }) };
  const seen: { headers: http.IncomingHttpHeaders; body: string }[] = [];
  const port = (s: http.Server) => new Promise<number>((ok) => s.listen(0, "127.0.0.1", () => ok((s.address() as AddressInfo).port)));

  beforeAll(async () => {
    db = http.createServer(async (q, s) => {
      const c: Buffer[] = [];
      for await (const x of q) c.push(x as Buffer);
      seen.push({ headers: q.headers, body: Buffer.concat(c).toString("utf8") });
      s.writeHead(answer.status, { "content-type": "application/json" }).end(answer.body);
    });
    const up = await port(db);
    const free = http.createServer();
    const p = await port(free);
    await new Promise((r) => free.close(r));
    kid = spawn("php", ["-S", `127.0.0.1:${p}`, FILE], { env: { ...process.env, MN_REPORT_TARGET: `http://127.0.0.1:${up}/` }, stdio: "ignore" });
    base = `http://127.0.0.1:${p}/cad/report/`;
    for (let i = 0; i < 100 && !(await fetch(base, { method: "OPTIONS" }).then((r) => r.status === 204, () => false)); i++) await new Promise((r) => setTimeout(r, 50));
  });
  afterAll(() => {
    kid?.kill();
    db?.close();
  });

  it("předá hlášení beze změny a potvrdí jeho číslo; adresa volajícího dál nejde", async () => {
    expect(await submitCadIssue(report, { endpoint: base })).toEqual({ id: ID });
    expect(JSON.parse(seen.at(-1)!.body)).toEqual(report);
    expect(seen.at(-1)!.headers["x-forwarded-for"]).toMatch(/^fd[0-9a-f]{2}(:[0-9a-f]{4}){3}::1$/);
    expect(JSON.stringify(seen.at(-1)!.headers)).not.toContain("cookie");
  });

  it("odmítnutí databáze vrátí jako odmítnutí příjmu bez textu databáze, výpadek jako poruchu cesty", async () => {
    const post = (body: string) => fetch(base, { method: "POST", headers: { "content-type": "application/json" }, body });
    answer = { status: 400, body: JSON.stringify({ code: "22023", message: "private" }) };
    const bad = await post(JSON.stringify(report));
    expect([bad.status, await bad.json()]).toEqual([400, { error: "intake", code: "22023" }]);
    answer = { status: 503, body: "down" };
    const down = await post(JSON.stringify(report));
    expect([down.status, ((await down.json()) as { error: string }).error]).toEqual([502, "relay"]);
    const n = seen.length;
    expect((await post('{"a":1}')).status).toBe(400);
    expect((await post(JSON.stringify({ ...report, x: "a".repeat(70000) }))).status).toBe(413);
    expect((await fetch(base, { method: "POST", headers: { origin: "https://example.test" }, body: JSON.stringify(report) })).status).toBe(403);
    expect(seen.length).toBe(n);
  });

  it("GET řekne, čí příjem to je a co se posílá", async () => {
    const j = (await (await fetch(base)).json()) as Record<string, string>;
    expect(j.operator).toContain("Mnástrojárna");
    expect(j.never_receives).toContain("drawings");
  });
});
