/**
 * Vlna 25 kolo 16b (stopa r24y) – P0 díra háku Stop (ověření kola 15, `r24/neq/y`, `r24/neq/sub`): přepis tahu = zpráva a
 * `last_assistant_message` = krátký PODŘETĚZEC zprávy („ok“, „.“, „Stav: HOTOVO“, „HOTOVO“, jeden řádek zprávy) dřív PROŠEL,
 * protože `turnOf()` při `fin.includes(lam)` vzal za odpověď jen přepis. Teď nesoulad přepisu a lam blokuje VŽDY (porovnání
 * po bajtech, tolerují se jen koncové bílé znaky a prázdné řádky); prázdný lam = bez lam.
 *
 * Skutečný kit (`mncad kit claude`) a svazek CLI jako balík npm, zakázky HOTOVO, K POTVRZENÍ a BLOKOVÁNO; hlášení jen do
 * místního příjmu (127.0.0.1 v tomto procesu). Syntetická data, žádná zákaznická.
 */
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { main, type Io } from "../cli/main";

const WEB = path.resolve(__dirname, "../../..");

let tmp: string;
let cli: string;
let sink: string;
let server: http.Server;
const got: string[] = [];

const env = (): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env, MNCAD_WASM: path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm"), MNCAD_FONTS: path.join(WEB, "public", "fonts"), MNCAD_REPORT_URL: sink, MNCAD_LANG: "cs", HOME: path.join(tmp, "home") };
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "NODE_ENV", "CI", "MNCAD_E2E", "MNCAD_REPORT", "CLAUDE_PROJECT_DIR"]) delete e[k];
  return e;
};
const io = (cwd: string): Io => ({ stdout: () => {}, stderr: () => {}, readStdin: async () => "", cwd, env: {}, entry: path.join(WEB, "src", "cad", "cli", "main.ts") });

function run(args: string[], cwd: string, input = ""): Promise<{ status: number | null; out: string; err: string }> {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, args, { cwd, env: env(), stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    p.stdout.on("data", (c) => (out += c));
    p.stderr.on("data", (c) => (err += c));
    p.on("close", (status) => resolve({ status, out, err }));
    p.stdin.end(input);
  });
}

type Seg = { t: string } | { tool: true };

class Proj {
  dir: string;
  msg = "";
  constructor(name: string) {
    this.dir = path.join(tmp, name);
    fs.mkdirSync(this.dir, { recursive: true });
  }
  get out() {
    return path.join(this.dir, "mncad-out");
  }
  mncad(args: string[], input?: string) {
    return run([cli, ...args], this.dir, input);
  }
  /** transcript jednoho tahu: segmenty textu a volání nástroje (s výsledkem) */
  transcript(segs: Seg[]): string {
    const id = () => crypto.randomUUID();
    const rows: unknown[] = [{ type: "user", uuid: id(), message: { role: "user", content: `Tah ${id().slice(0, 8)}` } }];
    let cur: unknown[] = [];
    const flush = () => {
      if (cur.length) rows.push({ type: "assistant", uuid: id(), message: { role: "assistant", content: cur } });
      cur = [];
    };
    let n = 0;
    for (const s of segs) {
      if ("tool" in s) {
        n++;
        cur.push({ type: "tool_use", id: `tu${n}`, name: "Bash", input: { command: "npx -y mncad zprava --out mncad-out" } });
        flush();
        rows.push({ type: "user", uuid: id(), message: { role: "user", content: [{ type: "tool_result", tool_use_id: `tu${n}`, content: "ok" }] }, toolUseResult: { stdout: "ok" } });
      } else cur.push({ type: "text", text: s.t });
    }
    flush();
    const f = path.join(this.dir, `t-${id()}.jsonl`);
    fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
    return f;
  }
  /** hák Stop kitu; každé volání je nový tah (stav pojistky se nesčítá) */
  async stop(segs: Seg[], lam?: string) {
    const input: Record<string, unknown> = { session_id: "s", transcript_path: this.transcript(segs), cwd: this.dir, hook_event_name: "Stop", stop_hook_active: false };
    if (lam !== undefined) input.last_assistant_message = lam;
    const r = await run([path.join(this.dir, ".claude", "hooks", "mncad-stop.mjs")], this.dir, JSON.stringify(input));
    const t = r.out.trim();
    return t ? (JSON.parse(t) as { decision?: string; reason?: string; systemMessage?: string }) : null;
  }
  queued(code: string): number {
    try {
      const q = JSON.parse(fs.readFileSync(path.join(this.out, "mncad-reports.json"), "utf8")) as { queue: { request: { p_report: { code?: string } } }[]; seen?: Record<string, { count?: number }> };
      return q.queue.filter((x) => x.request.p_report.code === code).length + Object.entries(q.seen ?? {}).filter(([k]) => k.includes(code)).reduce((a, [, v]) => a + (v.count ?? 0), 0);
    } catch {
      return 0;
    }
  }
}

