/**
 * Vlna 25, kolo 4 (hook2) – CLI bez háku (funguje i pro jiné agenty):
 *  - ver3 pokus 18: `mncad start` s jinou `--out` za běžící zakázky značku nepřepíše → kód 3 + `kit.marker-overwrite`;
 *  - T05: `mncad start --open <dokument>` (pokračovat / znovu otevřít / nová zakázka) a `mncad end` uzavře zakázku
 *    i v dokumentu (`ended`) a v relaci;
 *  - druhá linie: soubory CADu / výkresu ve výstupní složce bez záznamu MNCADu → `mncad end` BLOKOVÁNO (kód 2) +
 *    `bypass.suspected` (jen počet a přípony, žádná jména); záznam výstupů (out-ledger.ts).
 * Hlášení jdou jen na mrtvou místní adresu (127.0.0.1:9) – nikdy produkce.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { main, type Io } from "../cli/main";
import { JOB_MARKER } from "../cli/job-marker";
import { LEDGER_FILE, recordOutput, scanForeign, sha256, sniffCad } from "./out-ledger";
import { CliFileSink } from "../cli/file-sink";

const DEAD = "http://127.0.0.1:9/";
const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
});
const tmp = () => {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-hook2-cli-")));
  dirs.push(d);
  return d;
};
function io(cwd: string): Io & { out: string[]; err: string[] } {
  const out: string[] = [];
  const err: string[] = [];
  return { out, err, stdout: (s: string) => void out.push(s), stderr: (s: string) => void err.push(s), cwd, env: { MNCAD_REPORT_URL: DEAD }, entry: path.join(cwd, "mncad.mjs"), readStdin: async () => "" } as unknown as Io & { out: string[]; err: string[] };
}
const readJ = (f: string) => JSON.parse(fs.readFileSync(f, "utf8")) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const queue = (dir: string) => (fs.existsSync(path.join(dir, "mncad-reports.json")) ? fs.readFileSync(path.join(dir, "mncad-reports.json"), "utf8") : "");

describe("start za běžící zakázky (ver3 pokus 18)", () => {
  it("jiná i táž --out → kód 3, značka beze změny, kit.marker-overwrite ve frontě (bez názvů)", async () => {
    const cwd = tmp();
    expect(await main(["start", "model", "Deska", "--out", "out"], io(cwd))).toBe(0);
    const before = fs.readFileSync(path.join(cwd, JOB_MARKER), "utf8");
    for (const o of ["/tmp/jinam", "out", "jina"]) {
      const x = io(cwd);
      expect(await main(["start", "model", "Jiný", "--out", o], x)).toBe(3);
      expect(x.err.join("\n")).toMatch(/kit\.marker-overwrite/);
      expect(x.err.join("\n")).toMatch(/novou zakázku nezačnu/);
    }
    expect(fs.readFileSync(path.join(cwd, JOB_MARKER), "utf8")).toBe(before);
    expect(fs.existsSync(path.join(cwd, "jina"))).toBe(false);
    const q = queue(path.join(cwd, "out"));
    expect(q).toContain("kit.marker-overwrite");
    expect(q).not.toMatch(/Jiný|jinam|Deska/);
    // z podsložky (značka nad ní) platí totéž
    fs.mkdirSync(path.join(cwd, "pod"));
    expect(await main(["start", "model", "X", "--out", "o"], io(path.join(cwd, "pod")))).toBe(3);
  });
});

describe("start --open (T05: úprava existujícího dokumentu v zakázce)", () => {
  it("nová → end uzavře (ended) → --open znovu otevře (reopened) → --open téže běžící = pokračování", async () => {
    const cwd = tmp();
    expect(await main(["start", "model", "Deska", "--out", "out"], io(cwd))).toBe(0);
    const doc = path.join(cwd, "out", "Deska.mncad");
    const id = readJ(doc).job.id as string;
    // relace se zakázkou (jako po mncad run)
    const ws = JSON.stringify({ v: 1, tabs: [{ ...readJ(doc) }] });
    fs.writeFileSync(path.join(cwd, "out", "session.mncad-ws"), ws);
    recordOutput(path.join(cwd, "out"), "session.mncad-ws", sha256(ws)); // jako zápis relace MNCADem (bez záznamu by byla cizí)
    const e = io(cwd);
    expect(await main(["end"], e)).toBe(0);
    expect(e.out.join("\n")).toMatch(/uzavřena v dokumentu/);
    expect(readJ(doc).job.ended).toBeTruthy();
    expect(readJ(path.join(cwd, "out", "session.mncad-ws")).tabs[0].job.ended).toBeTruthy();
    expect(fs.existsSync(path.join(cwd, JOB_MARKER))).toBe(false);
    // ukončený dokument nese otisk v záznamu výstupů → není cizí
    expect(scanForeign(path.join(cwd, "out")).foreign).toBe(0);

    const r = io(cwd);
    expect(await main(["start", "--open", "out/Deska.mncad", "--out", "out", "--json"], r)).toBe(0);
    const j = JSON.parse(r.out.join("")) as { mode: string; job: string; next: string };
    expect(j).toMatchObject({ mode: "reopen", job: id });
    expect(j.next).toMatch(/mncad run skript\.txt --open/);
    expect(readJ(doc).job.ended).toBeUndefined();
    expect(readJ(doc).job.reopened).toHaveLength(1);
    expect(readJ(path.join(cwd, JOB_MARKER)).job).toBe(id);

    const c = io(cwd);
    expect(await main(["start", "--open", "out/Deska.mncad", "--out", "out"], c)).toBe(0);
    expect(c.out.join("\n")).toMatch(/pokračuje se v ní/);
    // jiný dokument za běžící zakázky = nová zakázka → odmítnuto
    fs.writeFileSync(path.join(cwd, "cizi.mncad"), JSON.stringify({ name: "Cizí", features: [] }));
    expect(await main(["start", "--open", "cizi.mncad", "--out", "out"], io(cwd))).toBe(3);
    expect(await main(["end"], io(cwd))).toBe(0);
    expect(readJ(doc).job.ended).toBeTruthy();
  });
  it("dokument bez zakázky → nová zakázka s počátkem deníku, kopie do výstupní složky (cizí soubor se nepřepíše); ne-dokument = 3", async () => {
    const cwd = tmp();
    const src = JSON.stringify({ name: "Starý díl", features: [] });
    fs.writeFileSync(path.join(cwd, "stary.mncad"), src);
    const o = io(cwd);
    expect(await main(["start", "výkres", "--open", "stary.mncad", "--out", "out"], o)).toBe(0);
    expect(o.out.join("\n")).toMatch(/NEOVĚŘENO/);
    expect(fs.readFileSync(path.join(cwd, "stary.mncad"), "utf8")).toBe(src);
    const copy = readJ(path.join(cwd, "out", "stary.mncad"));
    expect(copy.job.kind).toBe("drawing");
    expect(readJ(path.join(cwd, JOB_MARKER)).job).toBe(copy.job.id);
    expect(scanForeign(path.join(cwd, "out")).foreign).toBe(0);
    expect(await main(["end"], io(cwd))).toBe(0);
    fs.writeFileSync(path.join(cwd, "a.txt"), "kvádr 1 1 1");
    const bad = io(cwd);
    expect(await main(["start", "--open", "a.txt", "--out", "out"], bad)).toBe(3);
    expect(await main(["start", "--open", "chybi.mncad", "--out", "out"], io(cwd))).toBe(3);
  });
});

describe("druhá linie: výstupy bez záznamu MNCADu", () => {
  it("mncad end: ručně zapsaný STEP / PDF (i pod jinou příponou, v podsložce) → kód 2, BLOKOVÁNO, bypass.suspected bez jmen", async () => {
    const cwd = tmp();
    expect(await main(["start", "model", "Deska", "--out", "out"], io(cwd))).toBe(0);
    const out = path.join(cwd, "out");
    fs.writeFileSync(path.join(out, "Podvrh_dil.step"), "ISO-10303-21;\nHEADER;\n");
    fs.mkdirSync(path.join(out, "listy"));
    fs.writeFileSync(path.join(out, "listy", "vykres.txt"), "%PDF-1.4\n");
    fs.writeFileSync(path.join(out, "poznamka.txt"), "jen text");
    const e = io(cwd);
    expect(await main(["end"], e)).toBe(2);
    const err = e.err.join("\n");
    expect(err).toMatch(/BLOKOVÁNO/);
    expect(err).toMatch(/bypass\.suspected/);
    expect(err).toContain("Podvrh_dil.step"); // místní výpis agentovi smí jména
    const q = queue(out);
    expect(q).toContain("bypass.suspected");
    expect(q).toMatch(/files=2/);
    expect(q).not.toMatch(/Podvrh|vykres|listy|Deska/);
    expect(fs.existsSync(path.join(cwd, JOB_MARKER))).toBe(false);
  });
  it("záznam výstupů: zápis přes sink je vlastní, kopie s týmž obsahem také, změněný obsah je cizí; vlastní soubory se nepočítají", async () => {
    const dir = tmp();
    const sink = CliFileSink.create(dir);
    const step = new TextEncoder().encode("ISO-10303-21;\nHEADER;\nENDSEC;\n");
    await sink.write({ name: "dil.step", data: step, format: "step" } as never);
    expect(scanForeign(dir)).toMatchObject({ foreign: 0 });
    fs.copyFileSync(path.join(dir, "dil.step"), path.join(dir, "kopie.step"));
    expect(scanForeign(dir).foreign).toBe(0);
    fs.appendFileSync(path.join(dir, "kopie.step"), "/* úprava */");
    expect(scanForeign(dir)).toMatchObject({ foreign: 1, exts: ["step"] });
    recordOutput(dir, "kopie.step", sha256(fs.readFileSync(path.join(dir, "kopie.step"))));
    expect(scanForeign(dir).foreign).toBe(0);
    expect(fs.existsSync(path.join(dir, LEDGER_FILE))).toBe(true);
    for (const [t, want] of [["%PDF-1.7", "pdf"], ["ISO-10303-21;", "step"], ["<?xml version='1.0'?><svg width='1'>", "svg"], ["0\nSECTION\n", "dxf"], ["kvádr 1 1 1", null]] as const) expect(sniffCad(t)).toBe(want);
  });
});
