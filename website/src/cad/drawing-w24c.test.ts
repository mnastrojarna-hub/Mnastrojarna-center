/**
 * Vlna 24, stopa c – výrobní výkres a jeho export (regresní testy oprav).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { holeTableCounts, holeTableKey, holeTableRows } from "./drawing-holetable";
import { FALLBACK_GLYPHS, GLYPHS, fontSafe } from "./drawing-symbols";
import type { DText, HoleRow } from "./drawing";

const FONTS = path.join(__dirname, "../../public/fonts");

/** znaky, které má písmo Roboto (stejná tabulka, kterou čte pdf.ts) */
async function robotoHas(): Promise<(ch: string) => boolean> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF();
  pdf.addFileToVFS("R.ttf", fs.readFileSync(path.join(FONTS, "Roboto-Regular.ttf")).toString("base64"));
  pdf.addFont("R.ttf", "Roboto", "normal");
  pdf.setFont("Roboto", "normal");
  const cm = (pdf.getFont() as unknown as { metadata: { cmap: { unicode: { codeMap: Record<number, number> } } } }).metadata.cmap.unicode.codeMap;
  return (ch) => !!cm[ch.codePointAt(0)!];
}

describe("Q-B04 – tabulka děr: pole 2×2 = 4 řádky po 1 ks", () => {
  it("čtyři polohy stejné díry se zahloubením → Ks 1× u každé, součet 4", () => {
    const row = (x: number, y: number, d: number): HoleRow => ({ tag: "", x, y, d, c: [x, -y], view: "top" });
    const pts = [[20, 20], [140, 20], [20, 106], [140, 106]];
    const rows = holeTableRows(pts.flatMap(([x, y]) => [row(x, y, 4.5), row(x, y, 8)]));
    expect(rows).toHaveLength(4);
    expect(rows.every((r) => r.label === "Ø4,5 ⌴Ø8")).toBe(true);
    const count = holeTableCounts(rows);
    expect(rows.map((r) => count.get(holeTableKey(r)))).toEqual([1, 1, 1, 1]);
    expect(rows.reduce((a, r) => a + count.get(holeTableKey(r))!, 0)).toBe(4);
  });
});

describe("Q-B05 / B04 – značky mimo písmo PDF se nevypustí", () => {
  it("každá značka (↧ ⌴ ⌵, trojúhelníky svaru, ⌀ → ✓ ✗ ⚠) i neznámý znak → čáry; žádný text neobsahuje znak mimo písmo", async () => {
    const has = await robotoHas();
    const all = [...GLYPHS, ...FALLBACK_GLYPHS, "⊥", "∥", "⌖"];
    const texts: DText[] = all.map((ch, i) => ({ x: 10, y: 10 + i * 5, s: `A ${ch} 5`, size: 3.5, layer: "text" }));
    texts.push({ x: 10, y: 200, s: "Ø4,5 ⌴Ø8", size: 2.6, anchor: "middle", layer: "text" }, { x: 10, y: 210, s: "a5 ◺ 3×50 (100) 135", size: 3.5, layer: "text" });
    const out = fontSafe({ polys: [], texts }, has);
    for (const t of out.texts) for (const ch of t.s) expect(ch.trim() === "" || has(ch), `${t.s} – znak ${ch}`).toBe(true);
    // každá značka dala aspoň jednu čáru (nic se tiše nezahodilo)
    for (const ch of all) {
      const one = fontSafe({ polys: [], texts: [{ x: 0, y: 0, s: ch, size: 3.5, layer: "text" }] }, has);
      expect(one.polys.length, ch).toBeGreaterThan(0);
    }
    // text kolem značky zůstane (Ø4,5 / Ø8 / a5 / 3×50 (100) 135)
    const s = out.texts.map((t) => t.s).join("|");
    expect(s).toContain("Ø4,5");
    expect(s).toContain("Ø8");
    expect(s).toContain("3×50 (100) 135");
  });
  it("znaky, které písmo má, zůstanou beze změny (Ø × ° ± ≤)", async () => {
    const has = await robotoHas();
    const g = { polys: [], texts: [{ x: 0, y: 0, s: "Ø8 × 45° ±0,1 ≤ 2", size: 3.5, layer: "text" as const }] };
    expect(fontSafe(g, has)).toBe(g);
  });
});

describe("Q-U10 / A10 – hmotnost na výkresu", () => {
  it("malá hmotnost v gramech, nikdy „0 kg“", async () => {
    const { fmtMass } = await import("./title-block");
    const { setLang } = await import("./i18n");
    setLang("cs");
    expect(fmtMass(0.003)).toBe("3 g");
    expect(fmtMass(0.00004)).toBe("0,1 g");
    expect(fmtMass(0.0123)).toBe("12 g");
    expect(fmtMass(0.248)).toBe("0,248 kg");
    expect(fmtMass(12.345)).toBe("12,35 kg");
    expect(fmtMass(0)).toBe("0 kg");
  });
  it("materiál volným textem „NEURČEN“ = hustota nepotvrzená (výkres bez hmotnosti); třída nebo její označení = potvrzená", async () => {
    const { densityConfirmed } = await import("./material-designation");
    expect(densityConfirmed({ material: "ocel", materialName: "NEURČEN" })).toBe(false);
    expect(densityConfirmed({ material: "ocel" })).toBe(true);
    expect(densityConfirmed({ material: "ocel", materialName: "ČSN 11 523" })).toBe(true);
  });
});

