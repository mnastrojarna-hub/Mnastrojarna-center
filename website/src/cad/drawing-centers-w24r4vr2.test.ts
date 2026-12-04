/**
 * Vlna 24, kolo 4, stopa vr2 – OPP1-20 (R16): tečný oblouk tvářeného prvku plechu (prolis, lem díry) má střed určený
 * tečností a poloměrem – kótuje se jen „R…“ (jako zaoblení), značku ani polohu středu nepotřebuje. Oblouk, který na sousední
 * hranu tečně NEPOKRAČUJE (drážka z rotace – bod vratu, roh), potřebuje značku a polohu středu dál. Čisté funkce bez jádra.
 */
import { describe, expect, it } from "vitest";
import type { PlacedView, ViewEnt } from "./drawing";
import { centerCheck, markedArcs, viewArcs } from "./drawing-centers";

const L = (a: [number, number], b: [number, number]): ViewEnt => ({ t: "line", a, b });
const A = (c: [number, number], r: number, a0: number, da: number): ViewEnt => ({ t: "arc", c, r, a0, da });
const D = Math.PI / 180;
const s3 = Math.sqrt(3) / 2;

/**
 * Přední pohled plechu 1,5 mm s prolisem šířky 12 a hloubky 2 (střed x = 45; y dolů, líc y = 0, rub y = −1,5): obrys prolisu
 * R1 (ohyb do boku) → bok 60° → R2,5 (ohyb na dno) → dno → R2,5 → bok → R1. Líc a rub plechu za prolisem procházejí celým
 * pohledem (bodem napojení R1 jen procházejí) a hrany čela prolisu z jiné hloubky končí v bodech napojení oblouků na bok.
 */
const emboss = (): ViewEnt[] => {
  const cl: [number, number] = [38.4226, -2.5];
  const cr: [number, number] = [51.5774, -2.5];
  const pl: [number, number] = [41.5981, -1];
  const pr: [number, number] = [48.4019, -1];
  return [
    L([-60, 0], [60, 0]),
    L([-60, -1.5], [60, -1.5]),
    A(cl, 1, 30 * D, 60 * D), // (39,289; −2) → (38,423; −1,5): tečně na rub (prochází) a na bok
    L([cl[0] + s3, -2], [pl[0] - 2.5 * s3, -2.25]), // bok 60°
    A(pl, 2.5, -150 * D, 60 * D), // (39,433; −2,25) → (41,598; −3,5)
    L([pl[0], -3.5], [pr[0], -3.5]), // dno
    A(pr, 2.5, -90 * D, 60 * D), // (48,402; −3,5) → (50,567; −2,25)
    L([pr[0] + 2.5 * s3, -2.25], [cr[0] - s3, -2]),
    A(cr, 1, 150 * D, -60 * D), // (50,711; −2) → (51,577; −1,5)
    // hrany čela prolisu (jiná hloubka) – v průmětu končí v bodech napojení oblouků na boky
    L([cl[0] + s3, -2], [cr[0] - s3, -2]),
    L([pl[0] - 2.5 * s3, -2.25], [pr[0] + 2.5 * s3, -2.25]),
  ];
};

describe("OPP1-20 (R16): tečný oblouk tvářeného prvku plechu", () => {
  it("prolis: R1 i R2,5 navazují na bok / dno / líc tečně (G1) – zaoblení, střed určen tečností a R, žádná značka ani poloha", () => {
    const k = viewArcs(emboss());
    expect(k).toHaveLength(4);
    for (const a of k) {
      expect(a.tan, `R${a.r} [${a.c}]`).toEqual([true, true]);
      expect(a.kind).toBe("fillet");
    }
    expect(markedArcs(emboss())).toEqual([]);
    const v: PlacedView = { key: "front", px: 0, py: 0, s: 1, x0: -60, y0: -4, w: 120, h: 4, ents: emboss() };
    expect(centerCheck([v], [], { centerLines: false })).toMatchObject({ total: 0, ok: 0, items: [] });
  });

  it("dřívější chyba: hrana čela prolisu končící v bodě napojení se brala jako roh – tečnost zůstává, i když tam končí jiná hrana", () => {
    // jen bok a hrana čela v bodě napojení R2,5 (bez dna by druhý konec tečný nebyl)
    const pl: [number, number] = [41.5981, -1];
    const one: ViewEnt[] = [A(pl, 2.5, -150 * D, 60 * D), L([pl[0] - 2.5 * s3, -2.25], [pl[0] - 2.5 * s3 - 0.144, -2]), L([pl[0] - 2.5 * s3, -2.25], [60, -2.25]), L([pl[0], -3.5], [50, -3.5])];
    expect(viewArcs(one)[0].tan).toEqual([true, true]);
  });

  it("skutečné chyby zůstávají: drážka z rotace (rovnoběžné okraje vedou ZPĚT na stranu oblouku – bod vratu) a oblouk končící v rohu", () => {
    // drážka z rotace: obrys válce y = −20, oblouk R4 do materiálu, okraje drážky svisle do materiálu
    const groove: ViewEnt[] = [L([0, -20], [26, -20]), A([30, -20], 4, 0, 180 * D), L([34, -20], [60, -20]), L([26, -20], [26, 20]), L([34, -20], [34, 20])];
    const [g] = viewArcs(groove);
    expect(g.tan).toEqual([false, false]);
    expect(g.kind).toBe("trim");
    expect(markedArcs(groove)).toHaveLength(1);
    // výřez R10 na hraně plechu: oblouk končí na hraně kolmo (roh) – značka a poloha středu podél hrany se žádá
    const notch: ViewEnt[] = [L([0, 0], [50, 0]), A([60, 0], 10, 180 * D, 180 * D), L([70, 0], [120, 0])];
    const [n] = viewArcs(notch);
    expect(n.kind).toBe("trim");
    const v: PlacedView = { key: "top", px: 0, py: 0, s: 1, x0: 0, y0: -80, w: 120, h: 80, ents: [...notch, L([0, 0], [0, -80]), L([0, -80], [120, -80]), L([120, -80], [120, 0])] };
    const r = centerCheck([v], [], { centerLines: false });
    expect(r.total).toBe(1);
    expect(r.items[0].missing).toContain("mark");
    expect(r.items[0].missing).toContain("x");
    // tečná hrana, která z konce pokračuje DOPŘEDU, tečnost dává; tatáž hrana obráceně (zpět podél oblouku) ne
    const fwd: ViewEnt[] = [A([0, 0], 5, 0, 90 * D), L([0, 5], [-20, 5])];
    const back: ViewEnt[] = [A([0, 0], 5, 0, 90 * D), L([0, 5], [20, 5])];
    expect(viewArcs(fwd)[0].tan[1]).toBe(true);
    expect(viewArcs(back)[0].tan[1]).toBe(false);
  });
});
