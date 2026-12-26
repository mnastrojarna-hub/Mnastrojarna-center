import { describe, expect, it } from "vitest";
import { linkForTab, refreshPlan, staleCopies } from "../asm-refresh";
import type { AsmComponent, CadDoc } from "../types";

const part = (name: string, h = 10): CadDoc => ({ app: "mnastrojarna-cad", version: 1, kind: "part", name, material: "ocel", features: [{ id: `f-${name}`, name: "Kvádr", type: "box", length: 40, width: 30, height: h }] }) as unknown as CadDoc;
const asm = (name: string, ...of: CadDoc[]): CadDoc =>
  ({ ...part(name), kind: "assembly", features: [], components: of.map((d, i) => ({ id: `${name}-${i}`, name: d.name, source: { kind: d.kind === "assembly" ? "asm" : "part", doc: d }, placement: { position: [0, 0, i], rotation: [0, 0, 0] } }) as unknown as AsmComponent) }) as CadDoc;
const h = (d: CadDoc) => (d.features[0] as unknown as { height: number }).height;
const inner = (d: CadDoc, i: number) => (d.components![i].source as { doc: CadDoc }).doc;

describe("díl a podsestava otevřené ve vlastní kartě", () => {
  it("díl: všechny stejné kopie dostanou otisk, změna v kartě se pozná a převezme", () => {
    const root = asm("Lis", part("Deska"), part("Deska"), part("Čep"));
    const l = linkForTab(root, "Lis-0")!;
    expect(l.asm.components!.map((c) => !!c.origin)).toEqual([true, true, false]);
    const tabs: CadDoc[] = [l.doc];
    const of = (n: string) => tabs.find((d) => d.name === n && d.kind === "part") ?? null;
    expect(staleCopies(l.asm, of, () => null)).toEqual([]);
    tabs[0] = part("Deska", 25);
    const st = staleCopies(l.asm, of, () => null);
    expect(st.map((x) => x.comp.id)).toEqual(["Lis-0", "Lis-1"]);
    const r = refreshPlan(l.asm, st.map((x) => x.comp.id), of, { asmOf: () => null });
    expect(h(inner(r.doc, 1))).toBe(25);
    expect(staleCopies(r.doc, of, () => null)).toEqual([]);
  });
  it("díl uvnitř podsestavy: změna projde do nejvyšší sestavy, i když podsestava otevřená není", () => {
    const root = asm("Lis", asm("Rameno", part("Čep")), part("Deska"));
    const link = linkForTab(inner(root, 0), "Rameno-0")!;
    const top = { ...root, components: root.components!.map((c, i) => (i ? c : { ...c, source: { kind: "asm" as const, doc: link.asm } })) };
    const of = (n: string) => (n === "Čep" ? part("Čep", 77) : null);
    expect(staleCopies(top, of, () => null).map((x) => x.part)).toEqual(["Rameno"]);
    const r = refreshPlan(top, ["Lis-0"], of, { asmOf: () => null });
    expect(h(inner(inner(r.doc, 0), 0))).toBe(77);
    expect(staleCopies(r.doc, of, () => null)).toEqual([]);
  });
  it("podsestava v kartě: změna i s číslem dílu projde nahoru a po převzetí je klid", () => {
    const root = asm("Lis", asm("Rameno", part("Čep")));
    const l = linkForTab(root, "Lis-0")!;
    const cepNow = { ...part("Čep"), props: { number: "4711" } } as CadDoc;
    const tab: CadDoc = { ...l.doc, components: [...l.doc.components!, { ...l.doc.components![0], id: "nový" }] };
    const asmOf = (n: string) => (n === "Rameno" ? tab : null);
    const r = refreshPlan(l.asm, ["Lis-0"], () => null, { asmOf });
    expect(inner(r.doc, 0).components).toHaveLength(2);
    expect(staleCopies(r.doc, () => null, asmOf)).toEqual([]);
    const tab2: CadDoc = { ...tab, components: tab.components!.map((c) => ({ ...c, source: { kind: "part" as const, doc: cepNow } })) };
    expect(staleCopies(r.doc, () => null, () => tab2)).toHaveLength(1);
  });
  it("podsestava otevřená jen stejným názvem (bez propojení) se nepřevezme", () => {
    const root = asm("Lis", asm("Rameno", part("Čep")));
    expect(staleCopies(root, () => null, () => asm("Rameno", part("Čep"), part("Čep")))).toEqual([]);
  });
});
