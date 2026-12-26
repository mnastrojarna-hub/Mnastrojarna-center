/**
 * Vlna 25, kolo 17 (stopa mcpd) – nálezy průzkumníka „agent“ (cizí agent přes MCP a CLI), SYNTETICKÁ geometrie:
 *  AG17-03 R23 u jedné skupiny děr a R9c druhé skupiny (není chyba – doklad: ⚠ neoznačené skupiny s uložením zůstává)
 *  AG17-04 řez + dokótovat: Chytré kóty po změně rozvržení nezdvojí vlastní kótu; rada ⚠ dim-duplicate nemaže tolerovanou
 *  AG17-05 MCP start ve složce s běžící zakázkou = pokračování (bez isError a bez hlášení); jiná složka → P vede k ní
 *  AG17-06 MCP run: protocol-full.txt ve výstupní složce + volba full (id kót aN)
 *  AG17-09 dokumentace R23 × hák Stop: otázka jen v předávací zprávě MNCADu
 * Síť: hlášení na zavřený místní port, stránka odkazů 127.0.0.1:9, bez úložiště odkazů.
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DrawingAnnotation } from "../types";
import { dupTolerated, dupVictim } from "./smart-dup";

const WEB = path.resolve(__dirname, "../../..");
const PUB = path.join(WEB, "public");
const pLine = (out: string) => [...out.matchAll(/^P .*$/gm)].pop()?.[0] ?? "";

let tmp = "";
let cli = "";
let dead = "";
async function freePort(): Promise<number> {
  const srv = net.createServer();
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", () => r()));
  const port = (srv.address() as net.AddressInfo).port;
  await new Promise<void>((r) => srv.close(() => r()));
  return port;
}
beforeAll(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-mcpd17-")));
  dead = `http://127.0.0.1:${await freePort()}`;
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  cli = path.join(tmp, "dist", "mncad.mjs");
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  await build.bundle({ outFile: cli });
  fs.cpSync(path.join(PUB, "cad", "agent-kit"), path.join(tmp, "dist", "agent-kit"), { recursive: true });
  fs.writeFileSync(path.join(tmp, "dist", "package.json"), JSON.stringify({ name: "mncad", version: "9.9.9-mcpd17" }));
}, 240_000);
afterAll(() => {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

const env = (): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = {
    ...process.env,
    MNCAD_WASM: path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm"),
    MNCAD_FONTS: path.join(PUB, "fonts"),
    MNCAD_REPORT_URL: `${dead}/`,
    MNCAD_ORIGIN: "http://127.0.0.1:9",
    MNCAD_LANG: "cs",
    HOME: path.join(tmp, "home"),
  };
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CLAUDE_PROJECT_DIR", "MNCAD_REPORT", "CI", "NODE_ENV", "MNCAD_E2E", "MNCAD_NO_REPORT"]) delete e[k];
  return e;
};
let n = 0;
const dir = (name: string) => {
  const d = path.join(tmp, `${name}-${++n}`);
  fs.mkdirSync(d, { recursive: true });
  return d;
};
const mncad = (cwd: string, args: string[], input?: string) => {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd, env: env(), encoding: "utf8", timeout: 400_000, ...(input !== undefined ? { input } : {}) });
  return { status: r.status, out: (r.stdout ?? "") + (r.stderr ?? "") };
};
const script = (P: string, name: string, lines: string[]) => fs.writeFileSync(path.join(P, name), lines.join("\n") + "\n");
const reportCodes = (outDir: string): string[] => {
  try {
    const q = JSON.parse(fs.readFileSync(path.join(outDir, "mncad-reports.json"), "utf8")) as { queue?: { request: { p_report: { code?: string } } }[] };
    return (q.queue ?? []).map((x) => x.request.p_report.code ?? "");
  } catch {
    return [];
  }
};

type Res = { text: string; isError: boolean };
async function mcp(cwd: string, calls: { name: string; arguments: Record<string, unknown> }[], out = "mncad-out"): Promise<Res[]> {
  const ch = spawn(process.execPath, [cli, "mcp", "--out", out], { cwd, env: env(), stdio: ["pipe", "pipe", "pipe"] });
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
      const m = JSON.parse(line) as { id: number };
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
  const res: Res[] = [];
  for (const c of calls) {
    const r = await rpc("tools/call", c);
    res.push({ text: r.result!.content.map((x) => x.text).join("\n"), isError: !!r.result!.isError });
  }
  ch.stdin.end();
  await new Promise((r) => ch.once("close", r));
  return res;
}

/* ───────────────────────── AG17-05 ───────────────────────── */

