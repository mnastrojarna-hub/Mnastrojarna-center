/**
 * Vlna 25 kolo 14 – integrace (souhra stab × e2e cad-cli): pád vlákna běhu výjimkou se hlásí na řádku, který právě běžel.
 *
 * Stopa stab uzavírá pád až na událost `exit` (zprávy poslané před výjimkou se tak neztratí). Nezachycená výjimka ale
 * vlákno neukončí hned – vlákno stihlo dokončit rozpracovanou operaci i další řádky a poslat je; hlídač pak složil protokol
 * ze stavu PO pádu: `✗ L- run.crash`, ops=2 (e2e cad-cli „pád vlákna (throw) → 4, ✗ L1 run.crash“ padalo 40 ze 40).
 * Oprava: vlákno (job.ts) ohlásí výjimku zprávou na témž kanálu v okamžiku pádu a skončí. Skutečný svazek CLI, závada
 * `MNCAD_TEST_FAULT=throw` (výjimka z mikroúlohy během operace řádku 1), opakováno; hlášení vypnutá, žádná síť ven.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const WEB = path.resolve(__dirname, "../../..");
const WASM = path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm");
const FONTS = path.join(WEB, "public", "fonts");

let tmp: string;
let cli: string;
beforeAll(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-int14-crash-")));
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  fs.mkdirSync(path.join(tmp, "dist"));
  cli = path.join(tmp, "dist", "mncad.mjs");
  await build.bundle({ outFile: cli });
  fs.writeFileSync(path.join(tmp, "bad.txt"), 'nový díl "A"\nkvádr 10 10 10\nblbost 5\n');
}, 180_000);
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

const env = (fault: string): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env, MNCAD_WASM: WASM, MNCAD_FONTS: FONTS, MNCAD_REPORT: "0", MNCAD_REPORT_URL: "http://127.0.0.1:9/", MNCAD_ORIGIN: "http://127.0.0.1:9", MNCAD_LANG: "cs", MNCAD_TEST_FAULT: fault, HOME: tmp };
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CLAUDE_PROJECT_DIR"]) delete e[k];
  return e;
};
const run = (fault: string) => {
  const r = spawnSync(process.execPath, [cli, "run", path.join(tmp, "bad.txt"), "--out", path.join(tmp, "o")], { cwd: tmp, env: env(fault), encoding: "utf8", timeout: 120_000 });
  return { code: r.status, out: r.stdout };
};

describe("pád vlákna běhu: řádek rozpracované operace (kolo 14, integrace)", () => {
  it("výjimka (throw) během řádku 1 → kód 4, ✗ L1 run.crash s textem výjimky, žádná operace po pádu (5×)", () => {
    for (let k = 0; k < 5; k++) {
      const r = run("throw");
      expect(r.code, r.out).toBe(4);
      expect(r.out).toMatch(/^✗ L1 run\.crash .*MNCAD_TEST_FAULT=throw/m);
      expect(r.out, "pád se nesmí hlásit bez řádku").not.toMatch(/✗ L- run\.crash/);
      // operace dokončené až po výjimce se do protokolu nedostanou
      expect(r.out).toMatch(/^MNCAD\/1 FAIL .*\bops=0\b/m);
    }
  }, 300_000);
  it("konec vlákna (exit) a pád jádra (fatal) dál → kód 4, ✗ L1 run.crash", () => {
    for (const f of ["exit", "fatal"]) {
      const r = run(f);
      expect(r.code, r.out).toBe(4);
      expect(r.out).toMatch(/^✗ L1 run\.crash/m);
    }
  }, 300_000);
});
