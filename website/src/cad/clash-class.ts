/**
 * Třídy kolizí sestavy – šroub × závit geometricky, bez tabulek závitů (CAD-HEADLESS-NAVRH.md kap. 6.3, balík B5).
 *
 * Šroub zašroubovaný do závitové díry se s dílem v CADu vždy „protíná“ (dřík ve jmenovitém průměru × díra s průměrem
 * vrtáku). Taková dvojice není chyba konstrukce: `kolize` ji hlásí jako ℹ `clash.thread` (přísný režim nezastaví) a skutečné
 * kolize (⚠ `clash.real`) nezapadnou mezi desítkami šroubů. Pravidlo pro dvojici (A, B), díra v B (a stejně obráceně):
 *
 *  1. kandidát = prvek `hole` s `kind: "tapped"` nebo vnitřní `thread` v B; bez závitového prvku → `clash.real`
 *     (kolík s přesahem v hladké díře je skutečná kolize – rozhodnutí 15.8);
 *  2. poloměr díry z geometrie B (válcová plocha díry souosá s prvkem), jmenovitý průměr D z označení (`M10`, `M10x1` → 10;
 *     žádná tabulka malého průměru); neznámé označení → `clash.undetermined`;
 *  3. průnik A∩B: každá válcová plocha musí být souosá s dírou (úhel < 0,5°, vzdálenost os < 0,05 mm); kužele (sražení
 *     hrotu) a jiné rotační plochy rozhodne bod 4;
 *  4. pásmo závitu = mezikruží [r_díry − ε, D/2 + ε] × hloubka díry (ε = 0,02 mm): zbytek mimo pásmo smí být jen prstenec
 *     u vstupu do hloubky 0,1·D a ≤ max(1 mm³, 5 % objemu v pásmu) (přechod pod hlavou, sražení) → ℹ `clash.underhead`;
 *     jinak `clash.real`.
 *
 * Tento modul je čistý (bez jádra): pravidla, rozbor označení, závitové prvky dílu a souhrny. Geometrii (průnik, plochy,
 * pásmo) počítá jádro operací `clashDetail` (clash-detail.ts); `classifyClashes` je volání z enginu / aplikace.
 * Rozhraní (`ClashClass`, `ClashPair`, `ClassifiedClash`, `ClashCounts`, `clashKv`) je stejné jako u předběžného odhadu
 * z prvků v balíku B4 (clash-thread.ts) – při sloučení stačí změnit import.
 */
import { flattenLeaves, type Leaf } from "./asm-flatten";
import { matrixJson, memoText } from "./w28rychlost/asm-memo";
import { holeDrillD } from "./hole-spec";
import { pipeThread } from "./pipe-thread";
import { threadOfFeature } from "./thread-spec";
import type { CadDoc, Feature, Vec3 } from "./types";

/**
 * Třída dvojice: geometrické zařazení jádra (`thread` / `underhead` / `real` / `undetermined`) a třídy podle nastavení dokumentu
 * (vlna 22, bod 5 – clash-rules.ts): `touch` = numerický dotyk (průnik tenčí než tolerance dotyku), `work` = pracovní kontakt
 * podle pravidla operace (`doc.clashRules`, např. střižník × plech v úseku zdvihu).
 */
export type ClashClass = "thread" | "underhead" | "real" | "undetermined" | "touch" | "work";
/**
 * dvojice kolize z `interference` (a, b = id komponent nejvyšší úrovně; cesty = celé cesty listů v podsestavách); místo průniku
 * ve světových souřadnicích: `at` = těžiště, `box` = obálka, `depth` = tloušťka průniku (2·V/S nejtlustšího kusu, mm)
 */
export type ClashPair = { a: string; b: string; volume: number; aPath?: string[]; bPath?: string[]; at?: Vec3; box?: [Vec3, Vec3]; depth?: number; mesh?: true };
/** důvod zařazení (strojově, pro JSON / plný protokol) */
export type ClashWhy =
  | "no-thread"
  | "thread"
  | "underhead"
  | "off-axis"
  | "outside-band"
  | "rest-deep"
  | "rest-large"
  | "unknown-designation"
  | "no-geometry"
  | "missing-component"
  | "kernel-failed"
  /** vlna 25 (A12): přesný průnik jádra prázdný, průnik prokázaly sítě dílů (objem = odhad, NEOVĚŘENO) */
  | "kernel-missed"
  /** vlna 22: průnik tenčí než tolerance dotyku (`kolize tolerance`) */
  | "touch"
  /** vlna 22: pracovní kontakt podle pravidla `doc.clashRules` (kind „work“) */
  | "work-rule"
  /** vlna 22: šroub v jádrové díře BEZ prvku závitu (hladká díra / import) – nelze rozhodnout, nápověda */
  | "no-thread-feature"
  /** vlna 22: totéž, ale pravidlo „závit“ dvojici označilo jako závitový záběr */
  | "thread-rule";
