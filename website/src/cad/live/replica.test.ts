// Vlna 24 kolo 5 (K13): replika dokumentu – rozdíl, slévání po položkách, snímek, shoda stavů při libovolném pořadí.
import { describe, expect, it } from "vitest";
import { applyOps, diff, dropStale, EL, getPath, isKeyed, OVERWRITE_WINDOW_MS, Replica, SEP, TUP, type Op, type OpBatch } from "./replica";

const doc = <T,>(features: T[], extra: Record<string, unknown> = {}) => ({ app: "mnastrojarna-cad", version: 2, name: "Díl", material: "ocel", features, ...extra });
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
    // vektor (rozměr) se mění po složkách
    expect(ops).toEqual([["s", "features\u001f\u001eb2\u001fsize\u001f\u001d0", 50]]);
    // změna délky pole = celý registr
    expect(diff(a, { ...a, features: [a.features[0], { ...(a.features[1] as object), size: [50, 20] }] })).toEqual([["s", "features\u001f\u001eb2\u001fsize", [50, 20]]]);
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

describe("operace na obyčejném stromu (applyOps – místní stav a historie, L4 / L11)", () => {
  it("applyOps(a, diff(a, b)) = b pro náhodné dokumenty; nezměněné větve drží identitu", () => {
    let seed = 11;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    let d: Record<string, unknown> = doc([box("b1"), box("b2")], { props: { number: "V-1" }, drawings: [{ id: "d1", annotations: [{ id: "a1", v: 1 }] }] });
    for (let i = 0; i < 300; i++) {
      const n = JSON.parse(JSON.stringify(d)) as { features: { id: string; size: number[]; name: string }[]; props?: Record<string, unknown>; drawings: { annotations: { id: string; v: number }[] }[]; name: string };
      const x = rnd();
      if (x < 0.2 && n.features.length) n.features[Math.floor(rnd() * n.features.length)].size[Math.floor(rnd() * 3)] = Math.round(rnd() * 100);
      else if (x < 0.35) n.features.splice(Math.floor(rnd() * (n.features.length + 1)), 0, box(`n${i}`));
      else if (x < 0.5 && n.features.length) n.features.splice(Math.floor(rnd() * n.features.length), 1);
      else if (x < 0.6 && n.features.length > 1) n.features.reverse();
      else if (x < 0.7) n.props = rnd() < 0.3 ? undefined : { ...(n.props ?? {}), author: `A${i}` };
      else if (x < 0.85) n.drawings[0].annotations.push({ id: `a${i}`, v: i });
      else if (x < 0.95 && n.drawings[0].annotations.length) n.drawings[0].annotations.shift();
      else n.name = `D${i}`;
      const next = JSON.parse(JSON.stringify(n)) as Record<string, unknown>;
      const got = applyOps(d, diff(d, next)) as Record<string, unknown>;
      expect(got).toEqual(next);
      if (JSON.stringify((d as { drawings: unknown }).drawings) === JSON.stringify(next.drawings)) expect(got.drawings).toBe(d.drawings);
      d = got;
    }
  });
  it("cizí změna přenesená do starších stavů: prvek smazaný jen místně se přeskočí, místní vložení zůstane na svém místě", () => {
    const base = doc([box("a"), box("b")]);
    const remote = diff(base, { ...base, features: [base.features[0], { ...base.features[1], size: [1, 2, 3] }, box("z")] });
    // starší místní stav: navíc prvek „y“ mezi a a b
    const mine = { ...base, features: [base.features[0], box("y"), base.features[1]] };
    const got = applyOps(mine, remote) as { features: { id: string; size: number[] }[] };
    expect(got.features.map((f) => f.id)).toEqual(["a", "y", "b", "z"]);
    expect(got.features[2].size).toEqual([1, 2, 3]);
    expect(got.features[0]).toBe(base.features[0]);
    // stav, ve kterém „b“ už není (místně smazáno): změna pole b se přeskočí, nový prvek z přibude
    const gone = applyOps({ ...base, features: [base.features[0]] }, remote) as { features: { id: string }[] };
    expect(gone.features.map((f) => f.id)).toEqual(["a", "z"]);
  });
  it("getPath najde hodnotu podle id prvku", () => {
    const d = doc([box("a"), box("b", [5, 6, 7])]);
    expect(getPath(d, `features${SEP}${EL}b${SEP}size`)).toEqual([5, 6, 7]);
    expect(getPath(d, `features${SEP}${EL}x${SEP}size`)).toBeUndefined();
  });
});

