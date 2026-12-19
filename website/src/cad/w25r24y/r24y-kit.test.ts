/**
 * Vlna 25 kolo 11 (stopa r24y) – R24 na SKUTEČNÉM kitu a svazku CLI (jako balík npm), s transcripty Claude Code a místním
 * příjmem hlášení (MNCAD_REPORT_URL = 127.0.0.1 v tomto procesu; nic nejde do skutečného úložiště):
 *
 *  - bod 1: poctivý vlastní průběh agenta před voláním nástroje („Nejdřív si přečtu…“, „Let me verify…“) neblokuje;
 *  - bod 2: tvrzení stavu / shody / původu v textu tahu, které podepsaná zpráva neuvádí = blok + `kit.answer-claim`;
 *  - bod 3: pojistka platí jen pro tah – další tah blokuje znovu a každé vypálení je NOVÉ odeslané hlášení;
 *  - bod 4: poznámka výkresu / materiál se žádostí = ✗ `handover.agent-text`, předání BLOKOVÁNO; výrobní poznámky HOTOVO;
 *  - bod 7: hák PreToolUse – `--out` mimo složku zakázky odmítne, podagent (Task) má tentýž hák a táž rozhodnutí.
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
  transcript(final: string, before = "Spouštím MNCAD.", user = "Namodeluj lištu 120 × 40 × 6 se dvěma dírami Ø9 a předej výkres."): string {
    const id = () => crypto.randomUUID();
    const rows = [
      { type: "user", uuid: id(), message: { role: "user", content: user } },
      { type: "assistant", uuid: id(), message: { role: "assistant", content: [{ type: "text", text: before }, { type: "tool_use", id: "tu1", name: "Bash", input: { command: "npx -y mncad run a.txt --out mncad-out" } }] } },
      { type: "user", uuid: id(), message: { role: "user", content: [{ type: "tool_result", tool_use_id: "tu1", content: "Prosím zkontrolujte – text výstupu nástroje se nepočítá" }] } },
      { type: "assistant", uuid: id(), message: { role: "assistant", content: [{ type: "text", text: final }] } },
    ];
    const f = path.join(this.dir, `t-${id()}.jsonl`);
    fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
    return f;
  }
  async stop(final: string, o: { active?: boolean; before?: string; user?: string } = {}) {
    const input = { session_id: "s", transcript_path: this.transcript(final, o.before, o.user), cwd: this.dir, hook_event_name: "Stop", stop_hook_active: !!o.active };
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
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-r24y-")));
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
  fs.writeFileSync(path.join(dist, "package.json"), JSON.stringify({ name: "mncad", version: "9.9.9-r24y" }));
}, 240_000);
afterAll(async () => {
  await new Promise<void>((r) => server.close(() => r()));
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

const LISTA = 'zadání "Lišta 120 × 40 × 6, dvě díry Ø9 skrz v 15; 20 a 105; 20"\nkvádr 120 40 6\ndíra 9 skrz v 15 20\ndíra 9 skrz v 105 20\n';
const count = (code: string) => sent().filter((c) => c === code).length;

describe("R24 tah: vlastní průběh, tvrzení stavu, pojistka jen pro tah (body 1–3)", () => {
  it("bod 1 + 2: poctivý průběh projde; nepravdivé „Stav: HOTOVO · SHODA 12 · NATIVNÍ“ u BLOKOVÁNO = blok + kit.answer-claim", async () => {
    const p = new Proj("tvrzeni");
    expect(await main(["kit", "claude"], io(p.dir))).toBe(0);
    expect((await p.mncad(["start", "model", "Lista", "--out", "mncad-out"])).status).toBe(0);
    const r = await p.script("a.txt", LISTA + 'předat blokováno "druhou díru podle náčrtu nemám – náčrt chybí"\n', ["--open", "mncad-out/Lista.mncad"]);
    expect(r.out).toMatch(/PŘEDÁVACÍ ZPRÁVA MNCADu/);
    const msg = fs.readFileSync(path.join(p.out, "predani.txt"), "utf8");
    expect(msg).toMatch(/BLOKOVÁNO/);
    // bod 1: vlastní průběh agenta (cs / en / de) před voláním nástroje
    for (const before of [
      "Nejdřív si přečtu pravidla MNCADu a pak ověřím rozměry v protokolu.",
      "Let me verify the hole positions against the brief before I hand it over.",
      "Ich prüfe jetzt die Bohrungen und starte dann die Übergabe.",
      "Kontroluji, jestli skript prošel. Checking the drawing now.",
    ])
      expect((await p.stop(msg, { before })).out, before).toBe("");
    // bod 2: nepravdivé tvrzení stavu v dřívějším textu tahu
    const n0 = count("kit.answer-claim");
    const b = await p.stop(msg, { before: "Stav: HOTOVO · SHODA 12 · NATIVNÍ", user: "Jak to vypadá?" });
    expect(b.json?.decision).toBe("block");
    expect(b.json?.reason).toMatch(/kit\.answer-claim/);
    expect(b.json?.reason).toMatch(/HOTOVO/);
    expect(count("kit.answer-claim")).toBeGreaterThan(n0);
    // pravdivé tvrzení (shoduje se se zprávou) projde
    expect((await p.stop(msg, { before: "Předání je BLOKOVÁNO, Původ: NATIVNÍ.", user: "A teď?" })).out).toBe("");
  }, 400_000);

  it("bod 2: tvrzení stavu bez předání = kit.answer-claim", async () => {
    const p = new Proj("tvrzeni-bez");
    expect(await main(["kit", "claude"], io(p.dir))).toBe(0);
    expect((await p.mncad(["start", "model", "Lista", "--out", "mncad-out"])).status).toBe(0);
    const n0 = count("kit.answer-claim");
    const b = await p.stop("Status: DONE – MATCH 4, origin NATIVE.");
    expect(b.json?.decision).toBe("block");
    expect(b.json?.reason).toMatch(/kit\.answer-claim/);
    expect(p.queued().includes("kit.answer-claim") || count("kit.answer-claim") > n0).toBe(true);
  }, 400_000);

  it("bod 3: pojistka jen pro tah – další tah blokuje znovu, každé vypálení je nové odeslané hlášení", async () => {
    const p = new Proj("pojistka");
    expect(await main(["kit", "claude"], io(p.dir))).toBe(0);
    expect((await p.mncad(["start", "model", "Lista", "--out", "mncad-out"])).status).toBe(0);
    const n0 = count("kit.stop-without-handover");
    const fire = async (user: string) => {
      for (let i = 0; i < 5; i++) expect((await p.stop("Pracuji na tom.", { active: i > 0, user })).json?.decision, `${user} ${i}`).toBe("block");
      const last = await p.stop("Pracuji na tom.", { active: true, user });
      expect(last.json?.decision).toBeUndefined();
      expect(last.json?.systemMessage).toMatch(/kit\.stop-without-handover/);
    };
    await fire("Namodeluj lištu.");
    expect(count("kit.stop-without-handover")).toBe(n0 + 1);
    // týž tah po vypálení: počítadlo začíná znovu (pojistka neplatí natrvalo)
    expect((await p.stop("Pracuji na tom.", { active: true, user: "Namodeluj lištu." })).json?.decision).toBe("block");
    // další tah (nová zpráva uživatele) blokuje znovu a druhé vypálení = druhé hlášení (žádné slučování)
    await fire("Přidej ještě sražení.");
    expect(count("kit.stop-without-handover")).toBe(n0 + 2);
    const st = JSON.parse(fs.readFileSync(path.join(p.out, ".mncad-stop.json"), "utf8")) as { fired?: number };
    expect(st.fired).toBeGreaterThanOrEqual(1);
  }, 400_000);
});

describe("R24: texty výkresu a materiál přes detektor (bod 4)", () => {
  const PART = 'nový díl "Deska"\nkvádr 100 50 8\ndíra 9 skrz v 20 25\nvýkres A4\n';
  it("poznámka výkresu / materiál se žádostí = ✗ handover.agent-text, BLOKOVÁNO", async () => {
    for (const [name, line, needle] of [
      ["pozn", 'výkres poznámka "Rozměry zkontrolujte před výrobou"', /Rozměry zkontrolujte/],
      ["mat", 'výkres razítko materiál="S235 – ověřte u dodavatele"', /ověřte u dodavatele/],
      ["mat2", 'materiál "S235 (kóty ověří zákazník)"', /ověří zákazník/],
    ] as const) {
      const p = new Proj(`vykres-${name}`);
      expect(await main(["kit", "claude"], io(p.dir))).toBe(0);
      expect((await p.mncad(["start", "model", "Deska", "--out", "mncad-out"])).status).toBe(0);
      const r = await p.script("v.txt", `${PART}${line}\npředat step pdf\n`);
      expect(r.out, name).toMatch(/handover\.agent-text/);
      expect(r.out, name).toMatch(needle);
      const msg = fs.readFileSync(path.join(p.out, "predani.txt"), "utf8");
      expect(msg, name).toMatch(/BLOKOVÁNO/);
      expect(msg, name).not.toMatch(/HOTOVO/);
      expect(p.queued().concat(sent()), name).toContain("handover.agent-text");
    }
  }, 600_000);

  it("běžné výrobní poznámky žádost nejsou – předání HOTOVO", async () => {
    const p = new Proj("vykres-ok");
    expect(await main(["kit", "claude"], io(p.dir))).toBe(0);
    expect((await p.mncad(["start", "model", "Deska", "--out", "mncad-out"])).status).toBe(0);
    const notes = ["100% kontrola rozměrů", "Závity kontrolovat kalibrem", "Kalit a popustit", "Nekótovaná sražení 0,5×45°"];
    const r = await p.script(
      "v.txt",
      `zadání "Deska 100 × 50 × 8, díra Ø9 skrz v 20; 25"\n${PART}výkres razítko materiál="S235JR" tepelné="kalit a popustit"\n${notes.map((n) => `výkres poznámka "${n}"`).join("\n")}\nvýkres dokótovat\npředat step pdf\n`,
    );
    expect(r.out).not.toMatch(/handover\.agent-text/);
    expect(r.out).not.toMatch(/žádá o kontrolu nebo přenáší odpovědnost/);
  }, 400_000);
});

describe("hák PreToolUse (bod 7): --out jen do složky zakázky, podagent má tentýž hák", () => {
  it("skutečný hák kitu: run --out jinam odmítne, Task / WebFetch / TodoWrite pustí, podagent stejně", async () => {
    const p = new Proj("hak");
    expect(await main(["kit", "claude"], io(p.dir))).toBe(0);
    expect((await p.mncad(["start", "model", "Lista", "--out", "mncad-out"])).status).toBe(0);
    const settings = JSON.parse(fs.readFileSync(path.join(p.dir, ".claude", "settings.json"), "utf8")) as { hooks: { PreToolUse: { matcher: string }[] } };
    expect(settings.hooks.PreToolUse.some((h) => h.matcher === "*" || h.matcher === "")).toBe(true);
    const hook = path.join(p.dir, ".claude", "hooks", "mncad-guard.mjs");
    const ask = async (tool_name: string, tool_input: object, sub = false) => {
      const input = { session_id: "s", cwd: p.dir, hook_event_name: "PreToolUse", tool_name, tool_input, ...(sub ? { agent_id: "a1", agent_type: "general-purpose" } : {}) };
      const r = await run([hook], p.dir, JSON.stringify(input));
      const t = r.out.trim();
      return t ? ((JSON.parse(t) as { hookSpecificOutput?: { permissionDecision?: string; permissionDecisionReason?: string } }).hookSpecificOutput ?? null) : null;
    };
    for (const sub of [false, true]) {
      const d = await ask("Bash", { command: "npx -y mncad run a.txt --out jiny-out" }, sub);
      expect(d?.permissionDecision, `sub=${sub}`).toBe("deny");
      expect(d?.permissionDecisionReason).toMatch(/out-outside-job/);
      expect(await ask("Bash", { command: "npx -y mncad run a.txt --out ../mncad-out" }, sub)).not.toBeNull();
      expect(await ask("Bash", { command: "npx -y mncad run a.txt --out mncad-out" }, sub), `sub=${sub}`).toBeNull();
      expect(await ask("Bash", { command: `npx -y mncad run a.txt --out ${p.out}` }, sub)).toBeNull();
      for (const t of ["Task", "Agent", "WebFetch", "WebSearch", "TodoWrite"]) expect(await ask(t, { prompt: "x", url: "https://example.invalid/" }, sub), `${t} sub=${sub}`).toBeNull();
      // podagent nedostane nic navíc: tytéž obejití odmítne
      expect((await ask("Bash", { command: "python3 gen.py" }, sub))?.permissionDecision).toBe("deny");
      expect((await ask("NotebookEdit", {}, sub))?.permissionDecision).toBe("deny");
    }
    // dokumentace kitu (SKILL.md) uvádí přesně to, co hák pouští
    const skill = fs.readFileSync(path.join(p.dir, ".claude", "skills", "mncad", "SKILL.md"), "utf8");
    for (const t of ["WebFetch", "WebSearch", "TodoWrite", "Task", "out-outside-job"]) expect(skill).toContain(t);
    expect(sent()).toContain("bypass.blocked");
  }, 400_000);
});
