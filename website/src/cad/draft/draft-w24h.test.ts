/** Vlna 24 (stopa h) – regresní testy příkazů samostatného 2D editoru. */
import { beforeEach, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import "./index";
import { runScript } from "./commands";
import { newDraftModel } from "./doc";
import type { DArc, DraftEntity, DraftModel } from "./model";
import { sessionFor, type DraftSession } from "./session";

let m: DraftModel;
let s: DraftSession;
const ok = (text: string) => {
  const r = runScript(m, s, text);
  m = r.model;
  for (const x of r.results) expect(x.error, `${x.input}`).toBeUndefined();
  return r.results;
};
const last = <T extends DraftEntity>() => m.entities[m.entities.length - 1] as T;

beforeEach(() => {
  setLang("cs");
  m = newDraftModel();
  s = sessionFor(m);
});

describe("B56 – Oblouk: počátek, střed, konec", () => {
  it("volba sce (nabídka pásu) – druhý bod je střed, ne bod tříbodového oblouku", () => {
    for (const k of ["sce", "psk"]) {
      ok(`oblouk ${k} 10,0 0,0 0,10`);
      const a = last<DArc>();
      expect(a.type).toBe("arc");
      expect(a.c[0]).toBeCloseTo(0, 9);
      expect(a.c[1]).toBeCloseTo(0, 9);
      expect(a.r).toBeCloseTo(10, 9);
      expect([a.a0, a.a1]).toEqual([0, 90]);
    }
  });
});

describe("B79 – pole po dráze se zdrojem mimo dráhu", () => {
  it("základní bod mimo začátek dráhy → kopie i na stanici 0 (5 položek = 5 kopií)", () => {
    ok("čára 0,0 100,0; obdélník 20,30 40,40");
    ok('pole-po-dráze e2 "" e1 základní-bod 20,30 rozdělit 5 ne');
    const copies = m.entities.slice(2);
    expect(copies).toHaveLength(5);
    const xs = copies.map((e) => Math.min(...(e as unknown as { pts: [number, number][] }).pts.map((p) => p[0]))).sort((a, b) => a - b);
    expect(xs.map((x) => +x.toFixed(9))).toEqual([0, 25, 50, 75, 100]);
  });
  it("výchozí základní bod (začátek dráhy) – beze změny: zdroj = stanice 0", () => {
    ok("čára 0,0 100,0; čára 0,0 0,5");
    ok('pole-po-dráze e2 "" e1 rozdělit 5 ano');
    expect(m.entities.slice(2)).toHaveLength(4);
  });
});
