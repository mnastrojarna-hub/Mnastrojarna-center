// Vlna 24 kolo 5 (K13): replika dokumentu – rozdíl, slévání po položkách, snímek, shoda stavů při libovolném pořadí.
import { describe, expect, it } from "vitest";
import { diff, isKeyed, Replica, type OpBatch } from "./replica";

const doc = (features: unknown[], extra: Record<string, unknown> = {}) => ({ app: "mnastrojarna-cad", version: 2, name: "Díl", material: "ocel", features, ...extra });
const box = (id: string, size = [40, 20, 10]) => ({ id, name: `Kvádr ${id}`, type: "box", size, position: [0, 0, 0], mode: "new" });

describe("replika dokumentu (trvalá vrstva)", () => {
  it("pole s id je mapa podle id; jiná pole jsou celek", () => {
    expect(isKeyed([{ id: "a" }, { id: "b" }])).toBe(true);
    expect(isKeyed([{ id: "a" }, { id: "a" }])).toBe(false);
    expect(isKeyed([1, 2])).toBe(false);
    expect(isKeyed([])).toBe(false);
  });
  it("rozdíl je úměrný změně (sdílené větve se neprochází)", () => {
    const a = doc([box("b1"), box("b2")]);
    const b = { ...a, features: [a.features[0], { ...(a.features[1] as object), size: [50, 20, 10] }] };
    const ops = diff(a, b);
    expect(ops).toEqual([["s", "features\u001f\u001eb2\u001fsize", [50, 20, 10]]]);
  });
  it("A → B přes dávky: B má přesně dokument A (vložení, změna, smazání, přesun, prázdné pole)", () => {
    const A = new Replica("A");
    const B = new Replica("B");
    const steps = [
      doc([]),
      doc([box("b1")]),
      doc([box("b1"), box("b2")], { props: { number: "V-1" } }),
      doc([box("b2"), box("b1", [1, 2, 3])], { props: { number: "V-2", author: "Jan" } }),
      doc([box("b2")], { props: undefined, variables: [{ id: "v1", name: "L", expr: "40" }] }),
      doc([], { variables: [] }),
    ];
    for (const d of steps) {
      const b = A.commitLocal(d);
      if (b) B.apply(JSON.parse(JSON.stringify(b)) as OpBatch);
      expect(B.value()).toEqual(JSON.parse(JSON.stringify(d)));
    }
  });
  it("souběh: různé prvky / různá pole platí obojí; totéž pole – platí pozdější; stejné u obou", () => {
    let t = 1000;
    const clock = () => t;
    const A = new Replica("A", clock);
    const B = new Replica("B", clock);
    const base = doc([box("b1"), box("b2")]);
    B.apply(A.commitLocal(base)!);
    // A mění b1.size, B mění b2.name a b1.name (různá pole), oba současně
    t = 2000;
    const a1 = A.commitLocal({ ...base, features: [{ ...base.features[0], size: [9, 9, 9] }, base.features[1]] })!;
    const b1 = B.commitLocal({ ...base, features: [{ ...base.features[0], name: "Deska" }, { ...base.features[1], name: "Žebro" }] })!;
    A.apply(b1);
    B.apply(a1);
    expect(A.value()).toEqual(B.value());
    const f = (A.value() as { features: { size: number[]; name: string }[] }).features;
    expect(f[0].size).toEqual([9, 9, 9]);
    expect(f[0].name).toBe("Deska");
    expect(f[1].name).toBe("Žebro");
    // totéž pole naráz: pozdější razítko vyhrává u obou
    t = 3000;
    const a2 = A.commitLocal({ ...(A.value() as object), name: "od A" })!;
    t = 3001;
    const b2 = B.commitLocal({ ...(B.value() as object), name: "od B" })!;
    B.apply(a2);
    A.apply(b2);
    expect((A.value() as { name: string }).name).toBe("od B");
    expect(A.value()).toEqual(B.value());
  });
  it("souběh: smazání prvku, který druhý upravuje → prvek zůstane smazaný u obou (neoživí se napůl)", () => {
    let t = 1;
    const now = () => t;
    const A = new Replica("A", now);
    const B = new Replica("B", now);
    const base = doc([box("b1"), box("b2")]);
    B.apply(A.commitLocal(base)!);
    t = 10;
    const del = A.commitLocal({ ...base, features: [base.features[0]] })!;
    t = 11;
    const edit = B.commitLocal({ ...base, features: [base.features[0], { ...base.features[1], size: [1, 1, 1] }] })!;
    A.apply(edit);
    B.apply(del);
    expect(A.value()).toEqual(B.value());
    expect((A.value() as { features: unknown[] }).features).toHaveLength(1);
  });
  it("souběh: oba kreslí do jedné skici – obě entity zůstanou (pořadí stejné u obou)", () => {
    let t = 1;
    const now = () => t;
    const A = new Replica("A", now);
    const B = new Replica("B", now);
    const sk = { id: "s1", type: "sketch", name: "Skica", entities: [{ id: "e1", kind: "line", a: [0, 0], b: [10, 0] }] };
    const base = doc([sk]);
    B.apply(A.commitLocal(base)!);
    t = 5;
    const a = A.commitLocal(doc([{ ...sk, entities: [...sk.entities, { id: "eA", kind: "line", a: [10, 0], b: [10, 10] }] }]))!;
    const b = B.commitLocal(doc([{ ...sk, entities: [...sk.entities, { id: "eB", kind: "circle", c: [0, 0], r: 5 }] }]))!;
    A.apply(b);
    B.apply(a);
    expect(A.value()).toEqual(B.value());
    const ents = (A.value() as { features: { entities: { id: string }[] }[] }).features[0].entities.map((e) => e.id);
    expect(ents.sort()).toEqual(["e1", "eA", "eB"]);
  });
  it("200 náhodných operací od každého, doručení v náhodném pořadí → stavy se shodnou", () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    let t = 1;
    const now = () => t;
    const A = new Replica("A", now);
    const B = new Replica("B", now);
    const C = new Replica("C", now);
    const start = doc([box("b1"), box("b2"), box("b3")]);
    const b0 = A.commitLocal(start)!;
    B.apply(b0);
    C.apply(b0);
    const queueToB: OpBatch[] = [];
    const queueToA: OpBatch[] = [];
    const all: OpBatch[] = [b0];
    const mutate = (r: Replica) => {
      const d = JSON.parse(JSON.stringify(r.value())) as { features: { id: string; size: number[]; name: string }[]; name: string };
      const x = rnd();
      if (x < 0.3 && d.features.length) d.features[Math.floor(rnd() * d.features.length)].size[Math.floor(rnd() * 3)] = Math.round(rnd() * 100);
      else if (x < 0.5) d.features.push(box(`n${Math.floor(rnd() * 1e6)}`));
      else if (x < 0.65 && d.features.length) d.features.splice(Math.floor(rnd() * d.features.length), 1);
      else if (x < 0.8 && d.features.length > 1) d.features.reverse();
      else if (x < 0.9 && d.features.length) d.features[0].name = `N${Math.floor(rnd() * 1000)}`;
      else d.name = `D${Math.floor(rnd() * 1000)}`;
      return r.commitLocal(d);
    };
    for (let i = 0; i < 200; i++) {
      t += Math.floor(rnd() * 3);
      const a = mutate(A);
      if (a) (queueToB.push(a), all.push(a));
      const b = mutate(B);
      if (b) (queueToA.push(b), all.push(b));
      // doručení po kouscích, v různém pořadí
      if (rnd() < 0.4) while (queueToA.length) A.apply(queueToA.splice(Math.floor(rnd() * queueToA.length), 1)[0]);
      if (rnd() < 0.4) while (queueToB.length) B.apply(queueToB.splice(Math.floor(rnd() * queueToB.length), 1)[0]);
    }
    while (queueToA.length) A.apply(queueToA.shift()!);
    while (queueToB.length) B.apply(queueToB.shift()!);
    // C (pozdě příchozí) dostane vše v obráceném pořadí
    for (const b of [...all].reverse()) C.apply(b);
    expect(A.value()).toEqual(B.value());
    expect(C.value()).toEqual(A.value());
    // snímek: nová replika ze snímku = tentýž stav
    const D = new Replica("D");
    D.load(A.dump());
    expect(D.value()).toEqual(A.value());
  });
  it("nezměněné větve drží identitu (strukturální sdílení – přepočet modelu jen při změně)", () => {
    const A = new Replica("A");
    const B = new Replica("B");
    B.apply(A.commitLocal(doc([box("b1")], { drawings: [{ id: "d1", sheets: 1 }] }))!);
    const before = B.value() as { features: unknown[]; drawings: unknown[] };
    B.apply(A.commitLocal({ ...(A.value() as object), name: "Nový" })!);
    const after = B.value() as { features: unknown[]; drawings: unknown[]; name: string };
    expect(after.name).toBe("Nový");
    expect(after.features).toBe(before.features);
    expect(after.drawings).toBe(before.drawings);
  });
});
