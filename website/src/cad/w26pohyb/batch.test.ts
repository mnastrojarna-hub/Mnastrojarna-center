/**
 * Vlna 26: N20-06 (`mncad run --continue`) a N22-14 (`mncad davka`) na skutečném svazku CLI ve skutečných procesech;
 * N20-09 varování před během. Hlášení vypnutá sítí (zkouska.sh / MNCAD_REPORT_URL na zavřený port), syntetická geometrie.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { batchScripts, cmdBatch, itemDirs, statusOf, type BatchArgs, type BatchIo, type BatchItem } from "./batch";
import { freeMemoryMB, lowMemoryNote } from "./mem-start";

const WEB = path.resolve(__dirname, "../../..");
let tmp = "";
let cli = "";
beforeAll(async () => {
  setLang("cs");
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-davka-")));
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  cli = path.join(tmp, "dist", "mncad.mjs");
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  await build.bundle({ outFile: cli });
}, 180_000);
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

const env = () => ({ ...process.env, HOME: tmp, MNCAD_WASM: path.join(WEB, "node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), MNCAD_FONTS: path.join(WEB, "public/fonts"), MNCAD_REPORT_URL: "http://127.0.0.1:9/" });
const mncad = (...a: string[]) => {
  const r = spawnSync(process.execPath, [cli, ...a], { cwd: tmp, env: env(), encoding: "utf8", timeout: 110_000 });
  return { code: r.status, out: r.stdout, err: r.stderr };
};
const write = (name: string, lines: string[]) => {
  fs.mkdirSync(path.dirname(path.join(tmp, name)), { recursive: true });
  fs.writeFileSync(path.join(tmp, name), `${lines.join("\n")}\n`);
};
const HEAD = ['nový díl "Lišta"', "kvádr 200 40 20", ...Array.from({ length: 12 }, (_, i) => `díra 6 skrz v ${12 + 15 * i} 20`)];

describe("N20-06 mncad run --continue", () => {
  it("chyba na řádku 15 → oprava → pokračování provede jen řádky od 15; výstup obsahuje celý díl", () => {
    write("lista.txt", [...HEAD, "díraa 8 skrz v 192 8"]);
    const bad = mncad("run", "lista.txt", "--out", "o1");
    expect(bad.code, bad.out + bad.err).toBe(1);
    expect(bad.err).toMatch(/→ pokračovat jde od řádku 15: opravte řádek 15 a spusťte mncad run lista\.txt --continue/);
    write("lista.txt", [...HEAD, "díra 8 skrz v 192 8"]);
    const good = mncad("run", "lista.txt", "--out", "o1", "--continue", "--progress", "--json");
    expect(good.code, good.out + good.err).toBe(0);
    expect(good.err).toMatch(/pokračuji od řádku 15 – řádky 1–14 jsou hotové z minulého běhu/);
    const ops = [...good.err.matchAll(/^L(\d+) \S+ …/gm)].map((m) => Number(m[1]));
    expect(ops).toContain(15);
    expect(ops.filter((n) => n < 15)).toEqual([]);
    const r = JSON.parse(good.out.trim().split("\n").at(-1)!) as { docs: { volume_mm3: number }[]; files: { name: string }[] };
    expect(r.docs).toHaveLength(1);
    expect(r.docs[0].volume_mm3).toBeCloseTo(200 * 40 * 20 - 12 * Math.PI * 9 * 20 - Math.PI * 16 * 20, 0);
    expect(r.files.map((f) => f.name)).toContain("Lišta.step");
    // hotový běh: bod zmizel, další --continue to řekne
    const again = mncad("run", "lista.txt", "--out", "o1", "--continue");
    expect(again.code).toBe(3);
    expect(again.err).toMatch(/není odkud pokračovat/);
  }, 120_000);
  it("změněný řádek před chybou: kód 3 a číslo řádku, nic se nespočítá", () => {
    write("zmena.txt", ['nový díl "Z"', "kvádr 30 30 10", "díraa 5"]);
    expect(mncad("run", "zmena.txt", "--out", "o2").code).toBe(1);
    write("zmena.txt", ['nový díl "Z"', "kvádr 31 30 10", "díra 5 skrz v 0 0"]);
    const r = mncad("run", "zmena.txt", "--out", "o2", "--continue");
    expect(r.code).toBe(3);
    expect(r.err).toMatch(/řádek 2 se od minulého běhu změnil/);
  }, 120_000);
});

describe("N22-14 mncad davka", () => {
  it("vadná položka ostatní nezastaví; soupis; --continue hotové přeskočí a vadnou dokončí od řádku", () => {
    write("dily/1-deska.txt", ['nový díl "Deska"', "kvádr 60 40 10"]);
    write("dily/2-vadny.txt", ['nový díl "Vadný"', "kvádr 30 30 10", "díraa 5 skrz v 0 0"]);
    write("dily/3-cep.txt", ['nový díl "Čep"', "válec 20 40"]);
    const a = mncad("davka", "dily", "--out", "d1");
    expect(a.code, a.out + a.err).toBe(1);
    expect(a.out).toMatch(/Dávka: 3\/3 položek · hotovo \d · s varováním \d · nehotovo 1 · spadlo 0/);
    expect(a.out).toMatch(/2-vadny\.txt – NEHOTOVO/);
    expect(a.out).toMatch(/✗ řádek 3: .*díraa.*\[parse\.error\]/);
    expect(a.out).toMatch(/Soupis není schválení výroby/);
    const j = JSON.parse(fs.readFileSync(path.join(tmp, "d1/davka.json"), "utf8")) as { items: BatchItem[] };
    expect(j.items.map((x) => x.status === "error")).toEqual([false, true, false]);
    expect(j.items[2].files).toContain("Čep.step");
    // chyba má ID hlášení (fronta položky), když je hlášení zapnuté; vypnuté zkušební prostředí = prázdné pole
    expect(Array.isArray(j.items[1].reports)).toBe(true);
    write("dily/2-vadny.txt", ['nový díl "Vadný"', "kvádr 30 30 10", "díra 5 skrz v 0 0"]);
    const b = mncad("davka", "dily", "--out", "d1", "--continue");
    expect(b.code, b.out + b.err).toBe(0);
    expect(b.err).toMatch(/1\/3 .*1-deska\.txt: hotové z minulé dávky/);
    expect(b.out.match(/z minulé dávky, beze změny/g)).toHaveLength(2);
    expect(b.out).toMatch(/2-vadny\.txt – hotovo/);
    expect(fs.existsSync(path.join(tmp, "d1/2-vadny/Vadný.step"))).toBe(true);
  }, 300_000);
  it("položka zabitá systémem (137) nebo limitem dávku nezastaví a soupis řekne příčinu", async () => {
    write("k/a.txt", ["kvádr 1 1 1"]);
    write("k/b.txt", ["kvádr 1 1 1"]);
    const out: string[] = [];
    const io: BatchIo = { cwd: tmp, env: {}, entry: cli, stdout: (s) => void out.push(s), stderr: () => {} };
    const args: BatchArgs = { cmd: "davka", items: ["k"], out: "d2", cont: false, json: false, pass: [], lang: "cs" };
    const ok = { code: 0, err: "", out: JSON.stringify({ counts: { ok: 1, warnings: 0, errors: 0 }, entries: [], files: [{ name: "b.step" }] }) };
    const code = await cmdBatch(args, io, async (_io, argv) => (/a\.txt$/.test(argv[0]) ? { code: 137, out: "", err: "" } : ok));
    expect(code).toBe(4);
    expect(out[0]).toMatch(/a\.txt – SPADLO · kód 137/);
    expect(out[0]).toMatch(/nedostatek paměti; ostatní položky pokračují/);
    expect(out[0]).toMatch(/b\.txt – hotovo · kód 0/);
  });
  it("seznam skriptů, složky položek a verdikty", () => {
    expect(batchScripts(["dily"], tmp).map((f) => path.basename(f))).toEqual(["1-deska.txt", "2-vadny.txt", "3-cep.txt"]);
    expect(() => batchScripts(["neni.txt"], tmp)).toThrow(/neexistuje/);
    expect(itemDirs(["/a/dil.txt", "/b/dil.txt", "/b/DIL.txt"])).toEqual(["dil", "dil-2", "DIL-3"]);
    expect(statusOf(0, { counts: { ok: 1, warnings: 2, errors: 0 } } as never)).toBe("warn");
    expect(statusOf(5, { counts: { ok: 1, warnings: 0, errors: 1 } } as never)).toBe("dead");
  });
});

describe("N20-09 málo volné paměti", () => {
  it("varuje před během, jen když je paměti opravdu málo; radí postupný běh a nižší mez", () => {
    expect(lowMemoryNote(2048, 8000)).toBeNull();
    expect(lowMemoryNote(2048, 700)).toMatch(/volných jen 700 MB .*kód 137.*mncad davka.*--max-mem na 512/);
    expect(lowMemoryNote(512, 700)).toBeNull();
    expect(freeMemoryMB(() => "MemTotal: 1 kB\nMemAvailable:    2097152 kB\n")).toBe(2048);
    expect(freeMemoryMB()).toBeGreaterThan(0);
  });
});
