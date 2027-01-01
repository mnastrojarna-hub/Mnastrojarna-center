/**
 * Stav sestavy, kusovník a doplňky razítka výkresu bez Reactu (CAD-HEADLESS-NAVRH.md kap. 2.1 a 2.5) – dřív počítala
 * aplikace z mezipaměti, kterou plní efekt po vykreslení (`asmStatusRef`, `drawEnvRef` v cad-app.tsx).
 *
 * `ensureLeaves` postaví všechny listové díly sestavy dřív, než se z nich počítá stav, kusovník, kolize, kontrola nebo
 * souhrn – bez toho byl objem Σ neznámý (P2: Σ = NaN) podle toho, zda aplikace díly zrovna stihla načíst.
 */
import { massAssumed } from "../w26vykres/asm-mass";
import { balloonItemsOf, balloonWork } from "../w26vykres/asm-items";
import { docStatusText, type AsmStatus, type StaleNote } from "../agent";
import { bomOf, flattenLeaves, matrixToPlacement, type Leaf } from "../asm-flatten";
import { tr } from "../i18n";
import { staleCopyText, staleHints, type PartLookup } from "../asm-refresh";
import { motionStatusOf, motionStoreOf } from "../motion-cache";
import { apply3, rotMatrix, sourceKey } from "../assembly";
import { clashStale, countClasses } from "../clash-class";
import { openPairs } from "../w26pohyb/clash-opts";
import { entryClashes, statusPairs } from "../clash-report";
import type { DrawingExtras } from "../drawing-agent";
import type { MateStatus } from "../mates";
import type { AsmComponent, BuildResult, CadDoc, Vec3 } from "../types";
import { asmMass } from "../w26vykres/asm-mass";
import { staleIn } from "../w25asm17/stale-guard";
import { pieceMass } from "../mass-model";
import { densityConfirmed } from "../material-designation";
import { bomPartInfo, type BomPartInfo } from "../bom-model";
import { asmWorldBox } from "./asm-box";
import { springCheck } from "./spring-fresh";
import { cachedPartBuild, makeAsmEnv, type AsmEnvOptions } from "./asm-env";
import type { KernelApi } from "./kernel";
import { geometrySig, mateStatusState, notedResults, setMateStatus } from "./result-key";
import type { Workspace } from "./workspace";
import { hasSubs, type BomLevel, type LevelSet } from "../w26podsestavy/bom-level";
import { subLookup } from "../w26podsestavy/sub-sheets";
import { noteBug, quiet } from "../w28hlaseni/quiet";
import { breathe } from "../w28rychlost/breathe";
import { warmDoc } from "../w28rychlost/warm-asm";

/**
 * volby stavu sestavy: háčky prostředí sestavy + klíč dokumentu (`Workspace.docKey`, výchozí aktivní záložka); `quick` = bez
 * přesné obálky z jádra (obálka z lokálních obálek dílů – cesta zrušení výpočtu, `asmStatusOf`)
 */
export type AsmStatusOptions = AsmEnvOptions & { key?: string; quick?: boolean };

/** Postaví (jednou na klíč) díly všech listů sestavy a vrátí listy. Díl nebo 2D výkres = prázdný seznam. */
export async function ensureLeaves(ws: Workspace, kernel: KernelApi, doc: CadDoc, o: AsmEnvOptions = {}): Promise<Leaf[]> {
  if (doc.kind !== "assembly") return [];
  const leaves = flattenLeaves(doc);
  const need = new Map<string, AsmComponent["source"]>();
  for (const l of leaves) need.set(l.key, l.comp.source);
  if (need.size) await makeAsmEnv(ws, kernel, o).parts([...need].map(([key, source]) => ({ key, source })));
  return leaves;
}

/** materiál a hmotnost komponenty pro kusovník (označení materiálu dílu, jinak třída; hustota třídy) */
export function partInfo(cache: Map<string, BuildResult>, c: AsmComponent): BomPartInfo {
  // jedna funkce materiálu a hmotnosti pro text, CLI i aplikaci (bom-model.ts, vlna 22 body 22g a 19)
  return bomPartInfo(c, cache.get(sourceKey(c.source)));
}

