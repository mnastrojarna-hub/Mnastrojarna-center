/**
 * Vlna 25 kolo 16 (stopa drwm): výkres v GUI – GUI16-01 (tolerance H7 přidaná tlačítkem „Tol.“ překryla obrys, bez
 * varování) a GUI16-04 (po přepnutí jazyka zůstaly na listu české „skrz“, české datum a desetinná čárka vedle tečky kót).
 * Syntetická deska 60 × 40 × 20 s dírou Ø10 skrz, závitem M8 a zaoblením R3 – jako díl z průzkumu (myší), neutrální názvy.
 * Kontrola jde z geometrie listu (`sheetOverlaps`) a z vypsaných textů listu, ne z textu hlášení.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { realHost } from "../w22/real-host";
import { mergeSmart, sheetMeta, sheetOptions, type SmartResult } from "../drawing-agent";
import { withAnnotations, type DrawingResult } from "../drawing";
import { sheetOverlaps } from "../drawing-overlaps";
import { drawExtras } from "../engine/asm-status";
import { fieldValue } from "../title-block";
import type { CadDoc, DrawingAnnotation } from "../types";
import { overlapNote, relayoutEdited } from "./tol-relayout";
import { overlapsAll } from "../w26vykres/frame-gap";
import { sheetDate, sheetDecimals } from "./sheet-locale";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);
afterAll(() => setLang("cs"));

const PART = ['nový díl "Deska"', "kvádr 60 40 20", "díra 10 skrz v 21,14 13,67", "díra závit M8 hloubka 10 v 38,3 28,65", "zaoblit 3 hrany svislé", "výkres A4"];

type Sheet = { doc: CadDoc; ws: MemoryWorkspace; res: DrawingResult & SmartResult; anns: DrawingAnnotation[]; opts: ReturnType<typeof sheetOptions> };
/** list jako v GUI: výsledek jádra bez poznámek + poznámky listu se sloučenými Chytrými kótami */
async function sheetOf(ws: MemoryWorkspace, anns0?: DrawingAnnotation[], smartGen?: string): Promise<Sheet> {
  const h = host();
  const doc = ws.present();
  const s = doc.drawings![0];
  const opts = { ...sheetOptions(s), ...(smartGen !== undefined ? { smartGen } : {}) };
  const ex = await drawExtras(ws, h.kernel as never, doc);
  const res = (await h.kernel.drawing(doc, sheetMeta(doc, s, 0, ex), opts)) as DrawingResult & SmartResult;
  let anns = anns0 ?? s.annotations;
  const m = opts.dimensions === "smart" && res.smart ? mergeSmart(anns, opts, res.smart) : null;
  if (m) anns = m.annotations;
  return { doc, ws, res, anns, opts: { ...opts, ...(m ? { smartGen: m.gen } : {}) } };
}
async function build(): Promise<MemoryWorkspace> {
  const ws = new MemoryWorkspace();
  await runScript(ws, PART.join("\n"), host());
  return ws;
}
const hole10 = (anns: DrawingAnnotation[]) => anns.find((a): a is Extract<DrawingAnnotation, { type: "callout" }> => a.type === "callout" && /^Ø10/.test(a.lines[0] ?? ""))!;
/** GUI „Tol.“ → H7: totéž, co dělá AnnFitRev (`tol` popisu díry) */
const withH7 = (anns: DrawingAnnotation[]) => anns.map((a) => (a.id === hole10(anns).id ? ({ ...a, tol: "H7" } as DrawingAnnotation) : a));
/**
 * Vlna 26 (N22-10): úchylka dnes leží na polici popisu a na výchozím listu nic nepřekryje. Repro GUI16-01 proto stojí na popisu,
 * který uživatel přisunul k obrysu: bez tolerance je list čistý, delší text s H7 obrys přetne (místo se najde výpočtem).
 */
function tight(x: Sheet): Sheet {
  const h = hole10(x.anns);
  for (let dx = -40; dx <= 60; dx += 1) for (const dy of [6, 10, 14, -6, -10]) {
    const anns = x.anns.map((a) => (a.id === h.id ? ({ ...h, at: [h.tip[0] + dx, h.tip[1] + dy] } as DrawingAnnotation) : a));
    if (Math.abs(dx) > 2 && !overlapsAll(withAnnotations(x.res, anns)) && sheetOverlaps(withAnnotations(x.res, withH7(anns))).total) return { ...x, anns };
  }
  throw new Error("místo pro repro nenalezeno");
}
const sheetTexts = (r: DrawingResult) => r.texts.map((t) => t.s);

