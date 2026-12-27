/** MG27-10: STEP nese barvy dílu, ploch i výskytů a import je načte zpět; geometrie se nemění. */
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { partPaint } from "../asm-color";
import { modelBytes } from "../engine/files";
import { prepareImportWith } from "../formats/import-core";
import { splitStepAssembly } from "../formats/step-assembly";
import { makeKernelClient } from "../kernel-client";
import { inProcessTransport } from "../kernel-inprocess";
import { emptyDoc, type AsmComponent, type CadDoc } from "../types";
import { withAsmWorkers, type AsmWorkers } from "../w26vykon/asm-jobs";
import { indexStep } from "../formats/step-tree";
import { fileItems, itemColors, paintOfItems } from "./step-items";
import { readStepPaint } from "./step-paint";

const WASM = fileURLToPath(new URL("../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm", import.meta.url));
const raw = makeKernelClient(inProcessTransport({ locateFile: (f) => (f.endsWith(".wasm") ? WASM : f) }));
const workers: AsmWorkers = { count: () => 2, make: () => ({ ...raw, shutdown: () => undefined, onRestart: () => () => undefined }), split: async (d) => splitStepAssembly(d) };

const box = (id: string, size: number[], position = [0, 0, 0], mode = "new") => ({ id, name: "Kvádr", type: "box", size, position, centered: false, mode });
const part = (name: string, features: unknown[], extra: Partial<CadDoc> = {}) => ({ ...emptyDoc(name), features, ...extra }) as unknown as CadDoc;
const comp = (id: string, doc: CadDoc, position: number[], extra: Partial<AsmComponent> = {}): AsmComponent =>
  ({ id, name: doc.name, source: doc.kind === "assembly" ? { kind: "asm", doc } : { kind: "part", doc }, placement: { position, rotation: [0, 0, 0] }, ...extra }) as AsmComponent;
const asm = (name: string, components: AsmComponent[]) => ({ ...emptyDoc(name), kind: "assembly", components }) as unknown as CadDoc;
const text = (b: Uint8Array) => new TextDecoder("latin1").decode(b);
const open = async (b: Uint8Array) => prepareImportWith(new File([b as BlobPart], "x.step"), (d, n) => raw.stepSplit(d, n));
const plain = (d: CadDoc): CadDoc => ({ ...d, color: undefined, faceColors: undefined, components: d.components?.map((c) => ({ ...c, color: undefined, faceColors: undefined, source: c.source.kind === "file" ? c.source : { ...c.source, doc: plain(c.source.doc) } })) }) as CadDoc;

const red = part("Cerveny", [box("a", [20, 20, 10])], { color: "#e03930" });
const faced = part("Plochy", [box("b", [30, 20, 10])], { color: "#2040ff", faceColors: { 2: "#ffee00", 5: "#00aa11" } });
const grey = part("Bez barvy", [box("c", [5, 5, 5])]);
const nested = () => {
  const inner = asm("Uzel", [comp("i1", red, [0, 0, 0]), comp("i2", faced, [40, 0, 0]), comp("i3", grey, [80, 0, 0])]);
  const mid = asm("Skupina", [comp("m1", inner, [0, 0, 0]), comp("m2", red, [0, 50, 0], { color: "#123456" })]);
  // tatáž skupina podruhé, s jinou barvou jednoho dílu hluboko uvnitř
  const other = structuredClone(mid);
  (other.components![0].source as { doc: CadDoc }).doc.components![0].color = "#ff8800";
  return asm("Celek", [comp("t1", mid, [0, 0, 0]), comp("t2", mid, [200, 0, 0]), comp("t3", other, [400, 0, 0])]);
};
/** barvy výskytů v pořadí stromu */
const leaves = (d: CadDoc): string[] => (d.components ?? []).flatMap((c) => (c.source.kind === "asm" ? leaves(c.source.doc) : [`${c.name}:${c.color ?? "-"}${c.faceColors ? JSON.stringify(c.faceColors) : ""}`]));

