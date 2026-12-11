/**
 * Vlna 25, A10 / kap. 4a.3 + zkouška vynucení 4a.6 č. 2: doklad původu se skutečným jádrem. Nativní model → štítek
 * NATIVNÍ (přehrání deníku v čisté relaci); STEP téhož tvaru načtený jako import → S IMPORTEM, nikdy NATIVNÍ; výstup
 * z jiného / upraveného deníku → ✗ origin.mismatch. Syntetická geometrie s neutrálními názvy.
 */
import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { formatShort } from "../engine/protocol";
import { clearProofs, dxfOriginOf, stepOriginOf } from "../provenance";
import { verifyOutputFile } from "../engine/provenance-replay";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

const NATIVE = ['zakázka začít model "Zkouška"', "nový díl Deska", "kvádr 40 30 10", "díra 6 skrz v 20 15", "export step"].join("\n");

describe("doklad původu se skutečným jádrem (A10)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (inputs: Record<string, Uint8Array> = {}): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource(inputs), now: () => Date.now() });
  beforeEach(() => clearProofs());

  const fileOf = (h: { files: ReturnType<typeof memoryFileSink> }, ext: string) => {
    const n = [...h.files.files.keys()].reverse().find((x) => x.endsWith(ext));
    if (!n) throw new Error(`soubor *${ext} chybí: ${[...h.files.files.keys()].join(", ")}`);
    return h.files.files.get(n)!.data;
  };
  const text = (b: Uint8Array) => new TextDecoder().decode(b);
  const enc = (s: string) => new TextEncoder().encode(s);
  /** nativní model se zakázkou: STEP + deník */
  async function native(script = NATIVE) {
    const h = hostOf();
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, `${script}\nzakázka deník`, h, {});
    expect(r.entries.filter((e) => e.level === "error"), formatShort(r, { budget: Infinity })).toEqual([]);
    return { h, ws, r, get step() {
      return fileOf(h, ".step");
    }, journal: fileOf(h, ".txt") };
  }

  it("nativní model: STEP nese NATIVNÍ (hlavička FILE_DESCRIPTION), zakázka ověřit = native, mncad overit = native", async () => {
    const n = await native();
    expect(stepOriginOf(n.step)?.kind).toBe("native");
    expect(text(n.step.subarray(0, 800))).toMatch(/FILE_DESCRIPTION\(\(.*'MNCAD origin: NATIVNI - overeno prehranim; origin=native job=Z\S+ journal=[0-9a-f]{8} n=3 /s);
    const r2 = await runScript(n.ws, "zakázka ověřit", n.h, {});
    expect(formatShort(r2, { budget: Infinity })).toMatch(/^= L1 \S+ "Deska" verdict=native job=\S+ journal=[0-9a-f]{8} geo=([0-9a-f]{8}) replay=\1 /m);
    // ověření u příjemce: jen výstup a deník, čistá relace (bez dokladů z této relace)
    clearProofs();
    const v = await verifyOutputFile(hostOf({ "vystup.step": n.step, "denik.txt": n.journal }), "vystup.step", "denik.txt");
    expect(v).toMatchObject({ kind: "native", mismatch: false, imports: [], reasons: [] });
    expect(v.geo).toBe(v.replayGeo);
  }, 240_000);

  it("STEP téhož tvaru načtený jako import → S IMPORTEM, nikdy NATIVNÍ (ani s podvrženým štítkem)", async () => {
    const n = await native();
    // tentýž tvar přes import STEP v nové zakázce
    const h = hostOf({ "tvar.step": n.step });
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, 'zakázka začít model "Převzato"\notevřít "tvar.step"\nexport step jako Prevzato\nzakázka deník\nzakázka ověřit', h, {});
    const out = formatShort(r, { budget: Infinity });
    const imp = fileOf(h, ".step");
    expect(stepOriginOf(imp)).toMatchObject({ kind: "imported", imports: ["tvar.step"] });
    expect(out).toMatch(/verdict=imported/);
    expect(r.entries.some((e) => e.code === "origin.imported")).toBe(true);
    clearProofs();
    const j = fileOf(h, ".txt");
    const v = await verifyOutputFile(hostOf({ "a.step": imp, "d.txt": j }), "a.step", "d.txt");
    expect(v.kind).toBe("imported");
    // podvržený štítek NATIVNÍ v hlavičce importovaného výstupu → pořád S IMPORTEM + nesoulad
    const forged = enc(text(imp).replace("origin=imported", "origin=native").replace("S IMPORTEM", "NATIVNI - overeno prehranim"));
    const vf = await verifyOutputFile(hostOf({ "a.step": forged, "d.txt": j }), "a.step", "d.txt");
    expect(vf.kind).not.toBe("native");
    expect(vf.mismatch).toBe(true);
    // cizí STEP stejného tvaru bez štítku + nativní deník → ne NATIVNÍ (výstup nenese štítek)
    const h0 = hostOf();
    await runScript(new MemoryWorkspace(), "nový díl Deska\nkvádr 40 30 10\ndíra 6 skrz v 20 15\nexport step", h0, {});
    const plain = fileOf(h0, ".step");
    expect(stepOriginOf(plain)).toBeNull();
    const vp = await verifyOutputFile(hostOf({ "p.step": plain, "d.txt": n.journal }), "p.step", "d.txt");
    expect(vp.kind).toBe("undetermined");
  }, 240_000);

  it("změněná historie / jiný model → ✗ origin.mismatch, ne NATIVNÍ", async () => {
    const n = await native();
    const edited = enc(text(n.journal).replace("kvádr 40 30 10", "kvádr 40 30 12"));
    const v = await verifyOutputFile(hostOf({ "s.step": n.step, "d.txt": edited }), "s.step", "d.txt");
    expect(v.kind).toBe("undetermined");
    expect(v.mismatch).toBe(true);
    expect(v.reasons.join(" ")).toMatch(/jinému deníku|geometrie/);
    // totéž textem: zakázka ověřit "výstup" "deník" → ✗ origin.mismatch
    const r = await runScript(new MemoryWorkspace(), 'zakázka ověřit "s.step" "d.txt"', hostOf({ "s.step": n.step, "d.txt": edited }), {});
    expect(r.entries.some((e) => e.code === "origin.mismatch" && e.level === "error")).toBe(true);
    // výstup z pozdější práce v zakázce: štítek uvádí počet řádků – pozdější řádky deníku výstup nezneplatní
    const more = enc(`${text(n.journal)}zaoblit 1\n`);
    const vm = await verifyOutputFile(hostOf({ "s.step": n.step, "d.txt": more }), "s.step", "d.txt");
    expect(vm.kind).toBe("native");
  }, 240_000);

  it("PDF a DXF listu: razítko původu na listu (+ komentář DXF), ověření přehráním a zpětným čtením", async () => {
    const n = await native([...NATIVE.split("\n").slice(0, 4), "výkres A4 na šířku pohledy přední,horní", "výkres nepředepsané ISO 2768-mK", "výkres export pdf", "výkres export dxf"].join("\n"));
    const pdf = fileOf(n.h, ".pdf");
    const dxf = fileOf(n.h, ".dxf");
    expect(dxfOriginOf(text(dxf))?.kind).toBe("native");
    expect(text(dxf)).toMatch(/Původ MNCAD|P.vod MNCAD|\[N:Z\S+:[0-9a-f]{8}:\d+:/);
    clearProofs();
    for (const [name, data] of [["v.pdf", pdf], ["v.dxf", dxf]] as const) {
      const v = await verifyOutputFile(hostOf({ [name]: data, "d.txt": n.journal }), name, "d.txt");
      expect(v, name).toMatchObject({ kind: "native", mismatch: false });
      expect(v.stamp?.kind, name).toBe("native");
      const bad = enc(text(n.journal).replace("kvádr 40 30 10", "kvádr 40 30 12"));
      const vb = await verifyOutputFile(hostOf({ [name]: data, "d.txt": bad }), name, "d.txt");
      expect(vb.kind, name).not.toBe("native");
      expect(vb.mismatch, name).toBe(true);
    }
    // upravený výstup (kóta 40 → 41 v DXF) se správným deníkem → nesoulad listu
    expect(/\n1\r?\n40\r?\n/.test(text(dxf))).toBe(true);
    const tampered = enc(text(dxf).replace(/\n1(\r?\n)40(\r?\n)/, "\n1$141$2"));
    const vt = await verifyOutputFile(hostOf({ "t.dxf": tampered, "d.txt": n.journal }), "t.dxf", "d.txt");
    expect(vt).toMatchObject({ kind: "undetermined", mismatch: true });
    expect(vt.reasons.join(" ")).toMatch(/list výstupu neodpovídá/);
  }, 240_000);
});