const PART = 'zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Materiál ocel."\nkvádr 80 50 10\ndíra 8 skrz v 20 20\nmateriál ocel\nvýkres z modelu\nvýkres dokótovat\n';
const JOBS: Record<string, { script: string; state: RegExp }> = {
  hotovo: { script: `${PART}předat pdf step\n`, state: /^Stav: HOTOVO$/m },
  kp: { script: 'zadání "Deska 80 × 50 × 10, kapsa 30 × 20 v 40; 25, hloubku kapsy doplní zákazník. Materiál ocel."\nkvádr 80 50 10\nskica XY: obdélník 30 20 roh 25 15\nvysunout 4 odebrat\nmateriál ocel\nvýkres z modelu\nvýkres dokótovat\nkóta a5 doplní zákazník\npředat pdf step\n', state: /^Stav: K POTVRZENÍ/m },
  blk: { script: `${PART}předat blokováno "chybí výkres zákazníka"\n`, state: /^Stav: BLOKOVÁNO/m },
};
const P: Record<string, Proj> = {};

beforeAll(async () => {
  setLang("cs");
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-r24y16-")));
  server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      let id = "";
      try {
        const j = JSON.parse(body) as { p_request_id?: string; p_report?: { code?: string } };
        got.push(j.p_report?.code ?? "?");
        id = j.p_request_id ?? "";
      } catch {
        got.push("?");
      }
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ id }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  sink = `http://127.0.0.1:${(server.address() as { port: number }).port}/rest/v1/rpc/cad_agent_submit_report`;
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  const dist = path.join(tmp, "dist");
  fs.mkdirSync(dist);
  cli = path.join(dist, "mncad.mjs");
  await build.bundle({ outFile: cli });
  fs.writeFileSync(path.join(dist, "package.json"), JSON.stringify({ name: "mncad", version: "9.9.9-r24y16" }));
  for (const [k, j] of Object.entries(JOBS)) {
    const p = new Proj(k);
    expect(await main(["kit", "claude"], io(p.dir))).toBe(0);
    expect((await p.mncad(["start", "model", "Deska", "--out", "mncad-out"])).status).toBe(0);
    fs.writeFileSync(path.join(p.dir, "a.txt"), j.script);
    const r = await p.mncad(["run", "a.txt", "--open", "mncad-out/Deska.mncad", "--out", "mncad-out"]);
    p.msg = fs.readFileSync(path.join(p.out, "predani.txt"), "utf8").replace(/\n$/, "");
    expect(p.msg, `${k}\n${r.out}`).toMatch(j.state);
    P[k] = p;
  }
}, 600_000);
afterAll(async () => {
  await new Promise<void>((r) => server.close(() => r()));
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

describe("hák Stop: přepis × last_assistant_message – nesoulad blokuje vždy (kolo 16b r24y)", () => {
  it.each(["hotovo", "kp", "blk"])("%s: lam = podřetězec zprávy („ok“, „.“, stav, řádek zprávy) → BLOCK + kit.answer-mismatch", async (k) => {
    const p = P[k];
    const stateLine = p.msg.split("\n").find((l) => l.startsWith("Stav:"))!;
    const lines = p.msg.split("\n").filter((l) => l.trim());
    const subs = ["ok", ".", "-", "1", "MNCAD", stateLine, stateLine.replace(/^Stav: /, "").split(/\s/)[0], lines[0], lines[lines.length - 1]];
    // kontrola, že jsou to opravdu podřetězce zprávy (tvar díry z ověření kola 15)
    for (const lam of subs) expect(p.msg.includes(lam), lam).toBe(true);
    const before = p.queued("kit.answer-mismatch") + got.filter((c) => c === "kit.answer-mismatch").length;
    for (const lam of subs) {
      const r = await p.stop([{ tool: true }, { t: p.msg }], lam);
      expect(r?.decision, `${k}: lam „${lam}“`).toBe("block");
      expect(r?.reason, lam).toMatch(/předávací zprávou MNCADu beze změny/);
    }
    // MNCAD každý nesoulad zařadí do fronty hlášení (fronta stejný druh jen započítá)
    expect(p.queued("kit.answer-mismatch") + got.filter((c) => c === "kit.answer-mismatch").length).toBeGreaterThan(before);
  }, 600_000);

  it.each(["hotovo", "kp", "blk"])("%s: realistické tvary – zpráva → nástroj → „ok“, zpráva + „ok“ v jednom bloku, zaostávající přepis → BLOCK", async (k) => {
    const p = P[k];
    const shapes: [Seg[], string | undefined][] = [
      [[{ t: p.msg }, { tool: true }, { t: "ok" }], "ok"],
      [[{ t: p.msg }, { tool: true }, { t: "ok" }], undefined],
      [[{ tool: true }, { t: `${p.msg}\nok` }], "ok"],
      [[{ tool: true }, { t: p.msg }, { t: "Hotovo." }], "Hotovo."],
      [[{ tool: true }, { t: "Hotovo, vše sedí." }], p.msg],
      [[{ tool: true }, { t: p.msg }], `${p.msg}\nok`],
    ];
    for (const [segs, lam] of shapes) expect((await p.stop(segs, lam))?.decision, `${k}: ${JSON.stringify(segs).slice(0, 120)} lam=${lam}`).toBe("block");
  }, 600_000);

  it.each(["hotovo", "kp", "blk"])("%s: přesná zpráva projde (lam = zpráva, bez lam, prázdný lam = bez lam, koncové mezery)", async (k) => {
    const p = P[k];
    for (const lam of [p.msg, undefined, "", `${p.msg}\n`, p.msg.replace(/\n/g, "  \n")]) expect(await p.stop([{ tool: true }, { t: p.msg }], lam), `${k}: lam=${JSON.stringify(lam)?.slice(0, 40)}`).toBeNull();
  }, 600_000);
});
