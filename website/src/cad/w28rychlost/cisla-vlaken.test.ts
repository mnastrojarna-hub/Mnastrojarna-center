// Sestavení z mezipaměti po změně vlákna: společný kód musí vlákno poznat pořád pod stejným jménem (VE28-13).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { afterAll, describe, expect, it } from "vitest";
// @ts-expect-error – prostý skript sestavení bez typů
import { workerId, WorkerIdsPlugin } from "../../../scripts/cisla-vlaken.mjs";

const load = createRequire(path.resolve(__dirname, "../../../package.json"));
const pack = load("next/dist/compiled/webpack/webpack") as { init: () => void; webpack: (o: object, cb: (e: unknown, s: { hasErrors(): boolean; toString(): string }) => void) => { close(f: () => void): void } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mcad-vlakna-"));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

const write = (f: string, text: string) => fs.writeFileSync(path.join(dir, f), text);
async function build(): Promise<Record<string, string>> {
  const out = path.join(dir, "out");
  fs.rmSync(out, { recursive: true, force: true });
  pack.init();
  await new Promise<void>((ok, bad) => {
    const c = pack.webpack(
      {
        mode: "production",
        context: dir,
        entry: { page: "./page.js" },
        output: { path: out, filename: "[name].js", chunkFilename: "[id].js" },
        optimization: { minimize: false, chunkIds: "deterministic", moduleIds: "deterministic", concatenateModules: false },
        cache: { type: "filesystem", cacheDirectory: path.join(dir, "cache"), version: "1", idleTimeoutForInitialStore: 0, idleTimeout: 0 },
        plugins: [new WorkerIdsPlugin()],
      },
      (e, s) => (e || s.hasErrors() ? bad(e ?? new Error(s.toString())) : c.close(() => ok())),
    );
  });
  return Object.fromEntries(fs.readdirSync(out).map((f) => [f, fs.readFileSync(path.join(out, f), "utf8")]));
}

describe("stálá jména výpočetních vláken", () => {
  it("jméno ze souboru; stejně pojmenované soubory rozliší složka", () => {
    expect(workerId("/a/cad/cad.worker.ts")).toBe("cad-worker");
    expect(workerId("C:\\a\\w28uloha\\worker.ts", 1)).toBe("w28uloha-worker");
  });
  it("po změně obsahu vlákna se jméno nezmění a podmínky společného kódu platí i z mezipaměti", async () => {
    write("lib.js", "const only = () => 'jen vlakno';\nexport const text = only;\nexport const both = 1;\n");
    write("page.js", "import { both } from './lib.js';\nconsole.log(both);\nnew Worker(new URL('./one.worker.js', import.meta.url));\nnew Worker(new URL('./two.worker.js', import.meta.url));\n");
    write("one.worker.js", "import { text, both } from './lib.js';\nself.r = text() + both;\n");
    write("two.worker.js", "import { text } from './lib.js';\nself.r = text();\n");
    const a = await build();
    expect(Object.keys(a).sort()).toEqual(["one-worker.js", "page.js", "two-worker.js"]);
    write("extra.js", "export const more = () => self.more;\n");
    write("one.worker.js", "import { text, both } from './lib.js';\nimport { more } from './extra.js';\nself.r = text() + both + more();\n");
    const b = await build();
    expect(Object.keys(b).sort()).toEqual(Object.keys(a).sort());
    // každé jméno v podmínce společného kódu patří některému vláknu
    for (const text of Object.values(b)) for (const m of text.matchAll(/\/\^\(([^)]+)\)\$\/\.test\(__webpack_require__\.j\)/g)) for (const id of m[1].split("|")) expect(Object.keys(b)).toContain(`${id.replace(/\\/g, "")}.js`);
    // vlákno opravdu běží
    const self: { r?: string; more?: string } = { more: "!" };
    new Function("self", "importScripts", "location", b["one-worker.js"])(self, () => undefined, { href: "http://127.0.0.1/" });
    expect(self.r).toBe("jen vlakno1!");
  });
});