/** výsledek jedné dvojice (jádro `clashDetail`) */
export type ClashDetail = ClashPair & {
  cls: ClashClass;
  why: ClashWhy;
  /** komponenta se závitovou dírou ("a" | "b"), podle které se dvojice zařadila */
  holeIn?: "a" | "b";
  /** díra: označení závitu, jmenovitý průměr, poloměr díry z geometrie, hloubka (mm) */
  hole?: { designation: string; D: number | null; r: number; depth: number; through: boolean };
  /** objem průniku v pásmu závitu a mimo něj (mm³); `restDepth` = nejhlubší místo zbytku od vstupu díry (mm) */
  band?: number;
  rest?: number;
  restDepth?: number;
  /** podrobnost (úhel / vzdálenost os, označení) do plného protokolu */
  note?: string;
  /** díra bez prvku závitu (`no-thread-feature`): co by dalo pásmo závitu, kdyby díra závit měla (pravidlo „závit“ to převezme) */
  bandCls?: "thread" | "underhead" | "real";
  /** pravidlo dokumentu, které třídu určilo (`clash-rules.ts`) */
  rule?: string;
};
export type ClassifiedClash = ClashDetail;
/** počty tříd; `touch` / `work` jen u výsledku po pravidlech dokumentu (clash-rules.ts) */
export type ClashCounts = { total: number; thread: number; underhead: number; real: number; undetermined: number; touch?: number; work?: number };

/** meze pravidla (kap. 6.3) */
export const CLASH_RULE = {
  /** přídavek pásma závitu (mm) */
  eps: 0.02,
  /** největší úhel válcové plochy průniku k ose díry (°) */
  maxAngle: 0.5,
  /** největší vzdálenost os (mm) */
  maxAxisDist: 0.05,
  /** zbytek mimo pásmo jen do hloubky k·D od vstupu */
  restDepthD: 0.1,
  /** zbytek mimo pásmo nejvýš max(restMin, restShare · V pásma) */
  restMin: 1,
  restShare: 0.05,
} as const;

/**
 * Jmenovitý průměr metrického závitu z označení – bez tabulky: `M10`, `M10x1`, `M10×1,25`, `M8-6H`, `MF10x1` → 10.
 * Jiné označení (G 1/4, UNC, Tr, NPT…) nebo nesmysl → null (dvojice se pak nedá vyhodnotit: `clash.undetermined`).
 */
export function nominalDiameter(designation: string | undefined | null): number | null {
  const m = /^\s*MF?\s*(\d+(?:[.,]\d+)?)(?:\s*[x×]\s*\d+(?:[.,]\d+)?)?(?:\s*-?\s*\d[a-hA-H](?:\d[a-hA-H])?)?\s*$/i.exec(String(designation ?? ""));
  if (!m) return pipeThread(designation)?.major ?? null;
  const d = Number(m[1].replace(",", "."));
  return Number.isFinite(d) && d > 0 ? d : null;
}

/** závitový prvek dílu (vnitřní závit) ve vlastních souřadnicích dílu */
export type TapFeature = {
  id: string;
  name: string;
  designation: string;
  /** jmenovitý průměr z označení (null = neznámé označení) */
  D: number | null;
  /** poloměr vrtáku podle prvku (null = neznámý – vnitřní závit na existující díře) */
  drillR: number | null;
  /** osa díry (jednotkový směr bez ohledu na smysl; null = osa odkazem, neznámá bez stavby) */
  dir: Vec3 | null;
  /** body na ose (polohy díry); null = polohy odkazem nebo opakované polem / zrcadlením (určí se jen z geometrie) */
  points: Vec3[] | null;
  /** zadaná délka závitu (prvek Závit) */
  len?: number;
};

