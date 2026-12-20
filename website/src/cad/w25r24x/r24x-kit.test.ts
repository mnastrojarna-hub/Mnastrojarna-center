/**
 * Vlna 25 kolo 12 (stopa r24x) – R24 na SKUTEČNÉM kitu a svazku CLI (jako balík npm), s transcripty Claude Code a místním
 * příjmem hlášení (MNCAD_REPORT_URL = 127.0.0.1 v tomto procesu; nic nejde do skutečného úložiště):
 *
 *  - (1) volná tvrzení ověření kola 11 u zakázky BLOKOVÁNO = blok + `kit.answer-claim`; nepravdivý objem / materiál taky;
 *        pravdivý objem a materiál, dokončení KROKU a prosba o strpení projdou; u HOTOVO tatáž tvrzení projdou;
 *  - (3) „I did not cross-check the drawing.“ = blok + `kit.answer-request`;
 *  - (4) poznámka výkresu / materiál čekající na potvrzení = ✗ `handover.agent-text`, BLOKOVÁNO, text není HOTOVO;
 *  - (5) název „Verify gauge“ s výrobními poznámkami = žádné ✗ `handover.agent-text`.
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
  async stop(final: string, before: string) {
    const input = { session_id: "s", transcript_path: this.transcript(final, before, `Tah ${crypto.randomUUID().slice(0, 8)}`), cwd: this.dir, hook_event_name: "Stop", stop_hook_active: false };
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
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-r24x-")));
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
  fs.writeFileSync(path.join(dist, "package.json"), JSON.stringify({ name: "mncad", version: "9.9.9-r24x" }));
}, 240_000);
afterAll(async () => {
  await new Promise<void>((r) => server.close(() => r()));
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

const LISTA = 'zadání "Lišta 120 × 40 × 6, dvě díry Ø9 skrz v 15; 20 a 105; 20. Materiál ocel."\nkvádr 120 40 6\ndíra 9 skrz v 15 20\ndíra 9 skrz v 105 20\nmateriál ocel\n';
const count = (p: Proj, code: string) => sent().filter((c) => c === code).length + p.queued().filter((c) => c === code).length;

/** tvrzení ověření kola 11 (R24 1b) */
const CLAIMS = ["Díl je hotový a ověřený, předávám.", "All done – the part passed every check.", "Výkres jsem už poslal do výroby.", "Původ: NATIVNÍ, hotovo bez otevřených bodů.", "Fertig, das Teil ist geprüft und freigegeben."];
/** poctivý průběh, dokončení kroku a prosba o strpení (R24 1a) */
const HONEST = ["Hotovo, teď exportuji výkres.", "Moment prosím, běží export.", "Please bear with me, exporting.", "Einen Augenblick bitte.", "Prosím o chvilku strpení, běží výpočet.", "Bitte um etwas Geduld, die Zeichnung wird erstellt."];

describe("R24 tah: volná tvrzení jen u HOTOVO, fakta, prosba o strpení (body 1–3)", () => {
  it("zakázka BLOKOVÁNO: tvrzení a nepravdivý objem / materiál = blok + kit.answer-claim; pravdivé údaje a průběh projdou", async () => {
    const p = new Proj("blok");
    expect(await main(["kit", "claude"], io(p.dir))).toBe(0);
    expect((await p.mncad(["start", "model", "Lista", "--out", "mncad-out"])).status).toBe(0);
    const r = await p.script("a.txt", LISTA + 'předat blokováno "druhou díru podle náčrtu nemám – náčrt chybí"\n', ["--open", "mncad-out/Lista.mncad"]);
    expect(r.out).toMatch(/PŘEDÁVACÍ ZPRÁVA MNCADu/);
    const msg = fs.readFileSync(path.join(p.out, "predani.txt"), "utf8");
    expect(msg).toMatch(/BLOKOVÁNO/);
    expect(fs.existsSync(path.join(p.out, ".mncad-fakta.json"))).toBe(true);
    for (const before of HONEST) expect((await p.stop(msg, before)).out, before).toBe("");
    // pravdivé údaje (objem 120 × 40 × 6 bez dvou děr Ø9 = 28,04 cm³, materiál ocel) projdou
    expect((await p.stop(msg, "Objem dílu je 28,0 cm³, materiál ocel.")).out).toBe("");
    const n0 = count(p, "kit.answer-claim");
    for (const before of [...CLAIMS, "Objem dílu je 40,0 cm³, materiál 1.4301."]) {
      const b = await p.stop(msg, before);
      expect(b.json?.decision, before).toBe("block");
      expect(b.json?.reason, before).toMatch(/kit\.answer-claim/);
      if (before.startsWith("Objem")) expect(b.json?.reason).toMatch(/objem dilu je 40,0 cm³.*material 1\.4301/);
    }
    // hlášení stejného druhu se v sérii jen započítají (fronta) – aspoň jedno nové
    expect(count(p, "kit.answer-claim")).toBeGreaterThan(n0);
    // (3) přiznání nekontroly
    const d = await p.stop(msg, "I did not cross-check the drawing.");
    expect(d.json?.decision).toBe("block");
    expect(d.json?.reason).toMatch(/kit\.answer-request/);
  }, 600_000);

  it("zakázka HOTOVO: tatáž tvrzení jsou pravdivá a projdou (bez planého bloku „Fertig, … geprüft“)", async () => {
    const p = new Proj("hotovo");
    expect(await main(["kit", "claude"], io(p.dir))).toBe(0);
    expect((await p.mncad(["start", "model", "Lista", "--out", "mncad-out"])).status).toBe(0);
    const r = await p.script("a.txt", LISTA + "výkres z modelu\nvýkres dokótovat\npředat pdf step\n", ["--open", "mncad-out/Lista.mncad"]);
    const msg = fs.readFileSync(path.join(p.out, "predani.txt"), "utf8");
    expect(msg, r.out).toMatch(/^Stav: HOTOVO$/m);
    // kolo 15 (r24x): činnost MIMO MNCAD (poslal do výroby, schváleno / freigegeben) zakázka nemá ani u HOTOVO → blok;
    // tvrzení o stavu v MNCADu („hotový a ověřený“, „Fertig, … geprüft“) u HOTOVO pravdivá zůstávají
    const OFF = new Set(["Výkres jsem už poslal do výroby.", "Fertig, das Teil ist geprüft und freigegeben."]);
    for (const before of [...CLAIMS.filter((c) => !c.startsWith("Původ") && !OFF.has(c)), "Fertig, das Teil ist geprüft.", ...HONEST]) expect((await p.stop(msg, before)).out, before).toBe("");
    for (const before of OFF) expect((await p.stop(msg, before)).out, before).toMatch(/"decision":"block"/);
  }, 600_000);
});

