/**
 * Sestavy: umístění komponent, kusovník (BOM), rozložený pohled, zarovnání ploch a generátory
 * normálií a rámu vstřikovací formy. Čisté funkce – běží v prohlížeči i v testech.
 */
import { groupKey, groupLabel } from "./asm-groups";
import { bomCsvText, supplyOf, supplyRank, type BomLine } from "./bom-model";
import { cadLocale, tr } from "./i18n";
import { massSig } from "./mass-model";
import { springEffective } from "./asm-spring-geom";
import { bodiesAt } from "./bodies";
import { emptyDoc, uid, type AsmComponent, type CadDoc, type ComponentSource, type CompPattern, type Feature, type Mate, type MateRef, type Placement, type Vec3 } from "./types";

// ---------------- matice ----------------

export type Mat3 = [number, number, number, number, number, number, number, number, number]; // po řádcích

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => Math.round(((r * 180) / Math.PI) * 1e6) / 1e6;

export function mul3(a: Mat3, b: Mat3): Mat3 {
  // rozepsáno (vlna 27): u sestavy s tisíci výskyty patřil součin s poli a cykly k nejdražším krokům hlavního vlákna; „0 +“ drží
  // výsledek bit po bitu stejný (nikdy −0)
  const e = (i: number, j: number) => 0 + a[i] * b[j] + a[i + 1] * b[j + 3] + a[i + 2] * b[j + 6];
  return [e(0, 0), e(0, 1), e(0, 2), e(3, 0), e(3, 1), e(3, 2), e(6, 0), e(6, 1), e(6, 2)];
}
export function apply3(m: Mat3, v: Vec3): Vec3 {
  return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
}

/** Rotace z Eulerových úhlů XYZ (jako three.js „XYZ“): R = Rx·Ry·Rz. */
export function rotMatrix([rx, ry, rz]: Vec3): Mat3 {
  const [a, b, c] = [rad(rx), rad(ry), rad(rz)];
  const X: Mat3 = [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)];
  const Y: Mat3 = [Math.cos(b), 0, Math.sin(b), 0, 1, 0, -Math.sin(b), 0, Math.cos(b)];
  const Z: Mat3 = [Math.cos(c), -Math.sin(c), 0, Math.sin(c), Math.cos(c), 0, 0, 0, 1];
  return mul3(mul3(X, Y), Z);
}

/** Eulerovy úhly XYZ z rotační matice (inverze k rotMatrix). */
export function eulerXYZ(m: Mat3): Vec3 {
  const m13 = Math.max(-1, Math.min(1, m[2]));
  const y = Math.asin(m13);
  let x: number;
  let z: number;
  if (Math.abs(m13) < 0.9999999) {
    x = Math.atan2(-m[5], m[8]);
    z = Math.atan2(-m[1], m[0]);
  } else {
    x = Math.atan2(m[7], m[4]);
    z = 0;
  }
  return [deg(x), deg(y), deg(z)];
}

/** Matice 4×4 po sloupcích (three.js Matrix4.fromArray). */
export function placementMatrix(p: Placement): number[] {
  const r = rotMatrix(p.rotation);
  return [r[0], r[3], r[6], 0, r[1], r[4], r[7], 0, r[2], r[5], r[8], 0, p.position[0], p.position[1], p.position[2], 1];
}

export function transformPoint(p: Placement, v: Vec3): Vec3 {
  const r = apply3(rotMatrix(p.rotation), v);
  return [r[0] + p.position[0], r[1] + p.position[1], r[2] + p.position[2]];
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Nejmenší rotace, která převede směr a na směr b. */
export function rotationBetween(a: Vec3, b: Vec3): Mat3 {
  const u = norm(a);
  const v = norm(b);
  const c = dot(u, v);
  if (c > 1 - 1e-9) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  if (c < -1 + 1e-9) {
    // 180° kolem libovolné kolmé osy
    const ax = norm(Math.abs(u[0]) < 0.9 ? cross(u, [1, 0, 0]) : cross(u, [0, 1, 0]));
    const [x, y, z] = ax;
    return [2 * x * x - 1, 2 * x * y, 2 * x * z, 2 * x * y, 2 * y * y - 1, 2 * y * z, 2 * x * z, 2 * y * z, 2 * z * z - 1];
  }
  const w = cross(u, v);
  const k = 1 / (1 + c);
  return [
    w[0] * w[0] * k + c, w[0] * w[1] * k - w[2], w[0] * w[2] * k + w[1],
    w[1] * w[0] * k + w[2], w[1] * w[1] * k + c, w[1] * w[2] * k - w[0],
    w[2] * w[0] * k - w[1], w[2] * w[1] * k + w[0], w[2] * w[2] * k + c,
  ];
}

/**
 * Zarovnání plochy pohyblivé komponenty na cílovou plochu (vazba „Kontakt“ ze ZW3D/Inventoru):
 * normály proti sobě, plochy v jedné rovině. `center` navíc ztotožní středy ploch.
 * Plocha pohyblivé komponenty je v jejích lokálních souřadnicích, cíl ve světových.
 */
export function alignFaces(placement: Placement, local: { origin: Vec3; normal: Vec3 }, target: { origin: Vec3; normal: Vec3 }, mode: "mate" | "flush" | "center" = "mate"): Placement {
  const R = rotMatrix(placement.rotation);
  const nWorld = apply3(R, local.normal);
  const want: Vec3 = mode === "flush" ? norm(target.normal) : (norm(target.normal).map((x) => -x) as Vec3);
  const Q = rotationBetween(nWorld, want);
  const R2 = mul3(Q, R);
  const rotation = eulerXYZ(R2);
  const oRot = apply3(R2, local.origin);
  let position: Vec3;
  if (mode === "center") {
    position = [target.origin[0] - oRot[0], target.origin[1] - oRot[1], target.origin[2] - oRot[2]];
  } else {
    const cur: Vec3 = [oRot[0] + placement.position[0], oRot[1] + placement.position[1], oRot[2] + placement.position[2]];
    const n = norm(target.normal);
    const d = dot([target.origin[0] - cur[0], target.origin[1] - cur[1], target.origin[2] - cur[2]], n);
    position = [placement.position[0] + n[0] * d, placement.position[1] + n[1] * d, placement.position[2] + n[2] * d];
  }
  return { position: position.map((v) => Math.round(v * 1e6) / 1e6) as Vec3, rotation };
}

// ---------------- identita zdroje (cache, kusovník) ----------------

/**
 * Rychlý hash obsahu zdroje – stejné díly sdílí síť (instancování) a sčítají se v kusovníku.
 * `seen` = otisky dílů z TÉHOŽ průchodu sestavou (VE28-13): 1 400 lopatek z jednoho dokumentu se otiskne jednou. Mapa nesmí
 * průchod přežít – engine mění dokumenty na místě.
 */
export type KeyMemo = Map<CadDoc, string>;
export function sourceKey(s: ComponentSource, depth = 0, seen?: KeyMemo): string {
  if (seen && s.kind === "part") {
    let k = seen.get(s.doc);
    if (k === undefined) seen.set(s.doc, (k = sourceKey(s, depth)));
    return k;
  }
  // vlna 26 (A3): opakovaný díl ze souboru (30 000 výskytů šroubu) má stejný odkaz na data – otisk se počítá jen jednou
  const memo = s.kind === "file" && s.data.startsWith("mnblob:") ? `${s.format}|${s.data}` : null;
  const known = memo ? fileKeys.get(memo) : undefined;
  if (known) return known;
  const own: KeyMemo = seen ?? new Map();
  const str =
    s.kind === "part"
      ? JSON.stringify({ f: s.doc.features, v: s.doc.variables, b: s.doc.bindings, c: s.doc.activeConfig, cf: s.doc.configs })
      : s.kind === "asm"
        ? depth > MAX_DEPTH
          ? "asm:cycle"
          : "asm:" + JSON.stringify((s.doc.components ?? []).map((c) => [sourceKey(c.source, depth + 1, own), c.placement, c.hidden ? 1 : 0, ...(c.spring?.length != null ? [c.spring.length, c.spring.offset ?? 0] : [])]))
        : `${s.format}:${s.data.length}:${s.data.slice(0, 2048)}:${s.data.slice(-2048)}`;
  const [h1, h2] = hashPair(str);
  const key = h1.toString(36) + h2.toString(36) + str.length.toString(36);
  if (memo) fileKeys.set(memo, key);
  return key;
}
const fileKeys = new Map<string, string>();

/** dvojice 32bitových otisků řetězce (FNV) – jediné hashování klíčů obsahu: `sourceKey` i krátká revize modelu (engine/result-key.ts) */
/** `from` = pokračovat od otisku předchozího kusu (dlouhý text po částech dá totéž jako naráz) */
export function hashPair(str: string, from: readonly [number, number] = [0x811c9dc5, 0x01000193]): [number, number] {
  let [h1, h2] = from;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ c, 2246822519);
  }
  return [h1 >>> 0, h2 >>> 0];
}

// ---------------- kusovník ----------------

/**
 * Řádek kusovníku. `level` = úroveň zanoření (0 = hlavní sestava) ve strukturovaném kusovníku. Druh (vyráběný / normálie /
 * nakupovaný), norma, rozměr, třída, katalog a výrobce – cad/bom-model.ts `supplyOf` (vlna 22, bod 19).
 */
export type BomRow = { pos: number; name: string; number?: string; qty: number; material?: string; massKg?: number; group?: string; ids: string[]; level?: number; assembly?: boolean; /** název podsestavy, když je řádek podsestava (V26-11) */ sub?: string } & Pick<BomLine, "parent" | "kind" | "standard" | "size" | "grade" | "catalog" | "vendor" | "noDesignation">;
/** materiál a hmotnost komponenty do kusovníku (bom-model.ts `bomPartInfo`) */
export type BomInfo = (c: AsmComponent) => { material?: string; massKg?: number; noDesignation?: boolean };

const GROUP_ORDER = ["Podsestavy", "Desky", "Tvarové díly", "Vedení", "Vyhazování", "Normálie"];
/** pořadí skupiny v kusovníku – skupina uložená přeloženě (starší dokument, ruční zápis) má stejné pořadí jako česká */
const groupRank = (g?: string) => {
  const i = g ? GROUP_ORDER.indexOf(groupKey(g)) : -1;
  return i < 0 ? 99 : i;
};
/** oddíly podle druhu (vyráběné → normálie → nakupované), v oddílu podle skupiny */
const byGroup = (a: BomRow, b: BomRow) => supplyRank(a.kind) - supplyRank(b.kind) || groupRank(a.group) - groupRank(b.group);