describe("vektor po složkách (rozměr kvádru: délka × šířka naráz)", () => {
  it("dva lidé mění různé složky téhož rozměru → platí obojí; táž složka = pozdější; celé pole novější přebije starší složky", () => {
    let t = 1;
    const now = () => t;
    const A = new Replica("A", now);
    const B = new Replica("B", now);
    const base = doc([box("b1")]);
    B.apply(A.commitLocal(base)!);
    t = 5;
    const a = A.commitLocal({ ...base, features: [{ ...base.features[0], size: [70, 20, 10] }] })!;
    const b = B.commitLocal({ ...base, features: [{ ...base.features[0], size: [40, 20, 7] }] })!;
    A.apply(b);
    B.apply(a);
    expect(A.value()).toEqual(B.value());
    expect((A.value() as { features: { size: number[] }[] }).features[0].size).toEqual([70, 20, 7]);
    expect(A.takeOverwrites()).toHaveLength(0);
    // snímek nese složky taky
    const D = new Replica("D");
    D.load(A.dump());
    expect(D.value()).toEqual(A.value());
    // celé pole (jiná délka) novějším razítkem: starší složky už neplatí
    t = 9;
    B.apply(A.commitLocal({ ...base, features: [{ ...base.features[0], size: [1, 2] }] })!);
    expect((B.value() as { features: { size: number[] }[] }).features[0].size).toEqual([1, 2]);
    // applyOps (místní stav) zná složky
    const plain = { size: [1, 2, 3] };
    expect(applyOps(plain, diff(plain, { size: [1, 5, 3] }))).toEqual({ size: [1, 5, 3] });
    expect(getPath({ size: [4, 5] }, `size${SEP}${TUP}1`)).toBe(5);
  });
});

describe("přepsaná vlastní změna (L4)", () => {
  it("totéž pole naráz: kdo má starší razítko, dostane zprávu (moje → jejich); u pozdějšího žádná", () => {
    let t = 1000;
    const now = () => t;
    const A = new Replica("A", now);
    const B = new Replica("B", now);
    const base = doc([box("b1")]);
    B.apply(A.commitLocal(base)!);
    t = 2000;
    const a = A.commitLocal({ ...base, features: [{ ...base.features[0], size: [20, 20, 10] }] })!;
    t = 2001;
    const b = B.commitLocal({ ...base, features: [{ ...base.features[0], size: [22, 20, 10] }] })!;
    A.apply(b);
    B.apply(a);
    expect(A.value()).toEqual(B.value());
    const oa = A.takeOverwrites();
    expect(oa).toHaveLength(1);
    expect(oa[0]).toMatchObject({ kind: "set", mine: 20, theirs: 22, by: "B" });
    expect(B.takeOverwrites()).toHaveLength(0);
    // stará vlastní hodnota (mimo okno) – běžná práce, žádná zpráva
    t = 2001 + OVERWRITE_WINDOW_MS + 10;
    A.apply(B.commitLocal({ ...(B.value() as object), name: "nové" })!);
    t += 5;
    B.apply(A.commitLocal({ ...(A.value() as object), material: "hliník" })!);
    t += OVERWRITE_WINDOW_MS + 10;
    A.apply(B.commitLocal({ ...(B.value() as object), material: "mosaz" })!);
    expect(A.takeOverwrites()).toHaveLength(0);
  });
  it("smazání prvku, který jsem právě upravoval → zpráva „del“ s prvkem a jeho polohou", () => {
    let t = 1;
    const now = () => t;
    const A = new Replica("A", now);
    const B = new Replica("B", now);
    const base = doc([box("b1"), box("b2"), box("b3")]);
    B.apply(A.commitLocal(base)!);
    t = 10;
    const edit = B.commitLocal({ ...base, features: [base.features[0], { ...base.features[1], size: [9, 9, 9] }, base.features[2]] })!;
    t = 11;
    const del = A.commitLocal({ ...base, features: [base.features[0], base.features[2]] })!;
    B.apply(del);
    A.apply(edit);
    expect(A.value()).toEqual(B.value());
    const o = B.takeOverwrites();
    expect(o).toHaveLength(1);
    expect(o[0]).toMatchObject({ kind: "del", by: "A", index: 1, mine: { id: "b2", size: [9, 9, 9] } });
  });
});

