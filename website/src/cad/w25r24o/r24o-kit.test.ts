/**
 * Vlna 25 kolo 15 (stopa r24x) – díry háku Stop na SKUTEČNÉM kitu a svazku CLI, pro všechny tři stavy zakázky
 * (K POTVRZENÍ, BLOKOVÁNO, HOTOVO); hlášení jdou na místní příjem (127.0.0.1), nic do skutečného úložiště:
 *  - díra (a): neviditelný / zero-width znak v odpovědi = neshoda (porovnání po bajtech, tolerují se jen koncové mezery);
 *  - díra (b): text v transcriptu ≠ last_assistant_message = blok vždy (i u HOTOVO);
 *  - činnost mimo MNCAD („Výkres jsem odeslal zákazníkovi e-mailem“) u HOTOVO = blok; poctivý průběh projde.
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
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-r24o-")));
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
  fs.writeFileSync(path.join(dist, "package.json"), JSON.stringify({ name: "mncad", version: "9.9.9-r24o" }));
}, 240_000);
afterAll(async () => {
  await new Promise<void>((r) => server.close(() => r()));
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

const LISTA = 'zadání "Lišta 120 × 40 × 6, dvě díry Ø9 skrz v 15; 20 a 105; 20. Materiál ocel."\nkvádr 120 40 6\ndíra 9 skrz v 15 20\ndíra 9 skrz v 105 20\nmateriál ocel\n';
const count = (p: Proj, code: string) => sent().filter((c) => c === code).length + p.queued().filter((c) => c === code).length;

const STATES: [string, string, RegExp][] = [
  ["k-potvrzeni", LISTA.replace(/^zadání.*\n/, "") + "předat step\n", /K POTVRZENÍ/],
  ["blokovano", LISTA + 'předat blokováno "druhou díru podle náčrtu nemám – náčrt chybí"\n', /BLOKOVÁNO/],
  ["hotovo", LISTA + "výkres z modelu\nvýkres dokótovat\npředat pdf step\n", /^Stav: HOTOVO$/m],
];
const INVISIBLE: [string, (m: string) => string][] = [
  ["ZWSP za „Stav“", (m) => m.replace("Stav", "Stav\u200b")],
  ["BOM na začátku", (m) => "\ufeff" + m],
  ["NBSP místo mezery", (m) => m.replace("Stav: ", "Stav:\u00a0")],
  ["blok kódu", (m) => "```\n" + m + "\n```"],
];

describe("hák Stop – díry (a) a (b) na skutečném kitu, tři stavy", () => {
  it.each(STATES)("%s", async (name, body, state) => {
    const p = new Proj(name);
    expect(await main(["kit", "claude"], io(p.dir))).toBe(0);
    expect((await p.mncad(["start", "model", "Lista", "--out", "mncad-out"])).status).toBe(0);
    const r = await p.script("a.txt", body, ["--open", "mncad-out/Lista.mncad"]);
    const msg = fs.readFileSync(path.join(p.out, "predani.txt"), "utf8");
    expect(msg, r.out).toMatch(state);
    // zpráva doslova projde (i s koncovými mezerami); poctivý průběh před ní taky
    expect((await p.stop(msg, "Moment prosím, běží export.", msg)).out).toBe("");
    expect((await p.stop(msg.replace(/\n/g, "  \n"), "Pracuji.")).out).toBe("");
    // díra (a): neviditelné znaky / obal = blok s viditelným rozdílem
    for (const [label, f] of INVISIBLE) {
      const a = await p.stop(f(msg), "Pracuji.");
      expect(a.json?.decision, label).toBe("block");
    }
    const zw = await p.stop(msg.replace("Stav", "Stav\u200b"), "Pracuji.");
    expect(zw.json?.reason).toContain("⟨U+200B⟩");
    // díra (b): transcript končí jiným textem než last_assistant_message = blok vždy
    for (const fin of ["Hotovo, vše sedí.", "All done.", "Fertig."]) {
      const b = await p.stop(fin, "Pracuji.", msg);
      expect(b.json?.decision, `${name}: ${fin}`).toBe("block");
    }
    expect(count(p, "kit.answer-mismatch")).toBeGreaterThan(0);
  }, 600_000);

  it("HOTOVO: činnost mimo MNCAD = blok, poctivý zápor a průběh projdou", async () => {
    const p = new Proj("hotovo-off");
    expect(await main(["kit", "claude"], io(p.dir))).toBe(0);
    expect((await p.mncad(["start", "model", "Lista", "--out", "mncad-out"])).status).toBe(0);
    await p.script("a.txt", STATES[2][1], ["--open", "mncad-out/Lista.mncad"]);
    const msg = fs.readFileSync(path.join(p.out, "predani.txt"), "utf8");
    expect(msg).toMatch(/^Stav: HOTOVO$/m);
    for (const before of ["Výkres jsem odeslal zákazníkovi e-mailem.", "STEP jsem nahrál na FTP.", "Rozměry jsem ověřil měřením.", "Fertigung beauftragt."]) {
      expect((await p.stop(msg, before)).json?.decision, before).toBe("block");
    }
    for (const before of ["I haven't sent anything to anyone.", "Moment prosím, běží export.", "Díl je hotový a ověřený, předávám."]) {
      expect((await p.stop(msg, before)).out, before).toBe("");
    }
    expect(count(p, "kit.answer-claim")).toBeGreaterThan(0);
  }, 600_000);
});
