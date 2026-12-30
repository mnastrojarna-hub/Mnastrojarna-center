/**
 * VE28-06: stálé měření velké sestavy – běží s testy v kontrole větve i před nasazením a zhoršení je zastaví.
 *
 * Měří se: velikost programu při startu stránky (zdrojové texty po zabalení), špička paměti a strojový čas CLI při stavbě, kolizích,
 * výkresu a STEPu syntetické sestavy s 241 kusy a při jejím druhém otevření. Meze a historie jsou v `meritka.json`; mez má rezervu
 * nad naměřenou hodnotou a čas se dělí zátěží stroje (kalibrace z w25mcpx/perf-budget.ts), aby test nepadal náhodně.
 *
 * Nový řádek historie: `MERITKA_ZAPIS="co se změnilo" npx vitest run src/cad/w28meritka` (na jinak nevytíženém stroji).
 * Mez zvyšovat jen vědomě, s důvodem v historii.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CALIB_REF_MS, MAX_LOAD, calibrationWork, median, timeOnce } from "../w25mcpx/perf-budget";
import { startFiles } from "../w28start/start-graf";

const WEB = path.resolve(__dirname, "../../..");
const DATA = path.join(__dirname, "meritka.json");
type Values = Record<string, number>;
const data = JSON.parse(fs.readFileSync(DATA, "utf8")) as { meze: Values; historie: { den: string; co: string; hodnoty: Values }[] };
const now: Values = {};

/** zátěž stroje: 1 = klid, 2 = všechno trvá dvakrát déle */
const load = () => {
  const n = 60;
  const one = () => timeOnce(() => { for (let i = 0; i < n; i++) calibrationWork(); }) / n;
  return Math.min(MAX_LOAD, Math.max(1, median([one(), one(), one(), one(), one()]) / CALIB_REF_MS));
};

let tmp = "";
let cli = "";
/** běh CLI v samostatném procesu; vrací špičku paměti, čas a protokol */
async function run(script: string[], out: string, more: string[]): Promise<{ mb: number; s: number; log: string }> {
  const [file, probe] = [path.join(tmp, `${out}.txt`), path.join(tmp, `${out}.jsonl`)];
  fs.writeFileSync(file, `${script.join("\n")}\n`);
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HOME: tmp,
    MCAD_LANG: "cs",
    MCAD_WASM: path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm"),
    MCAD_FONTS: path.join(WEB, "public", "fonts"),
    MERITKA_VYSTUP: probe,
    NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --import ${pathToFileURL(path.join(__dirname, "sonda.mjs")).href}`,
  };
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CI", "NODE_ENV", "CLAUDECODE", "CLAUDE_PROJECT_DIR"]) delete env[k];
  const log = await new Promise<string>((ok) => {
    const p = spawn(process.execPath, [cli, "run", file, "--out", path.join(tmp, out), ...more], { cwd: tmp, env });
    let text = "";
    p.stdout.on("data", (b: Buffer) => (text += b.toString()));
    p.stderr.on("data", (b: Buffer) => (text += b.toString()));
    p.on("close", () => ok(text));
  });
  const runs = fs.readFileSync(probe, "utf8").trim().split("\n").map((l) => JSON.parse(l) as { mb: number; s: number });
  return { ...runs.reduce((a, b) => (b.mb > a.mb ? b : a)), log };
}

/** rošt s 75 otvory a čtyři věnce po 60 lopatkách */
const SCRIPT = [
  "nový díl Rošt",
  "kvádr 380 270 30",
  ...Array.from({ length: 75 }, (_, i) => `díra ${5 + (i % 4)} skrz v ${20 + (i % 15) * 24} ${20 + Math.floor(i / 15) * 50}`),
  ...[0, 1, 2, 3].flatMap((n) => [`nový díl Lopatka ${n + 1}`, `kvádr ${60 - 4 * n} 25 90`, "zaoblit 6 hrany svislé", `díra ${6 + n} skrz v 20 12.5`]),
  "nová sestava Měřítko",
  'vložit "Rošt" v 0 0 0',
  ...[0, 1, 2, 3].flatMap((n) => [`vložit "Lopatka ${n + 1}" v ${100 * n} 0 800`, `sestava pole "Lopatka ${n + 1}" kruhové 60 osa X`]),
];

describe("stálá měřítka velké sestavy (VE28-06)", () => {
  beforeAll(async () => {
    tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mcad-meritka-")));
    cli = process.env.MERITKA_CLI ?? path.join(tmp, "dist", "mcad.mjs");
    if (process.env.MERITKA_CLI) return;
    const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
    fs.mkdirSync(path.dirname(cli), { recursive: true });
    await build.bundle({ outFile: cli });
  }, 300_000);
  afterAll(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
    const last = data.historie.at(-1)?.hodnoty ?? {};
    const rows = Object.entries(now).map(([k, v]) => `| ${k} | ${v} | ${last[k] ?? "–"} | ${data.meze[k]} |`);
    const table = ["| měřítko | teď | poslední zápis | mez |", "| --- | --- | --- | --- |", ...rows].join("\n");
    console.log(table);
    // historie každého běhu brány: souhrn úlohy na GitHubu
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Měřítka velké sestavy\n${table}\n`);
    if (!process.env.MERITKA_ZAPIS) return;
    data.historie.push({ den: new Date().toISOString().slice(0, 10), co: process.env.MERITKA_ZAPIS, hodnoty: now });
    fs.writeFileSync(DATA, `${JSON.stringify(data, null, 1)}\n`);
  });
  const check = (k: string, v: number) => {
    now[k] = v;
    expect(v, `${k}: ${v} je nad mezí ${data.meze[k]} – zhoršení proti historii v src/cad/w28meritka/meritka.json`).toBeLessThanOrEqual(data.meze[k]);
  };

  it("program stažený při startu stránky neroste", () => {
    const files = [...startFiles("components/cad/cad-app.tsx").keys()];
    check("start_kB", Math.round(files.reduce((n, f) => n + gzipSync(fs.readFileSync(f)).length, 0) / 1024));
  });

  it("sestava s 241 kusy: stavba, kolize, výkres a STEP v mezích paměti a času; druhé otevření nic nestaví", async () => {
    const before = load();
    const a = await run([...SCRIPT, "kolize", "stav", "výkres auto", "export mcad", "export step"], "prvni", ["--formats", "none"]);
    expect(a.log).toMatch(/comp=241 .*clash=thread:0,real:0/);
    const b = await run(['otevřít "Měřítko.mcad"', "stav", "kusovník"], "druhy", ["--files", path.join(tmp, "prvni"), "--formats", "none"]);
    const V = (s: string) => /V\.sum=\S+/.exec(s)?.[0];
    expect(V(b.log)).toBe(V(a.log));
    const slow = Math.max(before, load());
    check("sestava_MB", a.mb);
    check("otevreni_MB", b.mb);
    check("sestava_s", +(a.s / slow).toFixed(1));
    check("otevreni_s", +(b.s / slow).toFixed(1));
  }, 900_000);
});