const AXV: Record<string, Vec3> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
const unit = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
type HoleF = Extract<Feature, { type: "hole" }>;
type ThreadF = Extract<Feature, { type: "thread" }>;

/** Vnitřní závity dílu: závitové díry (`hole` s `kind: "tapped"`) a vnitřní kosmetické / modelované závity (`thread`). */
export function tappedFeatures(doc: CadDoc | null | undefined): TapFeature[] {
  if (!doc) return [];
  const feats = doc.features ?? [];
  const repeated = (f: Feature) =>
    feats.some((g) => !g.suppressed && ((g.type === "pattern" && (g.featureIds?.length ? g.featureIds : [g.featureId]).includes(f.id)) || (g.type === "mirror" && feats.indexOf(g) > feats.indexOf(f))));
  // LT28-19: pole do kruhu kolem jiné osy (radiální závity náboje) a zrcadlení směr děr mění – pak rozhodne poloměr vrtáku
  const turned = (f: Feature, dir: Vec3 | null) =>
    !!dir && feats.some((g) => !g.suppressed && ((g.type === "pattern" && g.kind === "circular" && (g.featureIds?.length ? g.featureIds : [g.featureId]).includes(f.id) && Math.abs(dot(dir, AXV[g.axis] ?? AXV.Z)) < 1 - 1e-9) || (g.type === "mirror" && feats.indexOf(g) > feats.indexOf(f))));
  const out: TapFeature[] = [];
  for (const f of feats) {
    if (f.suppressed) continue;
    if (f.type === "hole" && f.kind === "tapped" && f.thread) {
      const h = f as HoleF;
      const dir = h.dirDef ? (h.dirDef.kind === "vector" ? unit(h.dirDef.v) : h.dirDef.kind === "axis" ? AXV[h.dirDef.axis] : null) : AXV[h.axis] ?? AXV.Z;
      const pts = h.points?.length ? (h.points.every((p) => p.kind === "xyz") ? h.points.map((p) => (p as { p: Vec3 }).p) : null) : [h.position];
      out.push({ id: f.id, name: f.name, designation: h.thread!, D: nominalDiameter(h.thread), drillR: holeDrillD(h) / 2, dir: turned(f, dir) ? null : dir, points: pts && !repeated(f) ? pts : null });
    } else if (f.type === "thread" && (f as ThreadF).internal) {
      const t = f as ThreadF;
      out.push({ id: f.id, name: f.name, designation: t.designation, D: nominalDiameter(t.designation), drillR: null, dir: t.dirDef?.kind === "vector" ? unit(t.dirDef.v) : AXV[t.axis] ?? AXV.Z, len: t.length, points: repeated(f) ? null : [t.position] });
    } else {
      // vnitřní závit Tažením po šroubovici s označením (thread=M18×1,5) – stejně jako prvek Závit (thread-spec.ts, vlna 22 bod 22d)
      const th = threadOfFeature(f);
      if (!th || th.source !== "helixSweep" || !th.internal) continue;
      const dir = !th.dirDef ? AXV.Z : th.dirDef.kind === "vector" ? unit(th.dirDef.v) : th.dirDef.kind === "axis" ? AXV[th.dirDef.axis] : null;
      out.push({ id: f.id, name: f.name, designation: th.designation, D: nominalDiameter(th.designation), drillR: null, dir, points: repeated(f) || th.positionRef ? null : [th.position] });
    }
  }
  return out;
}

/** Geometrická díra (válcová plocha díry z jádra) ve vlastních souřadnicích dílu. */
export type GeoHole = { r: number; axis: Vec3; entry: Vec3; drill: Vec3; length: number; through: boolean };
/** Díra se závitem: geometrie díry + označení závitového prvku. */
export type TapHole = GeoHole & {
  designation: string;
  D: number | null;
  feature: string;
  /** o kolik zadaná délka závitu přesahuje válcovou stěnu díry (sražení matice) před vstupem a za koncem [mm] */
  ext?: [number, number];
};

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** kolmá vzdálenost bodu od přímky (bod o, jednotkový směr d) */
export function lineDist(p: Vec3, o: Vec3, d: Vec3): number {
  const w = sub(p, o);
  const t = dot(w, d);
  return Math.hypot(w[0] - d[0] * t, w[1] - d[1] * t, w[2] - d[2] * t);
}
/** úhel dvou os ve stupních (bez ohledu na smysl) */
export const axisAngle = (a: Vec3, b: Vec3): number => (Math.acos(Math.min(1, Math.abs(dot(unit(a), unit(b))))) * 180) / Math.PI;

