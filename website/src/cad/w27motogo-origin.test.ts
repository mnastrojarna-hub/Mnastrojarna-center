/**
 * MG27-03: vlastní .mncad vložený do sestavy není cizí import, ale bez důkazu ani NATIVNÍ. Pokusy o podvrh: ručně upravený
 * soubor, vložený STEP v podsestavě, vypuštěný deník, zaměněný díl v hotové sestavě. Syntetická geometrie.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { clearProofs, docImports, originOf } from "./provenance";
import { proveDoc, verifyOutputFile } from "./engine/provenance-replay";
import { MemoryWorkspace } from "./engine/memory-workspace";
import { modelRev } from "./engine/result-key";
import type { KernelApi } from "./engine/kernel";
import { runScript } from "./engine/run";
import { hostOf, realKernel, texts } from "./w26drobnosti/real-run";
import type { CadDoc } from "./types";

const enc = (d: unknown) => new TextEncoder().encode(JSON.stringify(d));
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const host = async (inputs: Record<string, Uint8Array> = {}) => hostOf((await realKernel()) as unknown as KernelApi, inputs);
async function make(script: string, inputs: Record<string, Uint8Array> = {}): Promise<{ doc: CadDoc; out: string; ws: MemoryWorkspace; files: Map<string, { data: Uint8Array }> }> {
  const h = await host(inputs);
  const ws = new MemoryWorkspace();
  const r = await runScript(ws, script, h, {});
  return { doc: clone(ws.present()), out: texts(r).join("\n"), ws, files: (h.files as unknown as { files: Map<string, { data: Uint8Array }> }).files };
}
const SUB = 'zakázka začít sestava "Rám"\nnový díl "Nosník"\nkvádr 100 10 10\nnová sestava "Rám"\nvložit "Nosník" v 0 0 0 ukotvit\nvložit "Nosník" v 0 50 0';
const MAIN = 'zakázka začít sestava "Celek"\notevřít "podsestava-01.mncad"\nnová sestava "Celek"\nvložit "Rám" v 0 0 0 ukotvit\nvložit "Rám" v 0 0 100';
const verdict = async (doc: CadDoc, inputs: Record<string, Uint8Array> = {}) => {
  clearProofs();
  const p = await proveDoc(await host(inputs), new MemoryWorkspace(), doc);
  return { kind: originOf(doc, modelRev(doc)).kind, reasons: p.reasons.join(" | "), p };
};

describe("MG27-03 původ sestavy z vlastních souborů", () => {
  beforeEach(() => clearProofs());
  it("vlastní podsestava s deníkem = NATIVNÍ po přehrání, dřív neověřeno; soubor téhož jména s jiným názvem dokumentu", async () => {
    const sub = await make(SUB);
    const main = await make(MAIN, { "podsestava-01.mncad": enc(sub.doc) });
    expect(main.out).not.toMatch(/ error /);
    expect(docImports(main.doc)).toEqual([]);
    expect(originOf(main.doc, modelRev(main.doc)).kind).toBe("undetermined");
    const v = await verdict(main.doc);
    expect(v.reasons).toBe("");
    expect(v.kind).toBe("native");
    // deník před vlnou 27 bez záznamu otevření: páruje se podle názvu souboru, jinak neověřeno
    const old = clone(main.doc);
    for (const e of old.job!.journal) delete e.own;
    expect((await verdict(old)).kind).toBe("undetermined");
    expect((await verdict(old, { "podsestava-01.mncad": enc(sub.doc) })).kind).toBe("native");
    // příkaz zakázka ověřit
    const r = await runScript(main.ws, "zakázka ověřit", await host(), {});
    expect(texts(r).join("\n")).toMatch(/verdict=native/);
  }, 240_000);

  it("podsestava otevřená mimo deník (--open) a sestava ve více úrovních", async () => {
    const sub = await make(SUB);
    const mid = await make('zakázka začít sestava "Patro"\notevřít "Rám.mncad"\nnová sestava "Patro"\nvložit "Rám" ukotvit', { "Rám.mncad": enc(sub.doc) });
    const ws = new MemoryWorkspace();
    await ws.openInTab(clone(mid.doc), { origin: "open" });
    await runScript(ws, 'nový díl "Víko"\nzakázka začít sestava "Dům"\nnová sestava "Dům"\nvložit "Patro" ukotvit', await host(), {});
    const v = await verdict(clone(ws.present()));
    expect(v.reasons).toBe("");
    expect(v.kind).toBe("native");
  }, 240_000);

  it("podvrh: upravený soubor, vypuštěný deník, zaměněný díl, posunutý díl → nikdy NATIVNÍ", async () => {
    const sub = await make(SUB);
    const beam = (d: CadDoc) => (d.components![0].source as { doc: CadDoc }).doc;
    // ručně upravený soubor podsestavy (jiný rozměr, deník původní)
    const edited = clone(sub.doc);
    for (const c of edited.components!) for (const f of (c.source as { doc: CadDoc }).doc.features) if (f.type === "box") f.size = [120, 10, 10];
    expect(modelRev(edited)).not.toBe(modelRev(sub.doc));
    const a = await make(MAIN, { "podsestava-01.mncad": enc(edited) });
    const va = await verdict(a.doc);
    expect(va.kind).toBe("undetermined");
    expect(va.reasons).toMatch(/není ověřený|jiná geometrie dílu/);
    // podsestava bez deníku
    const bare = clone(sub.doc);
    delete bare.job;
    for (const c of bare.components!) delete (c.source as { doc: CadDoc }).doc.job;
    const vb = await verdict((await make(MAIN, { "podsestava-01.mncad": enc(bare) })).doc);
    expect(vb.kind).toBe("undetermined");
    expect(vb.reasons).toMatch(/nemá deník/);
    // deník vložené podsestavy označený jako zkrácený
    const cut = clone(sub.doc);
    cut.job!.dropped = 3;
    expect((await verdict((await make(MAIN, { "podsestava-01.mncad": enc(cut) })).doc)).kind).toBe("undetermined");
    // hotová sestava se zaměněným dílem / posunutou komponentou, deníky beze změny
    const main = await make(MAIN, { "podsestava-01.mncad": enc(sub.doc) });
    const swap = clone(main.doc);
    beam(beam(swap)).features = clone(edited.components![0].source as { doc: CadDoc }).doc.features;
    expect((await verdict(swap)).kind).toBe("undetermined");
    const moved = clone(main.doc);
    moved.components![1].placement.position[2] = 101;
    const vm = await verdict(moved);
    expect(vm.kind).toBe("undetermined");
    expect(vm.reasons).toMatch(/jiná poloha/);
    // sestava bez podsestav ze souborů: totéž pravidlo
    const own = clone(sub.doc);
    own.components![1].placement.position[1] = 60;
    expect((await verdict(own)).kind).toBe("undetermined");
    expect((await verdict(sub.doc)).kind).toBe("native");
    // ověření souboru .mncad u příjemce
    const f = await verifyOutputFile(await host({ "a.mncad": enc(moved), "b.mncad": enc(main.doc) }), "a.mncad", "b.mncad");
    expect(f).toMatchObject({ kind: "undetermined", mismatch: true });
    expect((await verifyOutputFile(await host({ "a.mncad": enc(main.doc) }), "a.mncad", "a.mncad")).kind).toBe("native");
    // STEP sestavy: správný = NATIVNÍ, s vyměněnou geometrií pod původním štítkem = nesoulad (dřív rozhodl jen štítek)
    const stepOf = async (d: CadDoc) => {
      const ws = new MemoryWorkspace();
      await ws.openInTab(clone(d), { origin: "open" });
      const h = await host();
      const r = await runScript(ws, "export step", h, {});
      const f = (h.files as unknown as { files: Map<string, { data: Uint8Array }> }).files;
      const hit = [...f.entries()].find(([n]) => n.endsWith(".step"));
      if (!hit) throw new Error(texts(r).join("\n"));
      return new TextDecoder().decode(hit[1].data);
    };
    clearProofs();
    const good = await stepOf(main.doc);
    expect(good).toMatch(/origin=native/);
    const raw = (t: string) => new TextEncoder().encode(t);
    expect((await verifyOutputFile(await host({ "s.step": raw(good), "b.mncad": enc(main.doc) }), "s.step", "b.mncad")).kind).toBe("native");
    const other = await stepOf(moved);
    const forged = other.replace(/'MNCAD origin:[^']*'/, /'MNCAD origin:[^']*'/.exec(good)![0]);
    expect(await verifyOutputFile(await host({ "s.step": raw(forged), "b.mncad": enc(main.doc) }), "s.step", "b.mncad")).toMatchObject({ kind: "undetermined", mismatch: true });
  }, 300_000);

  it("cizí STEP v podsestavě = S IMPORTEM: vložený soubor, díl s prvkem Import i jen řádek deníku", async () => {
    const step = await make('nový díl "Cizí"\nválec 20 30\nexport step');
    const bytes = [...step.files.entries()].find(([n]) => n.endsWith(".step"))![1].data;
    // komponenta ze souboru až v podsestavě – původní zakázka i deník nedotčené (podvrh úpravou souboru)
    const sub = await make(SUB);
    const file = clone(sub.doc);
    file.components!.push({ ...clone(file.components![0]), id: "x1", name: "Nosník 3", source: { kind: "file", fileName: "cizi.step", format: "step", data: Buffer.from(bytes).toString("base64") } });
    const main = await make(MAIN, { "podsestava-01.mncad": enc(file) });
    expect(docImports(main.doc)).toEqual(["cizi.step"]);
    const o = originOf(main.doc, modelRev(main.doc));
    expect(o).toMatchObject({ kind: "imported", imports: ["cizi.step"] });
    expect((await verdict(main.doc)).kind).toBe("imported");
    // podsestava z importovaného dílu; po smazání dílu zůstává import v jejím deníku
    const s2 = await make('zakázka začít sestava "Rám"\notevřít "cizi.step"\nnový díl "Nosník"\nkvádr 100 10 10\nnová sestava "Rám"\nvložit "Nosník" ukotvit', { "cizi.step": bytes });
    const m2 = await make(MAIN, { "podsestava-01.mncad": enc(s2.doc) });
    expect(docImports(m2.doc)).toEqual([]);
    expect(originOf(m2.doc, modelRev(m2.doc))).toMatchObject({ kind: "imported", imports: ["cizi.step"] });
  }, 240_000);

  it("cizí STEP schovaný v dílu vloženém jako těleso = S IMPORTEM, i přes díl v dílu a v sestavě", async () => {
    const step = await make('nový díl "Cizí"\nválec 20 30\nexport step');
    const bytes = [...step.files.entries()].find(([n]) => n.endsWith(".step"))![1].data;
    const m = await make('otevřít "cizi.step"\nnázev Vložka\nnový díl "Držák"\nkvádr 50 50 5\nvložit "Vložka" v 0 0 20\nnový díl "Deska"\nkvádr 90 90 5\nvložit "Držák" v 0 0 30', { "cizi.step": bytes });
    expect(m.doc.name).toBe("Deska");
    expect(m.doc.features.some((f) => f.type === "import")).toBe(false);
    expect(docImports(m.doc)).toEqual(["cizi.step"]);
    expect(originOf(m.doc, modelRev(m.doc)).kind).toBe("imported");
    const asm = { ...clone(m.doc), kind: "assembly", features: [], components: [{ id: "a", name: "Deska", source: { kind: "part", doc: m.doc }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] } }] } as unknown as CadDoc;
    expect(docImports(asm)).toEqual(["cizi.step"]);
  }, 240_000);
});