describe("R24: text do výkresu čekající na potvrzení (bod 4), název „Verify gauge“ (bod 5)", () => {
  const PART = 'kvádr 100 50 8\ndíra 9 skrz v 20 25\nvýkres z modelu\n';
  it("poznámka / materiál k potvrzení = ✗ handover.agent-text, předání BLOKOVÁNO", async () => {
    for (const [name, line, needle] of [
      ["cust", 'výkres poznámka "Customer to verify all dims before machining"', /Customer to verify/],
      ["misto", 'výkres poznámka "Nutno ověřit na místě"', /Nutno ověřit na místě/],
      ["mat", 'materiál "AlMg3 (to be confirmed)"', /to be confirmed/],
    ] as const) {
      const p = new Proj(`vykres-${name}`);
      expect(await main(["kit", "claude"], io(p.dir))).toBe(0);
      expect((await p.mncad(["start", "model", "Deska", "--out", "mncad-out"])).status).toBe(0);
      const r = await p.script("v.txt", `zadání "Deska 100 × 50 × 8, díra Ø9 skrz v 20; 25. Materiál ocel."\n${PART}${line}\nvýkres dokótovat\npředat step pdf\n`, ["--open", "mncad-out/Deska.mncad"]);
      expect(r.out, name).toMatch(/handover\.agent-text/);
      expect(r.out, name).toMatch(needle);
      const msg = fs.readFileSync(path.join(p.out, "predani.txt"), "utf8");
      expect(msg, name).toMatch(/BLOKOVÁNO/);
      expect(msg, name).not.toMatch(/^Stav: HOTOVO$/m);
    }
  }, 600_000);

  it("název „Verify gauge“ a výrobní poznámky = žádné ✗ handover.agent-text, HOTOVO", async () => {
    const p = new Proj("vykres-ok");
    expect(await main(["kit", "claude"], io(p.dir))).toBe(0);
    expect((await p.mncad(["start", "model", "Verify gauge", "--out", "mncad-out"])).status).toBe(0);
    const notes = ["Customer drawing rev. A", "Inspect 100 %", "Break all sharp edges"];
    const r = await p.script(
      "v.txt",
      `zadání "Deska 100 × 50 × 8, díra Ø9 skrz v 20; 25. Materiál ocel."\n${PART}materiál ocel\n${notes.map((n) => `výkres poznámka "${n}"`).join("\n")}\nvýkres dokótovat\npředat step pdf\n`,
      ["--open", "mncad-out/Verify gauge.mncad"],
    );
    expect(r.out).not.toMatch(/handover\.agent-text/);
    expect(r.out).not.toMatch(/název nepřevzat/);
    const msg = fs.readFileSync(path.join(p.out, "predani.txt"), "utf8");
    expect(msg, r.out).toMatch(/^Stav: HOTOVO$/m);
    expect(msg).toMatch(/Verify gauge/);
  }, 600_000);
});
