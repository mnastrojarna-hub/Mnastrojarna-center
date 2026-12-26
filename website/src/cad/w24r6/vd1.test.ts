/**
 * Vlna 24, kolo 6, stopa vd1 – dokótovat: umístění, překryvy a duplicity. Neutrální geometrie a názvy (kola, příruba, desky,
 * plech, svařenec deska + žebro):
 *  - duplicity (VER4-vr-OPP1-23, R4O1-13, REG4-2-3, VER4-v-TXT-11): celkový rozměr napříč obalovým Ø kola / příruby jednou
 *    (Ø, ne „52“ vedle „Ø52“), kolo s lichým počtem zubů bez rozpětí hlav a polohy osy od hlavy zubu, popis díry × ruční R,
 *    dokótované R × ruční R → ⚠ drawing.dim-duplicate (výstup pracovní); dokótovat duplicitu nevytvoří a úplnost R8 drží;
 *  - překryvy (R4O1-13, REG4-2-5, REG4-2-9, RPL-QA-FULL-14-TAB-RAM, REG4-3-5): středová osa přes text kóty, kóta přes rám
 *    při automatickém měřítku, popis přes centrovací značku rámu, písmena tabulky děr, tabulka ozubení u značky rámu, značka
 *    svaru na výkresu sestavy.
 * Kontroly jsou z geometrie listu (sheetOverlaps, dimDuplicates nad pohledy), ne z textu hlášení.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { formatConsole } from "../engine/protocol";
import { realHost } from "../w22/real-host";
import { dimDuplicates, mergeSmart, sheetMeta, sheetOptions, type SmartResult } from "../drawing-agent";
import { withAnnotations, type DrawingResult } from "../drawing";
import { sheetOverlaps } from "../drawing-overlaps";
import { dimRuleIssues } from "../drawing-dimrules";
import { drawExtras } from "../engine/asm-status";
import type { CadDoc, DrawingAnnotation, Vec2 } from "../types";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

type Sheet = { doc: CadDoc; res: DrawingResult; anns: DrawingAnnotation[]; txt: string; codes: string[] };

/** skript → poslední list aktivní záložky: výsledek jádra (jako výkres stav / export), poznámky se sloučenými Chytrými kótami */
async function sheetOf(lines: string[]): Promise<Sheet> {
  const h = host();
  const ws = new MemoryWorkspace();
  const r = await runScript(ws, lines.join("\n"), h);
  const doc = ws.present();
  const idx = doc.drawings!.length - 1;
  const s = doc.drawings![idx];
  const o = sheetOptions(s);
  const ex = await drawExtras(ws, h.kernel as never, doc);
  const res = (await h.kernel.drawing(doc, sheetMeta(doc, s, idx, ex), o)) as SmartResult;
  let anns = s.annotations;
  if (o.dimensions === "smart" && res.smart) anns = mergeSmart(anns, o, res.smart)?.annotations ?? anns;
  return { doc, res, anns, txt: formatConsole(r), codes: r.entries.map((e) => e.code ?? "") };
}
const overlaps = (x: Sheet) => sheetOverlaps(withAnnotations(x.res, x.anns));
/** texty kót listu (délkové a Ø / R) v pohledu */
const dimTexts = (x: Sheet, view?: string) =>
  x.anns.filter((a): a is Extract<DrawingAnnotation, { type: "dim" }> => a.type === "dim" && (!view || a.view === view)).map((a) => {
    const p = a as unknown as { a: Vec2; b: Vec2 };
    const L = a.kind === "diameter" ? 2 * a.r : a.kind === "radius" ? a.r : a.kind === "angle" ? NaN : Math.hypot((p.b[0] - p.a[0]) * (a.kind === "vertical" ? 0 : 1), (p.b[1] - p.a[1]) * (a.kind === "horizontal" ? 0 : 1));
    return `${a.prefix ?? ""}${Math.round(L * 1000) / 1000}`;
  });