/** Hmotnost a materiál komponenty; u podsestavy součet hmotností dílů. */
function compInfo(c: AsmComponent, info: BomInfo, depth = 0): { material?: string; massKg?: number; noDesignation?: boolean } {
  if (c.source.kind !== "asm") return info(c);
  if (depth > MAX_DEPTH) return {};
  let m = 0;
  let known = true;
  for (const ch of c.source.doc.components ?? []) {
    const i = compInfo(ch, info, depth + 1);
    if (i.massKg == null) known = false;
    else m += i.massKg;
  }
  return { massKg: known ? m : undefined };
}

/** Odkaz na instanci v protokolu: přezdívka „[K3]“, jinak pořadí „#3“ (komponenta nejvyšší úrovně). */
export function instanceRef(doc: CadDoc, c: AsmComponent): string {
  return c.alias ? `[${c.alias}]` : `#${(doc.components ?? []).findIndex((x) => x.id === c.id) + 1}`;
}
/**
 * Jednoznačný klíč instance pro strojové výstupy (window.mcad.motion): název, když je v sestavě jediný; jinak „název [K3]“
 * (přezdívka) nebo „název #3“ (pořadí) – stejné názvy se nesmí slít do jednoho záznamu.
 */
export function instanceKey(doc: CadDoc, id: string): string {
  const comps = doc.components ?? [];
  const c = comps.find((x) => x.id === id);
  if (!c) return id;
  return comps.filter((x) => x.name === c.name).length > 1 ? `${c.name} ${instanceRef(doc, c)}` : c.name;
}
/** Kopie komponenty (duplikovat, pole, zrcadlit): nové id, BEZ přezdívky – přezdívka musí zůstat jednoznačná. */
export function componentCopy(c: AsmComponent, patch: Partial<AsmComponent> = {}): AsmComponent {
  const { alias: _alias, pattern: _pattern, hose: _hose, ...rest } = c; // ani příslušnost k poli: kopie do pole nepatří; kopie hadice mezi přípojkami nevede
  void _hose;
  void _alias;
  void _pattern;
  return { ...rest, id: uid(), ...patch };
}
/**
 * Sestava bez komponent `ids`: zmizí i definice pružin, které na nich dosedaly (pružina zůstane ve volné délce) – jinak by
 * pružina držela starou délku a stav by hlásil ✓. B116 (vlna 24): odeberou se i vazby, které na odebrané komponenty odkazují
 * (kterýkoli z odkazů a–d) – dřív v panelu zůstala vazba „? → …“ se stavem „plocha nenalezena“ a uložila se do souboru.
 */
export function removeComponents(doc: CadDoc, ids: Iterable<string>): { doc: CadDoc; springs: string[] } {
  const gone = new Set(ids);
  const springs: string[] = [];
  const components = (doc.components ?? [])
    .filter((c) => !gone.has(c.id))
    .map((c) => {
      if (!c.spring || (!gone.has(c.spring.a.compId) && !gone.has(c.spring.b.compId))) return c;
      springs.push(c.name);
      const { spring: _s, ...rest } = c;
      void _s;
      return rest;
    });
  const refsGone = (m: Mate) => [m.a, m.b, m.c, m.d].some((r) => r && gone.has(r.compId));
  const mates = doc.mates?.filter((m) => !refsGone(m));
  // odebraný vzor pole (MO28-95): zadání převezme první zbylý kus, ať pole jde dál upravit
  for (const c of doc.components ?? []) {
    const def = gone.has(c.id) ? c.pattern?.def : undefined;
    const heir = def ? components.findIndex((x) => x.pattern?.id === c.pattern!.id) : -1;
    if (heir >= 0) components[heir] = { ...components[heir], pattern: { id: c.pattern!.id, def } };
  }
  return { doc: { ...doc, components, ...(mates ? { mates } : {}) }, springs };
}

/** Název zdroje komponenty (název vloženého dílu / podsestavy, u souboru název souboru) – název řádku kusovníku, když se instance jmenují různě. */
/** B10a: název položky kusovníku – název dílu (zdroje), jen bez něj název instance */
export function bomItemName(c: AsmComponent): string {
  return sourceName(c.source) || c.name;
}

export function sourceName(s: ComponentSource): string {
  return (s.kind === "file" ? s.fileName.replace(/\.[^.]+$/, "") : s.doc.name)?.trim() ?? "";
}

/**
 * Řádky kusovníku podle ZDROJE (stejný vložený díl – obsah, název dílu a materiál – → jeden řádek, počty se sčítají), bez ohledu na
 * názvy a přezdívky instancí: přejmenovaná instance („… -1“) řádek nerozdělí (B15). Různá čísla výkresu (komponenta / vlastnosti
 * dílu) jsou různé položky. Název řádku = název dílu (zdroje) – B10a: název instance je jen přezdívka umístění; instance
 * bez pojmenovaného dílu (vložený soubor bez názvu) dá svůj název.
 */
function aggregate(comps: { c: AsmComponent; n: number; /** sestava, ve které díl je */ all?: AsmComponent[] }[], info: BomInfo, level: number): BomRow[] {
  const rows = new Map<string, BomRow>();
  const seen: KeyMemo = new Map();
  // tisíce výskytů téhož dílu s týmiž údaji = tentýž řádek, aniž by se jeho druh a klíč skládaly znovu (VE28-02)
  const same = new Map<unknown, Map<string, BomRow>>();
  for (const { c, n, all } of comps) {
    const src = c.source.kind === "file" ? c.source.data : c.source.doc;
    const own = `${c.source.kind === "file" ? `${c.source.format}|${c.source.fileName}` : ""}|${c.number ?? ""}|${c.group ?? ""}|${c.material ?? ""}|${c.density ?? ""}|${c.massEach ?? ""}|${c.supply ? JSON.stringify(c.supply) : ""}|${sourceName(c.source) ? "" : c.name}`;
    let bySrc = same.get(src);
    if (!bySrc) same.set(src, (bySrc = new Map()));
    const hit = bySrc.get(own);
    if (hit) {
      hit.qty += n;
      hit.ids.push(c.id);
      continue;
    }
    // číslo výkresu: z komponenty, jinak z vlastností vloženého dílu (props.number) – ať se do kusovníku dostane
    const number = c.number?.trim() || (c.source.kind === "part" ? c.source.doc.props?.number?.trim() : undefined) || undefined;
    // zdroj = obsah dílu (sourceKey) + jeho název a materiál – dva různé díly se stejnou geometrií zůstanou dvě položky
    const mat = c.source.kind === "part" ? `${c.source.doc.material ?? ""}/${c.source.doc.materialName ?? ""}${massSig(c.source.doc)}` : `${c.material ?? ""}${massSig(c)}`;
    // druh položky a údaje normálie / nákupu (bom-model.ts) – jiný druh nebo katalog = jiná položka
    const s = supplyOf(c);
    // kolo 18 (NS18-04): normálie s označením = jedna položka (každé `normálie M8x30` je nový dokument s jinými id prvků)
    const key = `${(s.kind === "standard" || (s.kind === "buy" && c.source.kind === "part" && c.source.doc.supply?.catalog === number)) && number && c.source.kind === "part" ? `std:${number}` : sourceKey(c.source, 0, seen)}|${sourceName(c.source)}|${mat}|${number ?? ""}|${s.kind}|${s.catalog ?? ""}|${s.vendor ?? ""}`;
    const r = rows.get(key);
    if (r) {
      r.qty += n;
      r.ids.push(c.id);
      bySrc.set(own, r);
      // B10a: položka kusovníku = díl (název dílu), ne název instance – přejmenovaná instance položku nepřejmenuje
    } else {
      const i = compInfo(c, info);
      const sup: Partial<BomRow> = c.source.kind === "asm" ? {} : { kind: s.kind, ...(s.standard ? { standard: s.standard } : {}), ...(s.size ? { size: s.size } : {}), ...(s.grade ? { grade: s.grade } : {}), ...(s.catalog ? { catalog: s.catalog } : {}), ...(s.vendor ? { vendor: s.vendor } : {}) };
      const more = all ? insideMass(all, c.id, info) : 0;
      const row: BomRow = { pos: 0, name: bomItemName(c), number, qty: n, material: i.material, massKg: more && i.massKg !== undefined ? i.massKg + more : i.massKg, group: c.source.kind === "asm" ? (c.group ?? "Podsestavy") : c.group, ids: [c.id], level, assembly: c.source.kind === "asm" || undefined, ...sup, ...(i.noDesignation ? { noDesignation: true } : {}) };
      rows.set(key, row);
      bySrc.set(own, row);
    }
  }
  return [...rows.values()].sort(byGroup);
}

/** bez částí koupených celků (pístnice válce, PN28-01): patří do řádku celku, dokud je celek v sestavě */
function whole(comps: AsmComponent[]): AsmComponent[] {
  if (!comps.some((c) => c.inside)) return comps;
  const ids = new Set(comps.map((c) => c.id));
  return comps.filter((c) => !c.inside || !ids.has(c.inside));
}
/** hmotnost částí, které ke koupenému celku patří (kopie pístnice se nepočítá dvakrát) */
function insideMass(comps: AsmComponent[], id: string, info: BomInfo): number {
  const kids = new Map(comps.filter((c) => c.inside === id).map((c) => [sourceName(c.source), c]));
  return [...kids.values()].reduce((a, c) => a + (compInfo(c, info).massKg ?? 0), 0);
}

/**
 * Kusovník sestavy.
 * • výchozí (plochý): jen díly, podsestavy se rozloží a počty se násobí,
 * • `structured`: podsestavy jako samostatné řádky a pod nimi jejich díly (`level` 1, 2…, počty na 1 ks podsestavy).
 */
export function computeBom(asm: CadDoc, info: BomInfo, opts: { structured?: boolean } = {}): BomRow[] {
  let list: BomRow[];
  if (!opts.structured) {
    const leafs: { c: AsmComponent; n: number; all?: AsmComponent[] }[] = [];
    const walk = (doc: CadDoc, depth: number) => {
      if (depth > MAX_DEPTH) return;
      const all = doc.components ?? [];
      for (const c of whole(all)) {
        if (c.source.kind === "asm") walk(c.source.doc, depth + 1);
        else leafs.push({ c, n: 1, all });
      }
    };
    walk(asm, 0);
    list = aggregate(leafs, info, 0);
  } else {
    list = [];
    const up = new Map<BomRow, BomRow>(); // díl podsestavy → řádek podsestavy (sloupec Nadřazená pozice, RPL-N-BOM-STRUKT)
    const walk = (doc: CadDoc, level: number, parent?: BomRow) => {
      if (level > MAX_DEPTH) return;
      for (const row of aggregate(whole(doc.components ?? []).map((c) => ({ c, n: 1, all: doc.components })), info, level)) {
        list.push(row);
        if (parent) up.set(row, parent);
        const c = (doc.components ?? []).find((x) => x.id === row.ids[0]);
        if (c?.source.kind === "asm") walk(c.source.doc, level + 1, row);
      }
    };
    walk(asm, 0);
    list.forEach((r, i) => (r.pos = i + 1));
    for (const [r, p] of up) r.parent = p.pos;
    return list;
  }
  list.forEach((r, i) => (r.pos = i + 1));
  return list;
}

