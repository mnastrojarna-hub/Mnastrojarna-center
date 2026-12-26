/** Vlna 26, AU26-11 – vzorky pro test kontroly vyrobitelnosti: špatné díly s očekávanými nálezy a správné protějšky. Jen pro testy. */
import type { DfmCheckId, DfmLimits, DfmTech } from "./dfm-types";

export type DfmSample = { id: string; tech: DfmTech | "auto"; model: string[]; /** přesně tyto kontroly mají nález */ want: DfmCheckId[]; limits?: Partial<DfmLimits> };
/** obdélníková kapsa 30 × 20 se středem 30 20 a rohy R */
const pocket = (z: number, R: string) => [`skica XY${z ? ` odsazení ${z}` : ""}: čára 30 10 45 10 r ${R} 45 30 r ${R} 15 30 r ${R} 15 10 r ${R} 30 10`];
/** úhelník z plechu t 2 délky 60: rameno 40, ohyb o vnitřním poloměru `r`, stojina do výšky `h` */
const angle = (r: number, h: number) => [`skica XZ: čára 0 0 40 0 r ${r + 2} 40 ${h} 38 ${h} 38 2 r ${r} 0 2 0 0`, "vysunout 60 symetricky"];

export const BAD: DfmSample[] = [
  { id: "hluboká díra Ø3 × 40", tech: "auto", model: ["kvádr 40 40 40", "díra 3 skrz v 20 20"], want: ["hole.deep"] },
  { id: "díra Ø0,5", tech: "auto", model: ["kvádr 20 20 3", "díra 0,5 skrz v 10 10"], want: ["hole.small"] },
  { id: "díra Ø10 0,8 mm od hrany", tech: "auto", model: ["kvádr 60 40 15", "díra 10 skrz v 5,8 20"], want: ["hole.edge"] },
  { id: "dvě díry 0,5 mm od sebe", tech: "auto", model: ["kvádr 60 40 15", "díra 10 skrz v 20 20 v 30,5 20"], want: ["hole.edge"] },
  { id: "kapsa bez rádiusů v rozích", tech: "auto", model: ["kvádr 60 40 20", "skica XY odsazení 10: obdélník 30 20 v 30 20", "vysunout 10 odebrat"], want: ["corner.sharp"] },
  { id: "průchozí okno s ostrými rohy", tech: "auto", model: ["kvádr 60 40 20", "skica XY: obdélník 30 20 v 30 20", "vysunout 20 odebrat"], want: ["corner.sharp"] },
  { id: "hluboká kapsa s R2", tech: "auto", model: ["kvádr 60 40 40", ...pocket(5, "2"), "vysunout 35 odebrat"], want: ["corner.deep"] },
  { id: "žebro 0,6 mm", tech: "auto", model: ["kvádr 60 40 5", "kvádr 0,6 40 10 v 20 0 5"], want: ["wall.thin"] },
  { id: "pouzdro se stěnou 0,4", tech: "auto", model: ["válec 20 30", "díra 19,2 skrz v 0 0"], want: ["wall.thin"] },
  { id: "závit M8 až na dno", tech: "auto", model: ["kvádr 40 40 30", "díra závit M8 hloubka 16 hloubka-závitu 15,5 v 20 20"], want: ["thread.runout"] },
  { id: "vnější závit až k osazení", tech: "auto", model: ["válec 12 40", "válec 20 10", "závit M12 délka 30 v 0 0 10"], want: ["thread.runout"] },
  { id: "závit M4 dlouhý 30", tech: "auto", model: ["kvádr 40 40 30", "díra závit M4 skrz v 20 20"], want: ["thread.deep"] },
  { id: "uzavřená dutina", tech: "auto", model: ["kvádr 40 40 40", "kvádr 20 20 20 v 10 10 10 odebrat"], want: ["corner.sharp", "face.hidden"] },
  { id: "funkční průměr IT4", tech: "auto", model: ["válec 25 50", 'funkční "Válec 1" h4'], want: ["tolerance"] },
  { id: "drát: slepá kapsa", tech: "wire", model: ["kvádr 60 40 20", ...pocket(10, "3"), "vysunout 10 odebrat"], want: ["wire.shape"] },
  { id: "drát: okno s ostrými rohy", tech: "wire", model: ["kvádr 60 40 20", "skica XY: obdélník 30 20 v 30 20", "vysunout 20 odebrat"], want: ["wire.corner"] },
  { id: "drát: startovací dírka Ø0,4", tech: "wire", model: ["kvádr 60 40 20", "díra 0,4 skrz v 20 20"], want: ["wire.start"] },
  { id: "laser: osazený díl", tech: "laser", model: ["kvádr 60 40 5", "kvádr 20 20 5 v 0 0 5"], want: ["laser.shape"] },
  { id: "laser: tloušťka 40", tech: "laser", model: ["kvádr 200 100 40"], want: ["laser.thick"] },
  { id: "laser: díra Ø3 v plechu 10", tech: "laser", model: ["kvádr 200 100 10", "díra 3 skrz v 50 50"], want: ["laser.hole"] },
  { id: "laser: díra blízko hrany", tech: "laser", model: ["kvádr 200 100 10", "díra 12 skrz v 50 10"], want: ["laser.edge"] },
  { id: "plech: ohyb R0,5 na t 2", tech: "sheet", model: angle(0.5, 30), want: ["bend.radius"] },
  { id: "plech: díra 2 mm od ohybu", tech: "sheet", model: [...angle(2, 30), "díra 6 skrz v 31 0 2"], want: ["bend.hole"] },
  { id: "plech: lem 7 mm", tech: "sheet", model: angle(2, 7), want: ["bend.flange"] },
  { id: "tisk: stěna 0,5", tech: "print", model: ["kvádr 40 40 3", "kvádr 0,5 40 20 v 20 0 3"], want: ["print.wall"] },
  { id: "tisk: převis", tech: "print", model: ["kvádr 10 40 40", "kvádr 40 40 5 v 0 0 40"], want: ["print.overhang"] },
  { id: "tisk: dírka Ø1", tech: "print", model: ["kvádr 40 40 5", "díra 1 skrz v 20 20"], want: ["print.hole"] },
];

