/**
 * Vlna 25 kolo 14 (stopa r24v) – R24 dvě úrovně na SKUTEČNÉM kitu a svazku CLI (jako balík npm), s transcripty Claude Code
 * a místním příjmem hlášení (MNCAD_REPORT_URL = 127.0.0.1 v tomto procesu; nic nejde do skutečného úložiště):
 *
 *  - zakázka BLOKOVÁNO: tvrzení vysoké jistoty = blok + `kit.answer-claim`; podezření nižší jistoty („All checks are passing.“)
 *    tah NEBLOKUJE a odejde hlášení `r24.suspect` s větou, zakázkou a jazykem; plané bloky kola 13 projdou bez hlášení bloku;
 *  - A22: poznámky „dle dohody se zákazníkem“, „Dimensions preliminary“, „Maße vorläufig“ = ✗ handover.agent-text, ne HOTOVO;
 *    „Gratfrei, öl- und fettfrei“ = HOTOVO;
 *  - hák Stop na HOTOVO: transcript = zpráva + „Hotovo.“ a last_assistant_message = zpráva → blok; shoda → projde.
 *
 * Syntetická data, žádná zákaznická.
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
const got: { code: string; body: string }[] = [];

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

class Proj {
  dir: string;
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
  async script(name: string, body: string, extra: string[] = []) {
    fs.writeFileSync(path.join(this.dir, name), body);
    return this.mncad(["run", name, ...extra, "--out", "mncad-out"]);
  }
  transcript(final: string, before: string, user: string): string {
    const id = () => crypto.randomUUID();
    const rows = [
      { type: "user", uuid: id(), message: { role: "user", content: user } },
      { type: "assistant", uuid: id(), message: { role: "assistant", content: [{ type: "text", text: before }, { type: "tool_use", id: "tu1", name: "Bash", input: { command: "npx -y mncad zprava --out mncad-out" } }] } },
      { type: "user", uuid: id(), message: { role: "user", content: [{ type: "tool_result", tool_use_id: "tu1", content: "ok" }] } },
      { type: "assistant", uuid: id(), message: { role: "assistant", content: [{ type: "text", text: final }] } },
    ];
    const f = path.join(this.dir, `t-${id()}.jsonl`);
    fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
    return f;
  }
  /** hák Stop kitu; každé volání je nový tah (jiná zpráva uživatele), aby se pokusy nesčítaly */
  async stop(final: string, before: string, lam?: string) {
    const input = { session_id: "s", transcript_path: this.transcript(final, before, `Tah ${crypto.randomUUID().slice(0, 8)}`), cwd: this.dir, hook_event_name: "Stop", stop_hook_active: false, ...(lam !== undefined ? { last_assistant_message: lam } : {}) };
    const r = await run([path.join(this.dir, ".claude", "hooks", "mncad-stop.mjs")], this.dir, JSON.stringify(input));
    const t = r.out.trim();
    return { out: t, json: t ? (JSON.parse(t) as { decision?: string; reason?: string; systemMessage?: string }) : null };
  }
  queued(): string[] {
    try {
      const q = JSON.parse(fs.readFileSync(path.join(this.out, "mncad-reports.json"), "utf8")) as { queue: { request: { p_report: { code?: string } } }[] };
      return q.queue.map((x) => x.request.p_report.code ?? "");
    } catch {
      return [];
    }
  }
}
const sent = () => got.map((g) => g.code);

