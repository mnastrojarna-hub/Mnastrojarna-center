/**
 * Vlna 26, nálezy A1–A4 a B5–B11: list z `výkres auto` splňuje pravidlo na SKUTEČNÉM souboru (PDF přečtené zpět) a hodnocení
 * tutéž vadu pozná, když se do stránky vrátí. Bez opravy padne první polovina testu, bez nálezu druhá.
 */
import { describe, expect, it } from "vitest";
import { sheetOptions } from "../drawing-agent";
import { lineDashOf, lineWidthOf, readPdfPages, type RbPage } from "../drawing-readback";
import { MATERIALS, sheetMaterial } from "@/lib/mesh-metrics";
import type { Vec2 } from "../types";
import { ETALON } from "./etalon";
import { balloonOrder, bareThreads, centreLines, crossedNotes, detailOrder, hatchLines, hatchedWhole, inlineDevs, leadersThroughHoles, longChain, materialExtra, normFinds, strayAxes, strayRough, twinDias } from "./norm";
import { measuredDims, scorePage } from "./score";
import { testKit } from "./testkit";

const model = (id: string) => ETALON.find((e) => e.id === id)!.model;
const T = (p: RbPage) => p.texts.map((t) => t.s.trim());

describe("w26 nálezy konstruktéra – norma a čitelnost listu z PDF", async () => {
  const run = await testKit();
  const sheet = async (lines: string[]) => {
    const x = await run([...lines, "výkres export pdf"]);
    expect(x.errors.map((q) => q.text)).toEqual([]);
    const pdf = [...x.files].filter(([n]) => n.endsWith(".pdf")).pop()!;
    return { ...x, page: (await readPdfPages(pdf[1].data))[0], o: sheetOptions(x.doc.drawings![0]) };
  };

  it("A1: čep a šroub se podélně nešrafují; ruční volba řez ano je zase rozřízne a zpět auto", async () => {
    const x = await sheet([...model("sestava"), "výkres auto"]);
    const f = x.page;
    // pás čepu pod nákružkem uvnitř pouzdra: ze šraf desky a pouzdra k ose nic nevede
    const axis = centreLines(f).find((a) => Math.abs(a[0][0] - a[1][0]) < 0.01)!;
    const cx = axis[0][0];
    const core: Vec2[] = [[cx - 7, 20], [cx + 7, 20], [cx + 7, 95], [cx - 7, 95]];
    expect(hatchLines(f).length).toBeGreaterThan(20);
    expect(hatchedWhole(f, [{ name: "Čep S", polys: [core] }])).toEqual([]);
    // hodnocení šrafy v neřezané součásti pozná
    const bad = { ...f, lines: [...f.lines, ...[30, 40, 50].map((y): Vec2[] => [[cx - 5, y], [cx + 5, y + 10]])] };
    expect(hatchedWhole(bad, [{ name: "Čep S", polys: [core] }])).toEqual(["Čep S"]);
    expect(scorePage(bad, { assembly: true, norm: { whole: [{ name: "Čep S", polys: [core] }] } }).losses.some((l) => l.key === "norm" && l.pts === 6)).toBe(true);
    const y = await sheet([...model("sestava"), 'sestava komponenta "Čep S" řez ano', "výkres auto"]);
    expect(hatchedWhole(y.page, [{ name: "Čep S", polys: [core] }])).toEqual(["Čep S"]);
    const z = await sheet([...model("sestava"), 'sestava komponenta "Čep S" řez ano', 'sestava komponenta "Čep S" řez auto', "výkres auto"]);
    expect(hatchedWhole(z.page, [{ name: "Čep S", polys: [core] }])).toEqual([]);
  }, 240_000);

  it("A2: závit má tenkou 3/4 kružnici velkého průměru v půdorysu, dvě přímky v řezu; sražení ji nezakryje", async () => {
    const { page } = await sheet([...model("zavity"), "výkres auto"]);
    // střed M8 a M10 = tlustá kružnice vrtáku Ø6,8 / Ø8,5
    const rings = page.lines.filter((l) => l.length > 12 && (lineWidthOf(l) ?? 0) >= 0.35).map((l) => {
      const [x, y] = [l.map((q) => q[0]), l.map((q) => q[1])];
      return { c: [(Math.min(...x) + Math.max(...x)) / 2, (Math.min(...y) + Math.max(...y)) / 2] as Vec2, r: (Math.max(...x) - Math.min(...x)) / 2, h: (Math.max(...y) - Math.min(...y)) / 2 };
    }).filter((q) => Math.abs(q.r - q.h) < 0.05);
    const m8 = rings.find((q) => Math.abs(q.r - 3.4) < 0.03)!;
    const m10 = rings.find((q) => Math.abs(q.r - 4.25) < 0.03)!;
    expect(m8 && m10).toBeTruthy();
    const ths = [{ c: m8.c, r: 3.4, R: 4 }, { c: m10.c, r: 4.25, R: 5 }];
    expect(bareThreads(page, ths)).toEqual([]);
    // kružnice sražení Ø9 (závit M8 + 2× …) se u závitu nekreslí
    expect(rings.filter((q) => Math.hypot(q.c[0] - m8.c[0], q.c[1] - m8.c[1]) < 0.05).length).toBe(1);
    const bare = { ...page, lines: page.lines.filter((l) => !(l.length > 12 && (lineWidthOf(l) ?? 0) > 0.2 && (lineWidthOf(l) ?? 0) < 0.3)) };
    expect(bareThreads(bare, ths).length).toBe(2);
    expect(normFinds(bare, { threads: ths })[0].pts).toBe(6);
  }, 240_000);

  it("A2: slepá závitová díra bez hloubky předvrtání je nález s příkazem, se správnou rezervou ne", async () => {
    const x = await run([...model("deska"), "výkres auto"]);
    expect(x.txt).toMatch(/−3 norma: Díra 3: závit až na dno díry 16 mm.*→ upravit "Díra 3" threadDepth=12/);
    const y = await run([...model("deska"), 'upravit "Díra 3" threadDepth=12', "výkres auto"]);
    expect(y.txt).not.toMatch(/závit až na dno/);
  }, 240_000);

  it("A3: v řezu jsou osy jen u řezaných děr; lomený řez jedním příkazem ukáže všechny druhy", async () => {
    const x = await sheet([...model("deska"), "výkres auto"]);
    expect(strayAxes(x.page)).toBe(0);
    // osa v plném materiálu (díra mimo řez) = nález
    const h = hatchLines(x.page);
    const mid = h[Math.floor(h.length / 2)];
    const c: Vec2 = [(mid[0][0] + mid[1][0]) / 2, (mid[0][1] + mid[1][1]) / 2];
    const ax = x.page.lines.find((l) => l.length === 2 && lineDashOf(l) === 4)!;
    const saved = ax.map((q) => [...q] as Vec2);
    ax[0] = [c[0], c[1] - 4];
    ax[1] = [c[0], c[1] + 4];
    expect(strayAxes(x.page)).toBeGreaterThan(0);
    // LT28-19: týž kříž se středem v kružnici (díra nebo šroub říznutý napříč) nález není
    const ring = Array.from({ length: 25 }, (_, k): Vec2 => [c[0] + 1.5 * Math.cos((k * Math.PI) / 12), c[1] + 1.5 * Math.sin((k * Math.PI) / 12)]);
    expect(strayAxes({ ...x.page, lines: [...x.page.lines, ring] })).toBe(0);
    [ax[0], ax[1]] = saved;
    const y = await run([...model("striznice"), "výkres auto"]);
    expect(y.txt).toMatch(/−2 norma: řez neukazuje díry: Ø10,1 .*→ výkres auto lomený řez/);
    const z = await sheet([...model("striznice"), "výkres auto lomený řez"]);
    expect(z.o.section ?? null).toBeNull();
    expect(z.o.cuts?.[0]).toMatchObject({ kind: "stepped", parent: "top" });
    expect(z.txt).not.toMatch(/řez neukazuje díry/);
    expect(T(z.page).some((t) => /^ŘEZ A–A/.test(t))).toBe(true);
    // další `výkres auto` lomený řez nechá
    const w = await sheet([...model("striznice"), "výkres auto lomený řez", "výkres auto"]);
    expect(w.o.cuts?.length).toBe(1);
    expect(w.txt).not.toMatch(/→ výkres auto lomený řez\n[^]*✓ výkres auto[^]*→ výkres auto lomený řez/);
  }, 300_000);

  it("A4: drsnost stojí na ploše díry, úchylky nad sebou; vada je nález", async () => {
    const { page } = await sheet([...model("pouzdro"), "výkres auto"]);
    expect(strayRough(page)).toEqual([]);
    expect(inlineDevs(page)).toEqual([]);
    expect(T(page)).toContain("+0,021");
    expect(T(page)).toContain("0");
    expect(T(page).some((t) => /^Ra 1,6\?$/.test(t))).toBe(true);
    const t = page.texts.find((q) => q.s.trim() === "+0,021")!;
    expect(inlineDevs({ ...page, texts: [...page.texts, { ...t, s: "(+0,021/0)" }] })).toEqual(["(+0,021/0)"]);
    const ra = page.texts.find((q) => /^Ra 1,6/.test(q.s))!;
    const moved = { ...page, lines: page.lines.map((l) => (l.length === 3 && Math.hypot(l[2][0] - ra.x, l[2][1] - ra.y) < 6 ? l.map((q): Vec2 => [q[0], q[1] - 3]) : l)) };
    expect(strayRough(moved).length).toBe(1);
  }, 240_000);

  it("B5, B6, B10: poznámky nad razítkem volné, odkazy nevedou přes jinou díru, sražení u díry, materiál jen značka", async () => {
    const { page } = await sheet([...model("deska"), "výkres auto"]);
    expect(leadersThroughHoles(page)).toBe(0);
    expect(crossedNotes(page)).toBe(false);
    expect(T(page)).toContain("4× 1×45°");
    expect(T(page).filter((t) => t === "1×45°").length).toBe(3);
    expect(T(page).some((t) => /^12× 1×45°/.test(t))).toBe(false);
    const n = page.texts.find((t) => t.s.trim() === "Rozměry v mm")!;
    expect(crossedNotes({ ...page, lines: [...page.lines, [[n.x - 5, n.y - 1], [n.x + 60, n.y - 1]]] })).toBe(true);
    for (const m of MATERIALS) expect(materialExtra(sheetMaterial(m.label)), m.id).toBeNull();
    expect(materialExtra("1.7131 (16MnCr5) – vedení")).toBeTruthy();
    expect(T(page).some((t) => /kalená/.test(t))).toBe(false);
    const p = await sheet([...model("pouzdro"), "výkres auto"]);
    expect(crossedNotes(p.page)).toBe(false);
  }, 240_000);

  it("B7, B8: detaily A, B, C zleva doprava v řadě; délky od čel, zápich šířka × Ø, žádný dlouhý řetězec", async () => {
    const { page } = await sheet([...model("hridel-slozita"), "výkres auto"]);
    expect(detailOrder(page)).toBe(false);
    const titles = page.texts.filter((t) => /^DETAIL [ABC] /.test(t.s.trim()));
    expect(titles.length).toBe(3);
    const dims = measuredDims(page);
    expect(longChain(dims)).toEqual([]);
    for (const t of ["2 × Ø15", "1,3 × Ø23,8", "1,6 × Ø28", "20", "45", "80", "40", "65", "160", "(15)"]) expect(T(page), t).toContain(t);
    // řetězec a přeházené detaily pozná
    const chain = [18, 22, 30, 15, 25].map((v, i, a) => ({ dir: "h" as const, len: v, at: [a.slice(0, i).reduce((x, y) => x + y, 0) + v / 2, 50] as Vec2, dia: false, text: String(v) }));
    expect(longChain(chain)).toEqual(["18", "22", "30", "15", "25"]);
    const [a, b] = [titles.find((t) => /DETAIL A/.test(t.s))!, titles.find((t) => /DETAIL B/.test(t.s))!];
    expect(detailOrder({ ...page, texts: page.texts.map((t) => (t === a ? { ...t, x: b.x } : t === b ? { ...t, x: a.x } : t)) })).toBe(true);
    // po řádcích: první detail nahoře vpravo, ostatní pod ním → v pořádku; první dole → ne
    const row = (y: number) => detailOrder({ ...page, texts: page.texts.map((t) => (t === a ? { ...t, x: b.x + 200, y } : t)) });
    expect([row(b.y - 100), row(b.y + 100)]).toEqual([false, true]);
  }, 240_000);

  it("B9, B11: shodné průměry 2× Ø30, pozice sestavy 1-2-3 v řadě", async () => {
    const { page } = await sheet([...model("hridel-dlouha"), "výkres auto"]);
    expect(T(page)).toContain("2× Ø30");
    expect(twinDias(measuredDims(page))).toEqual([]);
    expect(twinDias([{ dia: true, text: "Ø30", dir: "v" }, { dia: true, text: "Ø30", dir: "v" }])).toEqual(["Ø30"]);
    const s = await sheet([...model("sestava"), "výkres auto"]);
    expect(balloonOrder(s.page)).toBeNull();
    const [t1, t3] = ["1", "3"].map((n) => s.page.texts.filter((t) => t.s.trim() === n && t.size > 2.5).find((t) => s.page.lines.some((l) => l.length > 12 && Math.hypot((l[0][0] + l[Math.floor(l.length / 2)][0]) / 2 - t.x, (l[0][1] + l[Math.floor(l.length / 2)][1]) / 2 - t.y) < 3))!);
    expect(t1 && t3).toBeTruthy();
    expect(balloonOrder({ ...s.page, texts: s.page.texts.map((t) => (t === t1 ? { ...t, x: t3.x, y: t3.y } : t === t3 ? { ...t, x: t1.x, y: t1.y } : t)) })).toBe("3-2-1");
  }, 240_000);
});
