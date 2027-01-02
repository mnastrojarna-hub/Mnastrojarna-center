/**
 * Kontrola exportu v jádře (worker) pro příkaz konzole `export step|brep`: stažený soubor se znovu načte jádrem a změří
 * (počet objemových těles, objem, obálka) a změří se i těleso modelu (z mezipaměti stavby – export ho právě postavil).
 *
 * Záměrně BEZ sítě a BEZ úložiště importů: dřívější cesta (prepareImport → díl s prvkem Import → asmParts) soubor
 * zasíťovala jako díl k zobrazení a jeho bajty nechala navždy v úložišti importů v UI i v jádře – u desky 330 ploch to
 * trvalo 10 s místo 0,4 s exportu a paměť rostla s každým exportem. Tady se načtené těleso po změření hned uvolní.
 */
import * as r from "replicad";
import { tr } from "./i18n";
import { readyShape, shapeOfDoc } from "./asm-kernel";
import { cachedExact } from "./w25step19/exact-cache";
import { compositionOf, exactCheck, exactCheckBySolid, isValidShape, solidComposition, solidsVolume, type ExactCheck } from "./check";
import { importBREP } from "./formats/kernel-import";
import { faceCount, writeStepFile } from "./formats/export";
import { buildDoc } from "./build";
import { lookPaint, needsBodies, type Look } from "./asm-color";
import { paintStep } from "./w27barvy/step-paint";
import { readStepRefine, readStepUncertainty } from "./formats/step-pcurves";
import type { CadDoc, ComponentSource, Vec3 } from "./types";
import { EXACT_AUTO_FACES, EXACT_MAX_FACES, EXPORT_VALID_FACES } from "./validity";
import { badFaceFeatures } from "./w28nalezy/bad-face-owner";
import { badPlaces, touchPlaces } from "./w28audit/bad-places";
import { exactSound, soundOf } from "./w28audit/heal";
import { noteBug } from "./w28hlaseni/quiet";

/**
 * Míry tvaru pro kontrolu exportu: `volume` jen z objemových těles (22c – pseudoobjem skořepin a ploch se nepočítá),
 * složení (tělesa, skořepiny, uzavřené, volné skořepiny a z nich uzavřené, plochy mimo skořepiny, plochy mimo tělesa) a platnost BRepCheck
 * (rychlá metoda). `validExact` = přesná metoda BRepCheck (vlna 22, bod 22a, fáze 2): u souboru vždy do `EXACT_AUTO_FACES`
 * ploch – čtečka STEP umí nastavit tolerance hran menší než skutečná odchylka křivek, takže soubor přesně platného modelu
 * po zpětném načtení přesnou kontrolou neprojde; „věrná kopie“ se pak napsat nesmí. `null` = přesná kontrola neproběhla
 * (ploch nad mez), `badFaces` = vadných ploch podle přesné kontroly, `faces` = počet ploch.
 */
