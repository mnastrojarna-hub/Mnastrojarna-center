/**
 * Vlna 25 kolo 14 (drw5) – skutečný svazek CLI (scripts/cad-cli-build.mjs):
 *  - bod 8: vlastní test nástroje MCP `stav` přes stdio: před `start` hlavička J job=none; po `start` (bez tělesa)
 *    verified=0 solid=none; po `run` vrátí `stav` tentýž stav zakázky jako `run` (zakázka, revize, solid, origin), není
 *    chybou, model nemění a končí hlavičkou J / P a otiskem pravidel;
 *  - bod 4 (cizí agent T05): změna modelu po předaném výkresu – druhý běh: řádek D bez `stale=export` (soubory přepsal
 *    tento běh v nové revizi) a ℹ drawing.revision-suggested (nabídka revize výkresu).
 * Hlášení vypnutá (MNCAD_REPORT=0, MNCAD_REPORT_URL na 127.0.0.1:9), domov dočasný, žádná síť ven.
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const WEB = path.resolve(__dirname, "../../..");
const WASM = path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm");
const FONTS = path.join(WEB, "public", "fonts");

let tmp: string;
let cli: string;
beforeAll(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-drw5-cli-")));
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  fs.mkdirSync(path.join(tmp, "dist"));
  cli = path.join(tmp, "dist", "mncad.mjs");
  await build.bundle({ outFile: cli });
}, 180_000);
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

const env = (): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env, MNCAD_WASM: WASM, MNCAD_FONTS: FONTS, MNCAD_REPORT: "0", MNCAD_REPORT_URL: "http://127.0.0.1:9/", MNCAD_ORIGIN: "http://127.0.0.1:9", MNCAD_LANG: "cs", HOME: path.join(tmp, "home") };
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CLAUDE_PROJECT_DIR"]) delete e[k];
  return e;
};
const mncad = (cwd: string, ...args: string[]) => {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd, env: env(), encoding: "utf8", timeout: 300_000 });
  return { code: r.status, out: r.stdout, err: r.stderr };
};
const project = (name: string) => {
  const d = path.join(tmp, name);
  fs.mkdirSync(d, { recursive: true });
  return d;
};
const jLine = (out: string) => /^J .*$/m.exec(out)?.[0] ?? "";
const kv = (j: string, k: string) => new RegExp(`\\b${k}=(\\S+)`).exec(j)?.[1];

type Call = { name: string; arguments: Record<string, unknown> };
type Res = { text: string; isError: boolean };
async function mcp(dir: string, calls: Call[]): Promise<Res[]> {
  const ch = spawn(process.execPath, [cli, "mcp", "--out", "mncad-out"], { cwd: dir, env: env(), stdio: ["pipe", "pipe", "pipe"] });
  let buf = "";
  const waiting = new Map<number, (m: { result?: { content: { text: string }[]; isError?: boolean } }) => void>();
  ch.stdout.setEncoding("utf8");
  ch.stdout.on("data", (d: string) => {
    buf += d;
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      const m = JSON.parse(line) as { id: number }; // stdout = jen JSON-RPC
      waiting.get(m.id)?.(m as never);
    }
  });
  let id = 0;
  const rpc = (method: string, params: unknown) =>
    new Promise<{ result?: { content: { text: string }[]; isError?: boolean } }>((res) => {
      waiting.set(++id, res as never);
      ch.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
  const out: Res[] = [];
  for (const c of calls) {
    const r = await rpc("tools/call", c);
    out.push({ text: r.result!.content.map((x) => x.text).join("\n"), isError: !!r.result!.isError });
  }
  ch.stdin.end();
  await new Promise((r) => ch.once("close", r));
  return out;
}

/** konec odpovědi nástroje: J, P a otisk pravidel */
function expectTail(t: string) {
  const lines = t.trimEnd().split("\n");
  expect(lines.at(-1)).toMatch(/^MNCAD-RULES /);
  expect(lines.some((l) => /^J job=/.test(l))).toBe(true);
  expect(lines.some((l) => /^P /.test(l))).toBe(true);
}

