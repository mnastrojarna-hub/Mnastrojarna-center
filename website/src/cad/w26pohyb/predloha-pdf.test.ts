/**
 * Vlna 26 N20-01 / N20-02: předloha z PDF. Čísla zón rámečku nejsou kóty; vlastní PDF MNCADu dá zpět všechny kóty
 * (i Ø16H7, M8-6H, R s odkazem a úhel) a rámečky tolerancí jako značky – ne jako délky s falešným rozporem.
 */
import { describe, expect, it } from "vitest";
import { newDraftModel } from "../draft/doc";
import type { DraftEntity, DraftModel, Vec2 } from "../draft/model";
import { extractReference } from "../reference/extract";
import { statusLines } from "../reference/text";
import { texts } from "../w26drobnosti/real-run";
import { runPdf } from "./pdf-run";

/** list A0 na šířku: obdélník dílu 200 × 100, dvě kóty s vynášecími čarami, rámeček a zóny 1…16 / A…M po všech okrajích */
function a0(o: { zones?: boolean; extra?: { s: string; p: Vec2 }[] } = {}): DraftModel {
  const m = newDraftModel({ units: "mm" } as never);
  const ents: DraftEntity[] = [];
  let n = 0;
  const line = (a: Vec2, b: Vec2, layer = "0") => ents.push({ id: `e${++n}`, type: "line", a, b, layer } as DraftEntity);
  const text = (s: string, p: Vec2, h = 3.5) => ents.push({ id: `e${++n}`, type: "text", s, p, h, layer: "0" } as DraftEntity);
  const rect = (x0: number, y0: number, x1: number, y1: number) => (line([x0, y0], [x1, y0]), line([x1, y0], [x1, y1]), line([x1, y1], [x0, y1]), line([x0, y1], [x0, y0]));
  rect(20, 10, 1179, 831);
  if (o.zones !== false) {
    // pole 50 mm od středu listu (ISO 5457), krajní pole kratší
    const div = (c: number, lo: number, hi: number) => {
      const xs = [lo];
      for (let x = c - 50 * Math.floor((c - lo) / 50); x < hi; x += 50) if (x > lo + 1) xs.push(x);
      xs.push(hi);
      return xs;
    };
    const xs = div(594.5, 20, 1179);
    const ys = div(420.5, 10, 831).reverse();
    const L = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    for (let i = 0; i + 1 < xs.length; i++) for (const y of [3.5, 834.5]) text(String(i + 1), [(xs[i] + xs[i + 1]) / 2 - 1, y]);
    for (const x of xs.slice(1, -1)) line([x, 5], [x, 10]), line([x, 831], [x, 836]);
    for (let i = 0; i + 1 < ys.length; i++) for (const x of [14, 1182]) text(L[i], [x, (ys[i] + ys[i + 1]) / 2 - 1]);
  }
  rect(300, 300, 500, 400);
  line([300, 299], [300, 278]), line([500, 299], [500, 278]), line([300, 280], [500, 280]);
  text("200", [396, 281]);
  line([299, 300], [278, 300]), line([299, 400], [278, 400]), line([280, 300], [280, 400]);
  ents.push({ id: `e${++n}`, type: "text", s: "100", p: [279, 346], h: 3.5, rot: 90, layer: "0" } as unknown as DraftEntity);
  for (const x of o.extra ?? []) text(x.s, x.p);
  return { ...m, entities: ents, seq: n, ext: { ...(m.ext ?? {}), pdfPages: [{ x0: 0, y0: 0, x1: 1189, y1: 841 }] } } as DraftModel;
}