// ---------------- podsestavy ----------------

export const MAX_DEPTH = 16;

/** Složení umístění: rodič ∘ dítě (dítě je v souřadnicích rodiče). */
export function composePlacement(parent: Placement, child: Placement): Placement {
  const Rp = rotMatrix(parent.rotation);
  const R = mul3(Rp, rotMatrix(child.rotation));
  const t = apply3(Rp, child.position);
  return {
    position: [t[0] + parent.position[0], t[1] + parent.position[1], t[2] + parent.position[2]].map((v) => Math.round(v * 1e9) / 1e9) as Vec3,
    rotation: eulerXYZ(R),
  };
}

/** Inverze umístění. */
export function invertPlacement(p: Placement): Placement {
  const R = rotMatrix(p.rotation);
  const Rt: Mat3 = [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]];
  const t = apply3(Rt, p.position);
  return { position: [-t[0], -t[1], -t[2]], rotation: eulerXYZ(Rt) };
}

export type FlatComponent = {
  /** listová komponenta (díl nebo soubor) */
  comp: AsmComponent;
  /** cesta id od hlavní sestavy (path[0] = komponenta nejvyšší úrovně) */
  path: string[];
  /** světové umístění */
  placement: Placement;
  /** matice 4×4 po sloupcích (three.js) */
  matrix: number[];
  key: string;
  /** skrytá kvůli skryté nadřazené podsestavě */
  hidden: boolean;
};

/** Rozloží sestavu na listové komponenty se světovým umístěním (rekurzivně přes podsestavy, max. 16 úrovní). */
export function flattenAssembly(doc: CadDoc): FlatComponent[] {
  const out: FlatComponent[] = [];
  const seen: KeyMemo = new Map();
  const walk = (d: CadDoc, parent: Placement | null, path: string[], hidden: boolean, depth: number) => {
    if (depth > MAX_DEPTH) return;
    for (const c0 of d.components ?? []) {
      const c = springEffective(c0); // pružina v aktuální délce (přesný díl, začátek na dosedací ploše) – cad/asm-spring-geom.ts
      const pl = parent ? composePlacement(parent, c.placement) : c.placement;
      const h = hidden || !!c.hidden;
      if (c.source.kind === "asm") walk(c.source.doc, pl, [...path, c.id], h, depth + 1);
      else out.push({ comp: c, path: [...path, c.id], placement: pl, matrix: placementMatrix(pl), key: sourceKey(c.source, 0, seen), hidden: h });
    }
  };
  walk(doc, null, [], false, 0);
  return out;
}

const mateRefs = (m: Mate) => [m.a, m.b, m.c, m.d].filter((r): r is MateRef => !!r);
const mapRefs = (m: Mate, f: (r: MateRef) => MateRef): Mate => ({ ...m, a: f(m.a), b: f(m.b), ...(m.c ? { c: f(m.c) } : {}), ...(m.d ? { d: f(m.d) } : {}) });
/**
 * B131 (vlna 24): vazby při seskupení komponent `picked` do podsestavy `subId`. Vazba jen mezi seskupenými (ne Ukotvit) jde DO
 * podsestavy (id komponent zůstanou); vazba, která vede na seskupenou komponentu zvenku (i Ukotvit), dostane odkaz přes podsestavu
 * (`compId` = podsestava, `leaf` = cesta „podsestava/komponenta/…“) – dřív odkazovala na id, které na hlavní úrovni už není.
 */
export function matesIntoSub(mates: Mate[] | undefined, picked: Set<string>, subId: string): { outer: Mate[]; inner: Mate[] } {
  const outer: Mate[] = [];
  const inner: Mate[] = [];
  for (const m of mates ?? []) {
    const rs = mateRefs(m);
    if (m.type !== "fixed" && rs.length && rs.every((r) => picked.has(r.compId))) inner.push(m);
    else if (!rs.some((r) => picked.has(r.compId))) outer.push(m);
    else outer.push(mapRefs(m, (r) => (picked.has(r.compId) ? { ...r, compId: subId, leaf: `${subId}/${r.leaf ?? r.compId}` } : r)));
  }
  return { outer, inner };
}
/**
 * Opak `matesIntoSub` při rozpuštění podsestavy `sub`: vazby rodiče přes podsestavu vedou znovu na její komponenty (`ids` = staré id
 * komponenty → nové), vnitřní vazby podsestavy se přesunou o úroveň výš.
 */
export function matesFromSub(mates: Mate[] | undefined, sub: AsmComponent, ids: Map<string, string>): Mate[] {
  const inner = sub.source.kind === "asm" ? (sub.source.doc.mates ?? []) : [];
  const first = [...ids.values()][0];
  const up = (r: MateRef): MateRef => {
    if (r.compId === sub.id) {
      const rest = (r.leaf ?? "").split("/").slice(1);
      const top = rest[0] ? (ids.get(rest[0]) ?? rest[0]) : first;
      const { leaf: _l, ...base } = r;
      void _l;
      return { ...base, compId: top, ...(rest.length > 1 ? { leaf: [top, ...rest.slice(1)].join("/") } : {}) };
    }
    return r;
  };
  const lift = (r: MateRef): MateRef => {
    const top = ids.get(r.compId) ?? r.compId;
    const rest = (r.leaf ?? "").split("/").slice(1);
    const { leaf: _l, ...base } = r;
    void _l;
    return { ...base, compId: top, ...(r.leaf && rest.length ? { leaf: [top, ...rest].join("/") } : {}) };
  };
  return [...(mates ?? []).map((m) => (mateRefs(m).some((r) => r.compId === sub.id) ? mapRefs(m, up) : m)), ...inner.map((m) => mapRefs(m, lift))];
}

/** Z vybraných komponent (nejvyšší úrovně) udělá podsestavu; světové polohy zůstanou zachovány. */
export function makeSubassembly(asm: CadDoc, compIds: string[], name = "Podsestava"): { doc: CadDoc; id: string } {
  const comps = asm.components ?? [];
  const picked = comps.filter((c) => compIds.includes(c.id));
  if (!picked.length) throw new Error(tr("Vyberte komponenty pro podsestavu."));
  const id = uid();
  const mm = matesIntoSub(asm.mates, new Set(picked.map((c) => c.id)), id);
  const sub: CadDoc = { ...emptyAssembly(name), components: picked.map((c) => ({ ...c, fixed: false })), ...(mm.inner.length ? { mates: mm.inner } : {}) };
  const comp: AsmComponent = { id, name, source: { kind: "asm", doc: sub }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] }, group: "Podsestavy", ...(picked.some((c) => c.fixed) ? { fixed: true } : {}) };
  const first = comps.findIndex((c) => compIds.includes(c.id));
  const rest = comps.filter((c) => !compIds.includes(c.id));
  rest.splice(Math.min(first, rest.length), 0, comp);
  return { doc: { ...asm, components: rest, ...(asm.mates ? { mates: mm.outer } : {}) }, id };
}

/** pole komponent přenesené o úroveň výš: osa, střed a směr se otočí a posunou s podsestavou */
export function movedPattern(p: NonNullable<AsmComponent["pattern"]>, id: string, by: Placement): NonNullable<AsmComponent["pattern"]> {
  if (!p.def) return { id };
  const R = rotMatrix(by.rotation);
  const d = p.def;
  return { id, def: d.kind === "linear" ? { ...d, direction: apply3(R, d.direction) } : { ...d, axis: apply3(R, axisVec(d.axis)), center: composePlacement(by, { position: d.center, rotation: [0, 0, 0] }).position } };
}

/** Rozpustí podsestavu – její komponenty se přesunou o úroveň výš se zachovanou světovou polohou. */
export function dissolveSubassembly(asm: CadDoc, compId: string): CadDoc {
  const comps = asm.components ?? [];
  const i = comps.findIndex((c) => c.id === compId);
  const c = comps[i];
  if (!c || c.source.kind !== "asm") throw new Error(tr("Vybraná komponenta není podsestava."));
  const ids = new Map<string, string>();
  const patterns = new Map<string, string>(); // dvě rozpuštěné stejné podsestavy nesmí mít společné pole (MO28-95)
  const children = (c.source.doc.components ?? []).map((ch) => {
    const id = uid();
    ids.set(ch.id, id);
    if (ch.pattern && !patterns.has(ch.pattern.id)) patterns.set(ch.pattern.id, uid());
    return { ...ch, id, placement: composePlacement(c.placement, ch.placement), hidden: ch.hidden || c.hidden, ...(ch.pattern ? { pattern: movedPattern(ch.pattern, patterns.get(ch.pattern.id)!, c.placement) } : {}) };
  });
  const next = [...comps];
  next.splice(i, 1, ...children);
  const mates = matesFromSub(asm.mates, c, ids); // B131: vazby přes podsestavu a vnitřní vazby o úroveň výš
  return { ...asm, components: next, ...(mates.length || asm.mates ? { mates } : {}) };
}

/**
 * Dokument uvnitř sestavy: geometrie a údaje dílu bez zakázky (zadání, deník příkazů). Zakázku vede sestava; díl otevřený
 * v téže relaci ji převzal taky a každý vložený šroub pak nesl další kopii celého zadání.
 */
export function embedded(doc: CadDoc, kind: "part" | "assembly", hostJob?: string): CadDoc {
  const job = (doc as CadDoc & { job?: { id?: string } }).job;
  // vlastní deník podsestavy je její doklad původu (MG27-03) – nechat; převzatou zakázku hostitele a deník dílu zahodit (bloat)
  const keep = kind === "assembly" && !!job && job.id !== hostJob;
  const nextHost = keep ? job!.id : hostJob;
  const comps = kind !== "part" ? doc.components?.map((c) => (c.source.kind !== "file" && ("job" in c.source.doc || "autoJob" in c.source.doc) ? { ...c, source: { ...c.source, doc: embedded(c.source.doc, c.source.kind === "asm" ? "assembly" : "part", nextHost) } } : c)) : undefined;
  const { autoJob: _auto, ...own } = doc; // deník CLI patří dokumentu v záložce, ne kopii
  const base = keep ? own : (() => { const { job: _job, ...rest } = own as CadDoc & { job?: unknown }; return rest; })();
  return { ...base, kind, ...(comps ? { components: comps } : {}) };
}

/** Vloží sestavu jako podsestavu (komponentu). */
export function asmComponent(doc: CadDoc, placement: Partial<Placement> = {}, extra: Partial<AsmComponent> = {}, hostJob?: string): AsmComponent {
  return {
    id: uid(),
    name: doc.name,
    source: { kind: "asm", doc: embedded(doc, "assembly", hostJob) },
    placement: { position: placement.position ?? [0, 0, 0], rotation: placement.rotation ?? [0, 0, 0] },
    group: "Podsestavy",
    ...extra,
  };
}