describe("E1 – kóta ve zvětšeném detailu dává skutečnou hodnotu", () => {
  it.each([1, 2, 5])("detail %i : 1 – kóta listu mezi dvěma body detailu = 32,63 (list 1 : 2)", async (k) => {
    const { withAnnotations } = await import("./drawing");
    const { setLang } = await import("./i18n");
    setLang("cs");
    const size = 200;
    const res = { sheet: { name: "A3" as const, w: 420, h: 297 }, views: [], scale: "1:2", scaleValue: 0.5, polys: [], texts: [], svg: "", dxf: "", warnings: [], details: [{ id: "d", label: "B", x: 100, y: 50, w: size, h: size, scale: k }] };
    const L = 32.63 * k;
    const dim = { id: "x", view: "sheet", type: "dim" as const, kind: "aligned" as const, a: [118, 150] as [number, number], b: [118 + L, 150] as [number, number], offset: 8 };
    const out = withAnnotations(res as never, [dim]);
    expect(out.texts.map((t) => t.s).join("|")).toContain("32,63");
    // mimo detail platí měřítko listu
    const out2 = withAnnotations(res as never, [{ ...dim, a: [10, 280] as [number, number], b: [10 + 16.315, 280] as [number, number] }]);
    expect(out2.texts.map((t) => t.s).join("|")).toContain("32,63");
  });
});

describe("A1 – obálka pohledu z přesné geometrie oblouku", () => {
  it.each([112, 128])("oblouk R250 oříznutý na X±%i: výška obálky přesně, i když vrchol není mezi vzorky", async (X) => {
    const { extentExact } = await import("./drawing");
    const c: [number, number] = [0, 42 - 250];
    const a = Math.acos(X / 250);
    const a0 = a;
    const da = Math.PI - 2 * a;
    // 6 úseků – vrchol (90°) mezi vzorky
    const n = 7;
    const arc = Array.from({ length: n + 1 }, (_, i) => [c[0] + 250 * Math.cos(a0 + (da * i) / n), c[1] + 250 * Math.sin(a0 + (da * i) / n)] as [number, number]);
    const lines = [arc, [[-X, 0], [X, 0]] as [number, number][], [[-X, 0], arc[n]] as [number, number][], [[X, 0], arc[0]] as [number, number][]];
    const b = extentExact(lines, [{ t: "arc", c, r: 250, a0, da }]);
    expect(b.h).toBeCloseTo(42, 6);
    expect(b.w).toBeCloseTo(2 * X, 6);
  });
});

describe("Q-X5 – písmeno detailu se neshoduje s řezem A–A", () => {
  it("s řezem A–A dostane první detail B; bez řezu A; obsazená písmena pomocných pohledů se přeskočí", async () => {
    const { nextDetailLabel } = await import("./drawing");
    expect(nextDetailLabel({ section: { plane: "XZ", offset: 0 } as never })).toBe("B");
    expect(nextDetailLabel({})).toBe("A");
    expect(nextDetailLabel({ section: { plane: "XZ" } as never, aux: [{ label: "B" } as never], details: [{ label: "C" } as never] })).toBe("D");
  });
});

describe("B129 / VY-038 – tabulka tažné pružiny na výkresu", () => {
  it("dvě různá očka v řádku obě; titulek s aktuálním n místo zastaralého názvu", async () => {
    const { springDrawTables } = await import("./drawing-springtable");
    const { LOOPS } = await import("./springs/extension");
    const { emptyDoc } = await import("./types");
    const { setLang } = await import("./i18n");
    setLang("cs");
    const [a, b] = LOOPS as readonly string[];
    const doc = emptyDoc("Pružina");
    doc.features.push({ id: "s1", type: "ext", name: "Tažná pružina 1,6 × 12 – n 12,25", ext: "spring.extension", data: { d: 1.6, De: 12, n: 12.375, loop: a, loop2: b, F0: 5, material: "SH", hand: "right" } } as never);
    const t = springDrawTables(doc)[0];
    const loops = t.rows.find((r) => r[0] === "očka")![1];
    expect(loops).toContain(" / ");
    expect(t.title).toContain("12,38");
    expect(t.title).not.toContain("12,25");
  });
});

describe("A9 – rádiusová kóta na krátkém oblouku", () => {
  it("odkaz mimo úhel oblouku míří na viditelný úsek; na oblouku zůstane beze změny", async () => {
    const { radialArcPoint } = await import("./drawing");
    // oblouk R4 se středem [0; 0], 0…90° (souřadnice listu = pohledu)
    const v = { ents: [{ t: "arc" as const, c: [0, 0] as [number, number], r: 4, a0: 0, da: Math.PI / 2 }] };
    const id = (q: [number, number]) => q;
    // směr 225° (mimo oblouk)
    const E: [number, number] = [4 * Math.cos((5 * Math.PI) / 4), 4 * Math.sin((5 * Math.PI) / 4)];
    const p = radialArcPoint(v, { c: [0, 0], r: 4 }, id, E)!;
    expect(p).not.toBeNull();
    const ang = Math.atan2(p[1], p[0]);
    expect(ang).toBeGreaterThan(0);
    expect(ang).toBeLessThan(Math.PI / 2);
    expect(Math.hypot(p[0], p[1])).toBeCloseTo(4, 6);
    // směr 45° (na oblouku) – beze změny
    expect(radialArcPoint(v, { c: [0, 0], r: 4 }, id, [4 * Math.SQRT1_2, 4 * Math.SQRT1_2])).toBeNull();
    // celá kružnice – beze změny
    expect(radialArcPoint({ ents: [{ t: "arc", c: [0, 0], r: 4, a0: 0, da: 2 * Math.PI }] }, { c: [0, 0], r: 4 }, id, E)).toBeNull();
  });
});
