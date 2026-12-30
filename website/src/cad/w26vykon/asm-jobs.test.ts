/** Vlna 26, A8: export a kontrola velké sestavy po dílech – stejný model jako z jednoho jádra, pravdivá paměť, Zrušit. */
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { splitStepAssembly } from "../formats/step-assembly";
import { verifyExport, modelBytes } from "../engine/files";
import { makeKernelClient, type KernelClient } from "../kernel-client";
import { inProcessTransport } from "../kernel-inprocess";
import { emptyDoc, type AsmComponent, type CadDoc } from "../types";
import { isBigAsm, withAsmWorkers, type AsmWorkers } from "./asm-jobs";
import { renumber } from "./step-merge";

const WASM = fileURLToPath(new URL("../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm", import.meta.url));
const raw = makeKernelClient(inProcessTransport({ locateFile: (f) => (f.endsWith(".wasm") ? WASM : f) }));
let made = 0;
/** pomocná jádra v testu sdílí jednu instanci (vlákno unese jen jednu) */
const workers: AsmWorkers = { count: () => 3, make: () => (made++, { ...raw, shutdown: () => undefined, onRestart: () => () => undefined }), split: async (d) => splitStepAssembly(d) };

const box = (id: string, size: number[], position = [0, 0, 0]) => ({ id, name: "Kvádr", type: "box", size, position, centered: false, mode: "new" });
const part = (name: string, features: unknown[]) => ({ ...emptyDoc(name), features }) as unknown as CadDoc;
const comp = (id: string, name: string, doc: CadDoc, position: number[], rotation = [0, 0, 0]): AsmComponent => ({ id, name, source: doc.kind === "assembly" ? { kind: "asm", doc } : { kind: "part", doc }, placement: { position, rotation } }) as AsmComponent;
/** 104 různých dílů, opakovaná podsestava v obecné poloze, díl ze dvou těles, skrytá komponenta */
function bigAsm(): CadDoc {
  const parts = Array.from({ length: 101 }, (_, i) => comp(`p${i}`, `Deska ${i}`, part(`Deska ${i}`, [box("b", [10 + i, 20, 5])]), [0, i * 30, 0], [0, 0, i % 7 ? 0 : 33]));
  const two = part("Dvojice", [box("a", [8, 8, 8]), { ...box("c", [4, 4, 4], [20, 0, 0]), mode: "body" }]);
  const sub = { ...emptyDoc("Čep d'uzel #1"), kind: "assembly", components: [comp("s1", "Čep", part("Čep", [box("b", [3, 3, 40])]), [5, 0, 0], [0, 90, 0]), comp("s2", "Dvojice", two, [0, 50, 0])] } as unknown as CadDoc;
  return { ...emptyDoc("Velká sestava"), kind: "assembly", components: [...parts, comp("u1", "Uzel", sub, [200, 0, 10], [10, 20, 30]), comp("u2", "Uzel 2", sub, [300, 0, 10], [0, 0, 90]), { ...comp("h", "Skrytý", part("Skrytý", [box("b", [999, 9, 9])]), [0, 0, 0]), hidden: true }] } as unknown as CadDoc;
}

