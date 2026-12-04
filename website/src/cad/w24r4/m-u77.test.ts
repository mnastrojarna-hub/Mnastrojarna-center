/**
 * Vlna 24, kolo 4, stopa m – QA3-U77 (rejstřík QA-3): 2D pole polární a po dráze zůstávají asociativní. Kolo 3 přidalo
 * asociativní obdélníkové pole (MINSERT); polární a po dráze dávala jen samostatné kopie bez možnosti změnit počet či
 * rozteč. Volba „Asociativní“ teď i u nich vytvoří jedno vložení bloku s parametry pole v panelu vlastností:
 *  - položky leží přesně jako u pole kopií (rozložit = stejné kopie), změna počtu / úhlu / středu / otáčení pole přepočte,
 *  - pole po dráze se přepočte z AKTUÁLNÍ dráhy, DXF (R2018 i R12) zapíše položky jako samostatná vložení bloku.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import "../draft/index";
import { runScript } from "../draft/commands";
import { newDraftModel } from "../draft/doc";
import { kindOf, entityBox } from "../draft/kinds";
import type { DraftEntity, DraftModel } from "../draft/model";
import { sessionFor, type DraftSession } from "../draft/session";
import type { DInsert } from "../draft/layout/types";
import { draftFromFile, draftToDxfFile } from "../draft/io/files";

let m: DraftModel;
let s: DraftSession;
const ok = (text: string) => {
  const r = runScript(m, s, text);
  m = r.model;
  for (const x of r.results) expect(x.error, `${x.input}`).toBeUndefined();
  return r.results;
};
const fresh = () => {
  m = newDraftModel();
  s = sessionFor(m);
};
const r6 = (v: number) => Math.round(v * 1e6) / 1e6 + 0;
const circles = (ents: readonly { type: string; c?: [number, number] }[]) => ents.filter((e) => e.type === "circle").map((e) => e.c!.map(r6).join(",")).sort();
const ex = (ins: DInsert) => kindOf(ins)!.explode!(ins, { model: m })! as unknown as DraftEntity[];
const set = (ins: DInsert, key: string, v: string) => kindOf(ins)!.setField!(ins, key, v, { model: m }) as DInsert;

beforeEach(() => {
  setLang("cs");
  fresh();
});

describe("QA3-U77 asociativní polární pole", () => {
  it("položky = pole kopií; počet, úhel vyplnění, střed i otáčení se mění v panelu vlastností", () => {
    ok("kružnice 10,0 2");
    ok(`pole-polární ${m.entities[0].id} 0,0 6 360 ano`);
    const copies = circles(m.entities as never);
    expect(copies).toHaveLength(6);
    fresh();
    ok("kružnice 10,0 2");
    ok(`pole-polární ${m.entities[0].id} 0,0 6 360 ano asociativní`);
    expect(m.entities).toHaveLength(1);
    const ins = m.entities[0] as DInsert;
    expect(ins.type).toBe("insert");
    expect(ins.arr).toMatchObject({ kind: "polar", n: 6, fill: 360, rotate: true, center: [0, 0] });
    expect(ins.arr!.items).toHaveLength(5);
    expect(circles(ex(ins) as never)).toEqual(copies);
    // panel vlastností: parametry pole
    const keys = kindOf(ins)!.fields!(ins, { model: m }, { ang: (v: number) => `${v}°`, len: String, pt: String } as never).map((f) => f.key);
    expect(keys).toEqual(expect.arrayContaining(["arr.n", "arr.fill", "arr.center", "arr.rotate"]));
    const i8 = set(ins, "arr.n", "8");
    expect(ex(i8)).toHaveLength(8);
    expect(circles(ex(i8) as never)).toContain(`${r6(10 * Math.SQRT1_2)},${r6(10 * Math.SQRT1_2)}`);
    const half = set(i8, "arr.fill", "180");
    expect(circles(ex(half) as never)).toEqual(expect.arrayContaining(["-10,0", "10,0"]));
    expect(circles(ex(half) as never).every((c) => Number(c.split(",")[1]) >= -1e-6)).toBe(true);
    const moved = set(half, "arr.center", "5,0");
    expect(circles(ex(moved) as never)).toEqual(expect.arrayContaining(["0,0", "10,0"]));
    expect(() => set(ins, "arr.fill", "0")).toThrow(/úhel vyplnění/);
    expect(() => set(ins, "arr.n", "1")).toThrow(/2–100 000/);
  });
  it("bez otáčení a s natočeným obsahem: položky přesně jako kopie; posun vložení posune i položky a střed", () => {
    ok("obdélník 8,-1 12,1");
    ok(`pole-polární ${m.entities[0].id} 0,0 4 360 ne`);
    const boxes = (ents: readonly DraftEntity[]) => ents.map((e) => entityBox(e, { model: m })!).map((b) => [b.x0, b.y0, b.x1, b.y1].map(r6).join(",")).sort();
    const copies = boxes(m.entities);
    fresh();
    ok("obdélník 8,-1 12,1");
    ok(`pole-polární ${m.entities[0].id} 0,0 4 360 ne asociativní`);
    const ins = m.entities[0] as DInsert;
    expect(ins.arr?.rotate).toBe(false);
    expect(boxes(ex(ins))).toEqual(copies);
    // obálka vložení = všechny položky
    const bb = entityBox(ins, { model: m })!;
    expect([bb.x0, bb.y0, bb.x1, bb.y1].map(r6)).toEqual([-12, -11, 12, 11]); // neotáčené položky: obdélník 4 × 2 ve všech čtyřech polohách
    ok(`posun ${ins.id} 0,0 100,0`);
    const mv = m.entities[0] as DInsert;
    expect(mv.arr!.center!.map(r6)).toEqual([100, 0]);
    const bb2 = entityBox(mv, { model: m })!;
    expect([bb2.x0, bb2.x1].map(r6)).toEqual([88, 112]);
  });
});

describe("QA3-U77 asociativní pole po dráze", () => {
  it("položky = pole kopií; počet a zarovnání v panelu; přepočet z aktuální dráhy; rozložit = kopie", () => {
    ok("úsečka 0,0 100,0");
    ok("kružnice 0,5 2");
    const [path, src] = m.entities.map((e) => e.id);
    ok(`pole-po-dráze ${src} "" ${path} rozdělit 5 ano`);
    const copies = circles(m.entities as never);
    expect(copies).toEqual(["0,5", "100,5", "25,5", "50,5", "75,5"]);
    fresh();
    ok("úsečka 0,0 100,0");
    ok("kružnice 0,5 2");
    ok(`pole-po-dráze ${m.entities[1].id} "" ${m.entities[0].id} rozdělit 5 ano asociativní`);
    expect(m.entities).toHaveLength(2);
    const ins = m.entities.find((e) => e.type === "insert") as DInsert;
    expect(ins.arr).toMatchObject({ kind: "path", path: m.entities[0].id, method: "divide", count: 5, align: true });
    expect(circles(ex(ins) as never)).toEqual(copies);
    const i3 = set(ins, "arr.count", "3");
    expect(circles(ex(i3) as never)).toEqual(["0,5", "100,5", "50,5"]);
    // delší dráha: přepočet položek z aktuální dráhy
    const line = m.entities[0];
    m = { ...m, entities: [{ ...line, b: [200, 0] } as DraftEntity, i3] };
    const i3b = set(i3, "arr.count", "3");
    expect(circles(ex(i3b) as never)).toEqual(["0,5", "100,5", "200,5"]);
    m = { ...m, entities: [m.entities[0], i3b] };
    ok(`rozložit ${i3b.id}`);
    expect(circles(m.entities as never)).toEqual(["0,5", "100,5", "200,5"]);
  });
  it("chybějící dráha: změna parametru pole se odmítne s vysvětlením", () => {
    ok("úsečka 0,0 100,0");
    ok("kružnice 0,5 2");
    ok(`pole-po-dráze ${m.entities[1].id} "" ${m.entities[0].id} měřit 20 ne asociativní`);
    const ins = m.entities.find((e) => e.type === "insert") as DInsert;
    expect(ins.arr).toMatchObject({ method: "measure", dist: 20, align: false });
    expect(ins.arr!.items).toHaveLength(5);
    m = { ...m, entities: [ins] };
    expect(() => set(ins, "arr.dist", "10")).toThrow(/ve výkresu není/);
  });
});

describe("QA3-U77 asociativní pole v DXF", () => {
  it("R2018 i R12 zapíší položky jako samostatná vložení – po načtení stejné kružnice", () => {
    ok("kružnice 10,0 2");
    ok(`pole-polární ${m.entities[0].id} 0,0 6 360 ano asociativní`);
    const ins = m.entities[0] as DInsert;
    const want = circles(ex(ins) as never);
    for (const version of ["R2018", "R12"] as const) {
      const file = draftToDxfFile(m, { version });
      const back = draftFromFile("pole.dxf", file.data!).model;
      const inserts = back.entities.filter((e) => e.type === "insert") as DInsert[];
      expect(inserts, version).toHaveLength(6);
      const all = inserts.flatMap((i) => kindOf(i)!.explode!(i, { model: back })! as unknown as DraftEntity[]);
      expect(circles(all as never), version).toEqual(want);
    }
  });
});