export type KernelShapeStats = {
  solids: number;
  volume: number;
  bbox: [Vec3, Vec3];
  shells: number;
  closedShells: number;
  freeShells: number;
  closedFree: number;
  freeFaces: number;
  free: number;
  valid: boolean | null;
  faces: number;
  validExact: boolean | null;
  badFaces?: number;
  /** čísla vadných ploch a hran přesné kontroly (F / E od 1, Q-B06) */
  badFaceIds?: number[];
  badEdgeIds?: number[];
  /** přesná kontrola po tělesech (velký tvar, Q-B06): těles přeskočených nad limit ploch na těleso – `validExact` pak null, nikdy ✓ */
  exactSkipped?: number;
  exactChecked?: number;
  /** největší tolerance hran a vrcholů tvaru [mm] (u modelu, když soubor přesnou kontrolou neprojde – mez pro `retolMaxTol`) */
  maxTol?: number;
  /** soubor: přesná kontrola po přepočtu tolerancí načteného tvaru (`retolExact`) – výsledek, vadných ploch, největší tolerance hran a vrcholů po přepočtu [mm] */
  retolValid?: boolean;
  retolBadFaces?: number;
  retolMaxTol?: number;
  /**
   * Odchylka křivek hran od ploch (`edgeDeviation`, jen když soubor neprojde ani po přepočtu): největší naměřená [mm] (model
   * i soubor stejným počtem vzorků `devSamples` na hranu); u souboru `devOver` = dvojic hrana × plocha na plochách vadných
   * po přepočtu, kde naměřená odchylka přesahuje toleranci hrany.
   */
  devMax?: number;
  devOver?: number;
  devSamples?: number;
  /** soubor: prvky dílu, které vytvořily vadné plochy (MT28-18) */
  badFeatures?: string[];
  /** soubor: kde vadné plochy leží; model: body, kde se plochy jen dotýkají (ZV28-02) */
  badPlaces?: string[];
  touchPlaces?: string[];
  /** soubor STEP: zpřesnění p-křivek při zápisu (hlavička, formats/step-pcurves.ts) – hran, p-křivek, odchylka před / po [mm] */
  refinedEdges?: number;
  refinedPcurves?: number;
  refinedDevBefore?: number;
  refinedDevAfter?: number;
  /** z toho hran s novou 3D křivkou průsečnice (geometrická mezera booleovské operace) */
  refinedCurves3d?: number;
  /** soubor STEP: přesnost uvedená v souboru (UNCERTAINTY) [mm] */
  declaredPrecision?: number;
  /** velká sestava kontrolovaná po dílech (w26vykon/asm-jobs.ts): kolik různých dílů a které neodpovídají */
  byParts?: number;
  where?: string;
};

export { EXPORT_VALID_FACES } from "./validity";

const free = (s: unknown) => {
  try {
    (s as { delete?: () => void } | null)?.delete?.();
  } catch (bug0) {
    noteBug(bug0, "export-verify.free");
    /* už uvolněno */
  }
};

/**
 * objem těles (přesně z B-rep), obálka (přesná – fastbox), složení a platnost; `exact` = i přesná kontrola (do `EXACT_AUTO_FACES`
 * ploch); `full` = rychlá kontrola platnosti bez meze `EXPORT_VALID_FACES` (přísný režim – 22c kolo 7: nad mezí trvá sekundy až
 * desítky sekund, deska s 3000 otvory ~10 s)
 */
export function shapeStats(s: r.AnyShape, exact = false, full = false, exactMax = EXACT_AUTO_FACES): KernelShapeStats {
  let volume = 0;
  try {
    volume = solidsVolume(s); // jen tělesa – skořepina / plocha objem nemá
  } catch {
    volume = 0;
  }
  const box = (s as r.Shape3D).boundingBox;
  const b = box.bounds as [Vec3, Vec3];
  box.delete();
  const c = solidComposition(s);
  const free = compositionOf(s).free;
  // Q-B06: nad EXACT_AUTO_FACES ploch přesná kontrola po tělesech (každé do EXACT_AUTO_FACES ploch, celkem do EXACT_MAX_FACES)
  // N19-21: přesná kontrola téže geometrie (otisk BREP + verze jádra + metoda) z mezipaměti – w25step19/exact-cache.ts
  // kolo 19 (pravda, N19-14): `kontrola přesně step` posune mez na EXACT_MAX_FACES (`exactMax`) – soubor nad 400 ploch jde přesně ověřit
  // MG27-02 (vlna 27): výslovná kontrola sestavy nad 5 000 ploch běží po tělesech dál (dřív nic neověřila a radila totéž znovu)
  const big = exact && c.faces > exactMax && (c.faces <= EXACT_MAX_FACES || exactMax >= EXACT_MAX_FACES) && c.solids > 1 ? (c.faces > EXACT_MAX_FACES ? exactCheckBySolid(s, exactMax) : cachedExact(s, c.faces, `solid:${exactMax}`, () => exactCheckBySolid(s, exactMax))) : null;
  const x: (Omit<ExactCheck, "valid"> & { valid: boolean | null }) | null = big ?? (exact && c.faces <= exactMax ? cachedExact(s, c.faces, "exact", () => exactCheck(s)) : null);
  // přesně platná jsou všechna tělesa a nic mimo ně není: rychlá kontrola celku by jen znovu zabrala paměť (velká sestava, MG27-02)
  // totéž jedno těleso: přesná kontrola v sobě rychlou už má (VE28-13)
  const all = x?.valid === true && !big?.skipped && !c.freeShells && !c.freeFaces;
  const valid = all ? true : full || c.faces <= EXPORT_VALID_FACES ? isValidShape(s) : null;
  const part = big ? { exactChecked: big.checked, exactSkipped: big.skipped } : {};
  const ids = x && x.valid === false ? { ...(x.badFaceIds?.length ? { badFaceIds: x.badFaceIds } : {}), ...(x.badEdgeIds?.length ? { badEdgeIds: x.badEdgeIds } : {}) } : {};
  const vx = x ? x.valid : null;
  return {
    ...part,
    ...ids, solids: c.solids, volume, bbox: [[b[0][0], b[0][1], b[0][2]], [b[1][0], b[1][1], b[1][2]]], shells: c.shells, closedShells: c.closedShells, freeShells: c.freeShells, closedFree: c.closedFree, freeFaces: c.freeFaces, free, valid, faces: c.faces, validExact: vx, ...(x && x.valid === false ? { badFaces: x.badFaces } : {}) };
}

