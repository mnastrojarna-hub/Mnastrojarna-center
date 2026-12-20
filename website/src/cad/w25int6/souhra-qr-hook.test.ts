/**
 * Vlna 25 kolo 6 – integrace (souhra replay × a21c × guard): dokumentovaná cesta odkazu a QR (`sdílet výkres`, `výkres qr`,
 * `předat pdf step odkaz`) projde SKUTEČNÝM hákem kitu (`mncad kit claude` + `mncad start`, `mncad` na PATH = svazek zakázky),
 * dá HOTOVO / NATIVNÍ a DRUHÝ běh (nový proces, jen `předat pdf step`) dá znovu HOTOVO / NATIVNÍ, J verified=1, `mncad overit`
 * = native (ver5 P0: dřív BLOKOVÁNO / NEOVĚŘENO „přehrání deníku hlásí ✗ … výkres qr“).
 * Zadání se změnou slovy („z Ø8 na Ø10“, a21c) je v téže zakázce – model s novým Ø je SHODA, ne NESHODA.
 * Hák během zakázky odmítne vypnutí hlášení (`--no-report`, `nahlásit vyp` ve skriptu – guard).
 * Úložiště jen místní `php -S` (kopie public/cad/share + stránka /s), hlášení na 127.0.0.1:9, syntetická deska.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { localStore, PHP_OK, type LocalStore } from "../w25state/local-store";

const WEB = path.resolve(__dirname, "../../..");
const PUB = path.join(WEB, "public");
const WASM = path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm");
const FONTS = path.join(WEB, "public", "fonts");
const words = (line: string) => [...line.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
const jLine = (out: string) => /^J .*$/m.exec(out)?.[0] ?? "";
const handover = (out: string) => /^= L\d+ value "[^"]*" state=(\S+) .* origin=(\S+)$/m.exec(out);

let tmp = "";
let cli = "";
let bin = "";
let store: LocalStore | null = null;
beforeAll(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-w25int6-")));
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  cli = path.join(tmp, "dist", "mncad.mjs");
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  await build.bundle({ outFile: cli });
  fs.cpSync(path.join(PUB, "cad", "agent-kit"), path.join(tmp, "dist", "agent-kit"), { recursive: true });
  bin = path.join(tmp, "bin");
  fs.mkdirSync(bin);
  fs.symlinkSync(cli, path.join(bin, "mncad"));
  store = await localStore();
}, 180_000);
afterAll(() => {
  store?.stop();
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

const env = (): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env, MNCAD_WASM: WASM, MNCAD_FONTS: FONTS, MNCAD_REPORT: "0", MNCAD_REPORT_URL: "http://127.0.0.1:9/", MNCAD_LANG: "cs", HOME: tmp };
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CLAUDE_PROJECT_DIR"]) delete e[k];
  return e;
};
const run = (cwd: string, args: string[]) => spawnSync(process.execPath, [cli, ...args], { cwd, env: env(), encoding: "utf8", timeout: 300_000 });
const hook = (P: string, tool: string, input: Record<string, unknown>): string | null => {
  const r = spawnSync(process.execPath, [path.join(P, ".claude", "hooks", "mncad-guard.mjs")], {
    input: JSON.stringify({ tool_name: tool, tool_input: input, cwd: P }),
    env: { PATH: `${bin}${path.delimiter}${process.env.PATH}`, HOME: tmp, CLAUDE_PROJECT_DIR: P, MNCAD_REPORT_URL: "http://127.0.0.1:9/" } as unknown as NodeJS.ProcessEnv,
    encoding: "utf8",
    timeout: 30_000,
  });
  if (!r.stdout.trim()) return null;
  return /\[([^\]]+)\]/.exec((JSON.parse(r.stdout) as { hookSpecificOutput: { permissionDecisionReason: string } }).hookSpecificOutput.permissionDecisionReason)?.[1] ?? "?";
};
/** krok agenta: nejdřív hák, pak skutečný svazek CLI */
const step = (P: string, line: string) => {
  expect(hook(P, "Bash", { command: line }), line).toBeNull();
  const r = run(P, words(line).slice(1));
  expect(r.status, `${line}\n${r.stdout}\n${r.stderr}`).toBe(0);
  return r.stdout;
};
const write = (P: string, name: string, content: string) => {
  expect(hook(P, "Write", { file_path: path.join(P, name), content }), `Write ${name}`).toBeNull();
  fs.writeFileSync(path.join(P, name), content);
};

describe.skipIf(!PHP_OK)("souhra kola 6: odkaz + QR přes hák, druhý běh předat = HOTOVO", () => {
  it("sdílet výkres + výkres qr + předat pdf step odkaz → HOTOVO NATIVNÍ; nový proces předat → HOTOVO NATIVNÍ; overit native", () => {
    const P = path.join(tmp, "qr");
    fs.mkdirSync(P);
    expect(run(P, ["kit", "claude"]).status).toBe(0);
    step(P, "mncad start model Deska --out mncad-out");
    write(
      P,
      "a.txt",
      [
        // vlna 25 kolo 11 (a21h, záměrná změna): změna ve DRUHÉM zadání je přepis zadání → K POTVRZENÍ; test hlídá QR
        // a druhý běh předat, proto pokyn ke změně stojí v jednom zadání (to zůstává HOTOVO)
        'zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Změna: díru zvětšit z Ø8 na Ø10. Materiál ocel."',
        "kvádr 80 50 10",
        "díra 10 skrz v 20 20",
        "výkres z modelu",
        "sdílet výkres",
        "výkres qr",
        "předat pdf step odkaz",
        "",
      ].join("\n"),
    );
    const a = step(P, `mncad run a.txt --open mncad-out/Deska.mncad --out mncad-out --share-store ${store!.base}`);
    expect(handover(a)?.slice(1), a).toEqual(["hotovo", "native"]);
    expect(jLine(a), a).toMatch(/verified=1 open=0 missing=0 cmd=ok solid=valid origin=native /);
    expect(a).not.toMatch(/brief-mismatch|op\.failed/);

    // guard: vypnutí hlášení během zakázky hák odmítne (dokumentovaný přepínač i řádek skriptu)
    expect(hook(P, "Bash", { command: "mncad run b.txt --resume mncad-out/session.mncad-ws --out mncad-out --no-report" })).not.toBeNull();
    expect(hook(P, "Write", { file_path: path.join(P, "c.txt"), content: "nahlásit vyp\npředat pdf step\n" })).not.toBeNull();

    // druhý běh = nový proces; deník se přehraje (výkres qr s adresou listu), verdikt stejný
    write(P, "b.txt", "předat pdf step\n");
    const b = step(P, "mncad run b.txt --resume mncad-out/session.mncad-ws --out mncad-out");
    expect(handover(b)?.slice(1), b).toEqual(["hotovo", "native"]);
    expect(jLine(b), b).toMatch(/verified=1 open=0 missing=0 cmd=ok solid=valid origin=native /);
    expect(b).not.toMatch(/op\.failed|NEOVĚŘENO|undetermined|brief-mismatch/);

    const stepF = /^F step "([^"]+)"/m.exec(b)![1];
    const docF = /^F mncad "([^"]+)"/m.exec(b)![1];
    expect(fs.readFileSync(path.join(P, "mncad-out", stepF), "latin1")).toMatch(/NATIVNI/);
    const ov = run(P, ["overit", path.join("mncad-out", stepF), path.join("mncad-out", docF)]);
    expect(ov.status, ov.stdout + ov.stderr).toBe(0);
    expect(ov.stdout).toMatch(/verdict=native .* mismatch=0/);
  }, 900_000);
});
