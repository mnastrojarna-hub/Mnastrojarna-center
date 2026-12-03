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