/**
 * Přiřadí geometrickým dírám dílu závitové prvky: osa rovnoběžná se směrem prvku (je-li znám), a buď bod polohy prvku
 * leží na ose díry (polohy zadané souřadnicemi), nebo – polohy odkazem / polem – poloměr díry odpovídá vrtáku prvku.
 * Jmenovitý průměr musí být větší než díra (šroub M10 v díře Ø8,5). Jedna díra = nejvýš jeden prvek (první vyhovující).
 */
export function matchTapHoles(features: readonly TapFeature[], holes: readonly GeoHole[]): TapHole[] {
  const out: TapHole[] = [];
  for (const h of holes) {
    const f = tapFeatureOf(features, h.r, h.axis, h.entry);
    if (f) out.push({ ...h, designation: f.designation, D: f.D, feature: f.id, ...threadExt(f, h) });
  }
  return out;
}

/** Závit zadaný delší než válcová stěna díry: sražení na koncích (nejvýš do hloubky závitu) patří k pásmu závitu. */
function threadExt(f: TapFeature, h: GeoHole): { ext?: [number, number] } {
  const p = f.points?.length === 1 ? f.points[0] : null;
  if (!p || !f.len || !f.dir || f.D === null) return {};
  const lim = f.D / 2 - h.r;
  const at = (k: number) => dot([p[0] + f.dir![0] * k - h.entry[0], p[1] + f.dir![1] * k - h.entry[1], p[2] + f.dir![2] * k - h.entry[2]], h.drill);
  const [a, b] = [at(0), at(f.len)];
  const ext: [number, number] = [Math.min(lim, Math.max(0, -Math.min(a, b))), h.through ? Math.min(lim, Math.max(0, Math.max(a, b) - h.length)) : 0];
  return ext[0] > 1e-6 || ext[1] > 1e-6 ? { ext } : {};
}

/** závitový prvek díry o poloměru `r` s osou `axis` procházející bodem `at` (null = díra bez závitového prvku) */
export function tapFeatureOf(features: readonly TapFeature[], r: number, axis: Vec3, at: Vec3): TapFeature | null {
  return (
    features.find((t) => {
      if (t.dir && axisAngle(t.dir, axis) > CLASH_RULE.maxAngle) return false;
      if (t.D !== null && !(r < t.D / 2)) return false;
      if (t.points) return t.points.some((p) => lineDist(p, at, axis) < Math.max(CLASH_RULE.maxAxisDist, 1e-3));
      if (t.drillR !== null) return Math.abs(t.drillR - r) < 0.01;
      return false;
    }) ?? null
  );
}

/** Rozhodnutí podle objemů (kap. 6.3 bod 4): v pásmu, mimo pásmo, nejhlubší místo zbytku od vstupu (mm). */
export function decideBand(o: { volume: number; band: number; rest: number; restDepth: number; D: number }): { cls: "thread" | "underhead" | "real"; why: ClashWhy } {
  const R = CLASH_RULE;
  if (!(o.band > 1e-3)) return { cls: "real", why: "outside-band" };
  // numerický šum booleovských operací (pásmo je o ε širší než díra i dřík)
  if (o.rest <= Math.max(1e-3, 1e-6 * o.volume)) return { cls: "thread", why: "thread" };
  if (o.rest > Math.max(R.restMin, R.restShare * o.band)) return { cls: "real", why: "rest-large" };
  if (o.restDepth > R.restDepthD * o.D + R.eps) return { cls: "real", why: "rest-deep" };
  return { cls: "underhead", why: "underhead" };
}

/** Výsledek několika samostatných kusů průniku (nebo obou stran dvojice): skutečná kolize přebije ostatní. */
export function worstClass(list: readonly ClashClass[]): ClashClass {
  if (list.includes("real")) return "real";
  if (list.includes("undetermined")) return "undetermined";
  if (list.includes("work")) return "work";
  if (list.includes("touch")) return "touch";
  if (list.includes("underhead")) return "underhead";
  return "thread";
}