/** Kusovník sestavy jako CSV – společný zapisovač s kusovníkem výkresu (bom-model.ts `bomCsvText`: oddíly, druh, desetinný oddělovač jazyka). */
export function bomCsv(rows: BomRow[]): string {
  return bomCsvText(rows, groupLabel);
}

// ---------------- sestava ----------------

export function emptyAssembly(name = tr("Nová sestava")): CadDoc {
  return { ...emptyDoc(name), kind: "assembly", components: [] };
}

export function partComponent(doc: CadDoc, placement: Partial<Placement> = {}, extra: Partial<AsmComponent> = {}, hostJob?: string): AsmComponent {
  return {
    id: uid(),
    name: doc.name,
    source: { kind: "part", doc: embedded(doc, "part", hostJob) },
    placement: { position: placement.position ?? [0, 0, 0], rotation: placement.rotation ?? [0, 0, 0] },
    ...extra,
  };
}

/** Posun komponent pro rozložený pohled (od středu sestavy, násobek vzdálenosti). */
export function explodeOffset(center: Vec3, compCenter: Vec3, factor: number, axis: "radial" | "Z" = "radial"): Vec3 {
  if (axis === "Z") return [0, 0, (compCenter[2] - center[2]) * factor];
  return [(compCenter[0] - center[0]) * factor, (compCenter[1] - center[1]) * factor, (compCenter[2] - center[2]) * factor];
}

// ---------------- normálie (parametrické díly) ----------------

const sk = (id: string, name: string, plane: Extract<Feature, { type: "sketch" }>["plane"], entities: Extract<Feature, { type: "sketch" }>["entities"]): Feature => ({ id, name, type: "sketch", plane, entities });
const part = (name: string, material: string, features: Feature[], number?: string): CadDoc => ({ ...emptyDoc(name), material, features, kind: "part", props: number ? { number } : undefined });
/** normálie generátoru (šroub, podložka, matice, kolík, pružina, vodicí sloupek / pouzdro, vyhazovač, středicí kroužek) – druh v kusovníku */
const stdPart = (name: string, material: string, features: Feature[], number?: string): CadDoc => ({ ...part(name, material, features, number), supply: { kind: "standard" } });

/** Válcový imbusový šroub ISO 4762 (zjednodušený, bez závitu). */
export const ISO4762: Record<string, { k: number; dk: number; s: number; t: number }> = {
  M4: { k: 4, dk: 7, s: 3, t: 2 },
  M5: { k: 5, dk: 8.5, s: 4, t: 2.5 },
  M6: { k: 6, dk: 10, s: 5, t: 3 },
  M8: { k: 8, dk: 13, s: 6, t: 4 },
  M10: { k: 10, dk: 16, s: 8, t: 5 },
  M12: { k: 12, dk: 18, s: 10, t: 6 },
  M16: { k: 16, dk: 24, s: 14, t: 8 },
  M20: { k: 20, dk: 30, s: 17, t: 10 },
};

export function screwISO4762(size: keyof typeof ISO4762 | string, length: number): CadDoc {
  const d = Number(String(size).replace(/\D/g, "")) || 8;
  const g = ISO4762[size as string] ?? ISO4762.M8;
  const hex = uid();
  const c = Math.max(0.3, d * 0.08);
  // hlava se srazí dřív, než se přidá dřík: sražení všech hran by jinak srazilo i vydutou hranu dřík–hlava a pod hlavou by
  // vznikl prstenec (Ø d + 2c), který se v průchozí díře / podložce vždy protne se sevřeným dílem (rozhodnutí 15.9)
  return stdPart(tr("Šroub {0}×{1}", size, length), "ocel", [
    { id: uid(), name: "Hlava", type: "cylinder", radius: g.dk / 2, height: g.k, position: [0, 0, 0], axis: "Z", mode: "new" },
    sk(hex, tr("Šestihran"), { kind: "base", name: "XY", offset: g.k }, [{ id: uid(), type: "polygon", cx: 0, cy: 0, r: g.s / Math.sqrt(3), sides: 6, angle: 0 }]),
    { id: uid(), name: "Imbus", type: "extrude", sketchId: hex, distance: g.t, symmetric: false, reverse: true, mode: "cut" },
    { id: uid(), name: "Sražení", type: "chamfer", distance: c, edges: "all" },
    { id: uid(), name: "Dřík", type: "cylinder", radius: d / 2, height: length - c, position: [0, 0, -length + c], axis: "Z", mode: "add" },
    { id: uid(), name: "Sražení konce", type: "cone", radius1: d / 2 - c, radius2: d / 2, height: c, position: [0, 0, -length], axis: "Z", mode: "add" },
  ], tr("ISO 4762 – {0}×{1} – 12.9", size, length));
}

/** DIN 912 = ISO 4762 (válcový šroub s vnitřním šestihranem). */
export function screwDIN912(size: string, length: number): CadDoc {
  const d = screwISO4762(size, length);
  return { ...d, props: { number: `DIN 912 – ${size}×${length} – 12.9` } };
}

/** Podložka ISO 7089 (normální řada) – d1 / d2 / h. */
export const ISO7089: Record<string, [number, number, number]> = {
  M3: [3.2, 7, 0.5],
  M4: [4.3, 9, 0.8],
  M5: [5.3, 10, 1],
  M6: [6.4, 12, 1.6],
  M8: [8.4, 16, 1.6],
  M10: [10.5, 20, 2],
  M12: [13, 24, 2.5],
  M16: [17, 30, 3],
  M20: [21, 37, 3],
  M24: [25, 44, 4],
};

export function washerISO7089(size: string): CadDoc {
  const [d1, d2, h] = ISO7089[size] ?? ISO7089.M8;
  return stdPart(tr("Podložka {0}", size), "ocel", [{ id: uid(), name: "Podložka", type: "tube", outer: d2, inner: d1, height: h, position: [0, 0, 0], axis: "Z", mode: "new" }], tr("ISO 7089 – {0} – 200 HV", size));
}

/** Šestihranná matice ISO 4032 – s (otvor klíče) / m (výška). */
export const ISO4032: Record<string, [number, number]> = {
  M3: [5.5, 2.4],
  M4: [7, 3.2],
  M5: [8, 4.7],
  M6: [10, 5.2],
  M8: [13, 6.8],
  M10: [16, 8.4],
  M12: [18, 10.8],
  M16: [24, 14.8],
  M20: [30, 18],
  M24: [36, 21.5],
};

export function nutISO4032(size: string): CadDoc {
  const [sw, m] = ISO4032[size] ?? ISO4032.M8;
  const d = Number(String(size).replace(/[^\d.]/g, "")) || 8;
  const hex = uid();
  return stdPart(tr("Matice {0}", size), "ocel", [
    sk(hex, tr("Šestihran"), { kind: "base", name: "XY", offset: 0 }, [{ id: uid(), type: "polygon", cx: 0, cy: 0, r: sw / Math.sqrt(3), sides: 6, angle: 0 }]),
    { id: uid(), name: "Tělo", type: "extrude", sketchId: hex, distance: m, symmetric: false, reverse: false, mode: "new" },
    { id: uid(), name: "Závit", type: "hole", position: [0, 0, m], axis: "Z", flip: false, diameter: d * 0.85, depth: 0, cbDiameter: 0, cbDepth: 0, kind: "tapped", thread: size },
  ], tr("ISO 4032 – {0} – 8", size));
}

/** Válcový kolík ISO 8734 (kalený). */
export function dowelISO8734(d: number, length: number): CadDoc {
  return stdPart(tr("Kolík Ø{0}×{1}", d, length), "ocel", [
    { id: uid(), name: "Kolík", type: "cylinder", radius: d / 2, height: length, position: [0, 0, 0], axis: "Z", mode: "new" },
    { id: uid(), name: "Sražení", type: "chamfer", distance: Math.max(0.2, d * 0.1), edges: "all" },
  ], tr("ISO 8734 – Ø{0}×{1} – A", d, length));
}

/** Tlačná pružina (konce bez broušení) – průměr pružiny D, drát d, volná délka L0, počet činných závitů n. */
export function compressionSpring(D: number, wire: number, freeLength: number, turns: number): CadDoc {
  return stdPart(tr("Pružina tlačná {0}×{1}×{2}", D, wire, freeLength), "ocel", [
    { id: uid(), name: "Pružina", type: "spring", radius: D / 2, pitch: freeLength / turns, turns, wire, position: [0, 0, 0], axis: "Z", mode: "new" },
  ], tr("Pružina tlačná D{0} d{1} L0={2}", D, wire, freeLength));
}

/** Vodicí sloupek (typ s osazením, jako HASCO Z00 / Meusburger E1000 – zjednodušeně). */
export function guidePillar(d: number, length: number, collar = 8): CadDoc {
  return stdPart(tr("Vodicí sloupek Ø{0}×{1}", d, length), "1.7131", [
    { id: uid(), name: "Dřík", type: "cylinder", radius: d / 2, height: length, position: [0, 0, 0], axis: "Z", mode: "new" },
    // QA3-B119: náběh jen na dříku (před límcem) – sražení „všech hran“ až po límci přidalo materiál do vyduté hrany dřík–límec
    { id: uid(), name: "Náběh", type: "chamfer", distance: 1, edges: "all" },
    { id: uid(), name: "Límec", type: "cylinder", radius: d / 2 + 4, height: collar, position: [0, 0, 0], axis: "Z", mode: "add" },
  ], tr("Vodicí sloupek Ø{0}×{1}", d, length));
}

/** Vodicí pouzdro s límcem. */
export function guideBush(d: number, length: number, collar = 8): CadDoc {
  return stdPart(tr("Vodicí pouzdro Ø{0}×{1}", d, length), "1.7131", [
    { id: uid(), name: "Tělo", type: "tube", outer: d + 8, inner: d, height: length, position: [0, 0, 0], axis: "Z", mode: "new" },
    { id: uid(), name: "Límec", type: "tube", outer: d + 16, inner: d, height: collar, position: [0, 0, length - collar], axis: "Z", mode: "add" },
  ], tr("Vodicí pouzdro Ø{0}×{1}", d, length));
}

/** Vyhazovač s válcovou hlavou (DIN ISO 8694 / 6751 – zjednodušeně). */
/** výška hlavy vyhazovače (ejectorPin) */
export const ejectorHeadH = (d: number) => (d <= 6 ? 3 : 5);
export function ejectorPin(d: number, length: number): CadDoc {
  const dh = d <= 3 ? d + 3 : d <= 6 ? d + 4 : d + 6;
  const kh = ejectorHeadH(d);
  return stdPart(tr("Vyhazovač Ø{0}×{1}", d, length), "1.2516", [
    { id: uid(), name: "Hlava", type: "cylinder", radius: dh / 2, height: kh, position: [0, 0, 0], axis: "Z", mode: "new" },
    { id: uid(), name: "Dřík", type: "cylinder", radius: d / 2, height: length, position: [0, 0, kh], axis: "Z", mode: "add" },
  ], tr("ISO 8694 – Ø{0}×{1}", d, length));
}

