/**
 * Vlna 25 kolo 17a (stopa zbytky, bod 4): řádek P běhu, který SÁM provedl `předat` s výsledkem HOTOVO, říká
 * „předáno / delivered / übergeben“ – v CLI (`mncad run … předat`) i v MCP (`run` se `předat`), cs/en/de. Dřív zůstalo
 * „předej příkazem předat“ až do následného `stav`. Kontroly: K POTVRZENÍ (otevřená „?“) dál radí `předat`
 * (zpráva ještě čeká na potvrzení – P „předáno“ jen u HOTOVO) a jednotka `deliveredInRun`.
 * Síť: hlášení na zavřený místní port, stránka odkazů 127.0.0.1:9, bez úložiště (předání jen místně). Syntetická deska.
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Entry } from "../engine/protocol-types";
import { deliveredInRun } from "./delivered-rule";

const WEB = path.resolve(__dirname, "../../..");
const PUB = path.join(WEB, "public");
const pLine = (out: string) => [...out.matchAll(/^P .*$/gm)].pop()?.[0] ?? "";
const jLine = (out: string) => [...out.matchAll(/^J .*$/gm)].pop()?.[0] ?? "";

const LANGS = ["cs", "en", "de"] as const;
type Lang = (typeof LANGS)[number];
const DELIVERED: Record<Lang, RegExp> = { cs: /^P R24: předáno /, en: /^P R24: delivered /, de: /^P R24: übergeben / };
const NOT_YET = /předej příkazem předat|deliver with předat|mit předat übergeben/;

const HOTOVO = ['zadání "Deska 100 × 60 × 10, díra Ø10 skrz v 50; 30. Materiál ocel."', "kvádr 100 60 10", "díra 10 skrz v 50 30", "výkres z modelu", "výkres dokótovat", "předat pdf step"];
/* bez zdroje polohy díry → K POTVRZENÍ (otevřený bod), ne HOTOVO */
const KPOTVRZENI = ['zadání "Deska 100 × 60 × 10. Materiál ocel."', "kvádr 100 60 10", "díra 6 skrz v 20 30", "výkres z modelu", "výkres dokótovat", "předat pdf step"];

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
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-k17z-p-")));
  dead = `http://127.0.0.1:${await freePort()}`;
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  cli = path.join(tmp, "dist", "mncad.mjs");
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  await build.bundle({ outFile: cli });
  fs.writeFileSync(path.join(tmp, "dist", "package.json"), JSON.stringify({ name: "mncad", version: "9.9.9-k17z" }));
}, 240_000);
afterAll(() => {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

const env = (lang: Lang): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = {
    ...process.env,
    MNCAD_WASM: path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm"),
    MNCAD_FONTS: path.join(PUB, "fonts"),
    MNCAD_REPORT_URL: `${dead}/`,
    MNCAD_ORIGIN: "http://127.0.0.1:9",
    MNCAD_LANG: lang,
    HOME: path.join(tmp, "home"),
  };
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CLAUDE_PROJECT_DIR", "MNCAD_REPORT", "CI", "NODE_ENV", "MNCAD_E2E"]) delete e[k];
  return e;
};
let n = 0;
const dir = (name: string) => {
  const d = path.join(tmp, `${name}-${++n}`);
  fs.mkdirSync(d, { recursive: true });
  return d;
};
const mncad = (cwd: string, lang: Lang, args: string[]) => {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd, env: env(lang), encoding: "utf8", timeout: 300_000 });
  return { status: r.status, out: r.stdout ?? "", err: r.stderr ?? "" };
};
const cliRun = (lang: Lang, lines: string[]) => {
  const P = dir(`cli-${lang}`);
  expect(mncad(P, lang, ["start", "model", "Deska", "--out", "o"]).status).toBe(0);
  fs.writeFileSync(path.join(P, "s.txt"), lines.join("\n") + "\n");
  const r = mncad(P, lang, ["run", "s.txt", "--open", "o/Deska.mncad", "--out", "o"]);
  return { ...r, msg: fs.existsSync(path.join(P, "o", "predani.txt")) ? fs.readFileSync(path.join(P, "o", "predani.txt"), "utf8") : "", P };
};

