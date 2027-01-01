/** LT28-15 – konstrukce draku po skutečných dílech: počty, sdílení, hmotnost a zápis (bez jádra; průniky v frame-kernel.test.ts) */
import { expect, it } from "vitest";
import { flattenLeaves } from "../asm-flatten";
import { craftText } from "./form";
import { outfit } from "./outfit";
import { parseCraft } from "./parse";
import { buildCraft } from "./solids";

const BODY = "trup délka 59 m průměr 5,8 m příď 8 m záď 18 m stěna 5";
const WING = "trup délka 24 m průměr 2,6 m příď 4 m záď 8 m stěna 3; křídlo v 9 m 0,8 m -0,8 m hloubka 3,6 m profil 2412 nastavení 2 stěna 5; úsek 10 m hloubka 1,6 m šíp 12 vzepětí 5; nosníky";
const make = (t: string) => {
  const craft = parseCraft(t);
  const more = outfit(craft);
  const made = { doc: buildCraft(craft, more), notes: more.notes };
  const leaves = flattenLeaves(made.doc);
  return { craft, made, leaves, shapes: new Set(leaves.map((l) => l.comp.source)).size };
};

it("bez volby zůstane zjednodušený model; stupně přidávají díly, ale tvary se sdílejí", () => {
  expect(parseCraft(BODY).detail).toBeUndefined();
  const n = [1, 2, 3].map((l) => make(`${BODY}; konstrukce ${l}`));
  expect(make(BODY).leaves.length).toBeLessThan(10);
  expect(n[0].leaves.length).toBeGreaterThan(2000);
  expect(n[1].leaves.length).toBeGreaterThan(20000);
  expect(n[2].leaves.length).toBeGreaterThan(n[1].leaves.length);
  expect(n[2].shapes).toBeLessThan(n[2].leaves.length / 20);
  // hmotnost konstrukce se srovná s hmotností zadané stěny
  const note = n[2].made.notes.find((v) => v.includes("zjednodušené stěny"))!;
  const [a, b] = [...note.replace(/[\s\u00a0\u202f]/g, "").matchAll(/(\d+)kg/g)].map((m) => Number(m[1]));
  expect(Math.abs(a / b - 1)).toBeLessThan(0.05);
});

it("zápis konstrukce se vrátí stejný, jde i anglicky a německy a dá se vypnout", () => {
  const c = parseCraft(`${BODY}; konstrukce 2 přepážky 600 podélníky 200`);
  expect(c.detail).toEqual({ level: 2, frame: 600, str: 200 });
  expect(parseCraft(craftText(c)).detail).toEqual(c.detail);
  expect(parseCraft(`${BODY}; structure joints`).detail?.level).toBe(2);
  expect(parseCraft(`${BODY}; struktur voll`).detail?.level).toBe(3);
  expect(parseCraft(`${BODY}; konstrukce 2; konstrukce bez`).detail).toBeUndefined();
  expect(() => parseCraft(`${BODY}; konstrukce 7`)).toThrow();
});

it("krátký trup konstrukci nedostane a výpis to řekne", () => {
  const { made, leaves } = make("trup délka 4 m průměr 0,6 m; konstrukce 1");
  expect(leaves.length).toBeLessThan(10);
  expect(made.notes.join()).toContain("konstrukce trupu se nenakreslila");
});

it("křídlo: každé žebro a podélník je samostatný díl, obě strany stejně, potah se ztenčí o podélníky", () => {
  const { craft, made, leaves } = make(`${WING}; konstrukce 1`);
  const names = (s: string) => leaves.filter((l) => l.path[0].startsWith(s)).map((l) => l.comp.name.replace(/ \(\d+\)$/, "")).sort();
  const right = made.doc.components!.find((c) => c.name.startsWith("Kostra křídla") && c.name.includes("pravá"))!.name;
  const left = made.doc.components!.find((c) => c.name.startsWith("Kostra křídla") && c.name.includes("levá"))!.name;
  expect(names(right)).toEqual(names(left));
  expect(names(right).filter((n) => n.startsWith("Žebro")).length).toBeGreaterThan(5);
  expect(names(right).filter((n) => n.startsWith("Podélník")).length).toBeGreaterThan(100);
  expect(craft.surfs[0].skin).toBe(5); // zadání se nemění
});

const TAILS = `${WING}; vop v 20,4 m 0,25 m 0,55 m hloubka 2,2 m profil 0010 nastavení -1 stěna 4; úsek 3,6 m hloubka 1,1 m šíp 20 vzepětí 4; sop v 19,2 m 0 0,9 m hloubka 3 m profil 0010 stěna 4; úsek 4 m hloubka 1,5 m šíp 35; výškovka "V" od 20 do 95 hloubka 30 meze -25 20; směrovka "S" od 14 do 92 hloubka 32 meze -25 25`;
it("ocasní plochy: nosníky, žebra a podélníky; bez konstrukce se nemění", () => {
  const flat = make(TAILS).leaves.map((l) => l.path[0]);
  expect(flat.filter((n) => n.includes("nosník")).length).toBe(4); // jen křídlo
  const { leaves } = make(`${TAILS}; konstrukce 1`);
  const ribs = leaves.filter((l) => l.comp.name.startsWith("Žebro ocasní plochy"));
  expect(ribs.length).toBeGreaterThan(20);
  expect(leaves.filter((l) => l.comp.name.startsWith("Podélník levého potahu")).length).toBeGreaterThan(20);
  expect(new Set(ribs.map((l) => l.group)).size).toBe(1);
});