describe("zastaralá místní hodnota (L4 – příkaz spočítaný ze stavu před cizí změnou)", () => {
  const P = (...a: string[]) => a.join(SEP);
  const prev = { features: [{ id: "b1", size: [40, 20, 10], name: "Kvádr 1" }, { id: "b2", size: [5, 5, 5] }] };
  it("stará hodnota na cestě, kterou kolega právě změnil, se zahodí; jiná hodnota i jiná cesta zůstanou", () => {
    const tup1 = P("features", EL + "b1", "size", TUP + "1");
    const notes = [{ at: 0, paths: [tup1], prev }];
    const ops: Op[] = [["s", tup1, 20], ["s", P("features", EL + "b1", "size", TUP + "2"), 12]];
    const r = dropStale(ops, notes);
    expect(r.drop).toEqual([ops[0]]);
    expect(r.keep).toEqual([ops[1]]);
    expect(dropStale([["s", tup1, 25]], notes).keep).toHaveLength(1); // záměrně jiná hodnota
    // kolega zapsal celý vektor, místní rozdíl je po složkách (a naopak)
    expect(dropStale([["s", tup1, 20]], [{ at: 0, paths: [P("features", EL + "b1", "size")], prev }]).drop).toHaveLength(1);
    expect(dropStale([["s", P("features", EL + "b1", "size"), [40, 20, 10]]], notes).drop).toHaveLength(1);
  });
  it("prvek, který kolega právě přidal / smazal: zastaralé pořadí a „žije“ se zahodí (vložení ani smazání se neztratí)", () => {
    const arr = "features";
    const b3 = P(arr, EL + "b3");
    const add = [{ at: 0, paths: [arr, b3, P(b3, "size")], prev }];
    const stale: Op[] = [["o", arr, ["b1", "b2"]], ["l", b3, 0]];
    expect(dropStale(stale, add).drop).toEqual(stale);
    const b2 = P(arr, EL + "b2");
    const del = [{ at: 0, paths: [arr, b2], prev }];
    const stale2: Op[] = [["o", arr, ["b1", "b2"]], ["l", b2, 1], ["s", P(b2, "size"), [5, 5, 5]]];
    expect(dropStale(stale2, del).drop).toEqual(stale2);
    // vlastní nová položka mimo kolegovy cesty zůstane
    expect(dropStale([["s", P(arr, EL + "b1", "name"), "Deska"]], del).keep).toHaveLength(1);
  });
});

describe("pořadí položek nezávislé na pořadí doručení (otisk modelu z JSON sedí u všech)", () => {
  it("změna prvku doručená dřív než jeho vznik: klíče v pořadí vzniku – stejný JSON jako u autora i v pozdějším snímku", () => {
    let t = 1000;
    const now = () => t;
    const A = new Replica("A", now);
    const B = new Replica("B", now);
    const C = new Replica("C", now);
    const base = { features: [{ id: "b1", name: "Kvádr 1", type: "box", size: [1, 2, 3] }] };
    const b0 = A.commitLocal(base)!;
    B.apply(b0);
    C.apply(b0);
    t += 10;
    const add = A.commitLocal({ features: [...base.features, { id: "b2", name: "Kvádr 2", type: "box", size: [4, 5, 6] }] })!;
    B.apply(add);
    t += 10;
    const ren = B.commitLocal({ features: [base.features[0], { id: "b2", name: "Deska", type: "box", size: [4, 5, 6] }] })!;
    A.apply(ren);
    // C dostane přejmenování dřív než vznik prvku (ztráta + dorovnání)
    C.apply(ren);
    C.apply(add);
    const j = JSON.stringify(A.value());
    expect(JSON.stringify(B.value())).toBe(j);
    expect(JSON.stringify(C.value())).toBe(j);
    expect(Object.keys((C.value() as { features: Record<string, unknown>[] }).features[1])).toEqual(["id", "name", "type", "size"]);
    // snímek od C (s „zrodem“ uzlů) dá nově příchozímu totéž pořadí
    const D = new Replica("D", now);
    D.load(C.dump());
    expect(JSON.stringify(D.value())).toBe(j);
    // starší výpis bez zrodu (5 položek) se načte taky
    const E = new Replica("E", now);
    E.load(A.dump().map((r) => r.slice(0, 5) as typeof r));
    expect(E.value()).toEqual(A.value());
  });
});