type OcTol = {
  TopExp_Explorer: new () => { Init(s: unknown, a: unknown, b: unknown): void; More(): boolean; Current(): unknown; Next(): void; delete(): void };
  TopAbs_ShapeEnum: Record<"TopAbs_FACE" | "TopAbs_EDGE" | "TopAbs_VERTEX" | "TopAbs_SHAPE", unknown>;
  TopoDS: { Edge(s: unknown): unknown; Vertex(s: unknown): unknown; Face(s: unknown): unknown };
  BRep_Tool: { Tolerance(s: unknown): number; Degenerated(e: unknown): boolean };
  BRepLib: { UpdateEdgeTolerance(s: unknown, min: number, max: number): boolean; UpdateTolerances(s: unknown, face: boolean): void };
  BRepAdaptor_Curve: new (e: unknown, f?: unknown) => { FirstParameter(): number; LastParameter(): number; Value(t: number): { Distance(p: unknown): number; delete(): void }; delete(): void };
  BRepCheck_Analyzer: new (s: unknown, geom: boolean, par: boolean, exact: boolean) => { IsValid(s: unknown): boolean; delete(): void };
};
const ocTol = () => r.getOC() as unknown as OcTol;

/** podtvary daného druhu (TopExp_Explorer) – volání `f` pro každý */
function eachSub(o: OcTol, s: unknown, kind: "TopAbs_FACE" | "TopAbs_EDGE" | "TopAbs_VERTEX", f: (x: unknown) => void) {
  const ex = new o.TopExp_Explorer();
  try {
    ex.Init(s, o.TopAbs_ShapeEnum[kind], o.TopAbs_ShapeEnum.TopAbs_SHAPE);
    for (; ex.More(); ex.Next()) f(ex.Current());
  } finally {
    ex.delete();
  }
}

/** největší tolerance hran a vrcholů tvaru [mm] */
export function maxTolerance(s: r.AnyShape): number {
  const o = ocTol();
  let m = 0;
  eachSub(o, s.wrapped, "TopAbs_EDGE", (e) => (m = Math.max(m, o.BRep_Tool.Tolerance(o.TopoDS.Edge(e)))));
  eachSub(o, s.wrapped, "TopAbs_VERTEX", (v) => (m = Math.max(m, o.BRep_Tool.Tolerance(o.TopoDS.Vertex(v)))));
  return m;
}

/** dvojic hrana × plocha tvaru (pro počet vzorků `devSamplesFor`) */
function edgeFacePairs(s: r.AnyShape): number {
  const o = ocTol();
  let n = 0;
  eachSub(o, s.wrapped, "TopAbs_FACE", (f) => eachSub(o, f, "TopAbs_EDGE", () => n++));
  return n;
}
/** vzorků na hranu: nejvýš 1000, nejmíň 50, celkem do ~200 000 vyhodnocení (měření běží jen u souboru, který přesnou kontrolou neprojde) */
export const devSamplesFor = (pairs: number) => Math.max(50, Math.min(1000, Math.floor(200_000 / Math.max(1, pairs))));

