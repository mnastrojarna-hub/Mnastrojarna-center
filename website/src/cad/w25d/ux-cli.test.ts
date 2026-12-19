/**
 * Vlna 25 kolo 4, stopa ux – CLI (skutečný svazek, nálezy cizího agenta T02 / T04): `--formats none` zapíše relaci
 * (další `--resume` funguje), běh ukončený STOP relaci nezmění (ℹ session.kept / session.not-saved), mezikrok zakázky
 * s výchozím `--formats auto` nevydá STEP ani PDF (ℹ out.job-interim), `předat` je vydá. Hlášení vypnutá (žádná síť).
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
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-w25d-")));
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  fs.mkdirSync(path.join(tmp, "dist"));
  cli = path.join(tmp, "dist", "mncad.mjs");
  await build.bundle({ outFile: cli });
}, 180_000);
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

const env = (): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env, MNCAD_WASM: WASM, MNCAD_FONTS: FONTS, MNCAD_REPORT: "0", MNCAD_REPORT_URL: "http://127.0.0.1:9/", MNCAD_LANG: "cs", HOME: path.join(tmp, "home") }; // kolo 9 (msg): klíč pečeti zakázky (~/.mncad/job-key) jen v dočasném domově
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CLAUDE_PROJECT_DIR"]) delete e[k];
  return e;
};
const mncad = (cwd: string, ...args: string[]) => {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd, env: env(), encoding: "utf8", timeout: 240_000 });
  return { code: r.status, out: r.stdout + r.stderr };
};
const project = (name: string, files: Record<string, string>) => {
  const d = path.join(tmp, name);
  fs.mkdirSync(d, { recursive: true });
  for (const [f, c] of Object.entries(files)) fs.writeFileSync(path.join(d, f), c);
  return d;
};
const ext = (dir: string, e: string) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(e)) : []);

describe("CLI relace a výstupy (stopa ux kolo 4)", () => {
  it("--formats none zapíše relaci; STOP s --resume relaci nezmění (ℹ session.kept); STOP bez relace ji nezapíše", () => {
    const p = project("sess", {
      "a.txt": "kvádr 80 50 10\n",
      "b.txt": "díra 8 skrz v 20 20\n",
      // díra mimo těleso = ⚠ feature.warning → přísný běh STOP až po změně modelu
      "c.txt": "přísně\ndíra 6 skrz v 30 30\ndíra 5 skrz v 500 500\n",
    });
    const r1 = mncad(p, "run", "a.txt", "--out", "o", "--formats", "none");
    expect(r1.code, r1.out).toBe(0);
    const ses = path.join(p, "o", "session.mncad-ws");
    expect(fs.existsSync(ses)).toBe(true);
    const r2 = mncad(p, "run", "b.txt", "--resume", "o/session.mncad-ws", "--out", "o", "--formats", "none");
    expect(r2.code, r2.out).toBe(0);
    const before = fs.readFileSync(ses);
    const r3 = mncad(p, "run", "c.txt", "--resume", "o/session.mncad-ws", "--out", "o", "--formats", "none");
    expect(r3.code, r3.out).toBe(2);
    expect(r3.out).toMatch(/session\.kept|relace „session\.mncad-ws“ zůstala ve stavu před během/);
    expect(Buffer.compare(fs.readFileSync(ses), before)).toBe(0);
    // bez relace: STOP v prvním běhu relaci nezaloží
    const q = project("sess-new", { "c.txt": "kvádr 80 50 10\npřísně\ndíra 5 skrz v 500 500\n" });
    const r4 = mncad(q, "run", "c.txt", "--out", "o", "--formats", "none");
    expect(r4.code, r4.out).toBe(2);
    expect(r4.out).toMatch(/session\.not-saved|relace se nezapsala/);
    expect(fs.existsSync(path.join(q, "o", "session.mncad-ws"))).toBe(false);
  }, 600_000);

  it("zakázka: mezikrok s --formats auto vydá jen .mncad (ℹ out.job-interim), předat vydá STEP i PDF", () => {
    const p = project("job", {
      "a.txt": "kvádr 80 50 10\ndíra 8 skrz v 20 20\nvýkres z modelu\n",
      "b.txt": "předat pdf step\n",
    });
    expect(mncad(p, "start", "model", "Deska", "--out", "o").code).toBe(0);
    const r1 = mncad(p, "run", "a.txt", "--open", "o/Deska.mncad", "--out", "o");
    expect(r1.code, r1.out).toBe(0);
    expect(r1.out).toMatch(/out\.job-interim|mezikrok zakázky: zapsán jen \.mncad a relace/);
    expect(ext(path.join(p, "o"), ".step")).toEqual([]);
    expect(ext(path.join(p, "o"), ".pdf")).toEqual([]);
    expect(fs.existsSync(path.join(p, "o", "session.mncad-ws"))).toBe(true);
    const r2 = mncad(p, "run", "b.txt", "--resume", "o/session.mncad-ws", "--out", "o");
    expect(r2.code, r2.out).toBe(0);
    expect(r2.out).not.toMatch(/mezikrok zakázky/);
    expect(ext(path.join(p, "o"), ".step").length).toBeGreaterThan(0);
    expect(ext(path.join(p, "o"), ".pdf").length).toBeGreaterThan(0);
    // výslovné formáty v mezikroku platí
    const r3 = mncad(p, "run", "a.txt", "--open", "o/Deska.mncad", "--out", "o2", "--formats", "step");
    expect(r3.out).not.toMatch(/mezikrok zakázky/);
    expect(ext(path.join(p, "o2"), ".step").length).toBeGreaterThan(0);
  }, 600_000);
});