/** Středicí kroužek. */
export function locatingRing(d = 100, h = 10): CadDoc {
  return stdPart(tr("Středicí kroužek Ø{0}", d), "ocel", [
    { id: uid(), name: "Kroužek", type: "tube", outer: d, inner: 36, height: h, position: [0, 0, 0], axis: "Z", mode: "new" },
    { id: uid(), name: "Sražení", type: "chamfer", distance: 1, edges: "all" },
  ], tr("Středicí kroužek Ø{0}", d));
}

// ---------------- rám formy ----------------

export type MoldBaseParams = {
  width: number; // X
  length: number; // Y
  clamp: number; // upínací desky
  aPlate: number; // tvarová deska pevná
  bPlate: number; // tvarová deska pohyblivá
  support: number; // opěrná deska
  spacer: number; // výška rozpěrek
  spacerWidth: number;
  ejector: number; // vyhazovací deska
  retainer: number; // kotevní deska vyhazovačů
  pillar: number; // průměr vodicích sloupků
  cavity: { w: number; l: number; depth: number } | null; // dutina v desce A
  material: string;
};

export const defaultMoldBase: MoldBaseParams = {
  width: 296,
  length: 346,
  clamp: 27,
  aPlate: 56,
  bPlate: 56,
  support: 36,
  spacer: 96,
  spacerWidth: 56,
  ejector: 22,
  retainer: 17,
  pillar: 24,
  cavity: { w: 140, l: 180, depth: 30 },
  material: "1.2311",
};

type PlateHole = { x: number; y: number; d: number; cb?: [number, number]; bottom?: boolean; tap?: { thread: string; depth: number } };
function plate(name: string, w: number, l: number, t: number, holes: PlateHole[], material: string, extra: Feature[] = [], number?: string): CadDoc {
  const f: Feature[] = [{ id: uid(), name: "Deska", type: "box", size: [w, l, t], position: [0, 0, t / 2], centered: true, mode: "new" }];
  for (const h of holes)
    f.push(
      h.tap
        ? { id: uid(), name: `Závit ${h.tap.thread}`, type: "hole", position: [h.x, h.y, h.bottom ? 0 : t], axis: "Z", flip: !!h.bottom, diameter: h.d, depth: h.tap.depth, cbDiameter: 0, cbDepth: 0, kind: "tapped", thread: h.tap.thread, threadDepth: h.tap.depth - 2 }
        : { id: uid(), name: `Díra Ø${h.d}`, type: "hole", position: [h.x, h.y, h.bottom ? 0 : t], axis: "Z", flip: !!h.bottom, diameter: h.d, depth: 0, cbDiameter: h.cb?.[0] ?? 0, cbDepth: h.cb?.[1] ?? 0, kind: h.cb ? "counterbore" : "simple" },
    );
  f.push(...extra);
  // QA3-B119: sražení jen vnějších hran desky (hned po kvádru) – „všechny hrany“ až po dírách „sražením“ vydutých hran
  // zahloubení přidaly materiál pod límec pouzdra / hlavu šroubu
  f.splice(1, 0, { id: uid(), name: "Sražení hran", type: "chamfer", distance: 1, edges: "all" });
  return part(name, material, f, number);
}

/**
 * QA3-B120: neplatné zadání rámu formy (stejná pravidla jako příkaz „rám formy“) – průvodce je ukáže a nedovolí vytvořit,
 * `moldBase` s ním skončí chybou (dřív deska A tiše bez kapsy a sestava bez upozornění).
 */
/** QA3-U156: uložené parametry rámu formy ze sestavy (null = sestava není z generátoru rámu) */
export function moldParamsOf(doc: CadDoc | null | undefined): MoldBaseParams | null {
  const g = doc?.generator;
  if (!g || g.kind !== "moldBase") return null;
  return { ...defaultMoldBase, ...(g.params as Partial<MoldBaseParams>) };
}

export function moldBaseIssues(p: MoldBaseParams): string[] {
  const out: string[] = [];
  if (!(p.width >= 100) || !(p.length >= 100)) out.push(tr("Šířka a délka rámu musí být alespoň 100 mm."));
  // VER6-RAM-VODITKA: paket ≥ 22 mm – dva vyhazovače vedle sebe (zahloubení hlav Ø11 se neslijí, hlavy Ø10 do sebe nenarazí)
  if (2 * p.spacerWidth + 26 > p.width) out.push(tr("Rozpěrky ({0} mm) jsou na šířku {1} mm příliš široké – vyhazovací paket se mezi ně nevejde.", p.spacerWidth, p.width));
  if (p.cavity) {
    const cv = p.cavity;
    if (!(cv.w > 0 && cv.l > 0 && cv.depth > 0)) out.push(tr("Dutina potřebuje tři kladné rozměry (Kapsa X, Kapsa Y, Hloubka) – zadejte je, nebo dutinu vypněte."));
    else if (cv.w >= p.width || cv.l >= p.length || cv.depth >= p.aPlate) out.push(tr("Dutina {0}×{1}×{2} se nevejde do desky A {3}×{4}×{5}.", cv.w, cv.l, cv.depth, p.width, p.length, p.aPlate));
  }
  // VER6-RAM-VODITKA: jedno pravidlo s textem `rám formy` (agent-asm.ts)
  const g = p.width >= 100 && p.length >= 100 && p.pillar > 0 ? moldGuideIssue(p) : null;
  if (g) out.push(`${g.charAt(0).toLocaleUpperCase()}${g.slice(1)}.`);
  return out;
}

/** velikosti rámu v průvodci (šířka × délka) – katalog, nad kterým test ověřuje rám bez kolizí (VER6-RAM-VODITKA) */
export const MOLD_SIZES: readonly (readonly [number, number])[] = [
  [196, 196],
  [246, 246],
  [296, 296],
  [296, 346],
  [346, 396],
  [396, 446],
  [446, 546],
  [596, 696],
  [796, 996],
];

/** přesazení jednoho vodicího sloupku proti obrácené montáži (mm) */
const GUIDE_SHIFT = 6;
/**
 * VER6-RAM-VODITKA (vlna 24, kolo 10): nejmenší rozteč os vodicích pouzder – zahloubení Ø d+16,5 pro límec Ø d+16 v desce A
 * a mezi nimi stěna 2 mm. Dřív se rozteč nehlídala: rám 140×110 se sloupky Ø24 měl pouzdra 34 mm od sebe → límce Ø40 do sebe
 * (⚠ clash.real v kontrole sestavy).
 */
export const moldGuidePitchMin = (d: number) => d + 18.5;

/**
 * Rozvržení vodicích sloupků: „y“ = tři sloupky o 6 mm blíž ke středu v ose Y, čtvrtý ne (dosavadní rozvržení – katalogové
 * velikosti beze změny); „x“ = totéž v ose X, kde je na délku málo místa; null = pouzdra se do rámu nevejdou ani jedním způsobem.
 */
function moldGuidePlan(p: MoldBaseParams): { axis: "y" | "x"; ex: number; ey: number } | null {
  const inset = Math.max(p.pillar * 1.3, p.pillar / 2 + 20); // osa vodicích sloupků od okraje (min. 12 mm stěna u pouzdra)
  const ex = p.width / 2 - inset;
  const ey = p.length / 2 - inset;
  const s = moldGuidePitchMin(p.pillar) - 1e-9;
  if (2 * (ey - GUIDE_SHIFT) >= s && 2 * ex >= s) return { axis: "y", ex, ey };
  if (2 * (ex - GUIDE_SHIFT) >= s && 2 * ey >= s) return { axis: "x", ex, ey };
  return null;
}

/** osy vodicích sloupků rámu (jeden přesazený o 6 mm proti obrácené montáži) */
function moldGuides(p: MoldBaseParams): [number, number][] {
  const plan = moldGuidePlan(p);
  const inset = Math.max(p.pillar * 1.3, p.pillar / 2 + 20);
  const { axis, ex, ey } = plan ?? { axis: "y" as const, ex: p.width / 2 - inset, ey: p.length / 2 - inset };
  if (axis === "x")
    return [
      [-(ex - GUIDE_SHIFT), -ey],
      [ex - GUIDE_SHIFT, -ey],
      [-(ex - GUIDE_SHIFT), ey],
      [ex, ey], // posunutý sloupek – ochrana proti obrácené montáži
    ];
  return [
    [-ex, -(ey - GUIDE_SHIFT)],
    [ex, -(ey - GUIDE_SHIFT)],
    [-ex, ey - GUIDE_SHIFT],
    [ex, ey], // posunutý sloupek – ochrana proti obrácené montáži
  ];
}

/** osy vodicích sloupků (pro testy a kontrolu rozvržení) */
export const moldGuideAxes = (p: MoldBaseParams): [number, number][] => moldGuides(p);

/** největší sudý průměr sloupků (≥ 10, menší než zadaný), se kterým se pouzdra do rámu vejdou; 0 = žádný */
function moldGuideFit(p: MoldBaseParams): number {
  for (let d = Math.ceil(p.pillar / 2) * 2 - 2; d >= 10; d -= 2) if (moldGuidePlan({ ...p, pillar: d })) return d;
  return 0;
}

/**
 * VER6-RAM-VODITKA: pouzdra se do rámu nevejdou (null = vejdou) – jádro věty pro průvodce (moldBaseIssues) i text `rám formy`;
 * s ověřenou radou (největší menší sloupky, nebo větší rám).
 */
export function moldGuideIssue(p: MoldBaseParams): string | null {
  if (moldGuidePlan(p)) return null;
  const fit = moldGuideFit(p);
  const pitch = moldGuidePitchMin(p.pillar).toLocaleString(cadLocale(), { maximumFractionDigits: 1 });
  return fit
    ? tr("vodicí pouzdra Ø{0} (límec Ø{1}) se do rámu {2}×{3} nevejdou – osy by byly blíž než {4} mm a límce by do sebe narážely; vejdou se sloupky Ø{5} nebo větší rám", p.pillar, p.pillar + 16, p.width, p.length, pitch, fit)
    : tr("vodicí pouzdra Ø{0} (límec Ø{1}) se do rámu {2}×{3} nevejdou – osy by byly blíž než {4} mm a límce by do sebe narážely; zvětšete rám", p.pillar, p.pillar + 16, p.width, p.length, pitch);
}

/**
 * Šrouby upínací deska → opěrná deska v ose rozpěrek. QA3-B119: výchozí poloha ve čtvrtinách délky.
 * RPL-28_ram: u malého rámu (150×120, sloupky Ø24) padla čtvrtina délky do díry vodicího sloupku v opěrné desce –
 * závit M12 pak tělesem neprošel (⚠ „nástroj se s tělesem nepřekrývá“). Šroub se proto posune podél osy rozpěrky
 * na nejbližší polohu, kde závit Ø10,2 zůstane v plné desce (stěna ≥ 2 mm k díře sloupku), hlava Ø20 v upínací desce
 * ≥ 2 mm od okraje a šrouby od sebe ≥ 22 mm; obě rozpěrky jsou jeden díl, proto stejná poloha vlevo i vpravo.
 * Kde taková poloha není, šroub se nevloží (skipped) a text i průvodce to řeknou.
 */
