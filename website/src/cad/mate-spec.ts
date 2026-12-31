/**
 * Zadávání pokročilých a mechanických vazeb (panel sestavy i textové příkazy): které entity vazba potřebuje (plochy, hrany,
 * vrcholy – postupně a, b, c, d), na které komponentě, jaké hodnoty a výchozí hodnoty z geometrie. Čisté funkce.
 */
import { tr } from "./i18n";
import type { FaceGeo, KinMateType, PendingMate } from "./mates";
import type { MateRef, MateType } from "./types";

/** Druh entity: plochy (rovina, válec, cone = kužel a jiná rotační plocha – jen osa, koule, libovolná plocha), hrany (úsečka, kružnice, křivka, libovolná hrana), vrchol. */
export type EntKind = "plane" | "cylinder" | "cone" | "sphere" | "face" | "line" | "circle" | "curve" | "edge" | "vertex";
export type SlotKey = "a" | "b" | "c" | "d";
/** Krok zadání: `side` = komponenta (self = vybraná pohyblivá, target = cílová, any = libovolná), `label` = česky (tr při zobrazení). */
export type SlotSpec = { key: SlotKey; side: "self" | "target" | "any"; kinds: EntKind[]; label: string; optional?: boolean };
export type ParamSpec = { key: "value" | "min" | "max"; label: string; suffix: string; step: number };
export type KinSpec = { group: "advanced" | "mechanical"; slots: SlotSpec[]; params: ParamSpec[]; flip?: string; hint: string };

const AXIS: EntKind[] = ["cylinder", "cone", "line"];
const PT: EntKind[] = ["vertex", "sphere", "circle"];

