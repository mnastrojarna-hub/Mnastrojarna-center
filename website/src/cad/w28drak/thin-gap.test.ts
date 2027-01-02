/** LT28-13 – kolize tenkých dlouhých dílů: nosník 4 mm pod potahem křídla rozhodne jemná síť bez přesného průniku, skutečný průnik nepřehlédne. */
import { beforeAll, expect, it } from "vitest";
import { partEntry } from "../asm-kernel";
import { clearPairGapCache, pairGap, pairGapStats } from "../pair-gap";
import { realKernel } from "../w26drobnosti/real-run";
import { parseCraft } from "./parse";
import { buildCraft } from "./solids";

beforeAll(async () => void (await realKernel()), 120_000);

it("mezera 4 mm u křídla dlouhého 27 m: bez průniku; posunutý nosník do potahu hrubá fáze neuvolní", { timeout: 300_000 }, async () => {
  const d = buildCraft(parseCraft("křídlo v 20 m 1,8 m -1,6 m hloubka 11,2 m profil 2412 nastavení 2 stěna 9; úsek 7,4 m hloubka 7,2 m šíp 34 vzepětí 6 kroucení -1 profil 2411; úsek 19,3 m hloubka 2,3 m šíp 32 vzepětí 6 kroucení -4 profil 2410; nosníky"));
  const body = async (name: string) => {
    const c = d.components!.find((x) => x.name === name)!;
    return (await partEntry(name, c.source)).body!;
  };
  const [wing, spar] = [await body("Křídlo – pravá strana"), await body("Přední nosník – pravá strana")];
  clearPairGapCache();
  const at = (z: number) => pairGap("k", wing, "n", spar, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, z], false, true);
  expect(at(0)?.separated).toBe(true);
  expect(pairGapStats.separated2).toBe(1);
  // druhý dotaz na tytéž plochy síť nepočítá znovu (potah křídla sousedí s desítkami žeber) a závěr se nemění
  const made = pairGapStats.tris2;
  expect(made).toBeGreaterThan(0);
  expect(at(0)?.separated).toBe(true);
  expect(pairGapStats.tris2).toBe(made);
  // nosník o 6 mm výš zasahuje do potahu
  expect(at(6)).toBeNull();
});