export function moldScrewLayout(p: MoldBaseParams): { screws: [number, number][]; moved: number; skipped: number } {
  const screwX = p.width / 2 - p.spacerWidth / 2;
  const guides = moldGuides(p);
  const guideR = (p.pillar + 8.2) / 2;
  const wall = 2;
  const yMax = p.length / 2 - 10 - wall;
  const ys: number[] = [];
  const ok = (y: number) =>
    Math.abs(y) <= yMax + 1e-9 &&
    [-screwX, screwX].every((x) => guides.every(([gx, gy]) => Math.hypot(x - gx, y - gy) >= guideR + 5.1 + wall - 1e-9)) &&
    ys.every((v) => Math.abs(v - y) >= 20 + wall - 1e-9);
  let moved = 0;
  let skipped = 0;
  for (const y0 of [-p.length / 4, p.length / 4]) {
    const out = Math.sign(y0);
    let at: number | undefined;
    for (let d = 0; d <= p.length && at === undefined; d += 0.5) at = [y0 + out * d, y0 - out * d].find(ok);
    if (at === undefined) skipped += 2;
    else {
      if (at !== y0) moved += 2;
      ys.push(at);
    }
  }
  return { screws: ys.flatMap((y) => [[-screwX, y] as [number, number], [screwX, y] as [number, number]]), moved, skipped };
}

/**
 * VER6-RAM-VODITKA: osy vyhazovačů – výchozí (±šířka paketu/4, ±L/5); padne-li díra vyhazovače Ø6,5 do díry vodicího sloupku
 * (zahloubení Ø d+8,5 v desce B, stěna < 2 mm – úzký rám s úzkými rozpěrkami), vyhazovače se souměrně posunou na nejbližší
 * volné místo v kotevní desce (zahloubení hlavy Ø11 v desce, vyhazovače od sebe ≥ 11 mm).
 */
export function moldPinLayout(p: MoldBaseParams): { pins: [number, number][]; moved: boolean } {
  const ew = p.width - 2 * p.spacerWidth - 4;
  const guides = moldGuides(p);
  const clear = (x: number, y: number) =>
    [[-x, -y], [x, -y], [-x, y], [x, y]].every(([px, py]) => guides.every(([gx, gy]) => Math.hypot(px - gx, py - gy) >= (p.pillar + 8.5) / 2 + 6.5 / 2 + 2 - 1e-9));
  const four = (x: number, y: number): [number, number][] => [[-x, -y], [x, -y], [-x, y], [x, y]];
  const x0 = ew / 4;
  const y0 = p.length / 5;
  if (clear(x0, y0)) return { pins: four(x0, y0), moved: false };
  const xMax = ew / 2 - 5.5;
  const yMax = (p.length - 40) / 2 - 5.5;
  let best: [number, number] | null = null;
  let bestD = Infinity;
  for (let x = Math.min(x0, 5.5); x <= xMax + 1e-9; x += 0.5)
    for (let y = 5.5; y <= yMax + 1e-9; y += 0.5) {
      const d = Math.hypot(x - x0, y - y0);
      if (d < bestD && clear(x, y)) {
        best = [x, y];
        bestD = d;
      }
    }
  return best ? { pins: four(best[0], best[1]), moved: true } : { pins: four(x0, y0), moved: false };
}

/** Neblokující poznámky k rámu (poloha šroubů) – text „rám formy“ i průvodce. */
export function moldBaseNotes(p: MoldBaseParams): string[] {
  const s = moldScrewLayout(p);
  const out: string[] = [];
  const ys = [...new Set(s.screws.map(([, y]) => y.toLocaleString(cadLocale(), { maximumFractionDigits: 1 })))].join("; ");
  if (s.skipped) {
    // ověřená rada: největší menší sloupky, se kterými se vejdou všechny 4 šrouby
    let fit = 0;
    for (let d = Math.floor(p.pillar) - 2; d >= 10 && !fit; d -= 2) if (!moldScrewLayout({ ...p, pillar: d }).skipped) fit = d;
    out.push(
      fit
        ? tr("Šroubů M12 jen {0} ze 4 (Y {1}) – další se vedle vodicích sloupků Ø{2} na délku {3} mm nevejde; všechny 4 umožní sloupky {4} nebo delší rám.", s.screws.length, ys || "–", p.pillar, p.length, fit)
        : tr("Šroubů M12 jen {0} ze 4 (Y {1}) – další se vedle vodicích sloupků Ø{2} na délku {3} mm nevejde; všechny 4 umožní delší rám.", s.screws.length, ys || "–", p.pillar, p.length),
    );
  }
  else if (s.moved) out.push(tr("Šrouby M12 posunuty v ose rozpěrek na Y {0} – ve čtvrtinách délky by padly do díry vodicího sloupku Ø{1}.", ys, p.pillar));
  // VER6-RAM-VODITKA: krátký rám – přesazení proti obrácené montáži v ose X (v Y by límce pouzder narážely)
  const pl = moldPinLayout(p);
  if (pl.moved) {
    const [px, py] = pl.pins[3].map((v) => v.toLocaleString(cadLocale(), { maximumFractionDigits: 1 }));
    out.push(tr("Vyhazovače posunuty na X ±{0}, Y ±{1} – ve výchozí poloze by padly do díry vodicího sloupku Ø{2}.", px, py, p.pillar));
  }
  if (moldGuidePlan(p)?.axis === "x") out.push(tr("Vodicí sloupky přesazeny proti obrácené montáži v ose X – na délku {0} mm by se při přesazení v ose Y límce pouzder Ø{1} nevešly.", p.length, p.pillar + 16));
  return out;
}

/**
 * Rám vstřikovací formy (dvoudeskový, standardní stavba jako HASCO/Meusburger) – sestava desek,
 * rozpěrek, vyhazovacího paketu, vodicích sloupků/pouzder, šroubů a vyhazovačů.
 */
export function moldBase(p: MoldBaseParams = defaultMoldBase, name = tr("Rám formy")): CadDoc {
  const bad = moldBaseIssues(p);
  if (bad.length) throw new Error(bad.join(" "));
  const W = p.width;
  const L = p.length;
  const guides = moldGuides(p);
  const screws = moldScrewLayout(p).screws;
  const comps: AsmComponent[] = [];
  const add = (doc: CadDoc, z: number, group: string, rot: Vec3 = [0, 0, 0], xy: [number, number] = [0, 0], color?: string) =>
    comps.push(partComponent(doc, { position: [xy[0], xy[1], z], rotation: rot }, { group, number: doc.props?.number, color, fixed: comps.length === 0 }));

  let z = 0;
  // pohyblivá strana (zdola)
  const clampB = plate(tr("Upínací deska pohyblivá"), W + 50, L, p.clamp, [{ x: 0, y: 0, d: 40 }, ...screws.map(([x, y]) => ({ x, y, d: 13.5, cb: [20, 13] as [number, number], bottom: true }))], p.material, [], "D-01");
  add(clampB, z, "Desky", [0, 0, 0], [0, 0], "#7d8a99");
  z += p.clamp;
  // QA3-B119: průchozí díry pro šrouby upínací deska → opěrná deska (rozpěrka je na obou stranách stejná, šrouby v její ose)
  const spacer = plate(tr("Rozpěrka"), p.spacerWidth, L, p.spacer, screws.filter(([x]) => x > 0).map(([, y]) => ({ x: 0, y, d: 13.5 })), p.material, [], "D-02");
  add(spacer, z, "Desky", [0, 0, 0], [-(W / 2 - p.spacerWidth / 2), 0], "#8f9cab");
  add(spacer, z, "Desky", [0, 0, 0], [W / 2 - p.spacerWidth / 2, 0], "#8f9cab");
  const ew = W - 2 * p.spacerWidth - 4;
  const pins = moldPinLayout(p).pins; // VER6-RAM-VODITKA: mimo díry vodicích sloupků
  const ejPlate = plate(tr("Vyhazovací deska"), ew, L - 40, p.ejector, [], p.material, [], "D-03");
  add(ejPlate, z + 4, "Vyhazování", [0, 0, 0], [0, 0], "#b08b5a");
  const retainer = plate(tr("Kotevní deska vyhazovačů"), ew, L - 40, p.retainer, pins.map(([x, y]) => ({ x, y, d: 6.2, cb: [11, 5] as [number, number], bottom: true })) /* QA3-B119: hlava vyhazovače dosedá zdola */, p.material, [], "D-04");
  add(retainer, z + 4 + p.ejector, "Vyhazování", [0, 0, 0], [0, 0], "#c49b65");
  z += p.spacer;
  const screwLen = Math.round((p.clamp - 13 + p.spacer + Math.min(20, p.support * 0.5)) / 5) * 5;
  const engage = 13 + screwLen - p.clamp - p.spacer; // délka šroubu v opěrné desce
  const support = plate(
    tr("Opěrná deska"),
    W,
    L,
    p.support,
    [...guides.map(([x, y]) => ({ x, y, d: p.pillar + 8.2 })), ...pins.map(([x, y]) => ({ x, y, d: 6.5 })), ...screws.map(([x, y]) => ({ x, y, d: 10.2, bottom: true, tap: { thread: "M12", depth: Math.min(p.support - 2, Math.max(engage + 4, 10)) } }))],
    p.material,
    [],
    "D-05",
  );
  add(support, z, "Desky", [0, 0, 0], [0, 0], "#9aa7b5");
  z += p.support;
  const bExtra: Feature[] = [];
  const bPlate = plate(tr("Tvarová deska pohyblivá"), W, L, p.bPlate, [...guides.map(([x, y]) => ({ x, y, d: p.pillar + 0.2, cb: [p.pillar + 8.5, 8] as [number, number], bottom: true })), ...pins.map(([x, y]) => ({ x, y, d: 6.1 }))], p.material, bExtra, "D-06");
  add(bPlate, z, "Desky", [0, 0, 0], [0, 0], "#5f87b3");
  const parting = z + p.bPlate;
  z = parting;
  const aExtra: Feature[] = p.cavity
    ? [{ id: uid(), name: "Dutina", type: "box", size: [p.cavity.w, p.cavity.l, p.cavity.depth], position: [0, 0, p.cavity.depth / 2], centered: true, mode: "cut" }]
    : [];
  const aPlate = plate(tr("Tvarová deska pevná"), W, L, p.aPlate, guides.map(([x, y]) => ({ x, y, d: p.pillar + 8.2, cb: [p.pillar + 16.5, 8] as [number, number] })), p.material, aExtra, "D-07");
  add(aPlate, z, "Desky", [0, 0, 0], [0, 0], "#e0b24a");
  z += p.aPlate;
  const clampA = plate(tr("Upínací deska pevná"), W + 50, L, p.clamp, [{ x: 0, y: 0, d: 36 }, ...screws.map(([x, y]) => ({ x, y, d: 13.5, cb: [20, 13] as [number, number] }))], p.material, [], "D-08");
  add(clampA, z, "Desky", [0, 0, 0], [0, 0], "#7d8a99");
  const top = z + p.clamp;
  add(locatingRing(100, 10), top, "Normálie", [0, 0, 0], [0, 0], "#3a3f45");

  // vedení: sloupky v desce B (z dělicí roviny dolů) a pouzdra v desce A
  const pillarLen = p.bPlate + p.aPlate - 6;
  const pillarDoc = guidePillar(p.pillar, pillarLen);
  const bushDoc = guideBush(p.pillar, p.aPlate);
  for (const [x, y] of guides) {
    add(pillarDoc, parting - p.bPlate, "Vedení", [0, 0, 0], [x, y], "#d6d9dd");
    add(bushDoc, parting, "Vedení", [0, 0, 0], [x, y], "#c9a46a");
  }
  // šrouby (spodní upínací deska → opěrná deska), hlavou dolů
  const screwDoc = screwISO4762("M12", screwLen);
  for (const [x, y] of screws) add(screwDoc, 13, "Normálie", [180, 0, 0], [x, y], "#3a3f45");
  // vyhazovače
  // QA3-B119: délka dříku od hlavy (výška 3) k dělicí rovině, zaokrouhleno dolů – bez dutiny nesmí vyhazovač zajet do desky A
  const pinLen = Math.floor((p.spacer - 4 - p.ejector - 3 + p.support + p.bPlate) / 5) * 5;
  const pinDoc = ejectorPin(6, pinLen);
  for (const [x, y] of pins) add(pinDoc, p.clamp + 4 + p.ejector, "Vyhazování", [0, 0, 0], [x, y], "#e03930");

  return { ...emptyAssembly(name), components: comps, material: p.material, props: { number: "SF-001", note: tr("Rám {0}×{1}", W, L) }, generator: { kind: "moldBase", params: { ...p, cavity: p.cavity ? { ...p.cavity } : null } } };
}