describe("N20-01 zóny rámečku", () => {
  it("list A0 se zónami: 2 skutečné kóty, 0 rozporů, zóny spočítané zvlášť", () => {
    const ex = extractReference(a0(), { name: "a0.pdf", format: "pdf" });
    expect(ex.dims.map((d) => d.text).sort()).toEqual(["100", "200"]);
    expect(ex.contradictions).toEqual([]);
    expect(ex.zones).toBeGreaterThan(60);
    const lines = statusLines({ info: { name: "a0.pdf", bytes: 1 }, extract: ex } as never).join("\n");
    expect(lines).toMatch(/zóny rámečku: \d+ čísel a písmen/);
    expect(lines).not.toMatch(/✗/);
  });
  it("malý list (2 × 2 pole, jen dvojice značek na straně) se pozná podle protější strany", () => {
    const m = a0({ zones: false, extra: [{ s: "1", p: [300, 3] }, { s: "2", p: [900, 3] }, { s: "1", p: [300, 835] }, { s: "2", p: [900, 835] }] });
    const ex = extractReference(m, { name: "x.pdf", format: "pdf" });
    expect(ex.zones).toBe(4);
    expect(ex.dims).toHaveLength(2);
  });
  it("kóty blízko sebe uvnitř listu zónou nejsou; číslo u čáry bez vynášecích čar je nejistá vazba s výřezem, ne rozpor", () => {
    const ex = extractReference(a0({ zones: false, extra: [{ s: "7", p: [340, 402] }] }), { name: "x.pdf", format: "pdf" });
    expect(ex.zones).toBeUndefined();
    const d = ex.dims.find((x) => x.text === "7")!;
    // hrana dílu 200 mm má u konců kolmé hrany – to je doložená (špatná) kóta; skutečný rozpor se hlásí dál
    expect(d.uncertain ? "uncertain" : d.check).toBe("mismatch");
    const m = a0({ zones: false, extra: [{ s: "7", p: [740, 602] }] });
    (m.entities as DraftEntity[]).push({ id: "zz", type: "line", a: [700, 600], b: [800, 600], layer: "0" } as DraftEntity);
    const ex2 = extractReference(m, { name: "x.pdf", format: "pdf" });
    expect(ex2.dims.find((x) => x.text === "7")).toMatchObject({ uncertain: true, check: "none" });
    expect(ex2.contradictions).toEqual([]);
    expect(statusLines({ info: { name: "x.pdf", bytes: 1 }, extract: ex2 } as never).join("\n")).toMatch(/nejistá vazba čísla na čáru: 1 .*list 1 „7“ \[725; 592\] – \[765; 617\]/);
  });
});

describe("N20-02 vlastní PDF jako předloha", () => {
  it("13 kót z 13, 11 rámečků tolerancí s druhem a základnou, žádný rozpor", async () => {
    const src = `nový díl "Deska"
skica XY: obdélník 100 60 roh 0 0
vysunout 20
díra M8 průchozí v 20 15
díra průchozí 9 v 80 15
díra průchozí 9 v 80 45
díra průchozí 16 v 45 30
zaoblit 8 hrany svislé
materiál 1.0503
výkres A3 měřítko 1:1 pohledy přední,horní
výkres dokótovat
výkres tolerance Ø16 H7
výkres tolerance a12 +0,1/-0,05
výkres značka základna A na a12
výkres značka tolerance poloha Ø0,1 A na Ø16
výkres značka tolerance rovnoběžnost 0,02 A na a12
výkres značka tolerance přímost 0,03 na a12
výkres značka tolerance rovinnost 0,04 na a12
výkres značka tolerance kruhovitost 0,05 na a12
výkres značka tolerance válcovitost 0,06 na a12
výkres značka tolerance kolmost 0,02 A na a12
výkres značka tolerance sklon 0,07 A na a12
výkres značka tolerance souosost Ø0,08 A na a12
výkres značka tolerance souměrnost 0,09 A na a12
výkres značka tolerance házení 0,01 A na a12
výkres kóta úhel pohled horní 0 0 100 0 0 0 0 60
výkres export pdf`;
    const a = await runPdf(src);
    const pdf = Object.entries(a.out).find(([n]) => /\.pdf$/.test(n))![1];
    const b = await runPdf('nový díl "K"\npředloha "p.pdf"\npředloha výtah kóty vše\npředloha výtah značky', { "p.pdf": pdf });
    const all = texts(b.r).join("\n");
    expect(b.r.entries.filter((e) => e.code === "reference.source-conflict").map((e) => e.text), all).toEqual([]);
    expect(all).toMatch(/kóty 13,/);
    expect(all).toMatch(/20 \+0,1 -0,05 · změřeno 20 ·/); // výška s úchylkami nad sebou – dřív v soupisu chyběla
    for (const x of ["4× R8", "M8-6H skrz", "2× Ø9 skrz", "Ø16H7 skrz (uložení H7) · změřeno 16", "90°"]) expect(all).toContain(x);
    for (const x of ["⌖ | Ø0,1 | A", "∥ | 0,02 | A", "⏤ | 0,03", "⏥ | 0,04", "○ | 0,05", "⌭ | 0,06", "⊥ | 0,02 | A", "∠ | 0,07 | A", "◎ | Ø0,08 | A", "⌯ | 0,09 | A", "↗ | 0,01 | A"]) expect(all).toContain(x);
    expect(all).toMatch(/základna \[[^\]]+\]: A/);
  }, 300_000);
});