/**
 * Odchylka křivek hran od ploch: pro každou hranu v každé její ploše největší |C(t) − S(P(t))| (3D křivka hrany × p-křivka
 * na ploše, týž parametr – podmínka SameParameter, kterou přesná kontrola ověřuje) v `n` + 1 rovnoměrných bodech. Je to
 * NAMĚŘENÁ odchylka (dolní odhad skutečné), ne mez – hláška to říká („vzorkováno N bodů na hranu“). `badOnly` = analyzátor:
 * `over` počítá jen dvojice na plochách, které přesnou kontrolou neprojdou, kde odchylka přesahuje toleranci hrany. Tvar nemění.
 */
export function edgeDeviation(s: r.AnyShape, n: number, badOnly?: { IsValid(s: unknown): boolean }): { max: number; over: number } {
  const o = ocTol();
  let max = 0;
  let over = 0;
  eachSub(o, s.wrapped, "TopAbs_FACE", (fc) => {
    const face = o.TopoDS.Face(fc);
    const bad = badOnly ? !badOnly.IsValid(face) : false;
    eachSub(o, face, "TopAbs_EDGE", (ec) => {
      const e = o.TopoDS.Edge(ec);
      if (o.BRep_Tool.Degenerated(e)) return;
      let c3: InstanceType<OcTol["BRepAdaptor_Curve"]> | null = null;
      let cs: InstanceType<OcTol["BRepAdaptor_Curve"]> | null = null;
      try {
        c3 = new o.BRepAdaptor_Curve(e);
        cs = new o.BRepAdaptor_Curve(e, face);
        const t0 = c3.FirstParameter();
        const t1 = c3.LastParameter();
        let d = 0;
        for (let i = 0; i <= n; i++) {
          const t = t0 + ((t1 - t0) * i) / n;
          const p = c3.Value(t);
          const q = cs.Value(t);
          d = Math.max(d, p.Distance(q));
          p.delete();
          q.delete();
        }
        max = Math.max(max, d);
        if (bad && d > o.BRep_Tool.Tolerance(e)) over++;
      } catch (bug0) {
        noteBug(bug0, "export-verify.edgeDeviation");
        /* hrana bez p-křivky / bez 3D křivky – neměří se */
      } finally {
        c3?.delete();
        cs?.delete();
      }
    });
  });
  return { max, over };
}

/**
 * Rozbor souboru, který po zpětném načtení přesnou kontrolou neprojde (22a, fáze 2, kolo 4): tolerance hran a vrcholů
 * znovu načteného tvaru se přepočtou ze skutečné odchylky křivek od ploch (`BRepLib::UpdateEdgeTolerance` + `UpdateTolerances`
 * – krok, který dělá přijímající CAD při opravě tolerancí) a přesná kontrola se zopakuje. Vrací i NEJVĚTŠÍ TOLERANCI po
 * přepočtu (`maxTol`): přepočet tolerance jen zvětší, takže „projde po přepočtu“ samo nic neříká o shodě geometrie – tu smí
 * hláška tvrdit jen s tolerancí do meze (agent-out.ts `retolLimit`, číslo v řádku). Neprojde-li ani po přepočtu, změří se
 * odchylka křivek hran od ploch (`edgeDeviation`, `dev`) – na vadných plochách `over` = hran s odchylkou nad tolerancí.
 * Výsledek jen dokládá PŘÍČINU v hlášce `out.reload-invalid` – „věrnou kopii“ z něj nikdy nedělá: nezávislá kontrola výchozí
 * čtečkou soubor odmítne tak jako tak. Mění tolerance předaného tvaru: volat jen nad jednorázovým tvarem načteným ze souboru,
 * nikdy nad tělesem modelu (mezipaměť stavby).
 *
 * Zjištěno pokusy (kolo 4, rozbor v poznámkách): STEP tolerance hran nenese; čtečka OCCT je po načtení spočte vzorkováním a
 * u hran z aproximovaných průsečnic (šroubovice, ale i válec − koule) vyjdou menší než skutečná odchylka. Odchylka křivek hran
 * od ploch je v souboru stejná jako v modelu (závit M18×1,5 šroub / matice i kanál šroubovicí – zápis geometrii nezhoršil);
 * přepočet `BRepLib` vzorkuje také (23 bodů na hranu), takže u závitu z prvku Závit tolerance pár hran pořád podhodnotí
 * (naměřená odchylka až 2× nad tolerancí po přepočtu). Nastavení zapisovače (`write.precision.mode`, `write.surfacecurve.mode`,
 * schéma AP214 / AP242) výchozí čtení neopraví; BREP, který tolerance nese, projde i přesnou kontrolou.
 */
