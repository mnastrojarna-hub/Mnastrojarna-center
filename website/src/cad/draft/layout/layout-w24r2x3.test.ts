/** Vlna 24, kolo 2 (stopa x3): obsluha bloků – U85 (prázdný krok uložení), U88/U89 (předefinování), U90 („?“ ponechá výzvu). */
import { beforeEach, describe, expect, it } from "vitest";
import { setLang } from "../../i18n";
import "../index";
import { runScript } from "../commands";
import { newDraftModel } from "../doc";
import type { DraftModel } from "../model";
import { sessionFor, type DraftSession } from "../session";
import { findBlock } from "./blocks";
import type { DInsert } from "./types";

let m: DraftModel;
let s: DraftSession;
const run = (text: string) => {
  const r = runScript(m, s, text);
  m = r.model;
  return r.results;
};
const ok = (text: string) => {
  const r = run(text);
  for (const x of r) expect(x.error, x.input).toBeUndefined();
  return r;
};
const inserts = () => m.entities.filter((e) => e.type === "insert") as DInsert[];

beforeEach(() => {
  setLang("cs");
  m = newDraftModel();
  s = sessionFor(m);
});

describe("U85 – uložení úpravy bloku nepřidá prázdný krok historie", () => {
  it("zavřít-blok uložit model nemění (žádný další zápis)", () => {
    ok("čára 0,0 10,0; blok A 0,0 poslední; vložit A 100,0");
    ok("upravit-blok A; kružnice 5,0 2");
    const before = m;
    const r = ok("zavřít-blok");
    expect(m).toBe(before);
    expect(r[0].log.join("\n")).toMatch(/uložen/);
    expect(s.space).toBe("model");
    expect(findBlock(m, "A")!.entities).toHaveLength(2);
  });
});

describe("U88 / U89 – předefinování existujícího bloku", () => {
  const setup = () => {
    ok('definice-atributu POZ "Pozice" "A01" 0,5 2.5 0; čára 0,0 10,0');
    ok("blok A 0,0 e1 e2 smazat; vložit A 50,0 1 1 0 B07");
    expect(inserts()[0].attribs?.[0].value).toBe("B07");
  };
  it("Zrušit ve výzvě předefinování ponechá výkres beze změny", () => {
    setup();
    ok("kružnice 0,0 3");
    const before = findBlock(m, "A");
    const r = ok("blok A 0,0 poslední ponechat zrušit");
    expect(findBlock(m, "A")).toBe(before);
    expect(r[0].log.join("\n")).toMatch(/zrušeno/);
  });
  it("výzva ukáže počet vložení; výchozí Zachovat ponechá atributy vložení", () => {
    setup();
    ok("kružnice 0,0 3");
    const r = run("blok A 0,0 poslední ponechat");
    expect(r[0].error).toBeUndefined();
    expect(findBlock(m, "A")!.entities).toHaveLength(1);
    expect(inserts()[0].attribs?.[0].value).toBe("B07");
    expect(r[0].log.join("\n")).toMatch(/ponechány/);
  });
  it("Synchronizovat podle nové definice odebere atribut, který definice už nemá", () => {
    setup();
    ok("kružnice 0,0 3");
    ok("blok A 0,0 poslední ponechat předefinovat synchronizovat");
    expect(inserts()[0].attribs).toBeUndefined();
  });
  it("Synchronizovat ponechá hodnotu shodné značky", () => {
    setup();
    ok('definice-atributu POZ "Pozice" "A01" 0,8 2.5 0; kružnice 0,0 3');
    const ids = m.entities.slice(-2).map((e) => e.id).join(" ");
    ok(`blok A 0,0 ${ids} ponechat předefinovat synchronizovat`);
    expect(inserts()[0].attribs?.[0]).toMatchObject({ tag: "POZ", value: "B07" });
  });
});

describe("U90 – „?“ ve výzvě názvu bloku vypíše seznam a výzva zůstane", () => {
  it("blok ? A … pokračuje vytvořením bloku", () => {
    ok("čára 0,0 10,0; blok A 0,0 poslední");
    ok("čára 0,0 0,10");
    const r = ok("blok ? B 0,0 poslední");
    expect(r[0].log.join("\n")).toMatch(/A · entit 1/);
    expect(findBlock(m, "B")).toBeTruthy();
    ok("vložit ? B 20,0");
    expect(inserts().some((i) => i.block === "B")).toBe(true);
    // samotné „blok ?“ (seznam) dál funguje a skončí bez chyby
    ok("blok ?");
  });
});