describe("duplicity rotačních dílů – dokótovat je nevytvoří, kontrola je hlásí", () => {
  it("kolo z24 s nábojem: dₐ jednou (Ø52), bez „52“ v horním; R8 úplné; osa nepřetíná texty kót", async () => {
    const x = await sheetOf(['nový díl "Kolo A"', "kolo čelní m 2 z 24 b 20 díra 20 pero náboj 40 15", "výkres A3", "výkres dokótovat", "výkres kontrola úplnosti", "výkres stav"]);
    expect(dimDuplicates(x.res.views, x.anns)).toEqual([]);
    expect(dimTexts(x).filter((t) => t === "52")).toEqual([]);
    expect(dimTexts(x)).toContain("Ø52");
    expect(x.codes).not.toContain("drawing.dims-incomplete");
    expect(x.txt).toMatch(/Úplnost kót po dokótování: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
    const ov = overlaps(x);
    expect(ov.byKind["text-axis"] ?? 0).toBe(0);
    expect(ov.total).toBe(0);
    // R4O1-13: středová čára přes text kóty je překryv (dřív „Překryvy na listu: 0“) – kóta Ø20 vodorovně přes díru, text na ose
    const probe: DrawingAnnotation = { id: "tx", view: "top", type: "dim", kind: "horizontal", a: [-10, 0], b: [10, 0], offset: -4, prefix: "Ø" };
    const hits = sheetOverlaps(withAnnotations(x.res, [...x.anns, probe])).hits.filter((h) => h.what.includes("Ø20"));
    expect(hits.map((h) => h.kind)).toEqual(["text-axis"]);
  }, 300_000);

  it("„52“ přes krajní hlavy zubů (týž rozměr jako Ø52) a ruční 60 napříč válcem vedle Ø60 → ⚠ drawing.dim-duplicate", async () => {
    // kóta 52 přes krajní body obrysu v horním pohledu (takovou dřív dal dokótovat) vedle Ø52 v předním – z geometrie pohledů
    const k = await sheetOf(['nový díl "Kolo B"', "kolo čelní m 2 z 24 b 20 díra 20 pero náboj 40 15", "výkres A3", "výkres dokótovat"]);
    const top = k.res.views.find((v) => v.key === "top")!;
    const d52: DrawingAnnotation = { id: "t52", view: "top", type: "dim", kind: "horizontal", a: [top.x0, 0], b: [top.x0 + top.w, 0], offset: -top.h / 2 - 12 };
    const g = dimDuplicates(k.res.views, [...k.anns, d52]);
    expect(g.length).toBe(1);
    expect(g[0].map((a) => (a.type === "dim" ? `${a.view}:${a.prefix ?? ""}` : "")).sort()).toEqual(["front:Ø", "top:"]);
    const iss = dimRuleIssues(k.res.views, [...k.anns, d52], { agent: true }).filter((i) => i.code === "drawing.dim-duplicate");
    expect(iss.length).toBe(1);
    expect(iss[0].fix).toEqual({ id: "t52", aux: true });
    // celá cesta: ruční kóta 60 napříč kruhovým obrysem válce v horním pohledu vedle dokótovaného Ø60
    const x = await sheetOf(['nový díl "Čep A"', "válec 60 40", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat", "výkres kóta vodorovně pohled horní -30 0 30 0", "výkres stav"]);
    expect(dimDuplicates(x.res.views, x.anns).length).toBe(1);
    expect(x.codes).toContain("drawing.dim-duplicate");
    expect(x.txt).toMatch(/duplicitní kóta \(ISO 129-1/);
  }, 300_000);

  it("kolo z30 (rozpětí hlav < dₐ): bez 95,68 vedle Ø96, hloubka drážky v náboji spojená s osou – R8 úplné", async () => {
    const x = await sheetOf(['nový díl "Kolo C"', "kolo čelní m 3 z 30 b 25 díra 30 pero náboj 60 20", "výkres A3", "výkres dokótovat", "výkres stav"]);
    expect(dimDuplicates(x.res.views, x.anns)).toEqual([]);
    expect(dimTexts(x).some((t) => /^95\.6/.test(t))).toBe(false);
    expect(dimTexts(x)).toContain("Ø96");
    expect(x.codes).not.toContain("drawing.dims-incomplete");
  }, 300_000);

  it("kolo z15 (lichý počet zubů): bez rozpětí hlav 50,6 × 50,9 a bez polohy osy od hlavy zubu", async () => {
    const x = await sheetOf(['nový díl "Kolo D"', "kolo čelní m 3 z 15 b 12", "výkres A3 na šířku pohledy přední,horní měřítko 1:1", "výkres dokótovat", "výkres stav"]);
    expect(dimDuplicates(x.res.views, x.anns)).toEqual([]);
    const t = dimTexts(x);
    expect(t.filter((s) => /^50\.[68]/.test(s) || /^25\.4/.test(s))).toEqual([]);
    expect(t).toContain("Ø51");
    expect(x.codes).not.toContain("drawing.dims-incomplete");
  }, 300_000);

  it("příruba: Ø jednou (ne 150 × 150 + Ø150), díra na osové čáře bez kóty od kraje kulatého obrysu", async () => {
    const x = await sheetOf(['nový díl "Příruba A"', "skica XY: kružnice 150", "vysunout 15", "trubka 80 60 25 v 0 0 15", "díra 14 skrz v 55 0", "pole kruhové 4", "výkres A4 na výšku pohledy horní,pravý", "kótovat nic", "výkres dokótovat", "výkres dokótovat", "výkres stav"]);
    expect(dimDuplicates(x.res.views, x.anns)).toEqual([]);
    const t = dimTexts(x);
    expect(t.filter((s) => s === "150" || s === "75")).toEqual([]);
    expect(t).toContain("Ø150");
    expect(x.codes).not.toContain("drawing.dims-incomplete");
  }, 300_000);

  it("příruba bez kót: výpis chybějících u celkových 150 × 150 říká, že je splní kóta Ø150 (ne tři různé kóty)", async () => {
    const x = await sheetOf(['nový díl "Příruba A"', "skica XY: kružnice 150", "vysunout 15", "výkres A4 na výšku pohledy horní,pravý", "kótovat nic", "výkres kontrola kót"]);
    const overall = x.txt.split("\n").filter((l) => /\b150 \((délka X|šířka Y)\)/.test(l));
    expect(overall.length).toBeGreaterThanOrEqual(2);
    for (const l of overall) expect(l).toMatch(/150 \((délka X|šířka Y)\)[^;]*splní ji kóta Ø150/);
  }, 300_000);

  it("popis díry „Ø16 skrz“ + ruční R8 na téže kružnici → ⚠ duplicita", async () => {
    const x = await sheetOf(['nový díl "Deska B"', "kvádr 60 40 10", "díra 16 skrz v 20 20", "výkres A3 na šířku pohledy horní,přední", "výkres dokótovat", "výkres kóta poloměr pohled horní střed 20 20 r 8", "výkres stav"]);
    const g = dimDuplicates(x.res.views, x.anns);
    expect(g.length).toBe(1);
    expect(g[0].map((a) => a.type).sort()).toEqual(["callout", "dim"]);
    expect(x.codes).toContain("drawing.dim-duplicate");
  }, 300_000);

  it("dokótované R3 drážky + ruční R3 téže drážky → ⚠ duplicita", async () => {
    const x = await sheetOf(['nový díl "Kotouč A"', "válec 60 40", "skica XZ: kružnice 6 v 30 20", "rotovat odebrat", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat", "výkres kóta poloměr pohled přední střed 30 20 r 3", "výkres stav"]);
    const g = dimDuplicates(x.res.views, x.anns);
    expect(g.length).toBe(1);
    expect(x.codes).toContain("drawing.dim-duplicate");
  }, 300_000);

  it("ruční Ø8 u první díry skupiny 2×: dokótovat doplní počet do té kóty (2× Ø8), ne druhou kótu téže kružnice", async () => {
    const x = await sheetOf(['nový díl "Deska C"', "kvádr 100 60 20", "díra 8 skrz v 15 15", "díra 8 skrz v 85 45", "výkres A3 na šířku pohledy přední,horní", "kótovat", "výkres smazat vše", "výkres kóta průměr pohled horní střed 15 15 r 4", "výkres doplnit kóty", "výkres stav"]);
    const onHole = x.anns.filter((a) => a.type === "dim" && a.kind === "diameter" && Math.hypot(a.c[0] - 15, a.c[1] + 15) < 0.01); // y pohledu dolů
    expect(onHole.length).toBe(1);
    expect((onHole[0] as { prefix?: string }).prefix ?? "").toMatch(/^2×/);
    expect(dimDuplicates(x.res.views, x.anns)).toEqual([]);
    expect(x.txt).toMatch(/Kontrola kót: velikosti (\d+)\/\1/);
    expect(x.codes).not.toContain("drawing.dim-duplicate");
  }, 300_000);

  it("týž Ø na dvou místech osy (osazení Ø100 dole, zápich Ø100 ↧5 nahoře) není duplicita; obrys Ø160 dvakrát ano", async () => {
    const x = await sheetOf(['nový díl "Kotouč S"', "válec 160 20", "válec 100 10 v 0 0 -10", "díra 100 hloubka 5 dno ploché v 0 0", "výkres A3", "výkres dokótovat", "výkres stav"]);
    expect(dimTexts(x, "front")).toContain("Ø100");
    expect(x.anns.some((a) => a.type === "callout" && a.view === "top" && /^Ø100 ↧5/.test(a.lines[0]))).toBe(true);
    expect(dimDuplicates(x.res.views, x.anns)).toEqual([]);
    expect(x.codes).not.toContain("drawing.dim-duplicate");
    // kontrola: Ø160 obrysu v horním vedle Ø160 z boku v předním je týž rozměr
    const d160: DrawingAnnotation = { id: "t160", view: "top", type: "dim", kind: "diameter", c: [0, 0], r: 80, ang: 45, offset: 10 };
    const g = dimDuplicates(x.res.views, [...x.anns, d160]);
    expect(g.length).toBe(1);
    expect(g[0].map((a) => (a.type === "dim" ? `${a.view}:${a.prefix ?? ""}${a.kind}` : a.type)).sort()).toEqual(["front:Øhorizontal", "top:diameter"]);
  }, 300_000);
});

describe("překryvy – dokótovat a automatické umístění", () => {
  it("automatické měřítko 2:1 + dokótovat: žádný text přes rám (deska se dvěma děrami)", async () => {
    const x = await sheetOf(['nový díl "Deska C"', "kvádr 140 70 15", "díra 9 skrz v 20 20", "díra 9 skrz v 120 50", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat", "výkres stav"]);
    const ov = overlaps(x);
    expect(ov.byKind["text-frame"] ?? 0).toBe(0);
    expect(ov.total).toBe(0);
  }, 300_000);

  it("plech: popis sražení lemu není přes centrovací značku rámu", async () => {
    const x = await sheetOf(['nový díl "Plech A"', "skica XY: obdélník 100 60", "prvek sheet.base sketchId=$last t=2 r=1,5", "plech prolis 10 1,5 v 20 0", "plech lem díry 6 2 v -30 -15 dolů", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat", "výkres stav"]);
    expect(overlaps(x).total).toBe(0);
  }, 300_000);

  it("tabulka děr: písmena děr mimo kružnice a obrys", async () => {
    const x = await sheetOf(['nový díl "Deska D"', "kvádr 90 60 10", "díra 8 skrz v 15 15 10 v 75 15 10 v 45 45 10", "výkres A3 na šířku pohledy horní,přední měřítko 1:1 tabulka děr ano", "kótovat chytře díry tabulka", "výkres stav"]);
    const ov = overlaps(x);
    expect(ov.byKind["text-geometry"] ?? 0).toBe(0);
    expect(ov.total).toBe(0);
  }, 300_000);

  it("tabulka ozubení pastorku na A4: centrovací značka rámu ji nekříží", async () => {
    const x = await sheetOf(["soukolí čelní m 2 z1 12 z2 36 a 48,6 b 10", 'záložka "Pastorek m2 z12"', "výkres A4 na šířku", "výkres doplnit kóty", "výkres stav"]);
    const ov = overlaps(x);
    expect(ov.byKind["text-frame"] ?? 0).toBe(0);
    expect(ov.total).toBe(0);
  }, 300_000);

  it("značka svaru na výkresu sestavy bez překryvů (deska + žebro, pozice)", async () => {
    const x = await sheetOf(['nový díl "Deska E"', "kvádr 100 60 10", 'nový díl "Žebro E"', "kvádr 10 60 40", 'nová sestava "Svařenec E"', 'vložit "Deska E" ukotvit', 'vložit "Žebro E" v 45 0 10', 'sestava svar "Žebro E" "Deska E" koutový a5 metoda 135', "výkres nový", "výkres stav"]);
    expect(x.res.texts.some((t) => t.s === "a5")).toBe(true);
    expect(overlaps(x).total).toBe(0);
  }, 300_000);

  it("detail na listu s bočním pohledem: rámeček detailu mimo pohledy, osa bočního pohledu nevede přes popis „A (2:1)“", async () => {
    const x = await sheetOf(['nový díl "Deska F"', "kvádr 100 60 12", "díra 21 hloubka 8 dno ploché v 25 30", "díra 9 skrz v 50 10", "výkres A3 měřítko 1:1 pohledy přední,horní,iso", 'výkres list nový "Detail"', "kótovat nic", "výkres detail přední v 25 8 poloměr 6"]);
    const d = x.res.details![0];
    const box = { x: d.x, y: d.y - 6, w: d.w, h: d.h + 6 };
    for (const v of x.res.views) {
      const r = { x: v.px, y: v.py, w: v.w * v.s, h: v.h * v.s };
      expect(box.x < r.x + r.w && r.x < box.x + box.w && box.y < r.y + r.h && r.y < box.y + box.h, `detail × ${v.key}`).toBe(false);
    }
    expect(overlaps(x).total).toBe(0);
  }, 300_000);
});
