/**
 * Vlna 26 (V26-09, V26-10): `výkres auto` – strojařský list jedním příkazem, bez dalších parametrů.
 *
 * 1. pohledy podle tělesa (plan.ts): nejúspornější sada, se kterou je list úplně okótovaný,
 * 2. formát a normalizované měřítko (V26-01): A4 → A3 → A2 …, větší jen když se menší čitelně nevejde – s důvodem,
 * 3. detaily drobných prvků (V26-02), izometrie nejvýš v polovičním měřítku s popisem (V26-03),
 * 4. drsnost funkčních ploch a doplnění razítka (V26-05, V26-06).
 *
 * Každý kandidát se skutečně spočítá (jádro promítnuté pohledy drží v mezipaměti) a rozhoduje výsledek: chybějící kóty,
 * překryvy, vynechané pohledy. Vlastní kóty a značky uživatele na listu zůstávají.
 */
import { danglingDims } from "../w27vykres/seen-dims";
import { axisTries, ownCuts } from "../w28nalezy/axis-view";
import { hiddenCuts, settleHidden } from "../w28hlaseni/hidden-dims";
import { quiet } from "../w28hlaseni/quiet";
import { bladeCut } from "../w28klikani/blade-cut";
import { placeBladeCut } from "../w28klikani/blade-auto";
import { nestRows } from "../w28vykresy2/nested-rows";
import { freeAngles, patternCrowd, patternDims, patternPlaces } from "../w28motor/pattern-detail";
import { denseDetails, smallerSheets } from "../w28vykresy2/slim-asm";
import { crowdedProfile } from "../w28vykresy2/profile-table";
import { outline } from "../w28vykresy2/profile-points";
import { profileSheet } from "../w28vykresy2/profile-auto";
import { AUTO_BREAK, longBreaks } from "../w28motor/long-break";
import type { CutSectionOpt, ViewBreakOpt } from "../drawing-views";
import { collisions } from "./collisions";
import { profileCrowd } from "../w28motor/profile-detail";
import { yieldDims } from "../w28motor/yield-dims";
import { slideTexts } from "../w27vykres/neat";
import { ordinateRows, type OrdinateRows } from "../w28motor/ordinate-rows";
import { roomForRows } from "../w27vykres/neat";
import { featureNames } from "../dim-brep";
import { isMissing, type DimCompleteResult } from "../dim-complete";
import { mergeSmart, sheetMeta, sheetOptions, userEdited, type DrawingCompute, type DrawingExtras } from "../drawing-agent";
import { annotationGeometry, textBox, scaleLabel, STANDARD_SCALES, withAnnotations, type DrawingOptions, type DrawingResult, type SheetName, type ViewKey } from "../drawing";
import { fillDims, sheetDimCheck } from "../drawing-dimcheck";
import { nearestHoles } from "./leader-hole";
import { awayFromFrame, clearCutLetters, crossedLetters, moveCallouts, overlapsAll, shiftFromFrame, tightAtFrame } from "./frame-gap";
import { clearDims } from "../drawing-dims-clear";
import { sheetOverlaps } from "../drawing-overlaps";
import { tr } from "../i18n";
import type { CadDoc, DrawingAnnotation, DrawingDoc, Vec2 } from "../types";
import { markFilled } from "../w25g/fill-mark";
import { freeSpot, occupancy } from "./free";
import { HOLE_MANY } from "../drawing-holetable";
import { manyHoles, rowsLost, tagsTooDense } from "../w28vykresy2/many-holes";
import { nextViewLetter } from "../drawing-views-agent";
import { moveDims, planDetails } from "./details";
import { isProposal } from "./proposals";
import { surfaceNeeds } from "./surface";
import { connectionDims } from "./asm";
import { missedHoles } from "./step-cut";
import { turnOwn } from "../w28motor/turn-own";
import { detailLetters } from "../w28vykresy2/letters";
import { closeChains } from "../w28hlaseni/close-chains";
import { cavitySections, innerSection, planAssembly, planViews, type ViewPlan } from "./plan";

export type AutoCtx = { doc: CadDoc; idx: number; compute: DrawingCompute; extras?: DrawingExtras; /** vlastní kóty uživatele v poloze starého listu – jen ty se otáčejí s hlavním pohledem */ own?: DrawingAnnotation[]; /** listy spočítané v tomto běhu (stejné volby se nepočítají znovu) */ memo?: Map<string, Promise<Eval>> };
export type AutoSheetResult = { /** výhrady listu (0 = čistý) */ bad: number; sheet: DrawingDoc; log: string[]; /** kontrola kót hotového listu */ dc: DimCompleteResult | null; res: DrawingResult };

/** spočítaný kandidát listu */
export type Eval = {
  sheet: DrawingDoc;
  o: DrawingOptions;
  res: Awaited<ReturnType<DrawingCompute>>;
  anns: DrawingAnnotation[];
  dc: DimCompleteResult | null;
  missing: number;
  /** z toho rozměry, které kontrola kót opravdu postrádá (list se s nimi nevydá); zbytek jsou kóty na hranách, které v pohledu nejsou vidět */
  gaps: number;
  overlaps: number;
  /** Chytré kóty, které se na list nevešly (stav listu je hlásí jako otevřený bod) */
  skipped: number;
  /** pohled se nevešel / leží přes razítko */
  lost: boolean;
};

const NO_VIEWS: DrawingOptions["views"] = { front: false, back: false, top: false, bottom: false, left: false, right: false, iso: false };
const viewsOf = (keys: ViewKey[], iso: boolean) => ({ ...NO_VIEWS, ...Object.fromEntries(keys.map((k) => [k, true])), iso }) as DrawingOptions["views"];

/** víc překryvů = list je přeplněný: posouvat popisy po jednom nepomůže, patří na větší formát (MO28-26: jeden takový list trval minutu) */
const CROWDED = 60;
/** posun celé skupiny pohledů o pár mm zachrání jen list s několika překryvy */
const SHIFT_MAX = 20;
const isLost = (res: Eval["res"]): boolean => (res.issues ?? []).some((x) => x.level === "error" || x.kind === "sheet-fit" || x.kind === "view-lost" || x.kind === "gear-table-overlap" || x.kind === "hole-table-rows");

/**
 * MO28-26: list se stejnými volbami a vlastními kótami uživatele se v jednom běhu počítá jednou (volba pohledů na A2 a formát A2
 * bývají totožné, formát se zkouší v několika řádcích pořadí znovu).
 */
export async function evalSheet(c: AutoCtx, s0: DrawingDoc, opts: Partial<DrawingOptions>, own0: DrawingAnnotation[], fill = true): Promise<Eval> {
  if (!c.memo || own0 !== c.own) return evalNow(c, s0, opts, own0, fill);
  const k = JSON.stringify([fill, Object.entries(opts).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))]);
  let e = c.memo.get(k);
  if (!e) c.memo.set(k, (e = evalNow(c, s0, opts, own0, fill)));
  return e;
}

