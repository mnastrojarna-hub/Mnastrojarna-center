/**
 * Vlna 24, kolo 8 (xb) – RES7-XV-PAIR08-POHYB: pohyb šnekového soukolí textem.
 *
 * Dřív: `soukolí šnek m 2 q 8 z1 4 z2 28` vložilo jen kola a vazbu Ozubení; `pohyb motor rotační "Šnek m2 q8 z4" …` →
 * ✗ „nemá vazbu Závěs“ bez cesty dál a průvodce (frame) uložení šneku nevkládal (jen válcová kola). Teď:
 *  - průvodce i `soukolí … uložení` (EN bearings, DE lagerung): šnekové kolo čep v díře (z 0…b), šnek ložisko (trubka) na
 *    čepu hřídele, ukotvené, vazby Závěs → soukolí má jeden stupeň volnosti, motor jde přidat hned;
 *  - bez uložení hláška motoru řekne přesný příkaz `soukolí šnek m 2 q 8 z1 4 z2 28 uložení` (zpětně z prvků kol).
 * Čisté funkce (bez jádra); pohyb s kolizemi se skutečným jádrem je v xb-soukoli-pohyb-kernel.test.ts.
 */
import { describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import "../ext/index";
import { pairDefaults, pairScript, solvePair } from "../gears";
import { gearMotorHint, wormPairCommand } from "../gears/pair-hint";
import { setLang } from "../i18n";
import type { AsmComponent, CadDoc, Mate } from "../types";

setLang("cs");
const WORM = { m: 2, q: 8, z1: 4, z2: 28 };

describe("RES7-XV-PAIR08-POHYB: uložení šnekového soukolí (průvodce = text)", () => {
  it("průvodce (frame): ložisko šneku na čepu hřídele + čep šnekového kola, ukotvené, dvě vazby Závěs; bez frame beze změny", () => {
    const res = solvePair({ kind: "worm", values: { ...pairDefaults("worm"), ...WORM } });
    const s = pairScript(res, "cs", { fresh: true, frame: true });
    // šnek: čep hřídele Ø10 (shaftD) × 4 (shaftL) → ložisko Ø12 / Ø10,2 × 3,5 v z −4…−0,5 (mezera 0,5 od čela závitu)
    expect(s).toContain('nový díl "Ložisko Šnek m2 q8 z4" nový');
    expect(s).toContain("trubka 12 10.2 3.5 v 0 0 -4");
    // šnekové kolo: díra Ø12 v z 0…b (b = 14) → čep Ø11,8 × 14
    expect(s).toContain('nový díl "Čep Šnekové kolo m2 z28" nový');
    expect(s).toContain("válec 11.8 14 v 0 0 0");
    expect(s.filter((l) => l.startsWith("sestava vazba ukotvit"))).toEqual(['sestava vazba ukotvit "Ložisko Šnek m2 q8 z4"', 'sestava vazba ukotvit "Čep Šnekové kolo m2 z28"']);
    expect(s).toContain('sestava vazba závěs "Šnek m2 q8 z4" Ø10 "Ložisko Šnek m2 q8 z4" Ø10,2');
    expect(s).toContain('sestava vazba závěs "Šnekové kolo m2 z28" Ø12 "Čep Šnekové kolo m2 z28" Ø11,8');
    // ložisko vložené ve stejné poloze a natočení jako šnek (osa šneku ∥ Y ve vzdálenosti a = 36)
    const at = s.find((l) => l.startsWith('vložit "Šnek m2 q8 z4"'))!.replace('vložit "Šnek m2 q8 z4"', "");
    expect(s).toContain(`vložit "Ložisko Šnek m2 q8 z4"${at}`);
    // vazba ozubení zůstává před uložením, díly uložení před sestavou
    expect(s.findIndex((l) => l.startsWith("sestava vazba ozubení"))).toBeLessThan(s.findIndex((l) => l.startsWith("vložit \"Ložisko")));
    expect(s.findIndex((l) => l.startsWith("trubka"))).toBeLessThan(s.findIndex((l) => l.startsWith("nová sestava")));
    const plain = pairScript(res, "cs");
    expect(plain.some((l) => /Ložisko|Čep|závěs/.test(l))).toBe(false);
  });

  it("text: soukolí šnek … uložení (CS / EN bearings / DE lagerung) = tytéž operace jako průvodce; bez volby beze změny", () => {
    const kinds = (t: string) => parseAgentText(t).ops.map((o) => o.k);
    const base = kinds("soukolí šnek m 2 q 8 z1 4 z2 28");
    expect(base).toEqual(["new", "feature", "new", "feature", "new", "insert", "insert", "asm", "info"]);
    for (const t of ["soukolí šnek m 2 q 8 z1 4 z2 28 uložení", "gearpair worm m 2 q 8 z1 4 z2 28 bearings", "radpaar schnecke m 2 q 8 z1 4 z2 28 lagerung"]) {
      const p = parseAgentText(t);
      expect(p.errors, t).toEqual([]);
      // 2 kola + ložisko + čep (díl + prvek), sestava, 4× vložit, 2× ukotvit + ozubení + 2× závěs, souhrn
      expect(p.ops.filter((o) => o.k === "new")).toHaveLength(5);
      expect(p.ops.filter((o) => o.k === "insert")).toHaveLength(4);
      expect(p.ops.filter((o) => o.k === "asm")).toHaveLength(5);
      const asm = JSON.stringify(p.ops.filter((o) => o.k === "asm"));
      expect(asm.match(/"hinge"/g)?.length, t).toBe(2);
    }
    // čelní soukolí s uložením = průvodce (QA3-U07 čepy obou kol)
    expect(JSON.stringify(parseAgentText("soukolí čelní m 2 z1 20 z2 60 uložení").ops).match(/"hinge"/g)?.length).toBe(2);
  });

  it("hláška motoru bez uložení: přesný příkaz soukolí šnek … uložení (zpětně z prvků kol – týž příkaz dá táž kola)", () => {
    for (const v of [WORM, { m: 2, q: 10, z1: 2, z2: 40, hand: "left" }, { m: 1.5, q: 12, z1: 1, z2: 50, x: 0.2, bore2: 16 }]) {
      const res = solvePair({ kind: "worm", values: { ...pairDefaults("worm"), ...v } });
      const cmd = wormPairCommand(res.wheels[0].data, res.wheels[1].data)!;
      expect(cmd, JSON.stringify(v)).toMatch(/^soukolí šnek m [\d,]+ q [\d,]+ z1 \d+ z2 \d+.* uložení$/);
      // příkaz z hlášky se rozebere a dá táž kola
      const p = parseAgentText(cmd);
      expect(p.errors, cmd).toEqual([]);
      const feats = p.ops.filter((o) => o.k === "feature") as unknown as { feature: { data: Record<string, unknown> } }[];
      expect(feats[0].feature.data).toMatchObject(res.wheels[0].data);
      expect(feats[1].feature.data).toMatchObject(res.wheels[1].data);
    }
    const res = solvePair({ kind: "worm", values: { ...pairDefaults("worm"), ...WORM } });
    expect(wormPairCommand(res.wheels[0].data, res.wheels[1].data)).toBe("soukolí šnek m 2 q 8 z1 4 z2 28 uložení");
    // sestava ze soukolí bez uložení → doplněk hlášky motoru s přesným příkazem
    const part = (name: string, ext: string, data: Record<string, unknown>): AsmComponent => ({
      id: name,
      name,
      source: { kind: "part", doc: { app: "mnastrojarna-cad", version: 2, name, material: "ocel", features: [{ id: "g", name, type: "ext", ext, data }] } as CadDoc },
      placement: { position: [0, 0, 0], rotation: [0, 0, 0] },
    });
    const a = part("Šnek m2 q8 z4", "gear.worm", res.wheels[0].data);
    const b = part("Šnekové kolo m2 z28", "gear.wormwheel", res.wheels[1].data);
    const gear = { id: "m1", type: "gear", a: { compId: a.id, face: 0 }, b: { compId: b.id, face: 0 }, value: 7 } as unknown as Mate;
    const doc = { app: "mnastrojarna-cad", version: 2, name: "S", material: "ocel", kind: "assembly", features: [], components: [a, b], mates: [gear] } as unknown as CadDoc;
    expect(gearMotorHint(doc, a)).toContain("soukolí šnek m 2 q 8 z1 4 z2 28 uložení");
    expect(gearMotorHint({ ...doc, mates: [] } as CadDoc, a)).toBe("");
  });
});