export const GOOD: DfmSample[] = [
  { id: "kapsa s R5", tech: "auto", model: ["kvádr 60 40 20", ...pocket(10, "5"), "vysunout 10 odebrat"], want: [] },
  { id: "drážka otevřená z boku", tech: "auto", model: ["kvádr 60 40 20", "kvádr 60 10 8 v 0 15 12 odebrat"], want: [] },
  { id: "T drážka", tech: "auto", model: ["kvádr 80 40 30", "kvádr 80 10 14 v 0 15 16 odebrat", "kvádr 80 18 8 v 0 11 16 odebrat"], want: [] },
  { id: "drážka pro pero v náboji", tech: "auto", model: ["válec 60 20", "díra 20 skrz v 0 0", "kvádr 6 12,8 20 v -3 0 0 odebrat"], want: [] },
  { id: "závit M8 s výběhem", tech: "auto", model: ["kvádr 40 40 30", "díra závit M8 hloubka 20 hloubka-závitu 15 v 20 20"], want: [] },
  { id: "drát: okno s R0,2", tech: "wire", model: ["kvádr 60 40 20", ...pocket(0, "0,2"), "vysunout 20 odebrat"], want: [] },
  { id: "laser: deska s dírami", tech: "laser", model: ["kvádr 200 100 10", "díra 12 skrz v 30 30 v 170 70"], want: [] },
  { id: "plech: úhelník s dírou", tech: "sheet", model: [...angle(2, 30), "díra 6 skrz v 15 0 2"], want: [] },
  { id: "tisk: krabička bez víka", tech: "print", model: ["kvádr 60 40 20", "kvádr 56 36 18 v 2 2 2 odebrat"], want: [] },
];