/** Spočítá list s volbami `opts` a poznámkami `anns` (Chytré kóty sloučené, chybějící kóty doplněné). */
async function evalNow(c: AutoCtx, s0: DrawingDoc, opts: Partial<DrawingOptions>, own0: DrawingAnnotation[], fill: boolean): Promise<Eval> {
  // vlastní kóty jdou s otočeným dílem (KT28-10)
  // jen seznam vlastních kót v poloze starého listu – kóty z předchozího kola už v novém natočení jsou
  const anns0 = own0 === c.own ? turnOwn(own0, sheetOptions(s0).rotation ?? 0, opts.rotation ?? 0, opts.views ?? NO_VIEWS) : own0;
  let sheet: DrawingDoc = { ...s0, options: opts as Record<string, unknown>, annotations: anns0 };
  const at = (s: DrawingDoc): CadDoc => ({ ...c.doc, drawings: c.doc.drawings!.map((x, i) => (i === c.idx ? s : x)) });
  let doc = at(sheet);
  const o = sheetOptions(sheet);
  const res = await c.compute(doc, sheetMeta(doc, sheet, c.idx, c.extras), o);
  let anns = anns0;
  if (res.smart && o.dimensions === "smart") {
    const m = mergeSmart(anns, o, res.smart, false, res.views);
    if (m) {
      anns = m.annotations;
      sheet = { ...sheet, options: { ...o, smartGen: m.gen } as unknown as Record<string, unknown>, annotations: anns };
    }
  }
  doc = at(sheet);
  let dc: DimCompleteResult | null = null;
  if (doc.kind !== "assembly") {
    if (fill) {
      const f = fillDims(doc, withAnnotations(res, anns), anns, sheetOptions(sheet), { which: "all", passes: 4, base: res });
      markFilled(f.added);
      anns = f.anns;
      dc = f.after;
      const off = f.off ?? [];
      const so = sheet.options as { smartOff?: string[] };
      sheet = { ...sheet, annotations: anns, options: { ...sheet.options, ...(off.length ? { smartOff: [...new Set([...(so.smartOff ?? []), ...off])] } : {}) } };
      // MO28-29: desítky délkových kót od čela → souřadnicové kóty v jedné řadě; jen když tím žádný rozměr nezmizí
      const lack = (x: DimCompleteResult | null) => x?.items.filter(isMissing).length ?? 0;
      let row: { x: OrdinateRows; dc: DimCompleteResult; n: number } | null = null;
      for (const dia of ["top", "side", "keep"] as const) {
        const x = ordinateRows(res, anns, dia);
        if (!x) break;
        const dc2 = sheetDimCheck(doc, withAnnotations(res, x.anns), x.anns, sheetOptions(sheet));
        const n = overlapsAll(withAnnotations(res, x.anns));
        if (dc2 && lack(dc2) <= lack(dc) && (!row || n < row.n)) row = { x, dc: dc2, n };
      }
      if (row) {
        anns = row.x.anns;
        dc = row.dc;
        const was = (sheet.options as { smartOff?: string[] }).smartOff ?? [];
        sheet = { ...sheet, annotations: anns, options: { ...sheet.options, smartOff: [...new Set([...was, ...row.x.off])] } };
      }
      // kóta visící na neviditelné hraně jde do pohledu nebo řezu, kde hrana vidět je
      const h = settleHidden(doc, res, anns, sheetOptions(sheet));
      if (h.anns !== anns) {
        anns = h.anns;
        const was = (sheet.options as { smartOff?: string[] }).smartOff ?? [];
        sheet = { ...sheet, annotations: anns, options: { ...sheet.options, smartOff: [...new Set([...was, ...h.off])] } };
        dc = sheetDimCheck(doc, withAnnotations(res, anns), anns, sheetOptions(sheet));
      }
    } else dc = sheetDimCheck(doc, withAnnotations(res, anns), anns, sheetOptions(sheet));
  } else if (fill) {
    anns = closeChains(doc, res, connectionDims(doc, res, sheetOptions(sheet), anns).anns, sheetOptions(sheet)).anns;
    sheet = { ...sheet, annotations: anns };
  }
  // zbylé překryvy (delší text s tolerancí mezi vynášecími čarami, N22-10): kóty se přesunou do volných poloh
  if (fill && overlapsAll(withAnnotations(res, anns))) {
    anns = textBeyond(res, anns);
    sheet = { ...sheet, annotations: anns };
    const c = clearDims(res, anns, anns.filter((a) => (a.type === "dim" || (a.type === "callout" && !!a.tol)) && a.view !== "sheet" && a.placed !== "user").map((a) => a.id));
    if (c.moved.length) {
      anns = c.anns;
      sheet = { ...sheet, annotations: anns };
    }
  }
  if (fill && overlapsAll(withAnnotations(res, anns)) <= CROWDED) {
    const f = awayFromFrame(res, clearCutLetters(res, moveCallouts(res, anns)));
    if (f !== anns) {
      anns = f;
      sheet = { ...sheet, annotations: anns };
    }
  }
  // MO28-34: kóta bez volného místa a její soused se přesunou spolu
  if (fill) {
    const y = yieldDims(res, anns);
    if (y !== anns) {
      anns = y;
      sheet = { ...sheet, annotations: anns };
    }
  }
  // MO28-67: odkaz přes celý pohled na nejbližší díru téže rozteče
  if (fill) {
    const h = nearestHoles(res, anns);
    if (h !== anns && overlapsAll(withAnnotations(res, h)) <= overlapsAll(withAnnotations(res, anns))) {
      anns = h;
      sheet = { ...sheet, annotations: anns };
    }
  }
  // hodnota těsně u cizího čísla (souřadnicová řada sousedního pohledu) se posune po své kótovací čáře
  if (fill) {
    const t = slideTexts(res, anns, anns.flatMap((a) => (a.type === "dim" && a.placed !== "user" ? [a.id] : [])), 0.8);
    if (t.moved.length && overlapsAll(withAnnotations(res, t.anns)) <= overlapsAll(withAnnotations(res, anns))) {
      anns = t.anns;
      sheet = { ...sheet, annotations: anns };
    }
  }
  const lost = isLost(res);
  return { sheet, o: sheetOptions(sheet), res, anns, dc, gaps: dc ? dc.items.filter(isMissing).length : 0, missing: (dc ? dc.items.filter(isMissing).length : 0) + danglingDims(res.views, anns), overlaps: overlapsAll(withAnnotations(res, anns)), /* co nese tabulka bodů obrysu, Chytré kóty vynechat smějí – úplnost hlídá kontrola kót */ skipped: res.profile ? 0 : (res.smart?.report.noRoom ?? 0), lost };
}

const toSheet2 = (v: { px: number; py: number; s: number; x0: number; y0: number }, q: Vec2): Vec2 => [v.px + (q[0] - v.x0) * v.s, v.py + (q[1] - v.y0) * v.s];
const box = (r: { x: number; y: number; w: number; h: number }): Vec2[] => {
  const out: Vec2[] = [];
  for (let y = r.y; y <= r.y + r.h; y += 4) out.push([r.x, y], [r.x + r.w, y]);
  return out;
};