describe("GUI16-01: tolerance přidaná v GUI nesmí překrýt obrys ani čáry bez varování", () => {
  it("repro: samotná úprava pole (stará cesta GUI) dá překryv – kontrola listu ho vidí a GUI řádek ho ohlásí", async () => {
    const x = tight(await sheetOf(await build()));
    expect(sheetOverlaps(withAnnotations(x.res, x.anns)).total).toBe(0);
    const raw = withH7(x.anns);
    const ov = sheetOverlaps(withAnnotations(x.res, raw));
    expect(ov.total, JSON.stringify(ov.hits)).toBeGreaterThan(0);
    expect(overlapNote(ov)).toMatch(/Překryv na listu \(\d+\)/);
    expect(overlapNote(sheetOverlaps(withAnnotations(x.res, x.anns)))).toBeNull();
  }, 300_000);

  it("oprava: GUI po změně tolerance popis odsune (stejná sonda jako `výkres tolerance`), list bez překryvu, hodnota a cíl stejné", async () => {
    const x = tight(await sheetOf(await build()));
    const raw = withH7(x.anns);
    const h = hole10(raw);
    const r = relayoutEdited(x.res, raw, h.id, x.opts);
    expect(r.moved).not.toBeNull();
    const after = hole10(r.anns);
    expect(after.tol).toBe("H7");
    // odkaz míří pořád na tutéž díru; vlna 26 (N22-10): šipka stojí na straně kružnice, odkud odkaz přichází – ne vždy v témž bodě
    for (const t of [h.tip, after.tip]) expect(Math.hypot(t[0] - 21.14, t[1] + 13.67)).toBeCloseTo(5, 2);
    expect(after.lines).toEqual(h.lines);
    expect(after.placed).toBe("user"); // přesun přežije přegenerování
    const ov = sheetOverlaps(withAnnotations(x.res, r.anns));
    expect(ov.total, JSON.stringify(ov.hits)).toBe(0);
    expect(sheetTexts(withAnnotations(x.res, r.anns)).join(" ")).toMatch(/Ø10H7 skrz|\(\+0,015\/0\)/);
    // bez překryvu se nic nehýbe
    const same = relayoutEdited(x.res, x.anns, hole10(x.anns).id, x.opts);
    expect(same.moved).toBeNull();
    expect(same.anns).toEqual(x.anns);
  }, 300_000);
});

describe("GUI16-04: generované texty listu v jazyce listu, jeden desetinný oddělovač", () => {
  it("cs list → en: popisy děr „thru“, datum a Ra/hrany s tečkou; H7 i ruční poloha zůstanou; zpět cs → „skrz“ a čárka", async () => {
    setLang("cs");
    const ws = await build();
    const cs = tight(await sheetOf(ws));
    const h7 = relayoutEdited(cs.res, withH7(cs.anns), hole10(cs.anns).id, cs.opts).anns;
    const csTexts = sheetTexts(withAnnotations(cs.res, h7)).join(" ¦ ");
    expect(csTexts).toMatch(/Ø10H7 skrz/);
    try {
      setLang("en");
      const en = await sheetOf(ws, h7, cs.opts.smartGen);
      const all = sheetTexts(withAnnotations(en.res, en.anns)).join(" ¦ ");
      expect(all, all).not.toMatch(/skrz/);
      expect(all).toMatch(/Ø10H7 thru/);
      const c = hole10(en.anns);
      expect(c.tol).toBe("H7");
      expect(c.placed).toBe("user");
      expect(c.at).toEqual(hole10(h7).at);
      // kóty listu s tečkou, popisy bez čárky
      expect(all).not.toMatch(/\d,\d/);
      setLang("de");
      const de = await sheetOf(ws, en.anns, en.opts.smartGen);
      const allDe = sheetTexts(withAnnotations(de.res, de.anns)).join(" ¦ ");
      expect(allDe).toMatch(/Ø10H7 durch/);
      setLang("cs");
      const back = await sheetOf(ws, de.anns, de.opts.smartGen);
      expect(sheetTexts(withAnnotations(back.res, back.anns)).join(" ¦ ")).toMatch(/Ø10H7 skrz/);
    } finally {
      setLang("cs");
    }
  }, 600_000);

  it("razítko: datum, obecná drsnost a hrany podle jazyka listu (uložená hodnota se nemění)", () => {
    const meta = { name: "Deska", date: "18. 12. 2026", roughness: "Ra 3,2", edges: "ISO 13715 -0,3", revisions: [] } as unknown as Parameters<typeof fieldValue>[1];
    const ctx = { sheet: "A4", scaleLabel: "1:1", projection: "E" as const };
    try {
      setLang("en");
      expect(fieldValue("date", meta, ctx)).toBe("18/12/2026");
      expect(fieldValue("roughness", meta, ctx)).toBe("Ra 3.2");
      expect(fieldValue("edges", meta, ctx)).toBe("ISO 13715 -0.3");
      setLang("de");
      expect(fieldValue("date", meta, ctx)).toBe("18.12.2026");
      expect(fieldValue("roughness", meta, ctx)).toBe("Ra 3,2");
      setLang("cs");
      expect(fieldValue("date", { ...meta, date: "18/12/2026" } as never, ctx)).toBe("18. 12. 2026");
      expect(fieldValue("edges", { ...meta, edges: "ISO 13715 -0.3" } as never, ctx)).toBe("ISO 13715 -0,3");
      expect(meta.date).toBe("18. 12. 2026");
    } finally {
      setLang("cs");
    }
    // nečíselné datum ani neplatné datum se nepřepisuje
    expect(sheetDate("prosinec 2026")).toBe("prosinec 2026");
    expect(sheetDate("31. 2. 2026")).toBe("31. 2. 2026");
    expect(sheetDecimals("ISO 2768-mK")).toBe("ISO 2768-mK");
  });
});