/** světová obálka listů podle obálek dílů v mezipaměti */
function leavesBox(cache: Map<string, BuildResult>, leaves: Leaf[]): [Vec3, Vec3] | undefined {
  let bb: [Vec3, Vec3] | undefined;
  for (const l of leaves) {
    const m = cache.get(l.key)?.metrics?.bbox;
    if (!m) continue;
    const pl = matrixToPlacement(l.matrix);
    const R = rotMatrix(pl.rotation); // jednou na list, ne na každý z osmi rohů (VE28-02)
    for (const x of [m[0][0], m[1][0]])
      for (const y of [m[0][1], m[1][1]])
        for (const z of [m[0][2], m[1][2]]) {
          const r = apply3(R, [x, y, z]);
          const w: Vec3 = [r[0] + pl.position[0], r[1] + pl.position[1], r[2] + pl.position[2]];
          if (!bb) bb = [[...w] as Vec3, [...w] as Vec3];
          else
            for (let k = 0; k < 3; k++) {
              bb[0][k] = Math.min(bb[0][k], w[k]);
              bb[1][k] = Math.max(bb[1][k], w[k]);
            }
        }
  }
  return bb;
}

/**
 * Stav vazeb sestavy pod klíčem `key`: chybí-li (sestava otevřená z JSON / relace / jiné záložky, vazby přidané mimo
 * textové příkazy), nezná-li některou nepotlačenou vazbu či u ní chybí plocha, NEBO byl spočítán pro jiný stav sestavy
 * (jiný otisk – krok zpět, posun komponenty, upravený díl, změněná vazba; engine/result-key.ts), vazby se přepočítají
 * (`solveAsm`, jako „sestava vazby“ a efekt aplikace po načtení dílů) – dokument se nemění, uloží se jen stav s razítkem
 * sestavy, kterou popisuje: pohnul-li by řešič komponentami, stav patří polohám po přepočtu a pro dokument dál neplatí
 * (`mateStatusState` → „stale“, textový stav „NEPLATÍ“). Bez vazeb → undefined.
 */
export async function ensureMateStatus(ws: Workspace, kernel: KernelApi, doc: CadDoc, key: string, o: AsmEnvOptions = {}): Promise<Record<string, MateStatus> | undefined> {
  const mates = doc.mates ?? [];
  if (doc.kind !== "assembly" || !mates.length) return ws.asm.mateStatus.get(key);
  const { status: st, state } = mateStatusState(ws, key, doc);
  if (st && state === "ok" && mates.every((m) => m.suppressed || (st[m.id] !== undefined && st[m.id] !== "missing"))) return st;
  try {
    const { solveAsm } = await import("../asm-agent");
    const s = await solveAsm(doc, makeAsmEnv(ws, kernel, o));
    // nic se nepohnulo → stav popisuje dokument, jak je (řešič jen doplnil geometrii ploch); jinak polohy po přepočtu
    return setMateStatus(ws, key, s.moved.length ? s.doc : doc, s.status);
  } catch {
    return st;
  }
}

/**
 * Stav sestavy pro textový stav (`docStatusText`): počty, obálka, objem Σ a hmotnost Σ viditelných dílů, poslední
 * kontrola kolizí a stav vazeb z `ws.asm` pod klíčem dokumentu (`o.key`, výchozí aktivní záložka). Díly se nejdřív
 * postaví (`ensureLeaves`), chybějící stav vazeb se přepočítá (`ensureMateStatus`). Díl → undefined.
 */