export const KIN_SPEC: Record<KinMateType, KinSpec> = {
  perpendicular: { group: "advanced", hint: "Rovina nebo osa A kolmo na rovinu nebo osu B", params: [], slots: [{ key: "a", side: "self", kinds: ["plane", ...AXIS], label: "Rovina / osa této komponenty" }, { key: "b", side: "target", kinds: ["plane", ...AXIS], label: "Rovina / osa cílové komponenty" }] },
  tangent: {
    group: "advanced",
    hint: "Válec, koule nebo rovina se dotýká válce, koule nebo roviny",
    params: [],
    flip: "Vnitřní dotyk / druhá strana roviny",
    slots: [{ key: "a", side: "self", kinds: ["plane", "cylinder", "sphere"], label: "Plocha této komponenty" }, { key: "b", side: "target", kinds: ["plane", "cylinder", "sphere"], label: "Plocha cílové komponenty" }],
  },
  coincident: {
    group: "advanced",
    hint: "Vrchol, střed koule / kružnice nebo osa na vrchol, rovinu nebo osu",
    params: [],
    slots: [{ key: "a", side: "self", kinds: [...PT, ...AXIS, "plane"], label: "Bod / osa / rovina této komponenty" }, { key: "b", side: "target", kinds: [...PT, ...AXIS, "plane"], label: "Bod / osa / rovina cílové komponenty" }],
  },
  symmetric: {
    group: "advanced",
    hint: "Plocha A je zrcadlovým obrazem plochy B podle roviny souměrnosti",
    params: [],
    flip: "Opačná orientace normál",
    slots: [
      { key: "a", side: "self", kinds: ["plane", "cylinder", ...PT], label: "Plocha této komponenty" },
      { key: "b", side: "target", kinds: ["plane", "cylinder", ...PT], label: "Protější plocha" },
      { key: "c", side: "any", kinds: ["plane"], label: "Rovina souměrnosti (libovolná komponenta)" },
    ],
  },
  width: {
    group: "advanced",
    hint: "Jazýček (dvě plochy nebo čep) uprostřed drážky (dvě stěny)",
    params: [],
    slots: [
      { key: "a", side: "self", kinds: ["plane", "cylinder"], label: "1. plocha jazýčku (nebo čep)" },
      { key: "c", side: "self", kinds: ["plane"], label: "2. plocha jazýčku", optional: true },
      { key: "b", side: "target", kinds: ["plane"], label: "1. stěna drážky" },
      { key: "d", side: "target", kinds: ["plane"], label: "2. stěna drážky" },
    ],
  },
  path: { group: "advanced", hint: "Bod komponenty se pohybuje po hraně (úsečka, kružnice, křivka)", params: [], slots: [{ key: "a", side: "self", kinds: PT, label: "Bod této komponenty (vrchol, střed)" }, { key: "b", side: "target", kinds: ["edge"], label: "Dráha – hrana cílové komponenty" }] },
  slot: {
    group: "advanced",
    hint: "Čep se pohybuje v drážce mezi jejími konci",
    params: [],
    slots: [
      { key: "a", side: "self", kinds: ["cylinder"], label: "Čep (válcová plocha)" },
      { key: "b", side: "target", kinds: ["cylinder"], label: "1. konec drážky (válcová plocha)" },
      { key: "c", side: "target", kinds: ["cylinder"], label: "2. konec drážky (válcová plocha)" },
    ],
  },
  hinge: {
    group: "advanced",
    hint: "Souosost + dosedací roviny (nebo pevná osová poloha) – otáčení kolem osy",
    params: [],
    slots: [
      { key: "a", side: "self", kinds: ["cylinder", "cone"], label: "Osa (válcová plocha) této komponenty" },
      { key: "b", side: "target", kinds: ["cylinder", "cone"], label: "Osa (válcová plocha) cílové komponenty" },
      { key: "c", side: "self", kinds: ["plane"], label: "Dosedací rovina této komponenty", optional: true },
      { key: "d", side: "target", kinds: ["plane"], label: "Dosedací rovina cílové komponenty", optional: true },
    ],
  },
  lock: { group: "advanced", hint: "Komponenty drží vzájemnou polohu (jako jeden celek)", params: [], slots: [] },
  limitDistance: {
    group: "advanced",
    hint: "Vzdálenost ploch se smí měnit jen v rozsahu min–max",
    params: [
      { key: "min", label: "Min", suffix: "mm", step: 1 },
      { key: "max", label: "Max", suffix: "mm", step: 1 },
    ],
    flip: "Plochy souhlasně",
    slots: [{ key: "a", side: "self", kinds: ["plane", ...PT], label: "Plocha / bod této komponenty" }, { key: "b", side: "target", kinds: ["plane"], label: "Rovina cílové komponenty" }],
  },
  limitAngle: {
    group: "advanced",
    hint: "Úhel ploch / os se smí měnit jen v rozsahu min–max",
    params: [
      { key: "min", label: "Min", suffix: "°", step: 5 },
      { key: "max", label: "Max", suffix: "°", step: 5 },
    ],
    slots: [{ key: "a", side: "self", kinds: ["plane", ...AXIS], label: "Rovina / osa této komponenty" }, { key: "b", side: "target", kinds: ["plane", ...AXIS], label: "Rovina / osa cílové komponenty" }],
  },
  gear: {
    group: "mechanical",
    hint: "Kola se otáčejí kolem svých os v převodovém poměru (otáčky A : otáčky B = zuby B : zuby A)",
    params: [{ key: "value", label: "Převodový poměr A : B", suffix: "", step: 0.1 }],
    flip: "Stejný smysl otáčení (vnitřní ozubení, řemen)",
    slots: [{ key: "a", side: "self", kinds: AXIS, label: "Osa kola této komponenty" }, { key: "b", side: "target", kinds: AXIS, label: "Osa druhého kola" }],
  },
  rack: {
    group: "mechanical",
    hint: "Otočení pastorku posune hřeben (posuv na otáčku = π · roztečný průměr – zadejte posuv, nebo roztečný průměr). Vazba určuje jen převod: hřeben veďte další vazbou (Rovnoběžně, Drážka, Šířka), jinak se může natočit a uhnout",
    params: [{ key: "value", label: "Posuv hřebenu na otáčku", suffix: "mm", step: 1 }],
    flip: "Obrácený směr",
    slots: [{ key: "a", side: "self", kinds: AXIS, label: "Osa pastorku" }, { key: "b", side: "target", kinds: ["plane", "line", "cylinder"], label: "Hřeben – rovina zubů nebo hrana ve směru pohybu" }],
  },
  screw: {
    group: "mechanical",
    hint: "Souosost + otočení o otáčku posune o stoupání",
    params: [{ key: "value", label: "Stoupání", suffix: "mm", step: 0.25 }],
    flip: "Levý závit",
    slots: [{ key: "a", side: "self", kinds: ["cylinder"], label: "Válcová plocha této komponenty (matice)" }, { key: "b", side: "target", kinds: ["cylinder"], label: "Válcová plocha šroubu" }],
  },
  cam: {
    group: "mechanical",
    hint: "Zdvihátko (rovina, váleček, koule, hrot) zůstává v dotyku s plochou vačky. Vazba hlídá jen dotyk vybraných ploch, ne kolize s ostatními plochami – zdvihátko veďte další vazbou (Souosost, Drážka) a mechanismus ověřte kontrolou kolizí",
    params: [],
    slots: [{ key: "a", side: "self", kinds: ["plane", "cylinder", "sphere", "vertex"], label: "Zdvihátko – rovina, váleček, koule nebo vrchol" }, { key: "b", side: "target", kinds: ["face"], label: "Plocha vačky" }],
  },
  universal: {
    group: "mechanical",
    hint: "Kardanův kloub: natočení výstupního hřídele podle vstupního (tan θ2 = tan θ1 / cos β, β = úhel os). Použitelný rozsah β je 0–45°; čím blíž 90°, tím nerovnoměrnější přenos, při kolmých osách (β = 90°) se otáčení nepřenáší (singulární poloha) a vazba se nevytvoří",
    params: [],
    slots: [{ key: "a", side: "self", kinds: AXIS, label: "Vstupní hřídel (osa)" }, { key: "b", side: "target", kinds: AXIS, label: "Výstupní hřídel (osa)" }],
  },
};