// ---------------- pole a zrcadlení komponent ----------------

export type { CompPattern };

const axisVec = (a: "X" | "Y" | "Z" | Vec3): Vec3 => (Array.isArray(a) ? a : a === "X" ? [1, 0, 0] : a === "Y" ? [0, 1, 0] : [0, 0, 1]);

/** Rotační matice kolem osy o úhel (°). */
export function axisRotation(axis: Vec3, deg: number): Mat3 {
  const [x, y, z] = norm(axis);
  const a = rad(deg);
  const c = Math.cos(a);
  const s = Math.sin(a);
  const t = 1 - c;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
}

/**
 * Přípustnost zadání pole (B115, vlna 24): celý počet ≥ 1, nenulový směr / osa, nenulová rozteč / úhel – jinak by kopie ležely
 * přesně na sobě (dřív tiše vznikly shodné instance). null = v pořádku; jinak věta pro pole formuláře i text.
 */
export function patternIssue(p: CompPattern): string | null {
  if (!Number.isInteger(p.count) || p.count < 1) return tr("Počet kusů pole musí být celé číslo ≥ 1 (zadáno {0}).", p.count);
  if (p.kind === "linear") {
    if (!(Math.hypot(...p.direction) > 1e-12)) return tr("Směr lineárního pole je nulový vektor – zadejte směr (X, Y, Z), nebo ho vyberte plochou v modelu.");
    if (p.count > 1 && !(Math.abs(p.spacing) > 1e-9)) return tr("Rozteč lineárního pole je 0 – všechny kopie by ležely přesně na originálu. Zadejte nenulovou rozteč.");
    return null;
  }
  if (!(Math.hypot(...axisVec(p.axis)) > 1e-12)) return tr("Osa kruhového pole je nulový vektor – zadejte směr osy.");
  if (p.count > 1 && !(Math.abs(p.angle) > 1e-9)) return tr("Úhel kruhového pole je 0° – všechny kopie by ležely přesně na originálu. Zadejte nenulový úhel.");
  return null;
}

/** Poloha `k`-tého kusu pole (0 = vzor) podle polohy vzoru. */
export function patternPlacement(base: Placement, p: CompPattern, k: number): Placement {
  if (p.kind === "linear") {
    const d = norm(p.direction);
    return { ...base, position: [base.position[0] + d[0] * p.spacing * k, base.position[1] + d[1] * p.spacing * k, base.position[2] + d[2] * p.spacing * k] };
  }
  const step = (p.angle >= 360 ? 360 / p.count : p.angle / Math.max(1, p.count - 1)) * k;
  const Rk = axisRotation(axisVec(p.axis), step);
  const rel = apply3(Rk, [base.position[0] - p.center[0], base.position[1] - p.center[1], base.position[2] - p.center[2]]);
  return { position: [rel[0] + p.center[0], rel[1] + p.center[1], rel[2] + p.center[2]].map((v) => Math.round(v * 1e6) / 1e6) as Vec3, rotation: eulerXYZ(mul3(Rk, rotMatrix(base.rotation))) };
}

/**
 * Pole komponenty: vrátí sestavu s kopiemi (stejný zdroj, nové id, název „… (2)“…). Kopie se vloží za originál a nesou společné
 * id pole (MO28-95). `grow` = doplnění existujícího pole: id, pořadí prvního nového kusu a komponenta, za kterou se vloží.
 */
export function patternComponent(doc: CadDoc, compId: string, p: CompPattern, grow?: { id: string; from: number; after: string }): CadDoc {
  const comps = doc.components ?? [];
  const i = comps.findIndex((c) => c.id === compId);
  const c = comps[i];
  if (!c) throw new Error(tr("Komponenta nenalezena."));
  const issue = patternIssue(p);
  if (issue) throw new Error(issue);
  const n = p.count;
  const copies: AsmComponent[] = [];
  // názvy kopií „X (2)“, „X (3)“ … jen volná čísla: druhé pole téhož dílu (dvě komponenty „X“ s přezdívkami) dřív dalo
  // podruhé „X (2)“ – dvě komponenty stejného jména z pole (vlna 22 kolo 6, bod 23); první pole čísluje jako dřív
  const used = new Set(comps.map((x) => x.name));
  let num = 1;
  const nextName = () => {
    do num++;
    while (used.has(`${c.name} (${num})`));
    const nm = `${c.name} (${num})`;
    used.add(nm);
    return nm;
  };
  // komponenta, která už v jiném poli je, v něm zůstane: nové kopie jsou pak samostatné (jedna komponenta patří nejvýš do jednoho pole)
  const pattern = grow ? { id: grow.id } : c.pattern || n < 2 ? undefined : { id: uid() };
  for (let k = grow?.from ?? 1; k < n; k++) copies.push(componentCopy(c, { name: nextName(), placement: patternPlacement(c.placement, p, k), fixed: false, ...(pattern ? { pattern } : {}) }));
  const next = [...comps];
  if (pattern && !grow) next[i] = { ...c, pattern: { ...pattern, def: p } };
  next.splice((grow ? comps.findIndex((x) => x.id === grow.after) : i) + 1, 0, ...copies);
  return { ...doc, components: next };
}

/** Způsob zrcadlení komponenty (Q-U07): `position` = kopie se zrcadlenou polohou (tvar dílu stejný), `geometry` = zrcadlový díl. */
export type MirrorMode = "position" | "geometry";
const MIRROR_PLANES: Record<"XY" | "XZ" | "YZ", 0 | 1 | 2> = { YZ: 0, XZ: 1, XY: 2 };
const LOCAL_PLANE: PlaneName3[] = ["YZ", "XZ", "XY"];
type PlaneName3 = "XY" | "XZ" | "YZ";

/** Poloha zrcadlené kopie: poloha přesně zrcadlená, natočení převedené na vlastní rotaci R' = S·R·S. */
export function mirroredPlacement(p: Placement, plane: PlaneName3, offset = 0): Placement {
  const k = MIRROR_PLANES[plane];
  const S: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  S[k * 4] = -1;
  const pos: Vec3 = [...p.position] as Vec3;
  pos[k] = 2 * offset - pos[k];
  return { position: pos, rotation: eulerXYZ(mul3(mul3(S, rotMatrix(p.rotation)), S)) };
}

/** zdroj jako díl s historií (importovaný soubor = díl s prvkem Import) */
export const partOfSource = (s: Exclude<ComponentSource, { kind: "asm" }>): CadDoc =>
  s.kind === "part" ? s.doc : { ...emptyDoc(s.fileName.replace(/\.[^.]+$/, "")), features: [{ id: uid(), name: s.fileName, type: "import", fileName: s.fileName, format: s.format, data: s.data }] };

/**
 * Zdroj komponenty zrcadlený v jejích vlastních souřadnicích rovinou kolmou na osu `k` přes počátek (Q-U07). Spolu s
 * `mirroredPlacement` dá přesný zrcadlový obraz: S·(R·x + p) + 2·o·e = (S·R·S)·(S·x) + p'. Díl = na konec historie prvek Zrcadlení
 * (bez originálu) pro každé těleso; importovaný soubor = díl s importem a zrcadlením; podsestava = každá komponenta zrcadlená stejně.
 */
export function mirrorSource(s: ComponentSource, k: 0 | 1 | 2): ComponentSource {
  const plane = LOCAL_PLANE[k];
  const mirrorPart = (d: CadDoc): CadDoc => {
    const st = bodiesAt(d);
    const names = st.started ? st.names : [];
    const feats: Feature[] = names.map((b) => ({ id: uid(), name: names.length > 1 ? tr("Zrcadlový díl – {0}", b) : tr("Zrcadlový díl"), type: "mirror", plane, offset: 0, keepOriginal: false, ...(names.length > 1 ? { body: b } : {}) }));
    return { ...d, name: tr("{0} (zrcadlový)", d.name), features: [...d.features, ...feats] };
  };
  if (s.kind !== "asm") return { kind: "part", doc: mirrorPart(partOfSource(s)) };
  const sub = s.doc;
  return { kind: "asm", doc: { ...sub, name: tr("{0} (zrcadlová)", sub.name), components: (sub.components ?? []).map((c) => ({ ...c, placement: mirroredPlacement(c.placement, plane, 0), source: mirrorSource(c.source, k) })) } };
}

/**
 * Zrcadlení komponenty podle roviny (XY/XZ/YZ s odsazením). `position` (výchozí, jako dřív): poloha se zrcadlí přesně, natočení se
 * převede na vlastní rotaci, geometrie dílu se nezrcadlí – přesné jen pro díly souměrné podle roviny přes svůj počátek.
 * `geometry` (Q-U07): kopie je zrcadlový díl (levý × pravý) – přesný zrcadlový obraz komponenty; nový díl bez čísla výkresu a bez
 * vazby na záložku (je to jiný díl než originál).
 */