describe("velká sestava po dílech (A8)", () => {
  it("přečíslování nechá # v řetězcích", () => {
    const s = "#9=A('x#1''#2',#99,(#1));";
    const b = new TextEncoder().encode(s);
    const out = new Uint8Array(renumber(b, 91));
    renumber(b, 91, out);
    expect(new TextDecoder().decode(out)).toBe("#100=A('x#1''#2',#190,(#92));");
  });

  it("soubor je stejný model jako z jednoho jádra; kontrola i přesná kontrola po dílech; chybu pozná", async () => {
    const doc = bigAsm();
    expect(isBigAsm(doc)).toBe(true);
    const k = withAsmWorkers(raw, workers);
    const seen: string[] = [];
    k.onProgress((p) => p && seen.push(`${p.op}:${p.index + 1}/${p.total}`));
    const v = await k.validity(doc, 400);
    expect(v).toMatchObject({ method: "exact", valid: true, solids: 101 + 2 * 3, skipped: 0 });
    const step = await modelBytes(k, doc, "step");
    expect(seen).toContain("export:103/103");
    expect(k.busy()).toBe(false);
    // týž model v jednom jádře = nezávislý rozhodčí: OCCT načte spojený soubor celý
    const whole = await raw.stepStats(step);
    const one = await raw.stepStats(await modelBytes(raw, doc, "step"));
    expect(whole.solids).toBe(107);
    expect(whole.solids).toBe(one.solids);
    expect(whole.volume).toBeCloseTo(one.volume, 3);
    for (const i of [0, 1]) for (const j of [0, 1, 2]) expect(whole.bbox[i][j]).toBeCloseTo(one.bbox[i][j], 4);
    expect(whole.valid).toBe(true);
    // stejný model = stejné bajty
    const again = await modelBytes(k, doc, "step");
    expect(Buffer.compare(Buffer.from(step), Buffer.from(again))).toBe(0);
    const split = splitStepAssembly(step)!;
    expect(split.nodes.map((n) => n.name)).toEqual(expect.arrayContaining(["Velká sestava", "Uzel"]));
    expect(split.parts.map((p) => p.name)).toEqual(expect.arrayContaining(["Deska 0", "Deska 100", "Čep"]));
    const c = await verifyExport(k, doc, step, "step");
    expect(c.line).toMatch(/^✓/);
    expect(c.line).toContain("kontrolováno po dílech");

    // poškození jednoho umístění a jednoho dílu
    const text = Buffer.from(step).toString("latin1");
    const moved = text.replace(/CARTESIAN_POINT\('',\(0\.,300\.,0\.\)\)/, "CARTESIAN_POINT('',(0.,301.,0.))");
    expect(moved).not.toBe(text);
    const m = await verifyExport(k, doc, new Uint8Array(Buffer.from(moved, "latin1")), "step");
    expect(m.ok).toBe(false);
    expect(m.line).toContain("Deska 10");
    const other = { ...doc, components: doc.components!.map((x) => (x.id === "p5" ? comp("p5", "Deska 5", part("Deska 5", [box("b", [15, 20, 6])]), [0, 150, 0]) : x)) } as CadDoc;
    const d = await verifyExport(k, other, step, "step");
    expect(d.ok).toBe(false);
    expect(d.line).toContain("Deska 5");
  }, 240_000);

  it("málo modelovaných dílů zapíše hlavní jádro samo: tytéž bajty, žádné pomocné jádro (VE28-13)", async () => {
    const parts = Array.from({ length: 5 }, (_, i) => part(`Lopatka ${i}`, [box("b", [10 + i, 20, 5])]));
    const doc = { ...emptyDoc("Kolo"), kind: "assembly", components: Array.from({ length: 310 }, (_, i) => comp(`k${i}`, `Lopatka ${i % 5}`, parts[i % 5], [0, i * 30, 0], [0, 0, i])) } as unknown as CadDoc;
    expect(isBigAsm(doc)).toBe(true);
    const helped = await modelBytes(withAsmWorkers(raw, workers), doc, "step");
    const before = made;
    const own = withAsmWorkers(raw, { ...workers, own: 40 });
    const step = await modelBytes(own, doc, "step");
    expect(made).toBe(before);
    expect(Buffer.compare(Buffer.from(step), Buffer.from(helped))).toBe(0);
    expect(own.busy()).toBe(false);
    const c = await verifyExport(own, doc, step, "step");
    expect(c.line).toMatch(/^✓/);
    expect(made).toBe(before);
    // poškozený soubor pozná i kontrola v hlavním jádře
    const text = Buffer.from(step).toString("latin1");
    const moved = text.replace(/CARTESIAN_POINT\('',\(0\.,300\.,0\.\)\)/, "CARTESIAN_POINT('',(0.,301.,0.))");
    expect(moved).not.toBe(text);
    expect((await verifyExport(own, doc, new Uint8Array(Buffer.from(moved, "latin1")), "step")).ok).toBe(false);
  }, 120_000);

  it("pád jádra na paměť: zkusí se ještě jednou samo, pak pravdivá hláška s dílem; Zrušit skončí hned", async () => {
    const doc = bigAsm();
    let tries = 0;
    const fake = (job: (cb: (raw: string) => void, off: Promise<never>) => Promise<unknown>) => {
      let dead: (e: Error) => void = () => undefined;
      let cb: (t: string, r: string) => void = () => undefined;
      const off = new Promise<never>((_, no) => (dead = no));
      off.catch(() => undefined);
      return { ...raw, asmPartJob: () => job((r) => cb("", r), off), onRestart: (f: typeof cb) => ((cb = f), () => undefined), shutdown: () => dead(new Error("shutdown")) } as unknown as KernelClient;
    };
    const oom = withAsmWorkers(raw, { ...workers, count: () => 1, make: () => fake(async (crash) => { tries++; crash("RuntimeError: out of memory"); throw new Error("pád"); }) });
    await expect(oom.exportFile(doc, "step")).rejects.toThrow(/Paměť: díl „.+“ .*nevešel ani do prázdného CAD jádra/);
    expect(tries).toBe(2);
    const slow = withAsmWorkers(raw, { ...workers, make: () => fake((_c, off) => off) });
    const p = slow.exportFile(doc, "step");
    expect(slow.busy()).toBe(true);
    expect(slow.cancel()).toBe(true);
    await expect(p).rejects.toMatchObject({ name: "CadCancelled" });
    expect(slow.progress()).toBeNull();
  });

  it("malá sestava jde dřívější cestou", async () => {
    const doc = { ...bigAsm(), components: bigAsm().components!.slice(0, 5) };
    expect(isBigAsm(doc)).toBe(false);
    const before = made;
    await withAsmWorkers(raw, workers).exportFile(doc, "step");
    expect(made).toBe(before);
  }, 60_000);
});