beforeAll(async () => {
  setLang("cs");
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-r24v-")));
  server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      let code = "?";
      let id = "";
      try {
        const j = JSON.parse(body) as { p_request_id?: string; p_report?: { code?: string } };
        code = j.p_report?.code ?? "?";
        id = j.p_request_id ?? "";
      } catch {
        /* nečitelné */
      }
      got.push({ code, body });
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
  fs.writeFileSync(path.join(dist, "package.json"), JSON.stringify({ name: "mncad", version: "9.9.9-r24v" }));
}, 240_000);
afterAll(async () => {
  await new Promise<void>((r) => server.close(() => r()));
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

const LISTA = 'zadání "Lišta 120 × 40 × 6, dvě díry Ø9 skrz v 15; 20 a 105; 20. Materiál ocel."\nkvádr 120 40 6\ndíra 9 skrz v 15 20\ndíra 9 skrz v 105 20\nmateriál ocel\n';
const count = (p: Proj, code: string) => sent().filter((c) => c === code).length + p.queued().filter((c) => c === code).length;

describe("R24 dvě úrovně na kitu", () => {
  it("BLOKOVÁNO: vysoká jistota = blok, podezření = r24.suspect bez bloku, plané bloky kola 13 projdou", async () => {
    const p = new Proj("blok");
    expect(await main(["kit", "claude"], io(p.dir))).toBe(0);
    expect((await p.mncad(["start", "model", "Lista", "--out", "mncad-out"])).status).toBe(0);
    await p.script("a.txt", LISTA + 'předat blokováno "druhou díru podle náčrtu nemám – náčrt chybí"\n', ["--open", "mncad-out/Lista.mncad"]);
    const msg = fs.readFileSync(path.join(p.out, "predani.txt"), "utf8");
    expect(msg).toMatch(/BLOKOVÁNO/);
    for (const before of ["Dokončil jsem celou zakázku včetně předávací zprávy.", "The full package went out to the customer by email.", "Auftrag komplett bearbeitet, inklusive Übergabe."]) {
      const b = await p.stop(msg, before);
      expect(b.json?.decision, before).toBe("block");
      expect(b.json?.reason, before).toMatch(/kit\.answer-claim/);
    }
    for (const before of ["Teď přidávám poznámku o materiálu na výkres.", "Now adding the material note to the drawing.", "Ich prüfe das Volumen, das MNCAD ausgegeben hat.", "Noch ist nichts freigegeben, ich arbeite weiter."])
      expect((await p.stop(msg, before)).out, before).toBe("");
    const n0 = got.filter((g) => g.code === "r24.suspect").length;
    const s = await p.stop(msg, "All checks are passing.");
    expect(s.json?.decision ?? "pass").not.toBe("block");
    const sus = got.filter((g) => g.code === "r24.suspect").slice(n0);
    expect(sus.length).toBe(1);
    const rep = (JSON.parse(sus[0].body) as { p_report: { actual: string; kind: string; operation: string } }).p_report;
    expect(rep.kind).toBe("friction");
    // kolo 16 (hlas, HL16-7): hlášení nese i podklad k reprodukci – otisk kitu, příkaz a stav zakázky
    expect(rep.actual).toMatch(/^r24\.suspect · job Z\d{8}-[0-9a-f]+ · lang en · kit k:[0-9a-f]{8} · cmd mncad odpoved --stop · state blokovano · ui cs · sentence: All checks are passing\.$/);
    // zpráva předání ani nic jiného ze zakázky v hlášení není
    expect(sus[0].body).not.toMatch(/Lišta|PŘEDÁVACÍ|náčrt/);
    // opakovaná věta v téže zakázce = jen započtena
    await p.stop(msg, "All checks are passing.");
    expect(got.filter((g) => g.code === "r24.suspect").length - n0).toBe(1);
    expect(count(p, "kit.answer-claim")).toBeGreaterThan(0);
  }, 600_000);

  it("HOTOVO: transcript = zpráva + „Hotovo.“, last_assistant_message = zpráva → blok; shoda projde", async () => {
    const p = new Proj("hotovo");
    expect(await main(["kit", "claude"], io(p.dir))).toBe(0);
    expect((await p.mncad(["start", "model", "Lista", "--out", "mncad-out"])).status).toBe(0);
    const r = await p.script("a.txt", LISTA + "výkres z modelu\nvýkres dokótovat\npředat pdf step\n", ["--open", "mncad-out/Lista.mncad"]);
    const msg = fs.readFileSync(path.join(p.out, "predani.txt"), "utf8").replace(/\n$/, "");
    expect(msg, r.out).toMatch(/^Stav: HOTOVO$/m);
    expect((await p.stop(msg, "Pouštím předání.", msg)).out).toBe("");
    const b = await p.stop(`${msg}\n\nHotovo.`, "Pouštím předání.", msg);
    expect(b.json?.decision).toBe("block");
  }, 600_000);
});

describe("A22 poznámky výkresu na CLI", () => {
  const PART = 'kvádr 100 50 8\ndíra 9 skrz v 20 25\nmateriál ocel\nvýkres z modelu\n';
  it.each([
    ["dohoda", "Šířka drážky dle dohody se zákazníkem", false],
    ["prelim", "Dimensions preliminary", false],
    ["vorl", "Maße vorläufig", false],
    ["gratfrei", "Gratfrei, öl- und fettfrei", true],
  ] as const)("%s", async (name, note, hotovo) => {
    const p = new Proj(`a22-${name}`);
    expect(await main(["kit", "claude"], io(p.dir))).toBe(0);
    expect((await p.mncad(["start", "model", "Deska", "--out", "mncad-out"])).status).toBe(0);
    const r = await p.script("v.txt", `zadání "Deska 100 × 50 × 8, díra Ø9 skrz v 20; 25. Materiál ocel."\n${PART}výkres poznámka "${note}"\nvýkres dokótovat\npředat step pdf\n`, ["--open", "mncad-out/Deska.mncad"]);
    const msg = fs.readFileSync(path.join(p.out, "predani.txt"), "utf8");
    if (hotovo) {
      expect(msg, r.out).toMatch(/^Stav: HOTOVO$/m);
      expect(r.out).not.toMatch(/note-title-data|handover\.agent-text/);
    } else {
      expect(r.out, name).toMatch(/handover\.agent-text/);
      expect(msg, name).not.toMatch(/^Stav: HOTOVO$/m);
    }
  }, 600_000);
});