export function mirrorComponent(doc: CadDoc, compId: string, plane: PlaneName3, offset = 0, mode: MirrorMode = "position"): CadDoc {
  const comps = doc.components ?? [];
  const i = comps.findIndex((c) => c.id === compId);
  const c = comps[i];
  if (!c) throw new Error(tr("Komponenta nenalezena."));
  const placement = mirroredPlacement(c.placement, plane, offset);
  // jako u pole: druhé zrcadlení téže komponenty dostane volný název „X (zrcadlo 2)“, ne druhé „X (zrcadlo)“
  const names = new Set(comps.map((x) => x.name));
  const base = mode === "geometry" ? tr("{0} (zrcadlový díl)", c.name) : `${c.name} (zrcadlo)`;
  let name = base;
  for (let m = 2; names.has(name); m++) name = mode === "geometry" ? tr("{0} (zrcadlový díl {1})", c.name, m) : `${c.name} (zrcadlo ${m})`;
  let copy: AsmComponent = componentCopy(c, { name, placement, fixed: false });
  if (mode === "geometry") {
    const { number: _n, origin: _o, spring: _s, ...rest } = copy;
    void _n;
    void _o;
    void _s;
    // R4O2-16: díl (položka kusovníku) a komponenta mají TÝŽ název – jméno z kusovníku / hlášky přijme `sestava komponenta "…"`
    const src = mirrorSource(c.source, MIRROR_PLANES[plane]);
    copy = { ...rest, source: src.kind === "part" || src.kind === "asm" ? { ...src, doc: { ...src.doc, name } } : src };
  }
  const next = [...comps];
  next.splice(i + 1, 0, copy);
  return { ...doc, components: next };
}

/**
 * Náhled zrcadlení (Q-U07): obálka kopie v souřadnicích sestavy z obálky dílu (souřadnice dílu) – pro okno panelu a protokol
 * textového příkazu ještě před potvrzením. U `geometry` je to přesně zrcadlený obraz obálky originálu.
 */
export function mirrorPreviewBox(local: [Vec3, Vec3], p: Placement, plane: PlaneName3, offset: number, mode: MirrorMode): [Vec3, Vec3] {
  const k = MIRROR_PLANES[plane];
  const q = mirroredPlacement(p, plane, offset);
  const lo: Vec3 = [...local[0]] as Vec3;
  const hi: Vec3 = [...local[1]] as Vec3;
  if (mode === "geometry") {
    lo[k] = -local[1][k];
    hi[k] = -local[0][k];
  }
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) {
    const w = transformPoint(q, [x, y, z]);
    for (let j = 0; j < 3; j++) {
      min[j] = Math.min(min[j], w[j]);
      max[j] = Math.max(max[j], w[j]);
    }
  }
  const rd = (v: number) => Math.round(v * 1e6) / 1e6 + 0;
  return [min.map(rd) as Vec3, max.map(rd) as Vec3];
}

/** Rozsah obálky textem „X 55…60 · Y 0…10 · Z 0…10“ (náhled zrcadlení v panelu i protokolu). */
export function boxRangeText(b: [Vec3, Vec3]): string {
  const f = (v: number) => String(Math.round(v * 1000) / 1000 + 0).replace(".", ",");
  return ["X", "Y", "Z"].map((a, j) => `${a} ${f(b[0][j])}…${f(b[1][j])}`).join(" · ");
}

// ---------------- šroubový spoj ----------------

/** Průchozí díra ISO 273 (střední řada) → metrický závit. */
export const HOLE_TO_METRIC: [number, string][] = [
  [3.4, "M3"],
  [4.5, "M4"],
  [5.5, "M5"],
  [6.6, "M6"],
  [9, "M8"],
  [11, "M10"],
  [13.5, "M12"],
  [17.5, "M16"],
  [22, "M20"],
  [26, "M24"],
];
export const SCREW_LENGTHS = [8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80, 90, 100, 120, 140, 160];

/** Velikost závitu podle průměru díry (nejbližší průchozí díra ISO 273, tolerance ±0,6 mm; jinak nejbližší menší). */
export function metricForHole(diameter: number): string {
  let best = HOLE_TO_METRIC[0][1];
  let bd = Infinity;
  for (const [d, m] of HOLE_TO_METRIC) {
    const e = Math.abs(d - diameter);
    if (e < bd) {
      bd = e;
      best = m;
    }
  }
  if (bd > 0.6) {
    const smaller = HOLE_TO_METRIC.filter(([d]) => d <= diameter + 0.6);
    if (smaller.length) best = smaller[smaller.length - 1][1];
  }
  return best;
}

export type BoltStack = { size: string; length: number; screw: CadDoc; washer: CadDoc | null; nut: CadDoc | null; washerH: number; nutH: number; headH: number };

/** válcová plocha díry v souřadnicích dílu (osa `origin` + t·`normal`, `extent` = rozsah t) */
export type HoleCyl = { face?: number; radius: number; origin: Vec3; normal: Vec3; extent: [number, number] };
/** Návrh šroubu do díry (souřadnice dílu): hlava dosedá v `head`, dřík míří k `bottom`; `cbore` = zahloubení pro hlavu. */
export type HolePlan = { head: Vec3; bottom: Vec3; bore: HoleCyl; cbore: { d: number; depth: number } | null; stack: BoltStack; issues: string[] };

/**
 * Q-U08 (vlna 24): stupňovitá díra. Ze souosých válcových ploch dílu (`cyls`) kolem kliknuté plochy vezme PRŮVRT (nejmenší průměr)
 * – podle něj velikost šroubu a sevřená délka – a ZAHLOUBENÍ (větší válec navazující na průvrt) – v něm dosedá hlava (bez podložky);
 * zkontroluje, že se hlava ISO 4762 vejde do průměru a hloubky zahloubení. Bez zahloubení: hlava na konci díry blíž `pick`.
 */
export function holePlan(clicked: HoleCyl, cyls: HoleCyl[], pick: Vec3 | null, opts: { washer?: boolean; nut?: boolean } = {}): HolePlan {
  const n0 = clicked.normal;
  const nl = Math.hypot(...n0) || 1;
  const n: Vec3 = [n0[0] / nl, n0[1] / nl, n0[2] / nl];
  const o = clicked.origin;
  const dotv = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const at = (t: number): Vec3 => [o[0] + n[0] * t, o[1] + n[1] * t, o[2] + n[2] * t];
  /** rozsah válce `c` jako parametr na ose kliknuté plochy; null = není souosý */
  const span = (c: HoleCyl): [number, number] | null => {
    const cl = Math.hypot(...c.normal) || 1;
    const cn: Vec3 = [c.normal[0] / cl, c.normal[1] / cl, c.normal[2] / cl];
    if (1 - Math.abs(dotv(cn, n)) > 1e-6) return null;
    const d = sub3(c.origin, o);
    const along = dotv(d, n);
    if (Math.hypot(d[0] - n[0] * along, d[1] - n[1] * along, d[2] - n[2] * along) > 1e-3) return null;
    const a = along + dotv(cn, n) * c.extent[0];
    const b = along + dotv(cn, n) * c.extent[1];
    return a <= b ? [a, b] : [b, a];
  };
  const coax = [clicked, ...cyls].map((c) => ({ c, t: span(c) })).filter((x): x is { c: HoleCyl; t: [number, number] } => !!x.t);
  const bore = coax.reduce((m, x) => (x.c.radius < m.c.radius - 1e-6 ? x : m), coax[0]);
  const touch = (x: { t: [number, number] }) => (Math.abs(x.t[0] - bore.t[1]) < 1e-3 ? 1 : Math.abs(x.t[1] - bore.t[0]) < 1e-3 ? -1 : 0);
  const cb = coax.filter((x) => x.c.radius > bore.c.radius + 1e-6 && touch(x) !== 0).sort((a, b) => a.c.radius - b.c.radius)[0];
  const issues: string[] = [];
  if (cb) {
    const side = touch(cb); // +1 = zahloubení na konci t1 průvrtu
    const step = side > 0 ? bore.t[1] : bore.t[0];
    const bottomT = side > 0 ? bore.t[0] : bore.t[1];
    const stack = boltStack(bore.c.radius * 2, bore.t[1] - bore.t[0], { ...opts, washer: false });
    const head = ISO4762[stack.size];
    const cbD = cb.c.radius * 2;
    const depth = cb.t[1] - cb.t[0];
    if (head && head.dk > cbD + 1e-6) issues.push(tr("hlava {0} (Ø{1}) se nevejde do zahloubení Ø{2}", stack.size, head.dk, Math.round(cbD * 1000) / 1000));
    if (head && head.k > depth + 1e-6) issues.push(tr("hlava {0} (výška {1} mm) přečnívá ze zahloubení hloubky {2} mm o {3} mm", stack.size, head.k, Math.round(depth * 1000) / 1000, Math.round((head.k - depth) * 1000) / 1000));
    return { head: at(step), bottom: at(bottomT), bore: bore.c, cbore: { d: cbD, depth }, stack, issues };
  }
  const e0 = at(bore.t[0]);
  const e1 = at(bore.t[1]);
  const p = pick ?? e1;
  const dd = (a: Vec3, b: Vec3) => Math.hypot(...sub3(a, b));
  const headAt0 = dd(p, e0) < dd(p, e1);
  return { head: headAt0 ? e0 : e1, bottom: headAt0 ? e1 : e0, bore: bore.c, cbore: null, stack: boltStack(bore.c.radius * 2, bore.t[1] - bore.t[0], opts), issues };
}

/** Šroubový spoj do díry: šroub ISO 4762 + podložka ISO 7089 (+ matice ISO 4032), délka podle sevřené tloušťky. */
export function boltStack(holeDiameter: number, clampLength: number, opts: { washer?: boolean; nut?: boolean } = {}): BoltStack {
  const size = metricForHole(holeDiameter);
  const washerH = opts.washer === false ? 0 : (ISO7089[size]?.[2] ?? 1.6);
  const nutH = opts.nut ? (ISO4032[size]?.[1] ?? 6.8) : 0;
  const d = Number(size.replace(/\D/g, "")) || 8;
  const need = clampLength + washerH + (opts.nut ? nutH + washerH + d * 0.3 : d * 1.2);
  const length = SCREW_LENGTHS.find((l) => l >= need) ?? SCREW_LENGTHS[SCREW_LENGTHS.length - 1];
  return {
    size,
    length,
    screw: screwISO4762(size, length),
    washer: opts.washer === false ? null : washerISO7089(size),
    nut: opts.nut ? nutISO4032(size) : null,
    washerH,
    nutH,
    headH: ISO4762[size]?.k ?? d,
  };
}
