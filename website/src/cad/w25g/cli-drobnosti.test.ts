/**
 * Vlna 25 kolo 7 (stopa qr) – skutečný svazek CLI (hlášení vypnutá, MCAD_REPORT_URL na 127.0.0.1:9 – žádná síť):
 *  (3) předání BLOKOVÁNO (`předat blokováno "…"` i předání, které v běhu skončilo BLOKOVÁNO) nezapíše ze závěru běhu
 *      STEP ani PDF – ani s výslovným `--formats step,pdf`; jen .mcad a relace (ℹ out.handover-blocked);
 *  (4) `export skript` v zakázce: soubor .mcad.txt přečtený zpět (F check=ok) – hlavička J má export=ok a po `předat`
 *      HOTOVO verified=1 (dřív export=unchecked a verified=0, zatímco předat řekl HOTOVO);
 *  (5) `uložit` bez názvu = název dokumentu jako .mcad ze závěru běhu – „Příruba.mcad“, ne druhý „Priruba.mcad“.
 * Neutrální syntetická deska 80 × 50 × 10 s dírou Ø8.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const WEB = path.resolve(__dirname, "../../..");
const WASM = path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm");
const FONTS = path.join(WEB, "public", "fonts");

let tmp: string;
let cli: string;
beforeAll(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mcad-w25g-")));
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  fs.mkdirSync(path.join(tmp, "dist"));
  cli = path.join(tmp, "dist", "mcad.mjs");
  await build.bundle({ outFile: cli });
}, 180_000);
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

const env = (): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env, MCAD_WASM: WASM, MCAD_FONTS: FONTS, MCAD_REPORT: "0", MCAD_REPORT_URL: "http://127.0.0.1:9/", MCAD_LANG: "cs", HOME: path.join(tmp, "home") }; // kolo 9 (msg): klíč pečeti zakázky (~/.mcad/job-key) jen v dočasném domově
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CLAUDE_PROJECT_DIR"]) delete e[k];
  return e;
};
const mcad = (cwd: string, ...args: string[]) => {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd, env: env(), encoding: "utf8", timeout: 300_000 });
  return { code: r.status, out: r.stdout + r.stderr };
};
const project = (name: string, files: Record<string, string>) => {
  const d = path.join(tmp, name);
  fs.mkdirSync(d, { recursive: true });
  for (const [f, c] of Object.entries(files)) fs.writeFileSync(path.join(d, f), c);
  return d;
};
const ext = (dir: string, e: string) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(e)) : []);
const PART = "kvádr 80 50 10\ndíra 8 skrz v 20 20\nvýkres z modelu\nvýkres dokótovat\n";

describe("CLI: BLOKOVÁNO bez výstupů, export skript a J, název projektu (stopa qr kolo 7)", () => {
  it("(3) předat blokováno: --formats auto i výslovné step,pdf zapíšou jen .mcad a relaci (ℹ out.handover-blocked)", () => {
    const p = project("blk", { "a.txt": `${PART}předat blokováno "MKP mimo rozsah"\n`, "s.txt": "stav\n" });
    expect(mcad(p, "start", "model", "Deska", "--out", "o").code).toBe(0);
    const r1 = mcad(p, "run", "a.txt", "--open", "o/Deska.mcad", "--out", "o");
    expect(r1.out).toMatch(/out\.handover-blocked|předání BLOKOVÁNO – ze závěru běhu zapsán jen \.mcad/);
    expect(ext(path.join(p, "o"), ".step")).toEqual([]);
    expect(ext(path.join(p, "o"), ".pdf")).toEqual([]);
    expect(ext(path.join(p, "o"), ".mcad").length).toBeGreaterThan(0);
    expect(fs.existsSync(path.join(p, "o", "session.mcad-ws"))).toBe(true);
    // výslovné formáty: blokovaná zakázka (trvalý stav, běh bez předat) – pořád nic než .mcad
    const r2 = mcad(p, "run", "s.txt", "--resume", "o/session.mcad-ws", "--out", "o2", "--formats", "step,pdf,mcad");
    expect(r2.out, r2.out).toMatch(/out\.handover-blocked|předání BLOKOVÁNO/);
    expect(ext(path.join(p, "o2"), ".step")).toEqual([]);
    expect(ext(path.join(p, "o2"), ".pdf")).toEqual([]);
  }, 900_000);

  it("(4) export skript: F check=ok, J export=ok; předat HOTOVO = J verified=1 (shoda)", () => {
    const p = project("skr", { "a.txt": 'zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Materiál ocel."\nkvádr 80 50 10\ndíra 8 skrz v 20 20\nvýkres z modelu\nexport skript\n', "b.txt": "předat pdf step\n" });
    expect(mcad(p, "start", "model", "Deska", "--out", "o").code).toBe(0);
    const r1 = mcad(p, "run", "a.txt", "--open", "o/Deska.mcad", "--out", "o", "--full");
    expect(r1.out).toMatch(/kontrola skriptu: soubor přečten zpět – \d+ řádků, \d+ příkazů, bez chyb rozboru/);
    expect(r1.out).toMatch(/^F .*\.mcad\.txt.*check=ok/m);
    expect(/^J .*$/m.exec(r1.out)?.[0] ?? "").toMatch(/export=ok/);
    const r2 = mcad(p, "run", "b.txt", "--resume", "o/session.mcad-ws", "--out", "o", "--full");
    const j = /^J .*$/m.exec(r2.out)?.[0] ?? "";
    const state = [...r2.out.matchAll(/^= L\d+ value "[^"]*" state=(\S+)/gm)].pop()?.[1];
    // shoda: HOTOVO ⇔ verified=1, jinak verified=0
    expect(j, r2.out).toMatch(state === "hotovo" ? /verified=1/ : /verified=0/);
    expect(state, r2.out).toBe("hotovo");
  }, 900_000);

  it("(5) uložit bez názvu = „Příruba.mcad“ jako závěr běhu – žádný druhý „Priruba.mcad“", () => {
    const p = project("nm", { "a.txt": 'nový díl "Příruba"\nkvádr 60 60 10\nuložit\n', "b.txt": "kvádr 10 10 30\nuložit\n" });
    const r = mcad(p, "run", "a.txt", "--out", "o");
    expect(r.code, r.out).toBe(0);
    const m = ext(path.join(p, "o"), ".mcad");
    expect(m).toEqual(["Příruba.mcad"]);
    const r2 = mcad(p, "run", "b.txt", "--resume", "o/session.mcad-ws", "--out", "o");
    expect(r2.code, r2.out).toBe(0);
    expect(ext(path.join(p, "o"), ".mcad").filter((f) => !/stará revize/.test(f))).toEqual(["Příruba.mcad"]);
  }, 900_000);
});