/** formáty v pořadí přednosti a nejmenší přijatelné měřítko (čitelnost); poslední řádek = cokoli, co se vejde */
const TIERS: { n: SheetName; min: number }[] = [
  { n: "A4", min: 1 }, { n: "A3", min: 1 }, { n: "A4", min: 0.5 }, { n: "A3", min: 0.5 }, { n: "A2", min: 0.5 },
  { n: "A3", min: 0.2 }, { n: "A2", min: 0.2 }, { n: "A1", min: 0.2 }, { n: "A0", min: 0.2 }, { n: "A2", min: 0.01 }, { n: "A1", min: 0.01 }, { n: "A0", min: 0 },
];

/** největší rozumné měřítko: zvětšují se jen malé díly (drobné prvky většího dílu patří do detailu, ne zvětšit celý list) */
const maxScale = (size: number) => (size > 90 ? 1 : size > 25 ? 2 : size > 10 ? 5 : 10);

/** pomocné pohledy přidané automaticky (při dalším `výkres auto` se určí znovu) */
const AUX_ID = "w26-aux";

/** kóty a texty blíž než 4 mm k rámu (na listu leží, ale stísněně) – rozhoduje mezi listem na šířku a na výšku */
const nearFrame = (e: Eval): number => {
  const f = e.res.frameRect;
  if (!f) return 0;
  const out = (p: Vec2) => p[0] < f.x + 4 || p[0] > f.x + f.w - 4 || p[1] < f.y + 4 || p[1] > f.y + f.h - 4;
  return withAnnotations(e.res, e.anns).polys.filter((p) => p.layer === "dim" && p.pts.some(out)).length;
};

/**
 * Text s tolerancí delší než kótovací čára („Ø18 +0,012/+0,004“ přes 18 mm) patří za šipku na prodlouženou kótovací čáru
 * (ISO 129-1) – kóta zůstane u svého průměru; teprve když to nepomůže, hledá se jiná poloha celé kóty.
 */
export function textBeyond(res: DrawingResult, anns0: DrawingAnnotation[]): DrawingAnnotation[] {
  let anns = anns0;
  let n = overlapsAll(withAnnotations(res, anns));
  for (const a of anns0) {
    if (!n) break;
    if (a.type !== "dim" || (a.kind !== "horizontal" && a.kind !== "vertical") || a.view === "sheet" || a.placed === "user") continue;
    const [t, ...dev] = annotationGeometry(res, [{ ...a, jog: undefined }]).texts;
    const v = res.views.find((x) => x.key === a.view);
    if (!t || !v) continue;
    const wide = (q: typeof t) => ((b) => (a.kind === "horizontal" ? b[2] - b[0] : b[3] - b[1]))(textBox(q));
    const w = wide(t);
    const dw = dev.length ? Math.max(...dev.map(wide)) + 1 : 0; // úchylky uložení za popiskem
    const span = Math.abs(a.kind === "horizontal" ? a.a[0] - a.b[0] : a.a[1] - a.b[1]) * v.s;
    if (span >= w + dw + 2) continue;
    const j = Math.round((span / 2 + (span > 8 ? 1 : 3.5) + w / 2) * 100) / 100;
    for (const jog of dw ? [-j, j, -j - dw, j + dw] : [-j, j]) {
      const next = anns.map((x) => (x.id === a.id ? ({ ...a, jog } as DrawingAnnotation) : x));
      const m = overlapsAll(withAnnotations(res, next));
      if (m < n) [anns, n] = [next, m];
    }
  }
  return anns;
}

/** pozice dílů, které v žádném pohledu nejsou vidět */
const buried = (e: Eval) => e.res.balloonInfo?.hidden?.length ?? 0;
/** co sadě pohledů chybí: nejdřív chybějící kóty, pak kóty na neviditelných hranách, nakonec obrysy kapes, které žádný pohled neukazuje */
const lack = (e: Eval): number => e.gaps * 1e4 + e.missing * 100 + (e.res.smart?.report.noView ?? 0);
const bad = (e: Eval) => (e.lost ? 1000 : 0) + rowsLost(e.res) * 100 + e.missing * 20 + e.overlaps * 5 + e.skipped * 5;

