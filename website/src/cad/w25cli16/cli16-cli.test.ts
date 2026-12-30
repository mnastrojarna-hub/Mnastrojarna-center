/**
 * Vlna 25 kolo 16 (stopa cli): skutečný svazek CLI (sestavený do dočasné složky) na syntetické geometrii s neutrálními
 * názvy. Hlášení jen na nedostupný místní příjem (MCAD_REPORT_URL 127.0.0.1:9), značka zakázky jen v dočasné složce.
 *  - CLI16-01 BLOKOVANÉ předání po nové revizi: starý STEP / PDF nezůstane pod základním názvem; overit staré revize = 1
 *  - CLI16-02 dva 2D dokumenty → dva soubory podle názvu dokumentu
 *  - CLI16-03 časový limit: hlavička J / P / ?, relace uložena; --resume se zbytkem skriptu = týž díl jako celý běh
 *  - CLI16-07 stručný protokol ukáže všechna ✗ a ⚠
 *  - CLI16-08 prvek se nepostavil → ⚠ out.not-built s výčtem nezapsaných formátů
 *  - CLI16-10/11/12 překreslit vlastní DXF (zahloubení) bez mcad start: značka zakázky, bez ✗ text≠geometrie, cs = en
 *  - CLI16-13 export skript bez šumu plovoucí čárky
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const WEB = path.resolve(__dirname, "../../..");
const DEAD = "http://127.0.0.1:9/";
const WASM = path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm");
const FONTS = path.join(WEB, "public", "fonts");
let tmp = "";
let cli = "";

beforeAll(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mcad-cli16-")));
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  cli = path.join(tmp, "dist", "mcad.mjs");
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  await build.bundle({ outFile: cli });
}, 300_000);
afterAll(() => {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

type Res = { rc: number; out: string; err: string };
function run(cwd: string, args: string[], extra: Record<string, string> = {}): Res {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd, encoding: "utf8", timeout: 240_000, env: { ...process.env, MCAD_WASM: WASM, MCAD_FONTS: FONTS, MCAD_REPORT_URL: DEAD, MCAD_LANG: "cs", HOME: tmp, ...extra } });
  return { rc: r.status ?? -1, out: r.stdout ?? "", err: r.stderr ?? "" };
}
function dir(name: string): string {
  const d = path.join(tmp, name);
  fs.mkdirSync(d, { recursive: true });
  return d;
}
const write = (d: string, n: string, lines: string[]) => fs.writeFileSync(path.join(d, n), lines.join("\n") + "\n");

describe("kolo 16 – CLI", () => {
  it("CLI16-01: po BLOKOVANÉM předání nové revize nezůstane starý STEP / PDF pod základním názvem; overit staré = 1", () => {
    const d = dir("c01");
    expect(run(d, ["start", "model", "Deska", "--out", "o"]).rc).toBe(0);
    write(d, "a.txt", ['zadání "Deska 100 x 60 x 12 mm, díra Ø9 skrz uprostřed, ocel 1.0503."', "kvádr 100 60 12", "díra 9 skrz v 50 30", "materiál 1.0503", "výkres A3 měřítko 1:1 pohledy přední,horní", "výkres nepředepsané ISO 2768-mK", "výkres export pdf", "export step", "předat"]);
    write(d, "b.txt", ['zadání doplnit "Pokyn: díru zvětšit z Ø9 na Ø11, ostatní beze změny."', 'upravit "Díra 1" diameter=11', "předat"]);
    const ra = run(d, ["run", "a.txt", "--open", "o/Deska.mcad", "--out", "o"]);
    expect(ra.rc).toBe(0);
    // CLI16-04: výchozí drsnost / hrany z Nastavení – ℹ i ve stručném protokolu (short v registru kódů)
    expect(ra.out).toMatch(/^\s*ℹ .*drawing\.title-defaults .*Ra 3,2/m);
    expect(fs.existsSync(path.join(d, "o", "Deska.step"))).toBe(true);
    const rb = run(d, ["run", "b.txt", "--resume", "o/session.mcad-ws", "--out", "o"]);
    expect(rb.out).toMatch(/^ℹ .*out\.stale-doc /m); // odsunutí starého výstupu je vidět i ve stručném protokolu
    expect(fs.readFileSync(path.join(d, "o", "predani.txt"), "utf8")).toMatch(/BLOKOVÁNO/);
    const names = fs.readdirSync(path.join(d, "o"));
    expect(names).not.toContain("Deska.step");
    expect(names).not.toContain("Deska_vykres.pdf");
    const old = names.find((n) => /^Deska \(stará revize r-[0-9a-f]+\)\.step$/.test(n));
    expect(old).toBeTruthy();
    expect(run(d, ["overit", `o/${old}`, "o/Deska.mcad", "--out", "o"]).rc).toBe(1);
  }, 240_000);

  it("CLI16-02: dva 2D dokumenty → dva soubory DXF podle názvu dokumentu", () => {
    const d = dir("c02");
    write(d, "s.txt", ['2d nový "Profil A"', "2d kružnice 50,25 20", "2d export dxf", '2d nový "Profil B"', "2d čára 0,0 100,0", "2d export dxf"]);
    const r = run(d, ["run", "s.txt", "--out", "o", "--lang", "en"]);
    expect(r.rc).toBe(0);
    const dxf = fs.readdirSync(path.join(d, "o")).filter((n) => n.endsWith(".dxf")).sort();
    expect(dxf).toEqual(["Profil_A.dxf", "Profil_B.dxf"]);
    expect(fs.readFileSync(path.join(d, "o", "Profil_A.dxf"), "utf8")).toMatch(/\nCIRCLE\r?\n/);
    expect(fs.readFileSync(path.join(d, "o", "Profil_B.dxf"), "utf8")).not.toMatch(/\nCIRCLE\r?\n/);
  }, 240_000);

  it("CLI16-03: časový limit → J, P s pokračováním, ?; --resume se zbytkem = týž díl jako celý běh", () => {
    const d = dir("c03");
    const holes: string[] = [];
    // kapsa mezi dírami: řadu samých děr by jádro vyřízlo jedním řezem (w28rychlost/hole-batch.ts) a limit by nevypršel
    for (let i = 0; i < 7; i++) for (let j = 0; j < 6; j++) holes.push(`díra 6 hloubka 10 v ${20 + i * 30} ${20 + j * 45}`, `kvádr 6 6 10 v ${30 + i * 30} ${20 + j * 45} 20 odebrat`);
    const lines = ['nový díl "Velka deska"', "kvádr 400 300 30", ...holes];
    write(d, "big.txt", lines);
    const t = run(d, ["run", "big.txt", "--out", "ot", "--formats", "none", "--timeout", "4"]);
    expect(t.rc).toBe(5);
    expect(t.out).toMatch(/^J /m);
    const p = /^P běh nedokončen – relace uložena po řádku (\d+): pokračuj řádky (\d+)–(\d+) skriptu s --resume (\S+)/m.exec(t.out);
    expect(p).toBeTruthy();
    expect(t.out).toMatch(/^\? run\.timeout /m);
    expect(Number(p![3])).toBe(lines.length);
    expect(fs.existsSync(path.join(d, "ot", "session.mcad-ws"))).toBe(true);
    write(d, "rest.txt", lines.slice(Number(p![2]) - 1));
    const r = run(d, ["run", "rest.txt", "--resume", "ot/session.mcad-ws", "--out", "or", "--formats", "none"]);
    const f = run(d, ["run", "big.txt", "--out", "of", "--formats", "none"]);
    expect(r.rc).toBe(0);
    const dline = (s: string) => /^D .*$/m.exec(s)?.[0].replace(/ rev=\S+/, "") ?? "";
    expect(dline(r.out)).toContain(`feat=${holes.length + 1}/0/0`);
    expect(dline(r.out)).toBe(dline(f.out));
  }, 240_000);

  it("CLI16-07 + CLI16-08: všechna ✗ a ⚠ ve stručném protokolu; nepostavený model = ⚠ out.not-built", () => {
    const d = dir("c07");
    write(d, "e.txt", ['nový díl "Deska"', "kvádr 100 60 12", "díra 8 skrz v 500 30", "zaoblit 50 hrany svislé", 'smazat "Neexistuje 1"', "srazit 1 hrany horní", "díra 0 skrz v 10 10", 'smazat "Nic"']);
    const r = run(d, ["run", "e.txt", "--out", "o"]);
    expect(r.rc).toBe(1);
    const head = /^MCAD\/1 FAIL .*err=(\d+) warn=(\d+)/m.exec(r.out)!;
    expect(r.out.split("\n").filter((l) => l.startsWith("✗ ")).length).toBe(Number(head[1]));
    expect(r.out.split("\n").filter((l) => l.startsWith("⚠ ")).length).toBe(Number(head[2]));
    expect(r.out).toMatch(/^⚠ L- out\.not-built .*nezapsáno: STEP/m);
    expect(Buffer.byteLength(r.out.split("────")[0])).toBeLessThanOrEqual(2048 + 64);
  }, 240_000);

  it("CLI16-10/11/12: překreslit vlastní DXF se zahloubením bez mcad start – značka zakázky, bez ✗, cs = en", () => {
    const d = dir("c10");
    write(d, "part.txt", ['nový díl "Deska"', "kvádr 100 60 12", "díra 6,8 skrz v 10 10 zahloubení 11 6,5", "díra 9 skrz v 50 30", "výkres A3 měřítko 1:1 pohledy přední,horní", "výkres nepředepsané ISO 2768-mK", "výkres export dxf"]);
    expect(run(d, ["run", "part.txt", "--out", "p", "--formats", "none"]).rc).toBe(0);
    const src = fs.readdirSync(path.join(d, "p")).find((n) => n.endsWith(".dxf"))!;
    fs.mkdirSync(path.join(d, "files"));
    fs.copyFileSync(path.join(d, "p", src), path.join(d, "files", "z.dxf"));
    write(d, "r.txt", ['nový díl "Deska"', "kvádr 100 60 12", 'překreslit "z.dxf"']);
    const counts = (s: string) => /(\d+) (?:položek|items) – (?:SHODA|MATCH) (\d+), (?:NESHODA|MISMATCH) (\d+), (?:CHYBÍ|MISSING) (\d+)/.exec(s)?.slice(1).join("/");
    const cs = run(d, ["run", "r.txt", "--files", "files", "--out", "ocs"]);
    expect(cs.out).not.toMatch(/≠ geometrie/);
    expect(cs.out + cs.err).not.toMatch(/marker-missing/);
    expect(cs.err).toMatch(/začatá v tomto běhu – značka \.mcad-zakazka\.json zapsána/);
    const m = JSON.parse(fs.readFileSync(path.join(d, ".mcad-zakazka.json"), "utf8")) as { kind: string; out: string };
    expect(m.out).toBe(path.join(d, "ocs"));
    fs.rmSync(path.join(d, ".mcad-zakazka.json"));
    const en = run(d, ["run", "r.txt", "--files", "files", "--out", "oen", "--lang", "en"]);
    expect(en.out).not.toMatch(/≠ geometr/);
    expect(counts(cs.out)).toBeTruthy();
    expect(counts(en.out)).toBe(counts(cs.out));
  }, 240_000);

  it("CLI16-13: export skript píše 12, ne 12.000000000000002", () => {
    const d = dir("c13");
    // díry na ploše po odebrání a zaoblení: jádro dá výšku 10 + 2 = 12.000000000000002 (průzkum m-cs ř. 19–21)
    write(d, "s.txt", ['nový díl "Deska"', "kvádr 100 60 12", "skica XY: obdélník 30 18 roh 60 36", "vazba pevně e1.c0", "kóta délka e1.s0 30", "vysunout 4 odebrat", "zaoblit 2 hrany svislé", "srazit 1 hrany horní", "upravit \"Zaoblení 1\" radius=3", "potlačit \"Sražení 1\"", "smazat poslední", "díra 21 hloubka 8 dno ploché v 25 30", "díra 9 skrz v 50 10", "díra 6,8 skrz v 10 10 zahloubení 11 6,5", "export skript"]);
    expect(run(d, ["run", "s.txt", "--out", "o", "--formats", "none"]).rc).toBe(0);
    const txt = fs.readFileSync(path.join(d, "o", "Deska.mcad.txt"), "utf8");
    expect(txt).not.toMatch(/\d\.\d*0000000000\d|99999999999/);
    expect(txt).toMatch(/^díra 9 skrz v 50 10 12$/m);
    expect(txt).toMatch(/^díra 6\.8 skrz v 10 10 12 zahloubení 11 6\.5$/m);
  }, 240_000);
});