describe("bod 8: MCP nástroj stav", () => {
  it("před start J job=none; po start verified=0 solid=none; po run stav = stav zakázky z run, model beze změny", async () => {
    const p = project("mcp-stav");
    const [s0, st, s1, run, s2, s3] = await mcp(p, [
      { name: "stav", arguments: {} },
      { name: "start", arguments: { kind: "model", title: "Deska" } },
      { name: "stav", arguments: {} },
      { name: "run", arguments: { script: ['zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20"', "kvádr 80 50 10", "díra 8 skrz v 20 20"].join("\n") } },
      { name: "stav", arguments: {} },
      { name: "stav", arguments: {} },
    ]);
    // před začátkem zakázky: žádná zakázka, ale hlavička a pravidla i tak
    expect(jLine(s0.text)).toMatch(/^J job=none verified=0 /);
    expectTail(s0.text);
    // po start bez tělesa: nic ověřeného (bod 6 i v MCP)
    expect(st.isError).toBe(false);
    const jStart = jLine(st.text);
    expect(jStart).toMatch(/^J job=Z\d{8}-\w{4} verified=0 /);
    expect(kv(jStart, "solid")).toBe("none");
    const job = kv(jStart, "job");
    expect(s1.isError).toBe(false);
    expect(kv(jLine(s1.text), "job")).toBe(job);
    expect(kv(jLine(s1.text), "verified")).toBe("0");
    expectTail(s1.text);
    // run postaví těleso; stav vrátí stav téže zakázky a revize a nic nezmění
    const jr = jLine(run.text);
    expect(run.isError, run.text).toBe(false);
    expect(kv(jr, "solid")).toBe("valid");
    expect(kv(jr, "origin")).toBe("native");
    const j2 = jLine(s2.text);
    expect(s2.isError, s2.text).toBe(false);
    for (const k of ["job", "solid", "origin", "rev", "cmd"]) expect(kv(j2, k), k).toBe(kv(jr, k));
    // řádek zakázky (= … value … solid=) i J mluví o témž tělese (dřív = … solid=none, J solid=valid)
    expect(/^= L\d+ value .* solid=(\S+)/m.exec(s2.text)?.[1], s2.text).toBe("valid");
    expectTail(s2.text);
    // druhý stav = tatáž revize (stav je jen čtení)
    expect(kv(jLine(s3.text), "rev")).toBe(kv(j2, "rev"));
    expect(kv(jLine(s3.text), "job")).toBe(job);
  }, 600_000);
});

describe("bod 4: změna modelu po vydaném souboru výkresu (T05)", () => {
  it("druhý běh: D bez stale=export, ℹ drawing.revision-suggested, J export=ok", () => {
    const p = project("t05");
    const s1 = [
      'zakázka začít model "Příruba"',
      'zadání "Příruba. Talíř Ø120 × 12. Náboj Ø60 nad talířem, celková výška dílu 32. Středový otvor Ø40 skrz. 4× Ø10 skrz na roztečné kružnici Ø90. Výkres A3."',
      "válec 120 12",
      "válec 60 20 v 0 0 12",
      "díra 40 skrz v 0 0 32",
      "díra 10 skrz v 45 0 12",
      "pole kruhové 4",
      "výkres A3 na šířku pohledy přední,horní,iso",
      "kótovat",
      "výkres dokótovat",
      "výkres export pdf",
      "předat",
    ];
    const s2 = ['zadání doplnit "Středový otvor zvětšit z Ø40 na Ø42 H7, ostatní beze změny."', 'upravit "Díra 1" diameter=42', "výkres přepočítat", "výkres tolerance Ø42 H7", "předat"];
    fs.writeFileSync(path.join(p, "s1.txt"), s1.join("\n") + "\n");
    fs.writeFileSync(path.join(p, "s2.txt"), s2.join("\n") + "\n");
    const r1 = mncad(p, "run", "s1.txt", "--out", "o", "--full");
    expect(r1.out + r1.err).toMatch(/^F pdf /m);
    const r2 = mncad(p, "run", "s2.txt", "--resume", "o/session.mncad-ws", "--out", "o", "--full");
    const out = r2.out;
    expect(out, out + r2.err).toMatch(/^F pdf /m);
    const d = /^D .*$/m.exec(out)?.[0] ?? "";
    expect(d).toMatch(/rev=r·/);
    expect(d, out).not.toMatch(/stale=\S*export/);
    // kolo 17 (verd, AG17-08): provedený doplněk zadání vydá list jako rev. A sám (předat) – dřív jen rada „výkres vydat A“
    expect(out).toMatch(/drawing\.revision-suggested|vydán jako rev\. A – doplněk zadání č\. 1/);
    expect(out).toMatch(/výkres vydat A|vydán jako rev\. A/);
    expect(jLine(out)).toMatch(/export=ok/);
  }, 600_000);
});