describe("AG17-05 MCP start ve složce s běžící zakázkou", () => {
  it("nový proces serveru: start = pokračování (bez isError, bez hlášení kit.marker-overwrite), relace navázána", async () => {
    const P = dir("ag05");
    const [s1, r1] = await mcp(P, [
      { name: "start", arguments: { kind: "model", title: "Deska" } },
      { name: "run", arguments: { script: "kvádr 80 50 10" } },
    ]);
    expect(s1.isError, s1.text.slice(-1500)).toBe(false);
    expect(r1.isError, r1.text.slice(-1500)).toBe(false);
    const job = /job=(Z\d{8}-[0-9a-f]+)/.exec(r1.text)?.[1];
    expect(job).toBeTruthy();
    const [s2, st] = await mcp(P, [
      { name: "start", arguments: { kind: "model", title: "Deska" } },
      { name: "stav", arguments: {} },
    ]);
    expect(s2.isError, s2.text.slice(-2000)).toBe(false);
    expect(s2.text).toMatch(new RegExp(`zakázka ${job} v této složce už běží`));
    expect(s2.text).toMatch(/MNCAD-RULES|Pravidla \(závazná/);
    expect(s2.text).not.toMatch(/kit\.marker-overwrite/);
    expect(pLine(s2.text)).not.toMatch(/začni nástrojem start/);
    // relace navázána: stav zná těleso z prvního procesu
    expect(st.text).toMatch(new RegExp(`job=${job}`));
    expect(st.text).toMatch(/solid=valid/);
    expect(reportCodes(path.join(P, "mncad-out"))).not.toContain("kit.marker-overwrite");
    // jiný název = jiná zakázka: start ji odliší a řekne, jak začít novou
    const [s3] = await mcp(P, [{ name: "start", arguments: { kind: "model", title: "Hridel" } }]);
    expect(s3.isError).toBe(false);
    expect(s3.text).toMatch(/Zadal jsi „Hridel“ – to je jiná zakázka/);
  }, 600_000);

  it("zakázka s jinou výstupní složkou: start odmítnut jako dřív, ale P vede k pokračování v ní (ne „začni nástrojem start“)", async () => {
    const P = dir("ag05b");
    await mcp(P, [{ name: "start", arguments: { kind: "model", title: "Deska" } }]);
    const [s] = await mcp(P, [{ name: "start", arguments: { kind: "model", title: "Deska" } }], "jina-slozka");
    expect(s.isError).toBe(true);
    expect(s.text).toMatch(/kit\.marker-overwrite/);
    expect(pLine(s.text)).toMatch(/^P zakázka Z\d{8}-[0-9a-f]+ běží s výstupní složkou mncad-out – pokračuj v ní/);
    expect(pLine(s.text)).not.toMatch(/začni nástrojem start/);
  }, 600_000);
});

/* ───────────────────────── AG17-06 ───────────────────────── */

describe("AG17-06 MCP run: id kót aN", () => {
  it("přebytek stručného protokolu je v protocol-full.txt výstupní složky; run s full=true vrátí výpis s id", async () => {
    const P = dir("ag06");
    const model = 'zadání "Deska 80 × 50 × 12, díra Ø10 skrz v 40; 25. Výkres A4. Materiál ocel."\nkvádr 80 50 12\ndíra 10 skrz v 40 25\nvýkres A4 měřítko 1:1 pohledy přední,horní\nvýkres dokótovat';
    const [, , short, full, bad] = await mcp(P, [
      { name: "start", arguments: { kind: "model", title: "Deska" } },
      { name: "run", arguments: { script: model } },
      { name: "run", arguments: { script: "kóty zdroje\nvýkres stav vše", strict: false } },
      { name: "run", arguments: { script: "kóty zdroje", strict: false, full: true } },
      { name: "run", arguments: { script: "kóty zdroje", full: "ano" } },
    ]);
    const file = path.join(P, "mncad-out", "protocol-full.txt");
    expect(short.text).not.toMatch(/^ {2}a\d+ /m); // stručný protokol výpis s id nenese
    expect(short.text).toContain(`ℹ úplný protokol (výpisy s id kót aN – kóty zdroje, výkres stav vše, nápověda): ${file} – nebo nástroj run s full=true`);
    expect(fs.existsSync(file)).toBe(true);
    expect(fs.readFileSync(file, "utf8")).toMatch(/^ {2}a\d+ Ø10 skrz – model$/m);
    expect(full.isError, full.text.slice(-1500)).toBe(false);
    expect(full.text).toMatch(/^ {2}a\d+ Ø10 skrz – model$/m);
    expect(full.text).toMatch(/^ {2}a\d+ 80 – model$/m);
    expect(full.text).toMatch(/^J job=Z/m);
    expect(bad.isError).toBe(true);
    expect(bad.text).toMatch(/parametr „full“ musí být boolean/);
  }, 600_000);
});

/* ───────────────────────── AG17-04 ───────────────────────── */

const T04_A = [
  'zadání "Náboj rotací profilu v rovině XZ: (20,0) (120,0) (120,12) (40,50) (40,70) (20,70), osa Z. 16× Ø8 skrz rovnoměrně na roztečné kružnici Ø216 (poloha prvního 105,926; 21,070). Drážky: 36 drážek, profil trojúhelník šířky 6 a hloubky 3 na čele náboje. 2× Ø6 H7 hloubka 10 na roztečné kružnici Ø60. Výkres A0. Materiál ocel."',
  "skica XZ: lomená 20 0 120 0 120 12 40 50 40 70 20 70 20 0",
  "rotovat 360 osa Z",
  "díra 8 skrz v 105,926 21,070",
  "pole kruhové 16 osa Z v 0 0 0",
  "skica YZ: lomená -3 70 3 70 0 67 -3 70",
  "vysunout 45 odebrat",
  "pole kruhové 36 osa Z v 0 0 0",
  "díra 6 hloubka 10 v 30 0 70",
  "pole kruhové 2 osa Z v 0 0 0",
];
const T04_B = ["výkres A0 měřítko 1:1 pohledy přední,horní,iso", "výkres dokótovat", "výkres tolerance Ø6 H7", "kóty zdroje"];
const T04_C = ["výkres řez XZ", "výkres dokótovat", "výkres stav"];

describe("AG17-04 řez + dokótovat: žádná duplicita k tolerované kótě", () => {
  it("po výkres řez XZ a dokótovat list nenese „2× Ø6 ↧10“ vedle „2× Ø6 H7“ a nehlásí dim-duplicate", () => {
    const P = dir("ag04");
    expect(mncad(P, ["start", "model", "Kolo", "--out", "o"]).status).toBe(0);
    script(P, "a.txt", T04_A);
    script(P, "b.txt", T04_B);
    script(P, "c.txt", T04_C);
    const a = mncad(P, ["run", "a.txt", "--open", "o/Kolo.mncad", "--out", "o"]);
    expect(a.out).toMatch(/cmd=ok/);
    const b = mncad(P, ["run", "b.txt", "--resume", "o/session.mncad-ws", "--out", "o", "--full"]);
    expect(b.out).toMatch(/2× Ø6 H7/);
    const c = mncad(P, ["run", "c.txt", "--resume", "o/session.mncad-ws", "--out", "o", "--full"]);
    const horni = /^ {2}horní: .*$/m.exec(c.out)?.[0] ?? "";
    expect(horni, c.out.slice(0, 3000)).toMatch(/2× Ø6 H7/);
    expect(horni).not.toMatch(/2× Ø6 ↧10/);
    expect(c.out).toMatch(/^ {2}Duplicity: žádné$/m);
    expect(c.out).not.toMatch(/drawing\.dim-duplicate/);
  }, 900_000);
});

describe("AG17-04 rada ⚠ dim-duplicate: tolerovaná kóta se ke smazání nenavrhuje", () => {
  const dim = (id: string, extra: Record<string, unknown> = {}) => ({ id, type: "dim", view: "top", kind: "diameter", c: [0, 0], r: 3, prefix: "2× Ø", ...extra }) as unknown as DrawingAnnotation;
  const callout = (id: string, extra: Record<string, unknown> = {}) => ({ id, type: "callout", view: "top", tip: [0, 0], at: [1, 1], lines: ["2× Ø6 ↧10"], ...extra }) as unknown as DrawingAnnotation;
  // pořadí jako v drawing-dimrules (popis 0 < tolerovaná 1 < Ø 2 < délková 3) – dřív vyhrála „Ø6 H7“ (bez strukturované tolerance = 2)
  const rank = (a: DrawingAnnotation) => (a.type === "dim" ? (a.tolerance ? 1 : 2) : 0);
  it("kóta s H7 v příponě + popis bez tolerance → nadbytečný je popis", () => {
    const h7 = dim("x1", { suffix: " H7" });
    expect(dupTolerated(h7)).toBe(true);
    expect(dupVictim([h7, callout("x2")], rank)?.id).toBe("x2");
    expect(dupVictim([callout("x2"), h7], rank)?.id).toBe("x2");
  });
  it("strukturovaná tolerance i popis s uložením se chrání; všechny tolerované → žádná oběť", () => {
    const t = dim("x1", { tolerance: { kind: "fit", fit: "H7" } });
    const c = callout("x2", { tol: "H7" });
    expect(dupTolerated(t)).toBe(true);
    expect(dupTolerated(c)).toBe(true);
    expect(dupVictim([t, c], rank)).toBeNull();
  });
  it("bez tolerance beze změny: nejvyšší pořadí, při shodě pozdější", () => {
    expect(dupVictim([dim("x1"), callout("x2")], rank)?.id).toBe("x1");
    expect(dupVictim([dim("x1"), dim("x3")], rank)?.id).toBe("x3");
  });
});

/* ───────────────────────── AG17-03 ───────────────────────── */

const PRIRUBA = (fit: boolean) => [
  'zadání "Příruba Ø140 × 20, 8× Ø9 skrz na roztečné kružnici Ø120, 2× Ø6 hloubka 10 na roztečné kružnici Ø60. Výkres A3. Materiál ocel."',
  "válec 140 20",
  "díra 9 skrz v 60 0",
  "pole kruhové 8 osa Z v 0 0 0",
  "díra 6 hloubka 10 v 30 0",
  "pole kruhové 2 osa Z v 0 0 0",
  "výkres A3 měřítko 1:1 pohledy přední,horní",
  "výkres dokótovat",
  ...(fit ? ["výkres tolerance Ø6 H7"] : []),
  "kóty zdroje",
];

describe("AG17-03 R23 u jedné skupiny děr nesmaže R9c druhé skupiny", () => {
  it("díry s uložením (H7): označení jen poloh 8× Ø9 nechá ⚠ R9c pro 2× Ø6 a předání BLOKOVÁNO; označení 2× Ø6 → ℹ", () => {
    const P = dir("ag03");
    expect(mncad(P, ["start", "model", "Priruba", "--out", "o"]).status).toBe(0);
    script(P, "a.txt", PRIRUBA(true));
    const a = mncad(P, ["run", "a.txt", "--open", "o/Priruba.mncad", "--out", "o", "--full"]);
    const id = (re: RegExp) => new RegExp(`^ {2}(a\\d+) ${re.source} – model$`, "m").exec(a.out)?.[1];
    const big = id(/Ø120/);
    const small = id(/60/);
    expect(big && small, a.out.slice(-3000)).toBeTruthy();
    fs.cpSync(path.join(P, "o"), path.join(P, "o2"), { recursive: true });
    // jen Ø120 (skupina 8× Ø9 – průchozí, šrouby): ⚠ pro 2× Ø6 H7 zůstává, předat BLOKOVÁNO
    script(P, "b.txt", [`kóta ${big} doplní zákazník poloha`, "výkres přepočítat", "předat"]);
    const b = mncad(P, ["run", "b.txt", "--resume", "o/session.mncad-ws", "--out", "o", "--full"]);
    expect(b.out).toMatch(/^⚠ L2 drawing\.dim-untoleranced-functional .*2× Ø6/m);
    const msg = fs.readFileSync(path.join(P, "o", "predani.txt"), "utf8");
    expect(msg).toMatch(/^Stav: BLOKOVÁNO/m);
    expect(msg).toMatch(/R9c/);
    // jen poloha 2× Ø6 (60): skupina s uložením čeká na zákazníka → ℹ (ne ⚠)
    script(P, "c.txt", [`kóta ${small} doplní zákazník poloha`, "výkres přepočítat"]);
    const c = mncad(P, ["run", "c.txt", "--resume", "o2/session.mncad-ws", "--out", "o2", "--full"]);
    expect(c.out).toMatch(/^ℹ L2 drawing\.dim-untoleranced-functional /m);
    expect(c.out).not.toMatch(/^⚠ L\d+ drawing\.dim-untoleranced-functional/m);
  }, 900_000);

  it("bez uložení: R9c je jen ℹ (rada) pro obě skupiny i po označení jedné – předání bez označení HOTOVO, tedy nic se neskrylo", () => {
    const P = dir("ag03a");
    expect(mncad(P, ["start", "model", "Priruba", "--out", "o"]).status).toBe(0);
    script(P, "a.txt", PRIRUBA(false));
    const a = mncad(P, ["run", "a.txt", "--open", "o/Priruba.mncad", "--out", "o", "--full"]);
    const big = /^ {2}(a\d+) Ø120 – model$/m.exec(a.out)?.[1];
    expect(big, a.out.slice(-3000)).toBeTruthy();
    fs.cpSync(path.join(P, "o"), path.join(P, "o2"), { recursive: true });
    script(P, "b.txt", [`kóta ${big} doplní zákazník poloha`, "výkres přepočítat"]);
    const b = mncad(P, ["run", "b.txt", "--resume", "o/session.mncad-ws", "--out", "o", "--full"]);
    expect(b.out).toMatch(/^ℹ L2 drawing\.dim-untoleranced-functional .*8× Ø9 skrz; 2× Ø6 hl\. 10/m);
    script(P, "c.txt", ["předat"]);
    mncad(P, ["run", "c.txt", "--resume", "o2/session.mncad-ws", "--out", "o2"]);
    expect(fs.readFileSync(path.join(P, "o2", "predani.txt"), "utf8")).toMatch(/^Stav: HOTOVO$/m);
  }, 900_000);
});

/* ───────────────────────── AG17-09 ───────────────────────── */

describe("AG17-09 dokumentace R23 se shoduje s hákem Stop", () => {
  it("rezim-pro-agenty (cs/en/de) a schema-pro-ai už nevelí „v odpovědi polož otázku“; otázka jde předávací zprávou", () => {
    const rd = (f: string) => fs.readFileSync(path.join(PUB, "cad", f), "utf8");
    expect(rd("rezim-pro-agenty.md")).not.toMatch(/v odpovědi polož/);
    expect(rd("schema-pro-ai.md")).not.toMatch(/v odpovědi položte otázku/);
    expect(rd("rezim-pro-agenty.en.md")).not.toMatch(/ask the question in your answer/);
    expect(rd("rezim-pro-agenty.de.md")).not.toMatch(/die Frage in der Antwort stellen/);
    expect(rd("rezim-pro-agenty.md")).toMatch(/během zakázky jen předávací zprávou MNCADu \(R24\)/);
    expect(rd("rezim-pro-agenty.en.md")).toMatch(/during a job only through the MNCAD handover message \(R24\)/);
    expect(rd("rezim-pro-agenty.de.md")).toMatch(/während eines Auftrags nur über die Übergabenachricht von MNCAD \(R24\)/);
    expect(rd("schema-pro-ai.md")).toMatch(/otázku na chybějící rozměr\s+v ní už položil MNCAD/);
  });

  it("postup podle dokumentace projde hákem Stop; vlastní otázka navíc ho zablokuje", () => {
    const P = dir("ag09");
    expect(mncad(P, ["kit", "claude"]).status).toBe(0);
    expect(mncad(P, ["start", "model", "Deska", "--out", "mncad-out"]).status).toBe(0);
    script(P, "a.txt", ['zadání "Deska 100 × 60 × 10, uprostřed kapsa 30 × 20, hloubka kapsy chybí. Výkres A4. Materiál ocel."', "kvádr 100 60 10", "skica XY: obdélník 30 20 roh 35 20", "vysunout 5 odebrat", "výkres A4 měřítko 1:1 pohledy přední,horní", "výkres dokótovat", "kóty zdroje"]);
    const a = mncad(P, ["run", "a.txt", "--open", "mncad-out/Deska.mncad", "--out", "mncad-out", "--full"]);
    const id = /^ {2}(a\d+) ↧5\b/m.exec(a.out)?.[1];
    expect(id, a.out.slice(-3000)).toBeTruthy();
    script(P, "b.txt", [`kóta ${id} doplní zákazník`, "předat pdf step"]);
    mncad(P, ["run", "b.txt", "--resume", "mncad-out/session.mncad-ws", "--out", "mncad-out"]);
    const msg = fs.readFileSync(path.join(P, "mncad-out", "predani.txt"), "utf8");
    expect(msg).toMatch(/^Stav: K POTVRZENÍ$/m);
    expect(msg).toMatch(new RegExp(`kóta ${id} .*\\?`)); // otázka na kótu je ve zprávě MNCADu
    const stop = (text: string) => {
      const t = path.join(P, `t-${++n}.jsonl`);
      const rows = [
        { type: "user", uuid: `u${n}`, message: { role: "user", content: "Tah" } },
        { type: "assistant", uuid: `a${n}`, message: { role: "assistant", content: [{ type: "text", text }] } },
      ];
      fs.writeFileSync(t, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
      const input = JSON.stringify({ session_id: "s", transcript_path: t, cwd: P, hook_event_name: "Stop", stop_hook_active: false, last_assistant_message: text });
      const r = spawnSync(process.execPath, [path.join(P, ".claude", "hooks", "mncad-stop.mjs")], { cwd: P, env: { ...env(), CLAUDE_PROJECT_DIR: P }, input, encoding: "utf8", timeout: 120_000 });
      return (r.stdout ?? "") + (r.stderr ?? "");
    };
    expect(stop(msg)).not.toMatch(/"decision":\s*"block"/);
    expect(stop(`${msg}\n\nJaká je hloubka kapsy 30 × 20?`)).toMatch(/"decision":\s*"block"/);
  }, 900_000);
});