export const ADVANCED: KinMateType[] = ["perpendicular", "tangent", "coincident", "symmetric", "width", "path", "slot", "hinge", "lock", "limitDistance", "limitAngle"];
export const MECHANICAL: KinMateType[] = ["gear", "rack", "screw", "cam", "universal"];
export const isKinMode = (m: PendingMate["mode"]): m is KinMateType => m in KIN_SPEC;
/** Má pokročilá vazba číselnou hodnotu (poměr, stoupání, dráha na otáčku)? */
export const kinHasValue = (t: MateType) => t in KIN_SPEC && KIN_SPEC[t as KinMateType].params.some((p) => p.key === "value");
export const kinHasLimits = (t: MateType) => t === "limitDistance" || t === "limitAngle";

/** Druh entity z geometrie jádra (`ent` = hrana / vrchol). */
export function entKindOf(g: Pick<FaceGeo, "kind"> & { cone?: boolean; turned?: boolean }, ent?: MateRef["ent"]): EntKind {
  if (ent === "vertex" || g.kind === "point") return "vertex";
  if (g.kind === "line" || g.kind === "circle" || g.kind === "curve") return g.kind;
  // tečna, drážka, vačka počítají s poloměrem válce – kužel ani anuloid jim nestačí
  if (g.kind === "cylinder" && (g.cone || g.turned)) return "cone";
  if (g.kind === "plane" || g.kind === "cylinder" || g.kind === "sphere") return g.kind;
  return "face";
}
const FACE_KINDS: EntKind[] = ["plane", "cylinder", "cone", "sphere", "face"];
const EDGE_KINDS: EntKind[] = ["line", "circle", "curve"];
/** Vyhoví entita kroku? */
export const accepts = (kinds: EntKind[], k: EntKind) => kinds.includes(k) || (kinds.includes("face") && FACE_KINDS.includes(k)) || (kinds.includes("edge") && EDGE_KINDS.includes(k));
/** Je potřeba v kroku plocha / hrana / vrchol? (seznamy v panelu) */
export const slotWants = (kinds: EntKind[]) => ({ face: kinds.some((k) => FACE_KINDS.includes(k)), edge: kinds.some((k) => k === "edge" || EDGE_KINDS.includes(k)), vertex: kinds.includes("vertex") });