export async function autoSheet(c: AutoCtx, want: { sheet?: SheetName; /** lomený řez přes všechny druhy děr místo rovného */ step?: boolean; /** největší měřítko (druhý průchod, když se vedle pohledů nevejde 3D náhled) */ cap?: number; /** přerušení dlouhého dílu (druhý průchod) */ breaks?: ViewBreakOpt[] } = {}): Promise<AutoSheetResult> {
  const log: string[] = [];
  const s0 = c.doc.drawings![c.idx];
  const o0 = sheetOptions(s0);
  // vlastní poznámky uživatele a úpravy vygenerovaných kót (tolerance, text) zůstávají; ostatní vygenerované a doplněné
  // kóty se rozmístí znovu – kóty starého listu by jinak volbu pohledů a měřítka ovlivnily (list z menu ≠ list z příkazu)
  // doplněná kóta (dokótování) s tolerancí nebo textem už je předpis, ne jen výplň listu (AU28-19: „8 JS9“ se změnilo na „8“)
  const filled = (a: DrawingAnnotation) => !!(a as { filled?: true }).filled;
  const own = s0.annotations.filter((a) => !isProposal(a) && ((!a.auto && !filled(a)) || userEdited(filled(a) ? { ...a, placed: undefined } : a))).map((a) => {
    if ((!a.auto && !filled(a)) || !a.placed) return a;
    const { placed: _p, ...q } = a; // poloha patří ke starému rozmístění; tolerance a text kóty zůstávají
    void _p;
    return q as DrawingAnnotation;
  });
  c = { ...c, own, memo: c.memo ?? new Map() };
  const base: Partial<DrawingOptions> = {
    ...o0, sheet: "A3", orientation: "landscape", scale: "auto", hidden: false, centerLines: true, dimensions: "smart", section: null, details: [], projection: o0.projection,
    breaks: [...(o0.breaks ?? []).filter((x) => x.id !== AUTO_BREAK), ...(want.breaks ?? [])], breakScale: undefined, profileTable: undefined,
    aux: o0.aux?.filter((x) => !x.id.startsWith(AUX_ID)), cuts: ownCuts(o0.cuts), isoNote: true, dimPads: undefined, rowPads: undefined, viewShift: undefined, smartGen: undefined, sectionIn: undefined, smartOff: o0.smartOff?.length ? o0.smartOff : undefined,
  };
  const optsOf = (p: ViewPlan, x: Partial<DrawingOptions>): Partial<DrawingOptions> => ({
    ...base, views: viewsOf(p.views, false), rotation: p.rotation, section: p.section, sectionIn: p.sectionIn, ...x,
  });
  // výtah tělesa pro úvahu o pohledech
  const asm = c.doc.kind === "assembly";
  // u dílu stačí výtah tělesa – celý nárys bez řezu se pro něj promítat nemusí (MO28-105)
  const first = asm ? await evalSheet(c, s0, { ...base, views: viewsOf(["front", "top"], false) }, [], false) : { res: await c.compute(c.doc, sheetMeta(c.doc, s0, c.idx, c.extras), sheetOptions({ ...s0, options: { ...base, techOnly: true, dimensions: "none" } })) };
  const brep = first.res.brep;
  if (!brep && !(asm && first.res.views.length)) throw new Error(tr("výkres auto: model je prázdný – nejdřív vymodelujte díl"));
  // RZ28-08: deska se stovkami děr – popisy ani souřadnicové kóty se k dírám nevejdou, polohy rovnou do tabulky děr a jen
  // formáty, na kterých mají značky děr místo (jinak se list počítal desítkykrát: 300 děr minuta, 1000 děr přes limit)
  const autoHoles = !base.dimHoles || base.dimHoles === "auto";
  let many = autoHoles && !asm && manyHoles(brep) > 0;
  if (many) Object.assign(base, { holeTable: true, holeTableView: undefined });
  const plans = asm || !brep ? planAssembly(first.res.views) : planViews(brep, featureNames(c.doc).teeth.map((t) => t.tip));
  // 1. nejúspornější sada pohledů bez chybějící kóty (vlastní poznámky uživatele jen v pohledech, které na listu jsou)
  const need = [...new Set(own.map((a) => a.view))].filter((v) => v in NO_VIEWS) as ViewKey[];
  let plan = plans.list[0];
  let top: Eval | null = null;
  // velká deska: pohledy se zkoušejí na A0 – na A2 se tabulka s pohledem nevejde a kóty by se rozmisťovaly nadarmo
  const trial: SheetName = many ? "A0" : "A2";
  for (const p0 of plans.list) {
    let p: ViewPlan = { ...p0, views: [...new Set([...p0.views, ...need])] };
    let e = await evalSheet(c, s0, optsOf(p, { sheet: trial }), own);
    // vlna 27 (MG27-06): střed obálky může ležet v mezeře mezi díly (dva rámy vedle sebe) – prázdný řez se nekreslí
    if (p.section && e.res.issues?.some((i) => i.kind === "section-miss")) {
      p = { ...p, section: null, sectionIn: undefined };
      e = await evalSheet(c, s0, optsOf(p, { sheet: trial }), own);
    }
    // vlna 27: řez místo nárysu vynechá díly před rovinou – je-li bez nich obrys menší, kóty by neudaly celkové rozměry sestavy.
    // Nárys pak zůstane celý a řez je další pohled
    const [w0, w1] = [first, e].map((q) => q.res.views.find((v) => v.key === p.sectionIn));
    if (asm && w0 && w1?.sec && (w1.w < w0.w * 0.999 || w1.h < w0.h * 0.999)) {
      p = { ...p, sectionIn: undefined };
      e = await evalSheet(c, s0, optsOf(p, { sheet: trial }), own);
      log.push(tr("  řez A–A je samostatný pohled: bez dílů před rovinou řezu je obrys sestavy menší, celkové rozměry udává nárys"));
    }
    // kapsa zespodu desky: rozměry list „má“, ale v pohledu, kde její obrys není vidět – přednost má sada, která ji ukáže
    if (!top || lack(e) < lack(top)) {
      top = e;
      plan = p;
    }
    if (!lack(e)) break;
  }
  // tabulku si zvolily až Chytré kóty – další formáty ji mají rovnou
  if (!many && autoHoles && !asm && (top!.res.holes?.length ?? 0) >= HOLE_MANY && Object.values(top!.res.smart?.report.holeMode ?? {}).includes("table")) {
    many = true;
    Object.assign(base, { holeTable: true, holeTableView: top!.res.holes![0].view as ViewKey });
  }
  // Q26-01: šikmá díra (osa mimo směry pohledů) – pomocný pohled ve směru její osy; přidá se, jen když tím ubude chybějících kót
  const skew = (top!.res.smart?.report.angSkipped ?? []).flatMap((x) => (x.kind === "hole" ? [x.dir] : []))
    // osa šikmé díry na listu je, ale chybí její průměr nebo hloubka – popis „Ø6 ↧25“ jde jen do pohledu ve směru osy
    .concat((top!.dc?.items ?? []).flatMap((q) => (isMissing(q) && q.holes && q.holes.dir.every((n) => Math.abs(n) < 0.9999) ? [q.holes.dir] : [])))
    .filter((d, i, l) => l.findIndex((q) => Math.abs(q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) > 0.999) === i);
  for (const d of skew.slice(0, 2)) {
    if (!top!.missing) break;
    const old = base.aux;
    base.aux = [...(old ?? []), { id: `${AUX_ID}${old?.length ?? 0}`, label: nextViewLetter({ ...base, section: plan.section } as DrawingOptions), dir: [-d[0], -d[1], -d[2]] }];
    const e = await evalSheet(c, s0, optsOf(plan, { sheet: "A2" }), own);
    if (lack(e) < lack(top!) && !e.lost) top = e;
    else base.aux = old;
  }
  // MT28-15: díra nebo oblouk, který na listu není kde okótovat – celý pohled nebo řez navíc, když tím ubude chybějících kót
  if (!asm) for (let round = 0; round < 3 && top!.missing; round++) {
    const was = top!;
    for (const x of axisTries(was.dc?.items ?? [], was.res.views, plan, base)) {
      const old = base.cuts;
      if (x.cuts) base.cuts = [...(old ?? []), ...x.cuts];
      const e = await evalSheet(c, s0, optsOf(x.plan, { sheet: trial }), own);
      if (lack(e) < lack(was) && !e.lost) {
        top = e;
        plan = x.plan;
        break;
      }
      base.cuts = old;
    }
    if (top === was) break;
  }
  // dutina uzavřená v dílu (schránka z plného profilu): zvenku není vidět nic a kóty na jejích hranách by visely – řez středem
  // v pohledu, který tím ztratí nejvíc neviditelných kót
  if (!asm && brep && top!.missing && !plan.section) {
    for (const p of cavitySections(brep, plans.list)) {
      const e = await evalSheet(c, s0, optsOf(p, { sheet: trial }), own);
      if (lack(e) < lack(top!) && !e.lost) {
        top = e;
        plan = p;
      }
      if (!top!.missing) break;
    }
  }
  // kapsa nebo dutina, jejíž hrany ani potom žádný pohled neukáže: řez navíc, ve kterém vidět jsou
  if (!asm && brep && !top!.gaps && top!.missing) {
    const old = base.cuts;
    let best: CutSectionOpt | null = null;
    for (const cut of hiddenCuts(brep, top!.res.views, top!.anns, { ...base, section: plan.section })) {
      base.cuts = [...(old ?? []), cut];
      const e = await evalSheet(c, s0, optsOf(plan, { sheet: trial }), own);
      if (lack(e) < lack(top!) && !e.lost) {
        top = e;
        best = cut;
      }
      if (!top!.missing) break;
    }
    base.cuts = best ? [...(old ?? []), best] : old;
  }
  // KT28-10: šikmá stěna dutiny není zvenku vidět – řez kolmo na ni místo pohledu, když tím ubude chybějících kót
  if (!asm && top!.missing) {
    const ang = (top!.dc?.items ?? []).find((q) => isMissing(q) && q.ang?.kind === "plane")?.ang;
    const p = ang?.kind === "plane" ? innerSection(ang, plan) : null;
    if (p) {
      const e = await evalSheet(c, s0, optsOf(p, { sheet: "A2" }), own);
      if (lack(e) < lack(top!) && !e.lost) {
        top = e;
        plan = p;
      }
    }
  }
  // vlna 26 (A3): lomený řez přes všechny druhy děr místo rovného; ručně přidaný řez, který je všechny ukáže, rovný nahradí taky
  if (plan.section && (want.step || base.cuts?.length)) {
    const o = optsOf(plan, {});
    const m = want.step ? missedHoles(top!.res, o) : null;
    if (want.step && !m) log.push(tr("ℹ lomený řez není potřeba – rovný řez ukazuje všechny druhy děr"));
    if (m) base.cuts = [...(base.cuts ?? []), { id: "w26-step", label: "A", parent: m.parent, kind: "stepped", pts: m.pts }];
    // LT28-19: příčný řez, který si automat přidal sám (ownCuts), podélný řez nenahradí – dno slepé díry by nebylo vidět
    if (ownCuts(base.cuts)?.length && !missedHoles(top!.res, { ...o, section: { ...plan.section, offset: 1e6 }, cuts: base.cuts })) {
      plan = { ...plan, section: null, sectionIn: undefined };
      top = await evalSheet(c, s0, optsOf(plan, { sheet: "A2" }), own);
    }
  }
  /** 3. detaily drobných prvků: kóty, které se nevejdou mezi šipky, do detailu ve větším měřítku na volné místo listu */
  const withDetails = async (e: Eval): Promise<{ e: Eval; left: number; notes: string[] }> => {
    let e0 = e;
    const notes: string[] = [];
    const pd = brep && !asm ? planDetails(e0.res, e0.o, e0.anns, brep) : { details: [], moves: [] };
    let left = pd.moves.length;
    if (pd.moves.length) {
      const drop = new Set(pd.moves.flatMap((m) => m.anns.map((a) => a.id)));
      const placed: typeof pd.details = [];
      const taken: { x: number; y: number; w: number; h: number }[] = [];
      // B7: písmena A, B, C zleva doprava podle místa na dílu a detaily ve stejném pořadí v jedné řadě
      const place = (d: (typeof pd.details)[number]) => {
        const v = e0.res.views.find((x) => x.key === d.view);
        return v ? toSheet2(v, [d.cx, d.cy]) : ([0, 0] as Vec2);
      };
      const fresh = pd.details.filter((d) => !d.at).sort((a, b) => place(a)[0] - place(b)[0]);
      const names = fresh.map((d) => d.label).sort();
      const by = new Map(fresh.map((d, i) => [d.label, names[i]]));
      pd.moves = pd.moves.map((m) => ({ ...m, label: by.get(m.label) ?? m.label }));
      pd.details = [...pd.details.filter((d) => d.at), ...fresh.map((d, i) => ({ ...d, label: names[i] }))];
      const full = withAnnotations(e0.res, e0.anns.filter((a) => !drop.has(a.id)));
      const tall = (d: (typeof pd.details)[number]) => 2 * d.r * d.scale + 19 + 7 * (pd.moves.find((m) => m.label === d.label)?.anns.length ?? 1);
      const line = pd.details.filter((d) => !d.at);
      if (line.length > 1) {
        const wide = line.map((d) => 2 * d.r * d.scale + 24);
        const W = wide.reduce((a, b) => a + b, 0);
        const mid = line.map(place).reduce<Vec2>((a, q) => [a[0] + q[0] / line.length, a[1] + q[1] / line.length], [0, 0]);
        const spot = freeSpot(occupancy(full, 2), W, Math.max(...line.map(tall)), mid);
        if (spot) {
          let x = spot[0];
          const cy = spot[1] + 13 + Math.max(...line.map((d) => d.r * d.scale));
          pd.details = pd.details.map((d) => {
            const i = line.indexOf(d);
            if (i < 0) return d;
            const at: Vec2 = [x + 12, cy - d.r * d.scale];
            x += wide[i];
            return { ...d, at };
          });
        }
      }
      for (const d of pd.details) {
        const v = e0.res.views.find((x) => x.key === d.view);
        if (d.at || !v) {
          placed.push(d);
          continue;
        }
        const at = toSheet2(v, [d.cx, d.cy]);
        const size = 2 * d.r * d.scale;
        // nadpis nad kruhem + řady kót pod ním
        const hh = size + 19 + 7 * (pd.moves.find((m) => m.label === d.label)?.anns.length ?? 1);
        const free = (wall: number) => freeSpot(occupancy({ ...full, polys: [...full.polys, ...[...taken, ...(wall > 0 ? [{ x: 0, y: 0, w: wall, h: full.sheet.h }] : [])].map((r) => ({ layer: "thin" as const, pts: box(r) }))] }, 2), size + 20, hh, at);
        // MO28-65: pořadí písmen na listu jde zleva doprava – další detail vpravo od středu předchozího, když tam je místo
        const last = taken[taken.length - 1];
        const spot = (last ? free(last.x + last.w / 2) : null) ?? free(0);
        const p: Vec2 = spot ? [spot[0] + 10, spot[1] + 13] : [NaN, NaN];
        if (!spot) continue;
        taken.push({ x: spot[0], y: spot[1], w: size + 20, h: hh });
        placed.push({ ...d, at: p });
      }
      // MO28-65: detail bez místa na listu po sobě nenechá mezeru v písmenech
      const named = (list: typeof placed, l: typeof pd.moves) => {
        const re = detailLetters({ ...e0.o, details: list });
        return {
          list: list.map((d) => (d.auto && re.has(d.label) ? { ...d, label: re.get(d.label)! } : d)),
          moves: l.filter((m) => list.some((d) => d.label === m.label)).map((m) => ({ ...m, label: re.get(m.label) ?? m.label })),
        };
      };
      const first = named(placed, pd.moves);
      let moves = first.moves;
      placed.splice(0, placed.length, ...first.list);
      if (moves.length) {
        const attempt = async (list: typeof placed): Promise<Eval> => {
          const e1 = await evalSheet(c, s0, { ...e0.sheet.options, scale: e0.res.scaleValue, details: list } as Partial<DrawingOptions>, e0.anns, false);
          const mv = moveDims(e1.res, e1.o, e1.anns, moves);
          // MO28-65: detail, do kterého se žádná kóta nevešla (její body leží mimo kruh), se nekreslí
          const full = list.filter((d) => !moves.some((m) => m.label === d.label) || mv.anns.some((a) => a.type === "dim" && (a as { det?: { label: string } }).det?.label === d.label));
          if (full.length < list.length) {
            const n = named(full, moves);
            moves = n.moves;
            placed.splice(0, placed.length, ...n.list);
            return moves.length ? attempt([...placed]) : e0;
          }
          return evalSheet(c, s0, { ...e1.sheet.options, smartOff: [...new Set([...(e1.o.smartOff ?? []), ...mv.off])] } as Partial<DrawingOptions>, mv.anns);
        };
        let e2 = await attempt([...placed]);
        // písmeno detailu pod vynášecí čarou: u rotačního dílu se kružnice přesune na protější površku
        const hit = crossedLetters(withAnnotations(e2.res, e2.anns));
        if (hit.length && brep && placed.some((d) => hit.includes(d.label))) {
          const flip = (d: (typeof placed)[number]) => {
            const v = e0.res.views.find((x) => x.key === d.view);
            const q = v && brep.cyls.some((b) => b.ext && Math.abs(2 * b.r - v.h) < 1e-3);
            return v && q && hit.includes(d.label) ? { ...d, cy: Math.round((2 * v.y0 + v.h - d.cy) * 100) / 100 } : d;
          };
          const was = { moves, list: [...placed] };
          const e3 = await attempt(placed.map(flip));
          if (bad(e3) < bad(e2)) e2 = e3;
          else {
            moves = was.moves;
            placed.splice(0, placed.length, ...was.list);
          }
        }
        if (bad(e2) <= bad(e0)) {
          e0 = e2;
          left -= moves.length;
          for (const m of moves) notes.push(tr("  detail {0} ({1}): kóty drobného prvku – {2}", m.label, scaleLabel(placed.find((d) => d.label === m.label)!.scale), m.anns.length));
        }
      }
    }
    return { e: e0, left, notes };
  };
  /** kóta u rámu, i když je na listu volno: posune se celá skupina pohledů (kóta sama nemusí mít kam) */
  const shifted = async (e: Eval): Promise<Eval> => {
    if (e.overlaps > SHIFT_MAX) return e;
    const full = withAnnotations(e.res, e.anns);
    const n = tightAtFrame(full).length;
    const d = n ? shiftFromFrame(full) : null;
    if (!d) {
      // V26-11: nadpis řezu („A–A“) na středicí značce rámu – pohledy kousek níž nebo stranou, ne větší formát
      if (!e.overlaps || !sheetOverlaps(full).hits.some((h) => h.kind === "text-frame")) return e;
      const old = e.o.viewShift ?? [0, 0];
      for (const [dx, dy] of [[0, 8], [14, 0], [-14, 0], [14, 8], [-14, 8]]) {
        const e2 = await evalSheet(c, s0, { ...e.o, scale: e.res.scaleValue, viewShift: [old[0] + dx, old[1] + dy], smartGen: undefined } as Partial<DrawingOptions>, own);
        if (!e2.lost && bad(e2) < bad(e) && e2.overlaps < e.overlaps && tightAtFrame(withAnnotations(e2.res, e2.anns)).length <= n) return e2;
      }
      return e;
    }
    const e2 = await evalSheet(c, s0, { ...e.o, scale: e.res.scaleValue, viewShift: d, smartGen: undefined } as Partial<DrawingOptions>, own);
    return !e2.lost && bad(e2) <= bad(e) && tightAtFrame(withAnnotations(e2.res, e2.anns)).length < n ? e2 : e;
  };
  /** MO28-30: řada kót přes sousední pohled, i když je na listu volno – pohledy se rozestoupí (formát i měřítko zůstanou) */
  const spreadRows = async (e: Eval): Promise<Eval> => {
    if (!e.overlaps || e.overlaps > SHIFT_MAX || !sheetOverlaps(withAnnotations(e.res, e.anns)).hits.some((h) => h.kind === "dim-view")) return e;
    const o = { ...e.o, scale: e.res.scaleValue, smartGen: undefined } as Partial<DrawingOptions>;
    const calc = async (x: Partial<DrawingOptions>) => {
      const sheet: DrawingDoc = { ...e.sheet, options: x as Record<string, unknown> };
      const doc: CadDoc = { ...c.doc, drawings: c.doc.drawings!.map((d, i) => (i === c.idx ? sheet : d)) };
      return c.compute(doc, sheetMeta(doc, sheet, c.idx, c.extras), sheetOptions(sheet));
    };
    const r = await roomForRows(calc, e.res, o, e.anns, e.anns.map((a) => a.id));
    if (!r.next) return e;
    const e2 = await evalSheet(c, s0, r.next.opts, e.anns, false);
    return !e2.lost && bad(e2) < bad(e) ? e2 : e;
  };
  /** MO28-36: profil opakovaného prvku (drážky disku) do zvětšeného detailu na jednom výskytu; pohledy se pak už neposouvají */
  const profiled = new WeakSet<Eval>();
  const withPattern = async (e: Eval): Promise<Eval> => {
    if (asm || e.lost) return e;
    for (const ends of [false, true]) {
      const p = patternCrowd(e.res, e.anns, c.doc, ends) ?? (ends ? null : profileCrowd(e.res, e.anns));
      if (!p) return e;
      const gone = new Set(p.drop.map((a) => a.id));
      const rest = e.anns.filter((a) => !gone.has(a.id));
      const off = p.drop.flatMap((a) => (a.auto ? [a.auto] : []));
      let lack = false;
      for (const det of patternPlaces(e.res, e.o, e.anns, p)) {
        const opts = { ...e.sheet.options, scale: e.res.scaleValue, details: [...(e.o.details ?? []), det], smartOff: [...new Set([...(e.o.smartOff ?? []), ...off])] } as Partial<DrawingOptions>;
        const e1 = await evalSheet(c, s0, opts, rest, false);
        const e2 = await evalSheet(c, s0, e1.sheet.options as Partial<DrawingOptions>, patternDims(e1.res, p, det, e1.anns), false);
        if (e2.lost || bad(e2) > bad(e)) {
          lack ||= e2.missing > e.missing;
          continue;
        }
        profiled.add(e2);
        return e2;
      }
      if (!lack) return e;
    }
    return e;
  };
  /** MO28-39: hodnota úhlu přes hranu, i když je vedle místo – jiný poloměr oblouku nebo protější sektor */
  const turnedAngles = async (e: Eval): Promise<Eval> => {
    if (e.lost || !e.overlaps || e.overlaps > 8) return e;
    const anns = freeAngles(e.res, e.anns);
    if (anns.every((a, i) => a === e.anns[i])) return e;
    const e2 = await evalSheet(c, s0, { ...e.sheet.options, scale: e.res.scaleValue } as Partial<DrawingOptions>, anns, false);
    return !e2.lost && bad(e2) < bad(e) ? e2 : e;
  };
  /** poslední překryvy: posun, který by MCAD jinak jen radil (`výkres upravit … posun=`), se provede rovnou (MO28-41) */
  const slid = async (e: Eval): Promise<Eval> => {
    if (e.lost || !e.overlaps || e.overlaps > 3) return e;
    let anns = e.anns;
    for (let i = 0; i < 3; i++) {
      const fix = collisions(e.res, anns).find((x) => x.fix && !own.some((o) => o.id === x.fix!.ann.id))?.fix;
      if (!fix) break;
      anns = anns.map((x) => (x.id === fix.ann.id ? fix.ann : x));
      if (!fix.after) break;
    }
    if (anns === e.anns) return e;
    const e2 = await evalSheet(c, s0, { ...e.sheet.options, scale: e.res.scaleValue } as Partial<DrawingOptions>, anns, false);
    return !e2.lost && bad(e2) < bad(e) ? e2 : e;
  };
  /** popis díry s dlouhým odkazem přes pohled, i když je vedle pohledů volno: skupina se posune a popis se vejde k díře */
  const longest = (e: Eval) => Math.max(0, ...e.anns.flatMap((a) => {
    const v = a.type === "callout" ? e.res.views.find((x) => x.key === a.view) : null;
    return v && a.type === "callout" ? [Math.hypot(a.at[0] - a.tip[0], a.at[1] - a.tip[1]) * v.s] : [];
  }));
  const nearCallouts = async (e: Eval): Promise<Eval> => {
    const f = e.res.frameRect;
    if (!f || longest(e) < 40) return e;
    const xs = [...e.res.views.flatMap((v) => [v.px, v.px + v.w * v.s])];
    const [l, r] = [Math.min(...xs) - f.x, f.x + f.w - Math.max(...xs)];
    const old = e.o.viewShift ?? [0, 0];
    const tight = (x: Eval) => tightAtFrame(withAnnotations(x.res, x.anns)).length;
    let out = e;
    for (const dx of [12, 24, -12, -24]) {
      if (dx > 0 ? r - dx < l + dx : l + dx < r - dx) continue; // jen ke středu listu
      const e2 = await evalSheet(c, s0, { ...e.o, scale: e.res.scaleValue, viewShift: [old[0] + dx, old[1]], smartGen: undefined } as Partial<DrawingOptions>, own);
      if (e2.lost || bad(e2) > bad(out) || tight(e2) > tight(e)) continue;
      // kratší odkazy; při stejném zisku ten posun, který nenechá kótu u rámu
      if (longest(e2) < longest(out) - 10 || (tight(e2) < tight(out) && longest(e2) < longest(e) - 10)) out = e2;
    }
    return out;
  };
  // 2. formát a měřítko
  const tiers = want.sheet ? [{ n: want.sheet, min: 0 }] : TIERS;
  const cap = Math.min(maxScale(plans.size), want.cap ?? Infinity);
  let best: Eval | null = null;
  let detailed: { e: Eval; left: number; notes: string[] } | null = null;
  const why: string[] = [];
  const seen = new Map<string, { o: Partial<DrawingOptions>; scale: number; lost: boolean }>();
  /** měřítko, ve kterém se pohledy na formát vejdou – bez kótování (MO28-26: kótovat se má jen formát, který má smysl) */
  const fitOf = async (n: SheetName, orientation: "landscape" | "portrait") => {
    const k = `${n}|${orientation}`;
    let x = seen.get(k);
    if (!x) {
      const o = optsOf(plan, { sheet: n, orientation });
      // velká deska: měřítko dají pohledy a tabulka děr; kóty (celkové rozměry) se rozmístí až na vybraném listu
      const o1 = many ? { ...o, dimensions: "none" as const, dimRoom: 10, dimRoomMin: 0 } : o;
      const sheet: DrawingDoc = { ...s0, options: o1 as Record<string, unknown>, annotations: turnOwn(own, sheetOptions(s0).rotation ?? 0, o.rotation ?? 0, o.views ?? NO_VIEWS) };
      const doc: CadDoc = { ...c.doc, drawings: c.doc.drawings!.map((d, i) => (i === c.idx ? sheet : d)) };
      const res = await c.compute(doc, sheetMeta(doc, sheet, c.idx, c.extras), sheetOptions(sheet));
      x = { o, scale: res.scaleValue, lost: isLost(res) };
      seen.set(k, x);
    }
    return x;
  };
  for (const t of tiers) {
    // velká deska: na A4 a A3 se vedle tabulky děr nevejde čitelný pohled
    if (many && !want.sheet && (t.n === "A4" || t.n === "A3")) continue;
    if (detailed) {
      // A4 vyšel, jen se na něj nevešly detaily: A3 ve stejném měřítku dá místo jim, ne většímu pohledu s nahuštěnými kótami
      const now: { e: Eval; left: number; notes: string[] } = detailed;
      const e = await evalSheet(c, s0, optsOf(plan, { sheet: t.n, orientation: "landscape", scale: now.e.res.scaleValue }), own);
      const d = e.lost || bad(e) > bad(now.e) ? null : await withDetails(e);
      if (d && d.left < now.left) detailed = d;
      break;
    }
    const cands: Eval[] = [];
    for (const orientation of t.n === "A4" ? (["landscape", "portrait"] as const) : (["landscape"] as const)) {
      const fit = await fitOf(t.n, orientation);
      const scale = Math.min(fit.scale, cap);
      if ((fit.lost && fit.scale <= cap) || scale < t.min - 1e-9) continue;
      if (many && !want.sheet && t.n !== "A0" && tagsTooDense(top!.res, scale)) continue;
      // se zapsaným měřítkem (list ukládá číslo, ne „auto“) se rozmístění musí vejít taky – jinak „pohledy se nevejdou“
      const e = await evalSheet(c, s0, optsOf(plan, { sheet: t.n, orientation, scale }), own);
      if (fit.scale > cap && e.lost) continue;
      cands.push(e);
      if (!best || bad(e) < bad(best)) best = e;
    }
    // překryv, který dělá jen kóta u rámu (delší popis s úchylkami, N22-10), odstraní posun pohledů – ne menší měřítko
    for (const [i, e] of cands.entries()) {
      if (e.lost) continue;
      cands[i] = await withPattern(e);
      if (cands[i] === e) {
        if (!e.overlaps) continue;
        cands[i] = await spreadRows(await shifted(e));
        cands[i] = await slid(await turnedAngles(cands[i]));
      }
      if (best === e || !best || bad(cands[i]) < bad(best)) best = cands[i];
    }
    const ok = cands.filter((e) => !e.lost).filter((e) => e.missing <= top!.missing && !e.overlaps && !e.skipped).sort((a, b) => b.res.scaleValue - a.res.scaleValue || nearFrame(a) - nearFrame(b));
    if (ok.length) {
      const d = await withDetails(profiled.has(ok[0]) ? ok[0] : await nearCallouts(await shifted(ok[0])));
      detailed = d;
      if (d.left && t.n === "A4" && !want.sheet) {
        why.push(tr("{0}: detaily drobných prvků se nevejdou ({1})", t.n, d.left));
        continue;
      }
      best = detailed.e;
      break;
    }
    if (cands.length) why.push(tr("{0}: {1} překryvů, chybí {2} kót", t.n, Math.min(...cands.map((e) => e.overlaps)), Math.min(...cands.map((e) => e.missing))));
  }
  if (!best) for (const x of seen.values()) {
    const e = await evalSheet(c, s0, x.o, own);
    if (!best || bad(e) < bad(best)) best = e;
  }
  if (!best) throw new Error("autoSheet: žádný formát");
  // 3. detaily (na A4, kam se nevešly všechny, má přednost A3 – jinak zůstanou nahuštěné kóty)
  if (!detailed) detailed = await withDetails(best);
  best = detailed.e;
  log.push(...detailed.notes);
  // MO28-59, MO28-42: obrys rotačního dílu, který se do řezu kótami nevejde → tabulka bodů, opakované prvky v detailu „9×“
  if (brep && plans.kind === "turned" && (best.overlaps || best.missing || best.res.scaleValue < 1)) {
    const key = plan.section ? (plan.sectionIn ?? "section") : "front";
    const o = crowdedProfile(best.anns, key) ? outline(brep) : null;
    const was = best;
    const r = o && (await profileSheet({ o, key, was, letter: nextViewLetter({ ...base, section: plan.section } as DrawingOptions), sheets: want.sheet ? [want.sheet] : ["A3", "A2", "A1", "A0"], fit: async (n) => fitOf(n, "landscape"), calc: (x, anns, fill) => evalSheet(c, s0, x, anns, fill), own }));
    if (r && r.missing <= was.missing && (bad(r) < bad(was) || (bad(r) === bad(was) && !r.overlaps))) {
      best = r;
      log.push(tr("  obrys v tabulce bodů ({0}): číslo bodu, Ø a délka od levého čela; v řezu jen hlavní rozměry", r.res.profile?.rows.length ?? 0));
    }
  }
  // MO28-62: úzká sestava na skoro prázdném A1/A0 → menší list a měřítko, slité převody do detailů ve větším měřítku
  if (asm && !want.sheet)
    for (const x of smallerSheets(best.res)) {
      const e0 = await evalSheet(c, s0, optsOf(plan, { sheet: x.n, scale: x.scale }), own);
      const e = e0.overlaps ? await slid(await shifted(e0)) : e0;
      if (e.lost || bad(e) > bad(best) || buried(e) > buried(best)) continue;
      best = e;
      const details = denseDetails(e.res, e.o, e.anns);
      if (!details.length) break;
      const e2 = await evalSheet(c, s0, { ...e.sheet.options, scale: e.res.scaleValue, details } as Partial<DrawingOptions>, e.anns, false);
      if (bad(e2) > bad(e)) break;
      best = e2;
      for (const d of details) log.push(tr("  detail {0} ({1}): převody a drobné díly, které se v měřítku celku slévají", d.label, scaleLabel(d.scale)));
      break;
    }
  // MO28-99: rovnoběžné kóty od nejkratší u obrysu po nejdelší venku
  {
    const anns = nestRows(best.res, best.anns);
    if (anns.some((x, i) => x !== best!.anns[i])) {
      const e = await evalSheet(c, s0, { ...best.sheet.options, scale: best.res.scaleValue } as Partial<DrawingOptions>, anns, false);
      if (bad(e) <= bad(best)) best = e;
    }
  }
  // MO28-114: list lopatky – vynesený průřez na volné místo hotového listu
  if (!asm && brep && !(best.sheet.options.cuts as unknown[] | undefined)?.length) {
    const cut = bladeCut(brep, best.res.views, nextViewLetter({ ...base, ...best.sheet.options } as DrawingOptions, true));
    if (cut) {
      const o = best.sheet.options;
      const put = (x: Partial<DrawingOptions>) => evalSheet(c, s0, { ...o, scale: best!.res.scaleValue, ...x } as Partial<DrawingOptions>, best!.anns, false).catch((e) => quiet(e, "auto.bladeCut", null));
      const e = await placeBladeCut(best, cut, put, bad);
      if (e) best = e;
      log.push(e ? tr("  průřez {0}–{0} ukazuje profil listu", cut.label) : tr("  průřez listem se na list nevešel – přidejte ho příkazem výkres řez vynesený"));
    }
  }
  // 4. izometrie v rohu: nejvýš poloviční normalizované měřítko, jen na skutečně volné místo (kóty nesmí zakrýt)
  const probe = await evalSheet(c, s0, { ...best.sheet.options, scale: best.res.scaleValue, views: { ...best.o.views, iso: true }, isoAt: { x: 20, y: 20, scale: 0.01 } } as Partial<DrawingOptions>, best.anns, false);
  const ir = probe.res.isoRect;
  if (ir) {
    const occ = occupancy(withAnnotations(best.res, best.anns), 2);
    const W = best.res.sheet.w;
    for (const k of STANDARD_SCALES.filter((x) => x <= best!.res.scaleValue / 2 + 1e-9).slice(0, 3)) {
      const [w, h] = [ir.w * 100 * k, ir.h * 100 * k];
      if (Math.max(w, h) < 18) break;
      // B9: kolem náhledu 10 mm volno (kóty se ho nedotýkají); těsnější místo jen, když jiné není
      const air = freeSpot(occ, w + 20, h + 26, [W, 0]) ?? freeSpot(occ, w + 14, h + 20, [W, 0]);
      const g = air ? (freeSpot(occ, w + 20, h + 26, [W, 0]) ? 10 : 7) : 2;
      const at0 = air ?? freeSpot(occ, w + 4, h + 12, [W, 0]);
      if (!at0) continue;
      const spot: Vec2 = [at0[0] + g - 2, at0[1] + g - 2];
      const e = await evalSheet(c, s0, { ...probe.sheet.options, isoAt: { x: spot[0] + 2, y: spot[1] + 2, scale: k } } as Partial<DrawingOptions>, best.anns, false);
      if (bad(e) > bad(best)) continue;
      best = e;
      break;
    }
  }
  // V26-03: zvětšený malý díl zabral list a na 3D náhled nezbylo místo → menší normalizované měřítko (nejmíň 1:1) s náhledem
  if (ir && !best.o.views.iso && best.res.scaleValue > 1 + 1e-9 && want.cap === undefined && !surfaceNeeds(best.res, best.anns).length) {
    const less = STANDARD_SCALES.filter((x) => x < best!.res.scaleValue - 1e-9 && x >= 1 - 1e-9)[0];
    const r = less ? await autoSheet(c, { ...want, cap: less }) : null;
    if (r && (r.sheet.options as Partial<DrawingOptions>).views?.iso && !overlapsAll(withAnnotations(r.res, r.sheet.annotations)) && (r.dc?.items.filter(isMissing).length ?? 0) <= best.missing) return r;
  }
  // MO28-14: dlouhý díl se stejným průřezem uprostřed – přerušený pohled na menším listu nebo ve větším měřítku
  if (!asm && brep && !base.breaks?.length && want.breaks === undefined && best.res.scaleValue < 1) {
    const breaks = longBreaks(best.res, brep);
    const r = breaks ? await autoSheet(c, { ...want, breaks }) : null;
    if (r && r.bad <= bad(best)) {
      const rank = (n: string) => TIERS.findIndex((t) => t.n === n);
      const [n0, n1] = [rank(best.res.sheet.name), rank(r.res.sheet.name)];
      if (n1 < n0 || (n1 === n0 && r.res.scaleValue > best.res.scaleValue + 1e-9)) return { ...r, log: [...r.log, tr("  dlouhý díl se stejným průřezem uprostřed: pohled je přerušený, kóty délek jsou skutečné")] };
    }
  }
  const sheetName = best.res.sheet.name;
  log.push(tr("✓ výkres auto: {0} {1}, měřítko {2}, pohledy {3}{4}{5}", sheetName, best.o.orientation === "portrait" ? tr("na výšku") : tr("na šířku"), scaleLabel(best.res.scaleValue), plan.views.join(", "), plan.section ? tr(" (řez {0})", plan.section.plane) : "", best.o.views.iso ? tr(", izometrie") : ""));
  if (!want.sheet && !["A4", "A3"].includes(sheetName)) log.push(tr("  větší formát, protože se díl na menší čitelně nevejde: {0}", why.join("; ") || tr("pohledy v normalizovaném měřítku")));
  return { sheet: { ...best.sheet, options: { ...best.sheet.options, sheet: sheetName, scale: best.res.scaleValue } }, log, dc: best.dc, res: best.res, bad: bad(best) };
}

export type { DrawingResult };