type Res = { text: string; isError: boolean };
async function mcp(cwd: string, lang: Lang, calls: { name: string; arguments: Record<string, unknown> }[]): Promise<Res[]> {
  const ch = spawn(process.execPath, [cli, "mcp", "--out", "mncad-out"], { cwd, env: env(lang), stdio: ["pipe", "pipe", "pipe"] });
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
  const out: Res[] = [];
  for (const c of calls) {
    const r = await rpc("tools/call", c);
    out.push({ text: r.result!.content.map((x) => x.text).join("\n"), isError: !!r.result!.isError });
  }
  ch.stdin.end();
  await new Promise((r) => ch.once("close", r));
  return out;
}

describe("bod 4: P v běhu, který sám předal HOTOVO – CLI", () => {
  for (const lang of LANGS)
    it(`${lang}: mncad run … předat → HOTOVO a poslední P „předáno“`, () => {
      const r = cliRun(lang, HOTOVO);
      expect(r.status, r.out.slice(-3000)).toBe(0);
      expect(r.msg).toMatch(/^\S+: (HOTOVO|DONE|FERTIG|ERLEDIGT|COMPLETE)$/m);
      expect(pLine(r.out), r.out.slice(-2000)).toMatch(DELIVERED[lang]);
      expect(pLine(r.out)).not.toMatch(NOT_YET);
      // týž text jako následný `zakázka stav`
      fs.writeFileSync(path.join(r.P, "s2.txt"), "zakázka stav\n");
      const s = mncad(r.P, lang, ["run", "s2.txt", "--resume", "o/session.mncad-ws", "--out", "o"]);
      expect(pLine(s.out)).toBe(pLine(r.out));
    });

  it("cs: K POTVRZENÍ (otevřený bod) – P dál „předej příkazem předat“, ne „předáno“", () => {
    const r = cliRun("cs", KPOTVRZENI);
    expect(r.status, r.out.slice(-3000)).toBe(0);
    expect(r.msg).toMatch(/^Stav: K POTVRZENÍ$/m);
    expect(pLine(r.out)).not.toMatch(/předáno/);
  });
});

describe("bod 4: P v běhu, který sám předal HOTOVO – MCP", () => {
  for (const lang of LANGS)
    it(`${lang}: nástroj run se předat → poslední P „předáno“, následný stav totéž`, async () => {
      const [st, run, stav] = await mcp(dir(`mcp-${lang}`), lang, [
        { name: "start", arguments: { kind: "model", title: "Deska" } },
        { name: "run", arguments: { script: HOTOVO.join("\n") } },
        { name: "stav", arguments: {} },
      ]);
      expect(st.isError).toBe(false);
      expect(run.isError, run.text.slice(-3000)).toBe(false);
      expect(jLine(run.text)).toMatch(/\bcmd=ok\b/);
      expect(pLine(run.text), run.text.slice(-2000)).toMatch(DELIVERED[lang]);
      expect(pLine(run.text)).not.toMatch(NOT_YET);
      expect(pLine(stav.text)).toBe(pLine(run.text));
    });
}, 600_000);

describe("deliveredInRun – rozhoduje poslední výsledek předání v běhu", () => {
  const e = (code: string) => ({ code }) as unknown as Entry;
  it("HOTOVO → ano; K POTVRZENÍ / BLOKOVÁNO / žádné předání → ne; pozdější předání přebíjí dřívější", () => {
    expect(deliveredInRun([e("parse.ok"), e("handover.ready")])).toBe(true);
    expect(deliveredInRun([e("handover.pending")])).toBe(false);
    expect(deliveredInRun([e("handover.unsourced")])).toBe(false);
    expect(deliveredInRun([e("handover.blocked")])).toBe(false);
    expect(deliveredInRun([])).toBe(false);
    expect(deliveredInRun([e("handover.ready"), e("handover.blocked")])).toBe(false);
    expect(deliveredInRun([e("handover.blocked"), e("handover.ready"), e("drawing.ok")])).toBe(true);
  });
});
