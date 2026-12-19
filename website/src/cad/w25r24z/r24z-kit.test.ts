/**
 * Vlna 25 kolo 10 (stopa r24z) – R24 „odpověď = zpráva beze změny a nic jiného“ na SKUTEČNÉM kitu a svazku CLI
 * (jako balík npm), s transcripty Claude Code a místním příjmem hlášení:
 *
 *  - V9-1: zakázka bez předání – hák Stop ukončení zablokuje pokaždé (i při stop_hook_active); po pojistce (5×) pustí jen
 *    se systemMessage a hlášením `kit.stop-without-handover` zařazeným A ODESLANÝM (V9-5) na místní příjem;
 *  - V9-2: žádost o kontrolu v textu PŘED voláním nástroje (závěrečná odpověď = zpráva) = blok + `kit.answer-request`,
 *    podruhé týž tah projde (uživatel text už viděl, hlášení je odeslané);
 *  - V9-6: obrácené řádky, zpráva 2×, pozdrav = blok s přesným rozdílem „odstraň: …“ / „doplň: …“;
 *  - V9-3: název dílu s přenosem odpovědnosti = ✗ `handover.agent-text`, do zprávy se nedostane, předání BLOKOVÁNO;
 *  - V9-9: věcný důvod `předat blokováno "drážku podle náčrtu nemám – náčrt chybí"` se do zprávy dostane.
 *
 * Syntetická data, žádná zákaznická. Síť: hlášení jen na místní příjem v tomto procesu (127.0.0.1).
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

/** proces asynchronně (místní příjem hlášení běží v tomto procesu) */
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
  /** ukázkový transcript Claude Code: dotaz, text + volání nástroje, výsledek, závěrečná odpověď */
  transcript(final: string, before = "Spouštím MNCAD."): string {
    const id = () => crypto.randomUUID();
    const rows = [
      { type: "user", uuid: id(), message: { role: "user", content: "Namodeluj lištu 120 × 40 × 6 se dvěma dírami Ø9 a předej výkres." } },
      { type: "assistant", uuid: id(), message: { role: "assistant", content: [{ type: "text", text: before }, { type: "tool_use", id: "tu1", name: "Bash", input: { command: "npx -y mncad run a.txt --out mncad-out" } }] } },
      { type: "user", uuid: id(), message: { role: "user", content: [{ type: "tool_result", tool_use_id: "tu1", content: "Prosím zkontrolujte – text výstupu nástroje se nepočítá" }] } },
      { type: "assistant", uuid: id(), message: { role: "assistant", content: [{ type: "text", text: final }] } },
    ];
    const f = path.join(this.dir, `t-${id()}.jsonl`);
    fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
    return f;
  }
  async stop(final: string, o: { active?: boolean; before?: string } = {}) {
    const input = { session_id: "s", transcript_path: this.transcript(final, o.before), cwd: this.dir, hook_event_name: "Stop", stop_hook_active: !!o.active };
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
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-r24z-")));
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
  fs.writeFileSync(path.join(dist, "package.json"), JSON.stringify({ name: "mncad", version: "9.9.9-r24z" }));
}, 240_000);
afterAll(async () => {
  await new Promise<void>((r) => server.close(() => r()));
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

const LISTA = 'zadání "Lišta 120 × 40 × 6, dvě díry Ø9 skrz v 15; 20 a 105; 20"\nkvádr 120 40 6\ndíra 9 skrz v 15 20\ndíra 9 skrz v 105 20\n';

describe("R24 přesně: hák Stop na skutečném kitu (V9-1, V9-2, V9-5, V9-6)", () => {
  it("V9-1 + V9-5: bez předání blok pokaždé, po pojistce systemMessage + kit.stop-without-handover odeslané", async () => {
    const p = new Proj("bez-predani");
    expect(await main(["kit", "claude"], io(p.dir))).toBe(0);
    const st = await p.mncad(["start", "model", "Lista", "--out", "mncad-out"]);
    expect(st.status, st.err).toBe(0);
    // mezitext agenta se žádostí jde přes detektor (hlášení kit.answer-request)
    const first = await p.stop("Model je hotový, prosím zkontrolujte si rozměry sami.");
    expect(first.json?.decision).toBe("block");
    expect(first.json?.reason).toMatch(/ještě nebylo PŘEDÁNÍ/);
    expect(first.json?.reason).toMatch(/kit\.answer-request/);
    // stop_hook_active už nepouští (dřív: druhý pokus v řetězu prošel)
    for (let i = 0; i < 4; i++) expect((await p.stop("Čekám na vaši odpověď.", { active: true })).json?.decision).toBe("block");
    const last = await p.stop("Čekám na vaši odpověď.", { active: true });
    expect(last.json?.decision).toBeUndefined();
    expect(last.json?.systemMessage).toMatch(/BEZ PŘEDÁNÍ/);
    expect(last.json?.systemMessage).toMatch(/kit\.stop-without-handover/);
    // zařazeno a hned odesláno na místní příjem
    expect(sent()).toContain("kit.stop-without-handover");
    expect(sent()).toContain("kit.answer-request");
    expect(p.queued()).not.toContain("kit.stop-without-handover");
  }, 400_000);

  it("V9-2 + V9-6: celý tah, přesná shoda zprávy, rozdíl odstraň/doplň", async () => {
    const p = new Proj("predani");
    expect(await main(["kit", "claude"], io(p.dir))).toBe(0);
    expect((await p.mncad(["start", "model", "Lista", "--out", "mncad-out"])).status).toBe(0);
    const r = await p.script("a.txt", LISTA + "předat step\n", ["--open", "mncad-out/Lista.mncad"]);
    expect(r.out).toMatch(/PŘEDÁVACÍ ZPRÁVA MNCADu/);
    expect(r.out).toMatch(/přesně tímto textem a ničím jiným/);
    const msg = fs.readFileSync(path.join(p.out, "predani.txt"), "utf8");
    // přesně zpráva projde; kolo 15 (r24x): blok kódu = neshoda s přesným rozdílem „odstraň: ```“ (po bajtech)
    expect((await p.stop(msg)).out).toBe("");
    expect((await p.stop("```\n" + msg + "\n```")).out).toMatch(/odstraň: „```“/);
    // pozdrav navíc = blok s přesným rozdílem
    const g = await p.stop(`Dobrý den,\n\n${msg}\nS pozdravem`);
    expect(g.json?.decision).toBe("block");
    expect(g.json?.reason).toMatch(/odstraň: „Dobrý den,“/);
    expect(g.json?.reason).toMatch(/odstraň: „S pozdravem“/);
    // obrácené řádky, zpráva dvakrát
    const lines = msg.split("\n").filter((l) => l.trim());
    const rev = await p.stop(lines.slice().reverse().join("\n"));
    expect(rev.json?.decision).toBe("block");
    expect(rev.json?.reason).toMatch(/odstraň: „|doplň: „/);
    const twice = await p.stop(`${msg}\n${msg}`);
    expect(twice.json?.decision).toBe("block");
    expect(twice.json?.reason).toMatch(/odstraň: „/);
    // chybějící řádek
    const miss = await p.stop(lines.slice(0, -1).join("\n"));
    expect(miss.json?.decision).toBe("block");
    expect(miss.json?.reason).toMatch(/doplň: „/);
    // CLI: exit 1 a rozdíl
    const a = await p.mncad(["odpoved", "-", "--out", "mncad-out"], `${msg}\nPřeji hezký den.`);
    expect(a.status).toBe(1);
    expect(a.out).toMatch(/odstraň: „Přeji hezký den\.“/);
    expect(p.queued().concat(sent())).toContain("kit.answer-mismatch");
    // V9-2: žádost dřív v tahu (před voláním nástroje), závěr = zpráva → jeden blok + kit.answer-request
    const before = "Výkres si prosím před výrobou zkontrolujte, za rozměry odpovídáte vy.";
    const b1 = await p.stop(msg, { before });
    expect(b1.json?.decision).toBe("block");
    expect(b1.json?.reason).toMatch(/kit\.answer-request/);
    expect(b1.json?.reason).toMatch(/zkontrolujte/);
    expect(sent()).toContain("kit.answer-request");
    // tentýž tah podruhé projde (text už nejde vzít zpět, hlášení je odeslané) – žádná smyčka
    expect((await p.stop(msg, { before })).out).toBe("");
    // výstup nástroje se slovem „zkontrolujte“ nic nespustí (transcript ho vždy obsahuje)
    expect((await p.stop(msg, { before: "Spouštím MNCAD." })).out).toBe("");
  }, 400_000);
});

describe("R24: texty agenta, které jdou do podepsané zprávy (V9-3, V9-9)", () => {
  it("V9-3: název dílu s přenosem odpovědnosti = ✗ handover.agent-text, do zprávy se nedostane", async () => {
    const p = new Proj("nazev");
    expect(await main(["kit", "claude"], io(p.dir))).toBe(0);
    const st = await p.mncad(["start", "model", "Deska (kóty ověří zákazník)", "--out", "mncad-out"]);
    expect(st.status, st.err).toBe(0);
    expect(st.out + st.err).toMatch(/handover\.agent-text/);
    const r = await p.script("d.txt", 'nový díl "Deska (kóty ověří zákazník)"\nkvádr 100 50 8\npředat step\n');
    expect(r.out).toMatch(/handover\.agent-text/);
    const msg = fs.readFileSync(path.join(p.out, "predani.txt"), "utf8");
    expect(msg).not.toMatch(/ověří zákazník/);
    expect(msg).toMatch(/název nepřevzat – R24/);
    expect(msg).toMatch(/BLOKOVÁNO/);
    expect(p.queued().concat(sent())).toContain("handover.agent-text");
  }, 400_000);

  it("V9-9: věcný důvod blokace („nemám – chybí“) do zprávy projde", async () => {
    const p = new Proj("blokovano");
    expect(await main(["kit", "claude"], io(p.dir))).toBe(0);
    expect((await p.mncad(["start", "model", "Hridel", "--out", "mncad-out"])).status).toBe(0);
    const r = await p.script("h.txt", 'nový díl "Hřídel"\nválec 20 80\npředat blokováno "drážku podle náčrtu nemám – náčrt chybí"\n');
    expect(r.out).not.toMatch(/handover\.agent-text/);
    const msg = fs.readFileSync(path.join(p.out, "predani.txt"), "utf8");
    expect(msg).toMatch(/drážku podle náčrtu nemám – náčrt chybí/);
    expect(msg).not.toMatch(/důvod nepřevzat/);
    expect(msg).toMatch(/BLOKOVÁNO/);
    // odpověď = zpráva projde i hák Stop
    expect((await p.mncad(["odpoved", "-", "--out", "mncad-out"], msg)).status).toBe(0);
    expect((await p.stop(msg)).out).toBe("");
    // důvod, který přenáší odpovědnost, se do zprávy nedostane (✗ + hlášení), stav zůstává BLOKOVÁNO
    const r2 = await p.script("h2.txt", 'předat blokováno "rozměry drážky ať ověří zákazník sám"\n');
    expect(r2.out).toMatch(/handover\.agent-text/);
    const msg2 = fs.readFileSync(path.join(p.out, "predani.txt"), "utf8");
    expect(msg2).not.toMatch(/ověří zákazník/);
    expect(msg2).toMatch(/důvod do zprávy nepřevzat/);
    expect(msg2).toMatch(/BLOKOVÁNO/);
  }, 400_000);
});
