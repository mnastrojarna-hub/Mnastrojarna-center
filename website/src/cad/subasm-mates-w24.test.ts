/**
 * B131 / AS-030 (vlna 24): „Vytvořit podsestavu z vybraných“ – vazba Ukotvit (a vazby zvenku) na seskupenou komponentu dřív
 * odkazovala na id, které na hlavní úrovni zmizelo („plocha nenalezena“, komponenta „?“). Teď vede přes podsestavu, vazby mezi
 * seskupenými jdou do podsestavy a rozpuštění vše vrátí.
 */
import { describe, expect, it } from "vitest";
import { dissolveSubassembly as dissolveUi, makeSubassembly as makeUi } from "@/components/cad/asm-flatten";
import { dissolveSubassembly, makeSubassembly } from "./assembly";
import { solveMates, type GeoProvider } from "./mates";
import { emptyDoc, type AsmComponent, type CadDoc, type Mate } from "./types";

const comp = (id: string): AsmComponent => ({ id, name: id, source: { kind: "part", doc: emptyDoc(id) }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] } });
const base = (): CadDoc => ({
  ...emptyDoc("S"),
  kind: "assembly",
  components: [comp("Z"), comp("C"), comp("D")],
  mates: [
    { id: "fix", type: "fixed", a: { compId: "Z", face: -1 }, b: { compId: "Z", face: -1 } },
    { id: "in", type: "concentric", a: { compId: "C", face: 2 }, b: { compId: "Z", face: 5 } },
    { id: "out", type: "mate", a: { compId: "D", face: 1 }, b: { compId: "C", face: 3 } },
  ] as Mate[],
});

describe("podsestava z vybraných – vazby (B131)", () => {
  for (const [name, make, dissolve] of [
    ["text (assembly.ts)", (d: CadDoc, ids: string[]) => makeSubassembly(d, ids).doc, dissolveSubassembly],
    ["GUI (asm-flatten.ts)", (d: CadDoc, ids: string[]) => makeUi(d, ids), dissolveUi],
  ] as const) {
    it(name, () => {
      const d = make(base(), ["Z", "C"]);
      const sub = d.components!.find((c) => c.source.kind === "asm")!;
      const ids = new Set(d.components!.map((c) => c.id));
      // každá vazba hlavní úrovně odkazuje na existující komponentu
      for (const m of d.mates!) for (const r of [m.a, m.b]) expect(ids.has(r.compId), `${m.id} → ${r.compId}`).toBe(true);
      const fix = d.mates!.find((m) => m.id === "fix")!;
      expect(fix.a).toEqual({ compId: sub.id, face: -1, leaf: `${sub.id}/Z` });
      expect(d.mates!.find((m) => m.id === "out")!.b).toEqual({ compId: sub.id, face: 3, leaf: `${sub.id}/C` });
      expect(d.mates!.some((m) => m.id === "in")).toBe(false);
      expect(sub.source.kind === "asm" && sub.source.doc.mates?.map((m) => m.id)).toEqual(["in"]);
      // Ukotvit po seskupení: splněno, ne „chybí“
      const none: GeoProvider = () => null;
      expect(solveMates(d, none).status.fix).toBe("ok");
      // rozpuštění vrátí vazby na komponenty
      const back = dissolve(d, sub.id);
      const z = back.components!.find((c) => c.name === "Z")!.id;
      const cId = back.components!.find((c) => c.name === "C")!.id;
      const by = (id: string) => back.mates!.find((m) => m.id === id)!;
      expect(by("fix").a).toEqual({ compId: z, face: -1 });
      expect(by("in").a.compId).toBe(cId);
      expect(by("in").b.compId).toBe(z);
      expect(by("out").b).toEqual({ compId: cId, face: 3 });
    });
  }
});
