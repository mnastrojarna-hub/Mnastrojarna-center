/** Sdílení vybraných položek (PR28-03): v odeslaném dokumentu není nevybraná položka ani jménem, vybrané je beze změny. */
import { describe, expect, it } from "vitest";
import type { AsmComponent, CadDoc, DrawingDoc } from "../types";
import { projectItems } from "./inventory";
import { sharePick } from "./share-pick";

const part = (name: string, size: number, extra: Partial<CadDoc> = {}): CadDoc => ({ app: "mnastrojarna-cad", version: 2, name, material: "ocel", features: [{ id: "f", type: "box", name: "Kvádr", size: [size, 1, 1] } as never], ...extra });
const sheet = (id: string, text = ""): DrawingDoc => ({ id, name: "List 1", options: {}, meta: {}, annotations: text ? [{ id: "n", type: "note", text } as never] : [] });
const comp = (id: string, name: string, doc: CadDoc, x = 0, extra: Partial<AsmComponent> = {}): AsmComponent => ({ id, name, source: doc.kind === "assembly" ? { kind: "asm", doc } : { kind: "part", doc }, placement: { position: [x, 0, 0], rotation: [0, 0, 0] }, ...extra });
const asm = (name: string, components: AsmComponent[], extra: Partial<CadDoc> = {}): CadDoc => ({ app: "mnastrojarna-cad", version: 2, name, material: "ocel", kind: "assembly", features: [], components, ...extra });

const plate = part("Deska", 10, { drawings: [sheet("s1")], props: { number: "D-100" }, job: { id: "j", log: ["vložit Tajný"] } as never });
const secret = part("Tajný", 20, { props: { number: "T-999" }, drawings: [sheet("s2")] });
const mate = (id: string, a: string, b: string) => ({ id, type: "coincident", a: { compId: a, face: 0 }, b: { compId: b, face: 0 } }) as never;
const frame = asm("Rám", [comp("c1", "Deska", plate, 5, { number: "D-100" }), comp("c2", "Tajný", secret, 9, { number: "T-999", alias: "T-999 levý" })], { mates: [mate("m1", "c1", "c2")] });
const root = asm("Stroj", [comp("a", "Rám", frame, 100), comp("b", "Čep", part("Čep", 3), 7), comp("c", "Tajný", secret, 8)], { mates: [mate("m2", "a", "b"), mate("m3", "b", "c"), { ...(mate("m4", "a", "b") as object), a: { compId: "a", leaf: "c2", face: 1 } } as never], drawings: [sheet("s0")], motion: { x: "Tajný" } as never, outputs: [{ file: "Tajný.step" }] as never });
const items = projectItems(root);
const keys = (...names: string[]) => new Set(items.filter((x) => names.includes(x.type === "drawing" ? `${x.name}:v` : x.name)).map((x) => x.key));
const all = new Set(items.map((x) => x.key));

describe("sdílení vybraných položek projektu", () => {
  it("celý výběr = tentýž dokument", () => {
    expect(sharePick(root, all).doc).toBe(root);
  });

  it("nevybraný díl není v datech ani jménem, číslem, vazbou, pohybem ani záznamem", () => {
    const pick = new Set([...all].filter((k) => !keys("Tajný", "Tajný:v").has(k)));
    const r = sharePick(root, pick);
    const text = JSON.stringify(r.doc);
    for (const w of ["Tajný", "T-999", '"c2"', '"c"']) expect(text, w).not.toContain(w);
    expect(r.leaks).toEqual([]);
    expect(r.doc.mates!.map((m) => m.id)).toEqual(["m2"]);
    expect(r.partial).toEqual([
      { name: "Rám", missing: ["Tajný"], drawing: false },
      { name: "Stroj", missing: ["Tajný"], drawing: true },
    ]);
    expect(r.doc.components!.map((c) => [c.name, c.placement.position[0]])).toEqual([["Rám", 100], ["Čep", 7]]);
    expect(JSON.stringify(root)).toContain("Tajný"); // zdroj se nemění
  });

  it("jeden díl se pošle samostatně, bez výkresu, když vybraný není", () => {
    const r = sharePick(root, keys("Deska"));
    expect([r.doc.name, r.doc.kind ?? "part", r.doc.drawings]).toEqual(["Deska", "part", undefined]);
    for (const w of ["Rám", "Stroj", "Tajný", "Čep"]) expect(JSON.stringify(r.doc), w).not.toContain(w);
  });

  it("vybraný výkres přibere svůj díl a řekne to", () => {
    const r = sharePick(root, keys("Deska:v"));
    expect(r.added).toEqual(["Deska"]);
    expect(r.doc.drawings).toHaveLength(1);
  });

  it("díly z různých sestav drží polohu v bezejmenných skupinách", () => {
    const r = sharePick(root, keys("Deska", "Čep"));
    const text = JSON.stringify(r.doc);
    for (const w of ["Rám", "Stroj", "Tajný"]) expect(text, w).not.toContain(w);
    expect(r.doc.components!.map((c) => [c.placement.position[0], c.source.kind])).toEqual([[100, "asm"], [7, "part"]]);
    expect(r.leaks).toEqual([]);
  });

  it("název nevybraného dílu v poznámce výkresu se ohlásí; část delšího slova ne", () => {
    const d = asm("S", [comp("1", "Deska", part("Deska", 1, { drawings: [sheet("x", "lícuje s dílem Kolík, Kolíkovna")] })), comp("2", "Kolík", part("Kolík", 2)), comp("3", "Desk", part("Desk", 4))]);
    const it2 = projectItems(d);
    const r = sharePick(d, new Set(it2.filter((x) => x.name === "Deska").map((x) => x.key)));
    expect(r.leaks).toEqual([{ item: "Kolík", where: "Deska" }]);
  });

  it("prázdný výběr je chyba", () => {
    expect(() => sharePick(root, new Set())).toThrow();
  });
});