describe("barvy ve STEP", () => {
  it("díl: barva celku i ploch, zpět jako barvy dokumentu, geometrie bajt po bajtu stejná", async () => {
    const b = await modelBytes(raw, faced, "step");
    expect(text(b)).toMatch(/COLOUR_RGB/);
    const bare = text(await modelBytes(raw, plain(faced), "step"));
    const cut = (s: string) => s.slice(s.indexOf("DATA;"), s.lastIndexOf("ENDSEC;"));
    expect(cut(text(b)).startsWith(cut(bare))).toBe(true);
    const r = await open(b);
    expect(r).toMatchObject({ kind: "body", paint: { color: "#2040ff", faces: { 2: "#ffee00", 5: "#00aa11" } } });
    expect(await raw.stepStats(b)).toEqual(await raw.stepStats(new TextEncoder().encode(bare)));
  });

  it("bez zvolené barvy zůstává soubor beze změny", async () => {
    expect(text(await modelBytes(raw, grey, "step"))).not.toMatch(/STYLED_ITEM/);
  });

  it("vícetělesový díl a odečtený otvor: plochy sedí", async () => {
    const d = part("Dvě tělesa", [box("a", [20, 20, 20]), box("h", [8, 8, 30], [6, 6, -5], "cut"), box("z", [5, 5, 5], [40, 0, 0], "body")], { faceColors: { 0: "#111111", 7: "#222222", 12: "#333333" } });
    const r = await open(await modelBytes(raw, d, "step"));
    const p = r.kind === "body" ? r.paint : null;
    expect(p).toEqual({ faces: { 0: "#111111", 7: "#222222", 12: "#333333" } });
    // tatáž plocha i po načtení: těžiště ploch obarvených indexů se shodují s modelem
    if (r.kind !== "body") return;
    const back = part("Zpět", [{ id: "i", name: "Import", type: "import", fileName: "x.step", format: "step", data: r.data }]);
    const [m, f] = [await raw.topology(d), await raw.topology(back)];
    expect(f!.faces.map((x) => x.center!.map((v) => +v.toFixed(3)))).toEqual(m!.faces.map((x) => x.center!.map((v) => +v.toFixed(3))));
  });

  for (const [name, k] of [["jedno jádro", raw], ["velká sestava po dílech", withAsmWorkers(raw, workers)]] as const)
    it(`hluboká sestava s barvou výskytu (${name})`, async () => {
      const d = nested();
      // velká sestava se pozná podle počtu výskytů
      if (k !== raw) d.components!.push(...Array.from({ length: 300 }, (_, i) => comp(`x${i}`, red, [0, 0, 100 + i * 20])));
      const b = await modelBytes(k, d, "step");
      const r = await open(b);
      expect(r.kind).toBe("assembly");
      const back = leaves((r as { doc: CadDoc }).doc);
      const one = ["Cerveny:#e03930", 'Plochy:#2040ff{"2":"#ffee00","5":"#00aa11"}', back[2], "Cerveny:#123456"];
      expect(back.slice(0, 12)).toEqual([...one, ...one, "Cerveny:#ff8800", ...one.slice(1)]);
      expect(back[2]).toMatch(/^Bez barvy:#/); // výchozí barva importu
      if (k !== raw) expect(back.slice(12)).toEqual(Array(300).fill("Cerveny:#e03930"));
      // stejný objem, počet těles a obálka jako bez barev
      const s = await raw.stepStats(b);
      const s0 = await raw.stepStats(await modelBytes(k, plain(d), "step"));
      expect({ ...s, volume: +s.volume.toFixed(3) }).toEqual({ ...s0, volume: +s0.volume.toFixed(3) });
      // zápis zpětně načtené sestavy barvy udrží
      const twice = await open(await modelBytes(k, (r as { doc: CadDoc }).doc, "step"));
      expect(leaves((twice as { doc: CadDoc }).doc)).toEqual(back);
    }, 120_000);

  it("nezávislý čtenář (OCCT s barvami) vidí barvy výskytů i ploch", async () => {
    // @ts-expect-error knihovna nemá typy
    const lib = (await import("occt-import-js")).default as unknown as () => Promise<{ ReadStepFile(b: Uint8Array, o: null): { success: boolean; root: unknown; meshes: { color?: number[]; brep_faces?: { color?: number[] | null }[] }[] } }>;
    const oc = await lib();
    const res = oc.ReadStepFile(await modelBytes(raw, nested(), "step"), null);
    type N = { meshes: number[]; children: N[] };
    // OCCT vrací lineární složky, ve STEP jsou sRGB
    const hex = (a?: number[] | null) => (a ? `#${a.map((v) => Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255).toString(16).padStart(2, "0")).join("")}` : "-");
    const list = (n: N): string[] => [...n.meshes.map((i) => hex(res.meshes[i].color)), ...n.children.flatMap(list)];
    const one = ["#e03930", "#2040ff", "-", "#123456"];
    expect(list(res.root as N)).toEqual([...one, ...one, "#ff8800", ...one.slice(1)]);
    // barvy ploch vrací tato knihovna jen u samostatného dílu
    const m = oc.ReadStepFile(await modelBytes(raw, faced, "step"), null).meshes[0];
    expect([m.color, ...m.brep_faces!.map((f) => f.color)].map(hex)).toEqual(["#2040ff", "-", "-", "#ffee00", "-", "-", "#00aa11"]);
  });

  it("barva výskytu přebije barvy ploch, převzatá barva dílu ne", () => {
    expect(partPaint(faced, undefined, { color: "#2040FF" })).toEqual({ color: "#2040ff", faces: faced.faceColors });
    expect(partPaint(faced, undefined, { color: "#ffffff" })).toEqual({ color: "#ffffff" });
    expect(partPaint(grey, undefined, { color: "#b9c2cc" })).toEqual({});
  });

  it("cizí zápis: barva na skořepině a předdefinovaná barva", () => {
    const head = "ISO-10303-21;\nHEADER;\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN'));\nENDSEC;\nDATA;\n";
    const body = "#1=ADVANCED_FACE('',(),$,.T.);\n#2=ADVANCED_FACE('',(),$,.T.);\n#3=CLOSED_SHELL('',(#1,#2));\n#4=MANIFOLD_SOLID_BREP('',#3);\n#5=ADVANCED_BREP_SHAPE_REPRESENTATION('',(#4),#9);\n#6=PRODUCT_DEFINITION_SHAPE('','',#8);\n#7=SHAPE_DEFINITION_REPRESENTATION(#6,#5);\n#10=DRAUGHTING_PRE_DEFINED_COLOUR('red');\n#11=PRESENTATION_STYLE_ASSIGNMENT((#10));\n#12=STYLED_ITEM('',(#11),#3);\n#13=COLOUR_RGB('',0.,1.,0.);\n#14=PRESENTATION_STYLE_ASSIGNMENT((#13));\n#15=STYLED_ITEM('',(#14),#2);\n";
    const b = new TextEncoder().encode(`${head}${body}ENDSEC;\nEND-ISO-10303-21;\n`);
    expect(readStepPaint(b)).toEqual({ color: "#ff0000", faces: { 1: "#00ff00" } });
    const ix = indexStep(b);
    expect(paintOfItems(ix, fileItems(ix), itemColors(ix)).color).toBe("#ff0000");
  });
});
