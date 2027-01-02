/** MT28-13 a MT28-14: kóta na razítku a text na cizí čáře nejsou „HOTOVO“; popis roztečné kružnice má zaokrouhlený Ø a natočení slovy. */
import { describe, expect, it } from "vitest";
import type { DrawingResult } from "../drawing";
import { runReal } from "../w26drobnosti/real-run";
import { overlapsAll, fullOverlaps } from "../w26vykres/frame-gap";
import { dimsOnTables, textsOnLines } from "./sheet-hits";

const table = { kind: "title", x: 200, y: 240, w: 180, h: 40 };
const res = (x: Record<string, unknown> = {}) => ({ sheet: { name: "A3", w: 420, h: 297 }, frameRect: { x: 10, y: 10, w: 400, h: 277 }, polys: [], texts: [], tables: [table], views: [], scaleValue: 1, ...x }) as unknown as DrawingResult;
const line = (u: string, pts: number[][]) => ({ layer: "dim", u, pts });

describe("MT28-13: kóty na razítku a na cizí čáře", () => {
  it("čára kóty na horní čáře razítka je překryv, o 1 mm výš není", () => {
    const at = (y: number) => res({ polys: [line("dim:k1", [[100, y], [300, y]])] });
    expect(dimsOnTables(at(240)).map((h) => h.u)).toEqual(["dim:k1"]);
    expect(dimsOnTables(at(239))).toEqual([]);
    expect(fullOverlaps(at(240)).hits.some((h) => h.kind === "dim-table")).toBe(true);
    expect(overlapsAll(at(240))).toBeGreaterThan(0);
    expect(overlapsAll(at(239))).toBe(0);
  });
  it("text nalepený na čáru jiné kóty je překryv, na vlastní čáře ne", () => {
    const text = { x: 100, y: 100, s: "2× R12,007", size: 3.5, layer: "text", u: "dim:k2", anchor: "middle" };
    const at = (u: string, y: number) => textsOnLines(res({ texts: [text], polys: [line(u, [[60, y], [140, y]])] })).length;
    expect(at("dim:k1", 100.3)).toBe(1);
    expect(at("dim:k2", 100.3)).toBe(0);
    expect(at("dim:k1", 103)).toBe(0);
  });
});

describe("MT28-13: poznámka nad razítkem", () => {
  it("čára kóty mezi řádky poznámky nesmí vést těsně u písma", () => {
    const note = (y: number, s: string) => ({ x: 200, y, s, size: 2, layer: "text" });
    const at = (y: number) => overlapsAll(res({ texts: [note(234, "Rozměry v mm"), note(238, "List 1/1")], polys: [line("dim:k1", [[100, y], [300, y]])] }));
    expect(at(236.5)).toBe(1);
    expect(at(235.4)).toBe(0);
    expect(at(230)).toBe(0);
  });
});

describe("MT28-14: popis roztečné kružnice", () => {
  it("Ø zaokrouhlí jako ostatní kóty a natočení pojmenuje", async () => {
    const r = await runReal('nový díl "Kotouč"\nskica XZ: kružnice 320; kružnice 246\nvysunout 4.5 symetricky\nválec 6.5 10 v 141.3 -5 14.85 osa Y odebrat\npole kruhové 30 osa Y\nvýkres auto\nvýkres dokótovat\nvýkres stav');
    const t = JSON.stringify(r);
    expect(t).toContain("Ø284,16");
    expect(t).not.toContain("284,156");
    expect(t).toMatch(/první díra 6° od osy/);
  }, 200_000);
});

describe("LT28-19: díl vidět jen v řezu", () => {
  const asm = (cut: string) =>
    runReal(`nový díl "Trubka T"
trubka 60 40 60
nový díl "Kotouč T"
válec 40 5
nový díl "Kroužek T"
trubka 40 34 4
nová sestava "Uzavřená"
vložit "Trubka T" v 0 0 0 ukotvit
vložit "Kotouč T" v 0 0 0
vložit "Kotouč T" v 0 0 55
vložit "Kroužek T" v 0 0 25
výkres A3 na šířku pohledy přední,horní
výkres pozice
${cut}výkres stav`);
  it("pozice se dá k řezu a list přestane radit „přidejte řez“", async () => {
    const bare = JSON.stringify(await asm(""));
    expect(bare.slice(bare.lastIndexOf("Výkres „List 1“"))).toMatch(/schovaný za jinými/);
    const t = JSON.stringify(await asm("výkres řez YZ odsazení 0\n"));
    expect(t).toMatch(/Pozice: 3 [^\\]*řez/);
    expect(t.slice(t.lastIndexOf("Výkres „List 1“"))).not.toMatch(/schovaný za jinými/);
  }, 200_000);
});