export async function asmStatus(ws: Workspace, kernel: KernelApi, doc: CadDoc, o: AsmStatusOptions = {}): Promise<AsmStatus | undefined> {
  if (doc.kind !== "assembly") return undefined;
  const key = o.key ?? ws.docKey();
  await warmDoc(doc); // velká sestava: otisky po kouscích, ne naráz uvnitř stavu (VE28-02)
  const all = await ensureLeaves(ws, kernel, doc, o);
  await breathe();
  const mst = await ensureMateStatus(ws, kernel, doc, key, o);
  // pružiny: délka ověřená proti dosedacím plochám (vlna 22, bod 7) – řádek „Pružiny:“ ji označí jako odvozenou / rozpor / nezkontrolováno
  const springs = await springCheck(ws, kernel, doc, o);
  const st: AsmStatus = { ...asmStatusOf(ws, doc, key, all), ...(springs ? { springs } : {}) };
  await breathe();
  if (o.quick) return st;
  // vazby v konfliktu s důvodem (VER6-SLOT-NACTENI): řádek „Vazby:“ stavu i `kontrola sestava` ho uvedou (jako `sestava vazby`)
  const why = await mateConflictsOf(ws, kernel, doc, mst, o);
  if (why.length) st.mateConflicts = why;
  // obálka přesně z těles listových dílů v jádře (vlna 15, B10 – natočené díly by rohy lokálních obálek zvětšily; engine/asm-box.ts);
  // velké importy ze sítě (`approx`); jádro bez obálky (chyba, starší hostitel) = obálka z lokálních obálek dílů
  const env = await asmWorldBox(kernel, doc, ws.asm.cache);
  // vlna 26 (A2): kolik dílů je jen v odlehčeném zobrazení a kolik má přesné těleso
  const light = kernel.lightParts?.();
  if (light?.size) {
    const n = all.filter((l) => light.has(l.key)).length;
    if (n) st.detail = { lightweight: n, exact: all.length - n };
  }
  return env ? { ...st, bbox: env.bbox, ...(env.approx ? { bboxApprox: env.approx } : {}) } : st;
}

/**
 * Vazby v konfliktu s důvodem (VER6-SLOT-NACTENI, vlna 24 kolo 10) – asm-agent.ts `storedMateConflicts`, tatáž funkce jako
 * výpis `sestava vazby`. `status` = stav vazeb dokumentu (ensureMateStatus); bez konfliktu nic nepočítá. Chyba řešiče = [].
 */
export async function mateConflictsOf(ws: Workspace, kernel: KernelApi, doc: CadDoc, status: Record<string, MateStatus> | undefined, o: AsmEnvOptions = {}): Promise<NonNullable<AsmStatus["mateConflicts"]>> {
  if (doc.kind !== "assembly" || !status || !(doc.mates ?? []).some((m) => status[m.id] === "conflict")) return [];
  try {
    const { storedMateConflicts } = await import("../asm-agent");
    return await storedMateConflicts(doc, makeAsmEnv(ws, kernel, o), status);
  } catch (bug0) {
    noteBug(bug0, "asm-status.mateConflictsOf");
    return [];
  }
}

/** stav sestavy z mezipaměti bez stavby (díly musí být postavené – `ensureLeaves`); `key` = klíč dokumentu */
export function asmStatusOf(ws: Workspace, doc: CadDoc, key: string, all: Leaf[] = flattenLeaves(doc)): AsmStatus {
  const cache = ws.asm.cache;
  const vis = all.filter((l) => !l.hidden);
  let volume = 0;
  let mass = 0;
  let massUnknown = 0; // výskyty s neznámou hmotností (materiál bez hustoty) – součet je neúplný
  let massSoft = 0; // výskyty s předpokládanou hustotou (MG27-16)
  let known = vis.length > 0;
  for (const l of vis) {
    const v = cache.get(l.key)?.metrics?.volume;
    if (v == null) {
      known = false;
      continue;
    }
    volume += v;
    const kg = bomPartInfo(l.comp, cache.get(l.key)).massKg; // klíč listu = otisk jeho zdroje
    if (kg === undefined) massUnknown++;
    else {
      mass += kg;
      if (massAssumed(l.comp)) massSoft++;
    }
  }
  const clash = ws.asm.clash.get(key);
  // zařazené dvojice po pravidlech dokumentu (vlna 22, bod 5): závady s instancí a místem, šrouby v závitu jen počtem
  const cls = clash ? entryClashes(clash, doc) : [];
  return {
    components: (doc.components ?? []).length,
    parts: vis.length,
    bbox: leavesBox(cache, vis),
    volume: known ? volume : undefined,
    massKg: known ? mass : undefined,
    ...(known && massUnknown ? { massUnknown } : {}),
    ...(known && massSoft ? { massAssumed: massSoft } : {}),
    clash: clash ? { count: clash.res.length, pairs: statusPairs(cls, doc), classes: countClasses(cls), at: clash.at, ...(openPairs(clash) ? { open: openPairs(clash) } : {}), ...(clashStale(clash, doc) ? { stale: true } : {}) } : null,
    mates: ws.asm.mateStatus.get(key),
    // stav vazeb spočítaný pro jiný stav sestavy (nebo pro polohy po přepočtu, které dokument nemá) – nikdy jako platný
    ...((doc.mates ?? []).length && mateStatusState(ws, key, doc).state === "stale" ? { matesStale: true } : {}),
    // výsledek pohybové studie pro nynější stav sestavy: platí / NEPLATÍ (co se změnilo) / nespočítáno (cad/motion-cache.ts)
    motion: motionStatusOf(motionStoreOf(ws.asm), key, doc),
  };
}

