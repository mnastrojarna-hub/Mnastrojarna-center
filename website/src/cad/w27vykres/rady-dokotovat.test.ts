/** Dokótování rotačních dílů: počet stejných sražení, rozměry dutiny v řezu, řady kót uvnitř rámu, dvě roztečné kružnice. */
import { beforeAll, describe, expect, it } from "vitest";
import { sheetMeta, sheetOptions } from "../drawing-agent";
import { withAnnotations, type DrawingResult } from "../drawing";
import { annLabel } from "../drawing-marks";
import { overlapsAll, tightAtFrame } from "../w26vykres/frame-gap";
import type { DrawingAnnotation, Vec2 } from "../types";
import { testKit } from "../w26vykres/testkit";
import { rowHits } from "./neat";
import { dimRow } from "./rows-outside";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => {
  run = await testKit();
}, 120000);

const SHEET = "na šířku pohledy přední,horní,iso řez XZ skryté ne osy ano tabulka děr ne";
async function sheet(lines: string[]) {
  const r = await run(lines);
  const doc = r.ws.present();
  const s = doc.drawings![0];
  const base = (await run.kernel.drawing(doc, sheetMeta(doc, s, 0), sheetOptions(s))) as DrawingResult;
  const res = withAnnotations(base, s.annotations);
  const label = (a: DrawingAnnotation) => annLabel(res.views, a);
  return { r, s, res, label, all: s.annotations.map((a) => `${label(a)} @${a.view}`), txt: r.txt };
}
const clean = (q: Awaited<ReturnType<typeof sheet>>) => {
  expect(q.r.errors.map((e) => e.text)).toEqual([]);
  expect(overlapsAll(q.res)).toBe(0);
  expect(rowHits(q.res, q.s.annotations)).toEqual([]);
  expect(tightAtFrame(q.res).filter((u) => u.startsWith("dim:"))).toEqual([]);
};

describe("dokótování rotačního dílu", () => {
  it("čtyři stejná sražení: počet stávajícího popisu se doplní na 4× a list jde exportovat", async () => {
    const q = await sheet(['nový díl "Kroužek"', "materiál ocel", "skica XZ: čára 32 0 48 0 50 2 50 22 48 24 32 24 30 22 30 2 uzavřít", "rotovat", `výkres A3 ${SHEET}`, "výkres dokótovat", "výkres export pdf"]);
    clean(q);
    expect(q.all.filter((x) => /×45°/.test(x))).toHaveLength(1);
    expect(q.all.find((x) => /×45°/.test(x))).toMatch(/^4× 2×45°/);
    expect([...q.r.files.keys()].some((f) => f.endsWith(".pdf"))).toBe(true);
  });

  // těsnicí kroužek: osm blízkých vnitřních průměrů a výšek
  const SEAL = ['nový díl "Těsnění"', "materiál ocel", "skica XZ: čára 40.5 2.4 41.6 0 43.2 0 43 3.4 43.9 7.7 48 7.7 48 0 52 0 52 12 42 12 40.5 10.6 41.9 10 42.1 8 uzavřít", "rotovat"];
  it("vnitřní průměry a výšky dutiny se kótují v řezu a řady zůstanou v rámu i na malém listu", async () => {
    const q = await sheet([...SEAL, `výkres A3 ${SHEET}`, "výkres dokótovat"]);
    clean(q);
    // v řezu, nebo v detailu téhož řezu (nahuštěné průměry)
    const where = (a: DrawingAnnotation) => (a as { det?: { view: string } }).det?.view ?? a.view;
    const inner = q.s.annotations.filter((a) => /^Ø8\d/.test(q.label(a)));
    expect(inner.length).toBeGreaterThanOrEqual(7);
    expect(inner.map(where).filter((v) => v !== "section")).toEqual([]);
    expect(new Set(inner.map((a) => q.label(a))).size).toBe(inner.length);
    // řady jedné strany po stejném rozestupu
    const v = q.res.views.find((x) => x.key === "section")!;
    const rows = q.s.annotations.flatMap((a) => (a.type === "dim" && a.kind === "horizontal" && a.view === "section" ? [dimRow(v, a as { kind: "horizontal"; a: Vec2; b: Vec2; offset: number })] : []));
    for (const side of [-1, 1]) {
      const d = rows.filter((r) => r.side === side).map((r) => r.dist).sort((a, b) => a - b);
      for (let i = 1; i < d.length; i++) expect(d[i] - d[i - 1]).toBeCloseTo(7, 1);
    }
  });
  it("předepsaný velký list měřítko nemění a opakované dokótování řady nerozhodí", async () => {
    const q = await sheet([...SEAL, `výkres A1 měřítko 2:1 ${SHEET}`, "výkres dokótovat", "výkres dokótovat"]);
    clean(q);
    expect(q.res.scaleValue).toBe(2);
    expect(q.res.sheet.name).toBe("A1");
  });

  it("stejné díry na dvou roztečných kružnicích: dva popisy s počtem a dva Ø roztečné kružnice, žádné souřadnice", async () => {
    const at = (r: number, deg: number) => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)].map((x) => x.toFixed(5)).join(" ");
    const q = await sheet(['nový díl "Příruba"', "materiál ocel", "skica XZ: čára 30 0 100 0 100 12 60 12 60 40 30 40 uzavřít", "rotovat", `válec 9 60 v ${at(85, 11.25)} -5 odebrat`, "pole kruhové 16 osa Z", `válec 9 60 v ${at(45, 22.5)} -5 odebrat`, "pole kruhové 8 osa Z", `výkres A2 ${SHEET}`, "výkres dokótovat"]);
    clean(q);
    const c = q.s.annotations.flatMap((a) => (a.type === "callout" ? [a.lines.join(" ")] : []));
    expect(c).toEqual(expect.arrayContaining([expect.stringMatching(/^16× Ø9 .*rovnoměrně/), expect.stringMatching(/^8× Ø9 .*rovnoměrně/), "Ø170 první díra 11,25° od osy", "Ø90 první díra 22,5° od osy"]));
    expect(q.s.annotations.filter((a) => a.type === "dim" && a.view === "top" && (a.kind === "horizontal" || a.kind === "vertical"))).toEqual([]);
  });
});
