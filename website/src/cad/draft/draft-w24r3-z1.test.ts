/** Vlna 24, kolo 3 (z1) – QA3-U77: asociativní obdélníkové pole (blok + jedno vložení s polem). */
import { beforeEach, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import "./index";
import { runScript } from "./commands";
import { newDraftModel } from "./doc";
import { kindOf } from "./kinds";
import type { DraftModel } from "./model";
import { sessionFor, type DraftSession } from "./session";
import type { DInsert } from "./layout/types";

let m: DraftModel;
let s: DraftSession;
const ok = (text: string) => {
  const r = runScript(m, s, text);
  m = r.model;
  for (const x of r.results) expect(x.error, `${x.input}`).toBeUndefined();
  return r.results;
};
const centers = (ents: { type: string; c?: [number, number] }[]) => ents.filter((e) => e.type === "circle").map((e) => e.c!.map((v) => Math.round(v * 1e6) / 1e6).join(",")).sort();

beforeEach(() => {
  setLang("cs");
  m = newDraftModel();
  s = sessionFor(m);
});

describe("QA3-U77 asociativní obdélníkové pole", () => {
  it("volba Asociativní: jedno vložení s polem, parametry v panelu, rozložení = stejné položky jako kopie", () => {
    ok("kružnice 0,0 2");
    const id = m.entities[0].id;
    ok(`pole-obdélníkové ${id} 3 2 20 10 0 asociativní`);
    expect(m.entities.length).toBe(1);
    const ins = m.entities[0] as DInsert;
    expect(ins.type).toBe("insert");
    expect([ins.cols, ins.rows, ins.colSpacing, ins.rowSpacing]).toEqual([3, 2, 20, 10]);
    const ctx = { model: m };
    const ex = kindOf(ins)!.explode!(ins, ctx)!;
    expect(centers(ex as never)).toEqual(["0,0", "0,10", "20,0", "20,10", "40,0", "40,10"]);
    // úprava parametru v panelu vlastností (setField) – pole se přepočte jako celek
    const ins4 = kindOf(ins)!.setField!(ins, "cols", "4", ctx) as DInsert;
    expect(kindOf(ins4)!.explode!(ins4, ctx)!.length).toBe(8);
  });
  it("natočené pole: položky leží přesně jako u pole kopií", () => {
    ok("kružnice 5,0 2");
    ok(`pole-obdélníkové ${m.entities[0].id} 2 2 20 10 30`);
    const copies = centers(m.entities as never);
    m = newDraftModel();
    s = sessionFor(m);
    ok("kružnice 5,0 2");
    ok(`pole-obdélníkové ${m.entities[0].id} 2 2 20 10 30 asociativní`);
    const ins = m.entities[0] as DInsert;
    expect(ins.rot).toBe(30);
    expect(centers(kindOf(ins)!.explode!(ins, { model: m })! as never)).toEqual(copies);
  });
  it("příkaz rozložit vrátí samostatné kopie", () => {
    ok("kružnice 0,0 2");
    ok(`pole-obdélníkové ${m.entities[0].id} 2 1 15 0 0 asociativní`);
    ok(`rozložit ${m.entities[0].id}`);
    expect(centers(m.entities as never)).toEqual(["0,0", "15,0"]);
  });
});