/**
 * Uložené výsledky dokumentu, které pro jeho nynější geometrii neplatí (měření, porovnání s referencí – `noteResult`):
 * textový stav je vypíše jako „NEPLATÍ“ a strojová část `measure.stale=1` / `compare.stale=1` (engine/result-key.ts).
 */
export function staleNotes(ws: Workspace, doc: CadDoc, key: string): StaleNote[] {
  if (doc.kind === "draft") return [];
  const geo = geometrySig(doc);
  return notedResults(ws, key)
    .filter((id) => id.sig !== geo)
    .map((id) => ({ kind: id.kind, rev: id.rev, ...(id.line != null ? { line: id.line } : {}), ...(id.at ? { at: id.at } : {}) }));
}

/**
 * Textový stav aktivního dokumentu (`window.mcad.status()`, stav konzole aplikace) – stejný výpočet jako příkaz `stav`:
 * stavba dílu, u sestavy `asmStatus` (díly postavené, stav vazeb, kolize pod klíčem aktivní záložky).
 */
export async function presentStatusText(ws: Workspace, kernel: KernelApi, o: AsmEnvOptions = {}): Promise<string> {
  const d = ws.present();
  const res = d.kind === "draft" ? null : await kernel.build(d).catch((bug0) => quiet(bug0, "asm-status.res", null));
  // obálka sestavy přesně – stejně jako příkaz `stav` (asmStatus → engine/asm-box.ts)
  const asm = await asmStatus(ws, kernel, d, { ...o, key: ws.docKey() }).catch((bug0) => quiet(bug0, "asm-status.asm", undefined));
  return docStatusText(d, res, asm, staleNotes(ws, d, ws.docKey()));
}

/** řádek kusovníku sestavy → položka kusovníku na listu (druh, norma, rozměr, třída, katalog, výrobce – bom-model.ts) */
export const bomItemOf = (r: import("../assembly").BomRow): NonNullable<DrawingExtras["bom"]>[number] => ({
  pos: r.pos,
  name: r.name,
  number: r.number,
  qty: r.qty,
  material: r.material,
  // V26-11: podsestava – na listu jen její název (sloupec je úzký, „(podsestava, 4 dílů)“ se uřízlo), druh ve sloupci materiálu
  ...(r.sub ? { name: r.sub, material: tr("podsestava") } : {}),
  massKg: r.massKg,
  ...(r.kind ? { kind: r.kind } : {}),
  ...(r.standard ? { standard: r.standard } : {}),
  ...(r.size ? { size: r.size } : {}),
  ...(r.grade ? { grade: r.grade } : {}),
  ...(r.catalog ? { catalog: r.catalog } : {}),
  ...(r.vendor ? { vendor: r.vendor } : {}),
  ...(r.noDesignation ? { noDesignation: true } : {}),
});

/**
 * Doplňky razítka výkresu (hmotnost, kusovník, pozice komponent) jako ve výkresovém prostředí aplikace: sestava =
 * kusovník (plochý / strukturovaný podle `flat`) z postavených dílů a světové obálky komponent po řádcích kusovníku;
 * díl = hmotnost z objemu postaveného dílu a hustoty materiálu.
 */
