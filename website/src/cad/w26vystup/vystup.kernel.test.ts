/**
 * Vlna 26, noční oprava hlášení 24. 12. – stopa „výstup“ (Q26-07, Q26-08, Q26-13, porovnání se STEP). Neutrální
 * syntetická geometrie (kvádry, čep), vlastní názvy.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import type { RunReport } from "../engine/protocol-types";
import { runScript } from "../engine/run";
import { clearDrawingMemo } from "../engine/sheet-eval";
import { agentState, fileChecked } from "../engine/agent-state";
import { writeDocFormat, type OutNote } from "../engine/files";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const errs = (r: RunReport) => r.entries.filter((e) => e.level === "error").map((e) => `${e.code} ${e.text}`);
const warns = (r: RunReport) => r.entries.filter((e) => e.level === "warn").map((e) => `${e.code} ${e.text}`);

describe("stopa výstup – kontrola hotového výstupu", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  afterEach(() => clearDrawingMemo());
  const run = async (lines: string[], inputs: Record<string, Uint8Array> = {}, ws = new MemoryWorkspace()) => {
    const host: EngineHost & { files: ReturnType<typeof memoryFileSink> } = { kernel, files: memoryFileSink(), inputs: memoryFileSource(inputs), now: () => Date.now() };
    const r = await runScript(ws, lines.join("\n"), host);
    return { r, host, ws, txt: formatConsole(r) };
  };

  describe("Q26-08 – vlastní PDF a zpětné čtení", () => {
    const BLOCK = ['nový díl "Kostka Q8"', "kvádr 36 15 12", "materiál 1.2379", "výkres A4 měřítko 1:1 pohledy přední,horní", "kótovat nic", "výkres kóta svisle pohled přední 36 0 36 12 odsazení 10", "výkres kóta svisle pohled horní 36 0 36 15 odsazení 10", "výkres kóta vodorovně pohled horní 0 0 36 0 odsazení 10"];

    it("kótovací čára na hraně pohledu (odsazení 0) i uvnitř pohledu: PDF projde zpětným čtením úplné", async () => {
      const { r, txt } = await run([...BLOCK, "výkres kóta vodorovně pohled přední 0 12 36 12 odsazení 0", "výkres kóta šikmo pohled horní 0 0 36 15 odsazení -4", "výkres ověřit výstup pdf"]);
      expect(errs(r), txt).toEqual([]);
      expect(txt).toMatch(/PDF ověřeno zpětným čtením: kóty 5\/5 · šipky 10\/10/);
    }, 300_000);

    it("kóta zčásti za hranou listu: příčina a krátké id (a4) v hlášce, ne jen „chybí čáry 2, šipky 1“; výkres stav ji hlásí předem", async () => {
      const { r, txt } = await run([...BLOCK, "výkres kóta šikmo pohled horní 0 0 36 15 odsazení -100", "výkres stav", "výkres ověřit výstup pdf"]);
      // před exportem: otevřený bod listu jmenuje kótu a příčinu
      const before = warns(r).filter((x) => /mimo list/.test(x));
      expect(before.join("\n"), txt).toMatch(/kóta a4 „39“ leží zčásti mimo list \(přesah [\d,]+ mm\)/);
      // export: soubor kótu nést nemůže – ✗ zůstává, ale s příčinou a úpravou, kterou parser přijme
      const e = errs(r).filter((x) => x.startsWith("drawing.output-mismatch"));
      expect(e, txt).toHaveLength(1);
      expect(e[0]).toMatch(/kóta a4 „39“ leží zčásti mimo list/);
      expect(e[0]).toMatch(/výkres upravit a4 odsazení=/);
      expect(e[0]).toMatch(/v souboru chybí: čáry 2, šipky \/ plošky 1/);
    }, 300_000);

    it("po úpravě podle rady (výkres upravit a4 odsazení=…) PDF projde", async () => {
      const { r, txt } = await run([...BLOCK, "výkres kóta šikmo pohled horní 0 0 36 15 odsazení -100", "výkres upravit a4 odsazení=-4", "výkres ověřit výstup pdf"]);
      expect(errs(r), txt).toEqual([]);
      expect(txt).toMatch(/PDF ověřeno zpětným čtením: kóty 4\/4/);
    }, 300_000);
  });
  describe("Q26-07 – stav exportu sestavy: PDF i CSV kusovníku ověřené zpětným čtením", () => {
    // přezdívka „C1“ a id pozic tvaru označení: zároveň Q26-04 (označení pozice není údaj razítka – list sestavy se vyhodnotí)
    const ASM = [
      'nový díl "Deska S"', "kvádr 100 60 12", "materiál 1.2379", "výkres A4 měřítko 1:2 pohledy přední,horní", "výkres dokótovat", 'výkres razítko číslo="V-001"',
      'nový díl "Cep S"', "válec 20 30", "materiál 1.0503", "výkres A4 měřítko 1:1 pohledy přední,horní", "výkres dokótovat", 'výkres razítko číslo="V-002"',
      'nová sestava "Celek S"', 'vložit "Deska S" v 0 0 0 ukotvit jako "D1"', 'vložit "Cep S" v 50 30 12 jako "C1"', 'sestava komponenta "D1" číslo "V-001"', 'sestava komponenta "C1" číslo "V-002"',
      "výkres A3 měřítko 1:1 pohledy přední,horní", "výkres kusovník ano",
    ];

    it("výkres export pdf + csv: oba ℹ drawing.output-verified → export=ok (dřív unchecked) a P nejmenuje ověřené soubory", async () => {
      const { r: r0, host, ws, txt } = await run([...ASM, "výkres export pdf", "výkres export csv"]);
      // soubory běhu, jak je CLI / HTTP vloží do reportu (řádky F)
      const r = { ...r0, files: [...host.files.files.values()].map((x) => x.file) };
      expect(errs(r), txt).toEqual([]);
      const ver = r.entries.filter((e) => e.code === "drawing.output-verified");
      expect(ver.map((e) => (e.data as { format?: string }).format).sort(), txt).toEqual(["csv", "pdf"]);
      expect(r.files.map((f) => f.format).sort(), txt).toEqual(["csv", "pdf"]);
      const st = agentState(r, ws.present());
      expect(st.verdicts.export, st.header.join("\n")).toBe("ok");
      expect(st.header[1]).not.toMatch(/export=unchecked/);
    }, 300_000);

    it("kusovník celého dokumentu (výkres export csv dokument) a závěr běhu CLI (--formats csv) projdou zpětným čtením → export=ok", async () => {
      const { r: r0, host, ws, txt } = await run([...ASM, "výkres export csv dokument"]);
      const r = { ...r0, files: [...host.files.files.values()].map((x) => x.file) };
      expect(errs(r), txt).toEqual([]);
      expect(r.files.map((f) => f.format), txt).toEqual(["csv"]);
      expect(agentState(r, ws.present()).verdicts.export, txt).toBe("ok");
      // závěr běhu CLI: writeDocFormat(…, "csv") – ℹ drawing.output-verified s formátem, soubor zapsán
      const notes: OutNote[] = [];
      const sink = memoryFileSink();
      const files = await writeDocFormat({ kernel, files: sink }, ws, ws.present(), "csv", (n) => notes.push(n));
      expect(files.map((f) => f.format)).toEqual(["csv"]);
      const ver = notes.filter((n) => n.code === "drawing.output-verified");
      expect(ver.map((n) => n.data)).toEqual([{ format: "csv" }]);
      expect(String(ver[0].args?.[0])).toMatch(/CSV ověřeno zpětným čtením: řádky kusovníku 2\/2/);
      expect(fileChecked({ entries: ver.map((n) => ({ line: null, level: "note" as const, code: n.code, text: "", doc: "Celek S", data: n.data })) }, files[0])).toBe(true);
    }, 300_000);

    it("ověření PDF nepotvrdí CSV ani cizí soubor CSV téhož dokumentu; záznam bez dat platí jen pro soubor výkresu", () => {
      const file = (name: string, format: string) => ({ name, format, bytes: 1, sha256: "x", doc: "Celek" });
      const ent = (data?: unknown) => ({ line: 1, level: "note" as const, code: "drawing.output-verified", text: "t", doc: "Celek", ...(data ? { data } : {}) });
      expect(fileChecked({ entries: [ent({ format: "pdf", file: "a.pdf" })] }, file("a.pdf", "pdf"))).toBe(true);
      expect(fileChecked({ entries: [ent({ format: "pdf", file: "a.pdf" })] }, file("k.csv", "csv"))).toBe(false);
      expect(fileChecked({ entries: [ent({ format: "csv", file: "k.csv" })] }, file("k.csv", "csv"))).toBe(true);
      expect(fileChecked({ entries: [ent({ format: "csv", file: "k.csv" })] }, file("pohyb.csv", "csv"))).toBe(false);
      expect(fileChecked({ entries: [ent({ format: "csv" })] }, file("k.csv", "csv"))).toBe(true);
      expect(fileChecked({ entries: [ent()] }, file("a.pdf", "pdf"))).toBe(true);
      expect(fileChecked({ entries: [ent()] }, file("k.csv", "csv"))).toBe(false);
      expect(fileChecked({ entries: [] }, file("k.csv", "csv"))).toBe(false);
    });
  });
  describe("compare.mismatch – porovnání s referenčním STEP (rozhodnutí: oprávněný nález, ne vada)", () => {
    // rotační díl se zápichem; reference = vlastní STEP téhož dílu
    const SHAFT = ['nový díl "Hridel P"', "válec 30 100", "válec 36 20 v 0 0 100"];
    const CMP = 'porovnat "ref.stp" tolerance 0,01 zarovnat auto mapa ne přísně';
    const stepOf = async (lines: string[]) => {
      const { host, txt } = await run([...lines, "export step"]);
      const f = [...host.files.files.values()].find((x) => x.file.format === "step");
      expect(f, txt).toBeTruthy();
      return f!.data;
    };

    it("shodný model → shoda bez ✗; model bez osazení / s jiným průměrem → ✗ compare.mismatch s objemem rozdílu", async () => {
      const ref = await stepOf(SHAFT);
      const same = await run([...SHAFT, CMP], { "ref.stp": ref });
      expect(errs(same.r), same.txt).toEqual([]);
      expect(warns(same.r).filter((x) => x.startsWith("compare.")), same.txt).toEqual([]);
      // změněný model: osazení má jiný průměr (objem se liší o ~2,7 cm³)
      const diff = await run(['nový díl "Hridel P"', "válec 30 100", "válec 32 20 v 0 0 100", CMP], { "ref.stp": ref });
      const e = errs(diff.r).filter((x) => x.startsWith("compare.mismatch"));
      expect(e, diff.txt).toHaveLength(1);
      expect(e[0]).toMatch(/cm³/);
    }, 300_000);
  });
  describe("N22-05 – kontrola tolerancí: prázdný rozsah není úspěch", () => {
    const PIN = ['nový díl "Cep T"', "válec 6,4 30", "materiál 1.0503", "výkres A4 měřítko 2:1 pohledy přední,horní", "výkres dokótovat"];
    it("tolerovaná kóta bez označení funkční: ℹ s počty a id, ne „✓ není co kontrolovat“; list bez tolerancí beze změny", async () => {
      const a = await run([...PIN, "výkres tolerance Ø6,4 h6", "výkres kontrola tolerancí"]);
      expect(errs(a.r), a.txt).toEqual([]);
      expect(a.txt).toMatch(/ℹ kontrola tolerancí: rozsah kontroly je prázdný – funkčních rozměrů 0, tolerovaných kót na listu 1: a\d+ Ø6,4[^;]*h6[^;]*; tyto kóty se NEKONTROLOVALY/);
      expect(a.txt).not.toMatch(/✓ kontrola tolerancí/);
      const b = await run([...PIN, "výkres kontrola tolerancí"]);
      expect(b.txt).toMatch(/✓ kontrola tolerancí: list nemá funkční rozměry/);
    }, 300_000);
  });
});