/** počty tříd (`touch` / `work` vždy vyplněné – výsledek po pravidlech dokumentu) */
export function countClasses(list: readonly Pick<ClashDetail, "cls">[]): ClashCounts {
  const c: Required<ClashCounts> = { total: list.length, thread: 0, underhead: 0, real: 0, undetermined: 0, touch: 0, work: 0 };
  for (const x of list) c[x.cls]++;
  return c;
}

/**
 * strojová část výpisu kolizí (`= clash …`), stejná v cs/en/de; dotyk a pracovní kontakt (vlna 22) se přidávají na konec, jen
 * když nejsou nulové (dřívější parsery a zlaté snímky beze změny)
 */
export const clashKv = (c: ClashCounts) => `total=${c.total} thread=${c.thread} underhead=${c.underhead} real=${c.real} undetermined=${c.undetermined}${c.touch ? ` touch=${c.touch}` : ""}${c.work ? ` work=${c.work}` : ""}`;

/**
 * Otisk sestavy, pro který platí výsledek kontroly kolizí: listy (cesta id, obsah dílu = `sourceKey`, skrytí) a jejich světové
 * matice (zaokrouhlené na 1e-6). Jiný otisk = sestava se od kontroly změnila (vložená / posunutá / skrytá komponenta, upravený
 * díl) a uložený výsledek už neplatí – CLI ho na konci běhu přepočítá, textový stav ho označí jako neplatný.
 */
export function clashSig(doc: CadDoc): string {
  return memoText(doc, "sig", () => leavesSig(flattenLeaves(doc)));
}
/** týž otisk z už spočítaných listů */
export const leavesSig = (leaves: readonly Pick<Leaf, "id" | "key" | "hidden" | "matrix">[]): string => `[${leaves.map((l) => `[${JSON.stringify(l.id)},${JSON.stringify(l.key)},${l.hidden ? 1 : 0},${matrixJson(l)}]`).join(",")}]`;

/** neplatí uložený výsledek kontroly kolizí pro sestavu v jejím nynějším stavu? (výsledek bez otisku = nelze poznat → platí) */
export function clashStale(entry: { sig?: string } | undefined | null, d: CadDoc): boolean {
  return !!entry?.sig && entry.sig !== clashSig(d);
}

/** jádro pro třídění (klient jádra v prohlížeči i v CLI) */
export type ClashKernel = { clashDetail(doc: CadDoc, pairs: ClashPair[]): Promise<ClashDetail[]> };

/** Zařadí dvojice kolizí sestavy geometricky v jádře (`clashDetail`) a spočte třídy. Bez dvojic jádro nevolá. */
export async function classifyClashes(kernel: ClashKernel, doc: CadDoc, pairs: readonly ClashPair[]): Promise<{ list: ClassifiedClash[]; counts: ClashCounts }> {
  if (!pairs.length) return { list: [], counts: countClasses([]) };
  const plain = pairs.map((p) => ({ a: p.a, b: p.b, volume: p.volume, ...(p.aPath ? { aPath: p.aPath } : {}), ...(p.bPath ? { bPath: p.bPath } : {}) }));
  let list: ClashDetail[];
  try {
    list = await kernel.clashDetail(doc, plain);
  } catch (e) {
    // zrušený výpočet se nepolyká; jiná chyba jádra = dvojice nevyhodnotitelné (⚠ clash.undetermined s důvodem), ne ztracená kolize
    if (e instanceof Error && e.name === "CadCancelled") throw e;
    const note = e instanceof Error ? e.message : String(e);
    list = plain.map((p) => ({ ...p, cls: "undetermined" as const, why: "kernel-failed" as const, note }));
  }
  // místo průniku (těžiště, obálka, tloušťka) z kontroly kolizí – jádro ho při zařazení nepočítá znovu (pořadí = pořadí dvojic)
  list = list.map((x, i) => {
    const p = pairs[i];
    const y = p && (p.at || p.box || p.depth !== undefined) ? { ...x, ...(p.at ? { at: p.at } : {}), ...(p.box ? { box: p.box } : {}), ...(p.depth !== undefined ? { depth: p.depth } : {}) } : x;
    // vlna 25 (A12): objem jen odhadem ze sítí – dvojice nevyhodnotitelná, ne přesně změřená kolize ani „0 kolizí“
    return p?.mesh ? { ...y, cls: "undetermined" as const, why: "kernel-missed" as const, note: p.volume.toFixed(1) } : y;
  });
  return { list, counts: countClasses(list) };
}