export async function drawExtras(ws: Workspace, kernel: KernelApi, doc: CadDoc, o: AsmEnvOptions & { flat?: boolean } = {}): Promise<DrawingExtras> {
  if (doc.kind === "draft") return {};
  if (doc.kind !== "assembly") {
    const r = cachedPartBuild(ws, kernel, doc, o.onRestart) ?? await kernel.build(doc).catch((bug0) => quiet(bug0, "asm-status.r", null));
    const kg = pieceMass(doc, r?.metrics?.volume);
    // prvky, které se nepostavily (R21 – otevřený bod výstupu výkresu, kolo 6 R4O1-17)
    const failed = (await import("../drawing-openpoints")).failedFeatures(doc, r?.status);
    const open = (await import("../w25shdx17/feature-open")).featureOpenPoints(doc, r?.status); // kolo 17 (S17-11)
    return { massKg: r?.metrics && densityConfirmed(doc) ? kg : undefined, ...(r?.metrics && !densityConfirmed(doc) && kg !== undefined ? { massAssumedKg: kg } : {}), ...(failed.length ? { failed } : {}), ...(open.length ? { open } : {}) };
  }
  const leaves = await ensureLeaves(ws, kernel, doc, o);
  const cache = ws.asm.cache;
  const bom = bomOf(doc, o.flat ?? true, (c) => partInfo(cache, c));
  // obálky jednotlivých výskytů, i dílů v podsestavách (vlna 26, N22-08 – w26vykres/asm-items.ts)
  const itemsOf = (b: typeof bom) => balloonItemsOf(doc, b, leaves, (k) => cache.get(k)?.metrics?.bbox);
  // velká sestava: položky pozic po kouscích, ať okno nestojí (VE28-02); pozdější úroveň se počítá najednou
  await breathe();
  const work = balloonWork(doc, bom, leaves, (k) => cache.get(k)?.metrics?.bbox);
  let part = work.next();
  while (!part.done) {
    await breathe(12);
    part = work.next();
  }
  const balloons = part.value;
  await breathe();
  // V26-11: druhá úroveň kusovníku a pozic se počítá, až když ji list chce
  const level: BomLevel = (o.flat ?? true) ? "parts" : "subs";
  const sets = new Map<BomLevel, LevelSet>([[level, { bom: bom.map(bomItemOf), balloons }]]);
  const atLevel = (l: BomLevel): LevelSet => {
    let s = sets.get(l);
    if (!s) {
      const b = bomOf(doc, l === "parts", (c) => partInfo(cache, c));
      sets.set(l, (s = { bom: b.map(bomItemOf), balloons: itemsOf(b) }));
    }
    return s;
  };
  // starší kopie, jejíž díl v záložce výkres má: R22 ji nepočítá jako „bez výkresu“ (rada je sestava obnovit – vlna 22, bod 22g)
  // díl v záložce podle otisku kopie (sa – stejnojmenné díly, dvě soukolí „Pastorek m2 z20“)
  const partOf: PartLookup = (n, w) => ws.findPart(n, w);
  const partDrawings = [...staleHints(doc, partOf)].filter(([, h]) => h.drawing).map(([k]) => k);
  const stale = staleIn(doc, ws).map((sc) => staleCopyText(sc));
  // značky svarů sestavy: pravidla dat + dotyk komponent spoje v poloze dokumentu (vlna 24, kolo 6 – R4O2-5, R4O2-6)
  const wc = doc.asmWelds?.length ? await import("../asm-weld-check") : null;
  const welds = wc ? (await wc.asmWeldAllIssues(doc, typeof kernel.clearance === "function" ? (req) => kernel.clearance(req) : undefined)).map(wc.asmWeldIssueText) : [];
  return {
    ...asmMass(doc, level === "parts" ? bom : bomOf(doc, true, (c) => partInfo(cache, c))),
    ...sets.get(level)!,
    ...(hasSubs(doc) ? { level, atLevel } : {}),
    subOf: subLookup(() => ws.listDocs().map((x) => x.doc)),
    ...(partDrawings.length ? { partDrawings } : {}),
    ...(stale.length ? { staleCopies: stale } : {}),
    partOf,
    ...(wc ? { weldIssues: welds } : {}),
  };
}