function retolExact(s: r.AnyShape): { valid: boolean; badFaces: number; maxTol: number; dev?: { max: number; over: number; n: number } } | null {
  try {
    const o = ocTol();
    o.BRepLib.UpdateEdgeTolerance(s.wrapped, 1e-7, 1);
    o.BRepLib.UpdateTolerances(s.wrapped, false);
    const x = exactCheck(s);
    const maxTol = maxTolerance(s);
    if (x.valid) return { valid: true, badFaces: 0, maxTol };
    const n = devSamplesFor(edgeFacePairs(s));
    const a = new o.BRepCheck_Analyzer(s.wrapped, true, false, true);
    try {
      return { valid: false, badFaces: x.badFaces, maxTol, dev: { ...edgeDeviation(s, n, a), n } };
    } finally {
      a.delete();
    }
  } catch (bug0) {
    noteBug(bug0, "export-verify.retolExact");
    return null;
  }
}

/** Načte soubor a změří ho (těleso smaže volající). */
async function readStats(bytes: Uint8Array, format: "step" | "brep", full: boolean, exactMax: number): Promise<{ shape: r.AnyShape; stats: KernelShapeStats }> {
  const file: r.AnyShape = format === "step" ? await r.importSTEP(new Blob([bytes as BlobPart])) : importBREP(new TextDecoder().decode(bytes));
  if (!file || (file as { isNull?: boolean }).isNull) throw new Error(tr("soubor neobsahuje žádný tvar"));
  try {
    const stats = shapeStats(file, true, full, exactMax);
    if (format === "step") {
      // vlna 24 kolo 4 (x2): zpřesnění p-křivek při zápisu a přesnost uvedená v souboru – do řádku kontroly
      const rf = readStepRefine(bytes);
      if (rf) Object.assign(stats, { refinedEdges: rf.edges, refinedPcurves: rf.pcurves, refinedDevBefore: rf.devBefore, refinedDevAfter: rf.devAfter }, rf.curves3d ? { refinedCurves3d: rf.curves3d } : {});
      const unc = readStepUncertainty(bytes);
      if (unc !== null) stats.declaredPrecision = unc;
    }
    return { shape: file, stats };
  } catch (e) {
    free(file);
    throw e;
  }
}

/** vlna 26 (A8): míry jednoho dílu znovu načteného ze souboru velké sestavy (čerstvé jádro) */
export async function stepStats(bytes: Uint8Array, full = false, exactMax = EXACT_AUTO_FACES): Promise<KernelShapeStats> {
  const { shape, stats } = await readStats(bytes, "step", full, exactMax);
  free(shape);
  return stats;
}

/** vlna 26 (A8): jeden díl velké sestavy – soubor STEP a / nebo míry modelu; `null` = díl nemá těleso */
export async function asmPartJob(doc: CadDoc, o: { step?: boolean; looks?: Look[]; full?: boolean; exactMax?: number }, source?: ComponentSource): Promise<{ step: Uint8Array | null; steps?: Uint8Array[]; stats: KernelShapeStats } | null> {
  const body = (source && source.kind === "part" ? await readyShape(source) : null) ?? (await shapeOfDoc(doc));
  if (!body) return null;
  try {
    const max = o.exactMax ?? EXACT_AUTO_FACES;
    const step = o.step ? writeStepFile(body) : null;
    const stats = shapeStats(body, max > 0, o.full === true, max);
    if (!step || !o.looks || !source) return { stats, step };
    // barevná provedení dílu (MG27-10): tentýž zápis, liší se jen prezentační vrstva
    const n = faceCount(body);
    const bodies = needsBodies(doc) ? (await buildDoc(doc)).bodies : undefined;
    return { stats, step, steps: o.looks.map((l) => paintStep(step, [{ ...lookPaint(source, l, bodies), n }]).bytes) };
  } finally {
    free(body);
  }
}