/** Další nevyplněný krok rozpracované vazby (null = vše vybráno). */
export function nextSlot(p: PendingMate): SlotSpec | null {
  if (!isKinMode(p.mode)) return null;
  const skip = new Set(p.skip ?? []);
  for (const s of KIN_SPEC[p.mode].slots) if (!p[s.key] && !skip.has(s.key as "c" | "d")) return s;
  return null;
}

/** Komponenta, na které musí být entita kroku: self = vybraná, target = cíl (podle už vybraného B), any = kterákoli. */
export function slotCompOk(p: PendingMate, s: SlotSpec, compId: string): boolean {
  if (s.side === "self") return compId === p.compId;
  if (s.side === "target") return compId !== p.compId && (!p.b || s.key === "b" || p.b.compId === compId);
  return true;
}

/**
 * U115 (vlna 24): „Změnit“ u jednoho kroku zruší jen ten krok – ostatní výběry zůstanou, pokud jsou dál přípustné (stejná cílová
 * komponenta). Dřív změna 1. výběru smazala i 2. a 3.
 */
export function resetSlot(p: PendingMate, key: SlotKey): Partial<PendingMate> {
  return { [key]: undefined, skip: (p.skip ?? []).filter((k) => k !== key) };
}

/** Výběr entity kroku `key`: pozdější výběry, které už nejsou přípustné (jiná cílová komponenta), se zruší – ostatní zůstanou. */
export function pickSlot(p: PendingMate, key: SlotKey, ref: MateRef): Partial<PendingMate> {
  const next: PendingMate = { ...p, [key]: ref };
  const out: Partial<PendingMate> = { [key]: ref };
  if (!isKinMode(p.mode)) return out;
  for (const s of KIN_SPEC[p.mode].slots) {
    const r = next[s.key];
    if (s.key !== key && r && !slotCompOk(next, s, r.compId)) out[s.key] = undefined;
  }
  return out;
}

/** Je rozpracovaná vazba připravená k vytvoření? (vybrané povinné kroky; Zámek = vybraná cílová komponenta) */
export function pendingReady(p: PendingMate): boolean {
  if (!isKinMode(p.mode)) return false;
  if (p.mode === "lock") return !!p.target;
  if (nextSlot(p)) return false;
  if (kinHasLimits(p.mode)) return p.min !== undefined || p.max !== undefined;
  return true;
}