/**
 * Model (díl / sestava) a znovu načtený soubor STEP / BREP – míry pro porovnání (`exportCheck` v agent-out.ts). Soubor se
 * kontroluje i přesnou metodou (do `EXACT_AUTO_FACES` ploch, 22a); model přesně jen tehdy, když soubor přesnou kontrolou
 * neprojde (aby hláška rozlišila „vadu přinesl soubor“ od „model je vadný už sám“) – u platného souboru se čas neplýtvá.
 */
export async function exportStats(doc: CadDoc, bytes: Uint8Array, format: "step" | "brep", full = false, exactMax = EXACT_AUTO_FACES): Promise<{ model: KernelShapeStats; file: KernelShapeStats; pmi?: import("./w28bezvykresu/pmi-check").PmiStats }> {
  // N19-02: nejdřív míry modelu, pak se těleso modelu uvolní a teprve potom se načte soubor – v paměti jádra nikdy nejsou
  // obě velká tělesa najednou (velká sestava: model + znovu načtený STEP vyčerpaly haldu 4 GB)
  let body: r.AnyShape | null = await shapeOfDoc(doc);
  if (!body) throw new Error(tr("Model je prázdný."));
  // model přesně vždy (do limitu ploch): přesně neplatný model se nesmí schovat za soubor, který čtečka „opravila“
  let modelStats = shapeStats(body, true, full, exactMax);
  if (modelStats.validExact === false && (await exactSound(body)).valid) {
    const sound = soundOf(body);
    if (sound) {
      free(body);
      body = sound;
      modelStats = shapeStats(body, true, full, exactMax);
    }
  }
  try {
    modelStats.maxTol = maxTolerance(body);
  } catch (bug0) {
    noteBug(bug0, "export-verify.exportStats");
    /* bez meze tolerancí hláška příčinu netvrdí */
  }
  // BD28-06: které tolerance má soubor nést (čte se z modelu, dokud je v paměti)
  const pk = format === "step" && (doc.functional?.length || doc.mbd) ? await import("./w28bezvykresu/pmi-kernel") : null;
  const want = pk?.pmiExpected(doc, body) ?? null;
  const pmi = want ? { pmi: pk!.pmiStats(want, bytes) } : {};
  free(body);
  body = null;
  let file: r.AnyShape | null = null;
  try {
    const got = await readStats(bytes, format, full, exactMax);
    file = got.shape;
    const fileStats = got.stats;
    // soubor přesně neplatný: příčina doložená přepočtem tolerancí (jen nad načteným souborem, viz retolExact)
    const rt = fileStats.validExact === false ? retolExact(file) : null;
    if (rt) Object.assign(fileStats, { retolValid: rt.valid, retolMaxTol: rt.maxTol }, rt.valid ? {} : { retolBadFaces: rt.badFaces });
    if (rt && fileStats.badFaceIds?.length) {
      const at = await badFaceFeatures(doc, file, fileStats.badFaceIds);
      if (at.length) fileStats.badFeatures = at;
      fileStats.badPlaces = badPlaces(file, fileStats.badFaceIds);
    }
    if (rt?.dev) Object.assign(fileStats, { devMax: rt.dev.max, devOver: rt.dev.over, devSamples: rt.dev.n });
    if (fileStats.validExact === false) {
      // mez pro tolerance po přepočtu a srovnání odchylky křivek: tytéž míry modelu (tvar modelu se jen čte; z mezipaměti stavby)
      try {
        if (rt?.dev) {
          free(file);
          file = null;
          body = await shapeOfDoc(doc);
          if (body) {
            Object.assign(modelStats, { devMax: edgeDeviation(body, rt.dev.n).max, devSamples: rt.dev.n });
            fileStats.touchPlaces = touchPlaces(body);
          }
        }
      } catch (bug0) {
        noteBug(bug0, "export-verify.exportStats.2");
        /* bez měr modelu hláška příčinu netvrdí */
      }
    } else delete modelStats.maxTol;
    return { model: modelStats, file: fileStats, ...pmi };
  } finally {
    free(file);
    free(body);
  }
}