const sameRef = (x?: MateRef, y?: MateRef) => !!x && !!y && x.compId === y.compId && (x.leaf ?? "") === (y.leaf ?? "") && x.face === y.face && (x.ent ?? "") === (y.ent ?? "");
const crossLen = (a: number[], b: number[]) => Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
/** vzdálenost bodu `p` od přímky (o, n) */
const lineDist = (p: number[], o: number[], n: number[]) => {
  const d = [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  return crossLen(d, n) / l;
};

/**
 * Přípustnost vybraných entit vazby před uložením (vlna 24, B94, U117): Šířka potřebuje dvě RŮZNÉ, ROVNOBĚŽNÉ a ne-souplošné
 * stěny drážky (a u dvou ploch jazýčku totéž), Drážka dva různé konce s nenulovou vzdáleností os. `geo` = geometrie entity
 * v souřadnicích její komponenty (obě stěny / oba konce jsou na téže komponentě). null = v pořádku.
 */
export function kinRefIssue(type: MateType, refs: Partial<Record<SlotKey, MateRef>>, geo: (k: SlotKey) => FaceGeo | null): string | null {
  const pair = (k1: SlotKey, k2: SlotKey, what: string): string | null => {
    if (!refs[k1] || !refs[k2]) return null;
    if (sameRef(refs[k1], refs[k2])) return tr("vazba Šířka: {0} – obě jsou tatáž plocha; vyberte dvě různé protilehlé rovnoběžné plochy", what);
    const g1 = geo(k1);
    const g2 = geo(k2);
    if (!g1 || !g2 || g1.kind !== "plane" || g2.kind !== "plane") return null;
    if (crossLen(g1.normal, g2.normal) > 1e-4) return tr("vazba Šířka: {0} nejsou rovnoběžné – vyberte dvě protilehlé rovnoběžné plochy", what);
    const n = g1.normal;
    const gap = Math.abs((g2.origin[0] - g1.origin[0]) * n[0] + (g2.origin[1] - g1.origin[1]) * n[1] + (g2.origin[2] - g1.origin[2]) * n[2]);
    if (gap < 1e-6) return tr("vazba Šířka: {0} leží v jedné rovině – vyberte dvě protilehlé rovnoběžné plochy", what);
    return null;
  };
  if (type === "width") return pair("b", "d", tr("stěny drážky")) ?? pair("a", "c", tr("plochy jazýčku"));
  if (type === "universal" && refs.a && refs.b) {
    // U126 (vlna 24): kolmé osy = singularita kardanu (výstup se neotáčí) – nevytvářet „zelenou“ vazbu bez přenosu
    const gA = geo("a");
    const gB = geo("b");
    if (gA && gB) {
      const c = Math.abs(gA.normal[0] * gB.normal[0] + gA.normal[1] * gB.normal[1] + gA.normal[2] * gB.normal[2]) / (Math.hypot(...gA.normal) * Math.hypot(...gB.normal) || 1);
      if (c < Math.cos((89 * Math.PI) / 180))
        return tr("vazba Kardan: osy hřídelů svírají {0}° – u kolmých os se otáčení nepřenáší (singulární poloha). Natočte hřídele tak, aby úhel os byl nejvýš 45° (použitelný rozsah), a vazbu vytvořte znovu", Math.round((Math.acos(Math.min(1, c)) * 180) / Math.PI));
    }
  }
  if (type === "slot" && refs.b && refs.c) {
    const gB = geo("b");
    const gC = geo("c");
    if (sameRef(refs.b, refs.c) || (gB && gC && lineDist(gC.origin, gB.origin, gB.normal) < 1e-6))
      return tr("vazba Drážka: oba konce drážky jsou tatáž plocha (osy splývají) – vyberte dva různé konce s nenulovou vzdáleností os");
  }
  return null;
}

/** Druhy vazeb, u kterých „Otočit (flip)“ nic neznamená (U120, vlna 24) – tlačítko se u nich nenabízí. */
const NO_FLIP = new Set<MateType>(["fixed", "perpendicular", "coincident", "width", "path", "slot", "hinge", "lock", "limitAngle", "cam", "universal"]);
export const mateHasFlip = (t: MateType) => !NO_FLIP.has(t);

/**
 * Přípustnost hodnoty pokročilé vazby (vlna 24, B98 / B99): stejné pravidlo při vytvoření, editaci v seznamu vazeb i v textovém
 * příkazu. Ozubení = kladný poměr (smysl otáčení jen přepínačem), Hřeben a Šroub = nenulový posuv / stoupání. null = v pořádku.
 */
export function kinValueIssue(type: MateType, v: number | undefined): string | null {
  if (v === undefined) return null;
  if (!Number.isFinite(v)) return tr("Hodnota musí být číslo.");
  if (type === "gear" && v <= 0)
    return tr("Převodový poměr musí být kladné číslo (2 = kolo A se otočí dvakrát, než se B otočí jednou). Smysl otáčení nastavte zaškrtnutím „Stejný smysl otáčení“, ne znaménkem.");
  if (type === "rack" && v === 0) return tr("Posuv hřebenu na otáčku nesmí být 0 – hřeben by se nepohnul. Zadejte π · roztečný průměr pastorku (záporná hodnota obrátí směr posuvu).");
  if (type === "screw" && v === 0) return tr("Stoupání nesmí být 0 – matice by se po šroubu neposouvala. Levý závit zvolte zaškrtnutím, ne nulou.");
  return null;
}

/**
 * Přípustnost mezí (vlna 24, U118 / U119): minimum nesmí být větší než maximum; úhlová mez se měří jako neorientovaný úhel
 * ploch / os 0–180° (záporné úhly a úhly nad 180° nemají význam). null = v pořádku.
 */
export function kinLimitsIssue(type: MateType, min: number | undefined, max: number | undefined): string | null {
  if (type !== "limitDistance" && type !== "limitAngle") return null;
  if (type === "limitAngle")
    for (const v of [min, max])
      if (v !== undefined && (v < 0 || v > 180))
        return tr("Úhlová mez {0}° je mimo rozsah – úhel ploch / os se měří bez znaménka od 0° do 180°. Zadejte meze v tomto rozsahu.", v);
  if (min !== undefined && max !== undefined && min > max) return tr("Minimum {0} je větší než maximum {1} – zadejte min ≤ max.", min, max);
  return null;
}

/** Nepovinný krok přeskočit (Závěs bez dosedacích rovin vynechá obě, Šířka s čepem 2. plochu jazýčku). */
export function skipSlot(p: PendingMate, s: SlotSpec): PendingMate {
  const keys: ("c" | "d")[] = p.mode === "hinge" ? ["c", "d"] : [s.key as "c" | "d"];
  return { ...p, skip: [...new Set([...(p.skip ?? []), ...keys])] };
}

const ISO_PITCH: [number, number][] = [
  [3, 0.5], [4, 0.7], [5, 0.8], [6, 1], [8, 1.25], [10, 1.5], [12, 1.75], [14, 2], [16, 2], [20, 2.5], [24, 3], [30, 3.5], [36, 4], [42, 4.5], [48, 5],
];
/** Hrubé stoupání ISO podle průměru (výchozí hodnota vazby Šroub). */
export function isoPitch(d: number): number {
  let best = ISO_PITCH[0];
  for (const x of ISO_PITCH) if (Math.abs(x[0] - d) < Math.abs(best[0] - d)) best = x;
  return best[1];
}
const r4 = (v: number) => Math.round(v * 1e4) / 1e4 || 0;

/**
 * Výchozí hodnoty z vybraných ploch (světové souřadnice): Ozubení poměr = rB / rA, Hřeben posuv = 2π·r pastorku, Šroub = hrubé
 * stoupání ISO podle průměru, meze = aktuální hodnota ± 10 mm / ± 15°.
 */
export function kinDefaults(type: KinMateType, A: FaceGeo | null, B: FaceGeo | null): { value?: number; min?: number; max?: number } {
  const rA = A?.radius ?? 0;
  const rB = B?.radius ?? 0;
  switch (type) {
    case "gear":
      return { value: rA > 0 && rB > 0 ? r4(rB / rA) : 1 };
    case "rack":
      return { value: r4(2 * Math.PI * (rA || 10)) };
    case "screw":
      return { value: isoPitch(2 * (rA || rB || 5)) };
    case "limitDistance": {
      if (!A || !B) return { min: 0, max: 10 };
      const n = B.normal;
      const g = (A.origin[0] - B.origin[0]) * n[0] + (A.origin[1] - B.origin[1]) * n[1] + (A.origin[2] - B.origin[2]) * n[2];
      return { min: Math.round(g) - 10, max: Math.round(g) + 10 };
    }
    case "limitAngle": {
      if (!A || !B) return { min: 0, max: 90 };
      const c = A.normal[0] * B.normal[0] + A.normal[1] * B.normal[1] + A.normal[2] * B.normal[2];
      const a = (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
      return { min: Math.max(0, Math.round(a) - 15), max: Math.min(180, Math.round(a) + 15) };
    }
    default:
      return {};
  }
}
