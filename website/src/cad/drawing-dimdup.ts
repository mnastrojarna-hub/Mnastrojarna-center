/**
 * Duplicitní kóty listu (ISO 129-1: každý rozměr jen jednou) – z GEOMETRIE kót a pohledů, ne z textu. Čistý modul (bez jádra):
 * volá ho `výkres stav` („Duplicity“), pravidla kót R18 (⚠ `drawing.dim-duplicate` – vyhodnocení listu, export, panel GUI)
 * a dokótování (`fillDims` – duplicitní kótu nevytvoří).
 *
 * Kóty mají stejný význam, když sdílejí aspoň jeden klíč:
 *  - délková kóta: osa a interval (i přes pohledy – `linMeaning`), šikmá: pohled a konce, popis: text bez počtu kusů;
 *  - kružnice v pohledu podél osy (vlna 24, kolo 6 – VER4-v-TXT-11, REG4-2-3): Ø, R, popis díry „Ø16 skrz“ s hrotem na
 *    kružnici, délková kóta přes celou kružnici („52“ přes hlavovou kružnici kola, „165“ přes přírubu), obrys kulatého dílu
 *    (rozpětí hlav zubů 50,629 × 50,889 a vzdálenost hlavy zubu od osy u lichého počtu zubů) → klíč kružnice v souřadnicích
 *    MODELU (osa, střed, poloměr) a – jen u obrysu dílu – intervaly průměru na obou kolmých osách;
 *  - Ø z boku (délková kóta „Ø52“ přes celý obrys pohledu kolmého na osu) → interval průměru na své ose s osou válce v rovině
 *    pohledu; kružnice ani Ø z boku nenesou polohu na ose, proto se napříč pohledy porovnává jen obrys dílu (zápich Ø100 ↧5
 *    nahoře a osazení Ø100 dole jsou různé plochy);
 *  - R oblouku rotační plochy (toroidní drážka, zaoblení osazení) – oba oblouky průřezu souměrné podle osy v pohledu (R3 vlevo
 *    i vpravo) jsou táž plocha.
 * Pomocná kóta v závorce (informativní, `pomocná=ano`) se do nových klíčů nepočítá.
 */
import { isRadialDim, type PlacedView, type ViewEnt } from "./drawing";
import { EQS_RE } from "./dim-brep";
import { linMeaning } from "./drawing-dims";
import { isAuxDim } from "./dim-tol";
import { ownFitKey } from "./w28vety/fit-of-face";
import type { DrawingAnnotation, Vec2, Vec3 } from "./types";

type DimA = Extract<DrawingAnnotation, { type: "dim" }>;
type Cam = NonNullable<PlacedView["cam"]>;
type ArcE = Extract<ViewEnt, { t: "arc" }>;

const r3 = (x: number) => (Math.abs(x) < 5e-4 ? 0 : Math.round(x * 1000) / 1000).toFixed(3);
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** osa modelu (±), se kterou je vektor rovnoběžný, jinak null */
function axisOf(v: Vec3): { k: 0 | 1 | 2; s: 1 | -1 } | null {
  const k = [0, 1, 2].reduce((m, i) => (Math.abs(v[i]) > Math.abs(v[m]) ? i : m), 0) as 0 | 1 | 2;
  return Math.abs(v[k]) > 0.999 ? { k, s: v[k] > 0 ? 1 : -1 } : null;
}
/** osy pohledu v osách modelu: vodorovná (u), svislá (v, nahoru), směr pohledu (d); šikmý pohled → null */
type AxMap = { ku: 0 | 1 | 2; su: 1 | -1; kv: 0 | 1 | 2; sv: 1 | -1; kd: 0 | 1 | 2 };
function axMap(cam: Cam | undefined): AxMap | null {
  if (!cam) return null;
  const x = axisOf(cam.x);
  const up = axisOf(cross(cam.d, cam.x));
  const d = axisOf(cam.d);
  return x && up && d ? { ku: x.k, su: x.s, kv: up.k, sv: up.s, kd: d.k } : null;
}
/** bod pohledu (y dolů) → souřadnice modelu na osách u, v (jako `linMeaning`: vodorovně a[0]·s, svisle −a[1]·s) */
const toModel = (m: AxMap, p: Vec2): [number, number] => [p[0] * m.su, -p[1] * m.sv];

/** kružnice v pohledu (střed v souřadnicích pohledu) */
type Circ = { c: Vec2; r: number };
/**
 * kružnice / oblouky pohledu sloučené podle středu a poloměru; proložené oblouky (obrys anuloidu, zaoblení) ano, kromě boků
 * zubů ozubeného kola (`teeth`) a svarového kovu
 */
function circlesOf(v: PlacedView): (Circ & { arcs: ArcE[] })[] {
  const out: (Circ & { arcs: ArcE[] })[] = [];
  for (const e of v.ents ?? []) {
    if (e.t !== "arc" || (e.fit && v.teeth)) continue;
    if (v.weld?.some((w) => Math.abs(w.r - e.r) < 1e-3 && Math.hypot(w.c[0] - e.c[0], w.c[1] - e.c[1]) < 1e-3)) continue;
    const tol = 1e-3 + 1e-4 * e.r;
    const hit = out.find((x) => Math.abs(x.r - e.r) <= tol && Math.hypot(x.c[0] - e.c[0], x.c[1] - e.c[1]) <= tol);
    if (hit) hit.arcs.push(e);
    else out.push({ c: e.c, r: e.r, arcs: [e] });
  }
  return out;
}
const EXT_TOL = 0.01;
/** rovná hrana pohledu leží na přímce u = `at` (osa pohledu `u` = 0 vodorovně, 1 svisle) – plocha v kraji, ne kružnice */
const flatAt = (v: PlacedView, u: 0 | 1, at: number) => (v.ents ?? []).some((e) => e.t === "line" && Math.abs(e.a[u] - at) <= EXT_TOL && Math.abs(e.b[u] - at) <= EXT_TOL && Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) > 0.05);

/**
 * Délková kóta (vodorovná / svislá) v pohledu měří kružnici: celý průměr (konce = krajní body kružnice), obrys kulatého dílu
 * (konce = kraje obrysu pohledu, oba na kružnici – hlavy zubů) nebo vzdálenost osy od kraje kulatého obrysu. V krajích nesmí
 * ležet rovná hrana (čtverec s kružnicí uvnitř měří čtverec).
 */
function linCircle(v: PlacedView, a: DimA): Circ | null {
  if (a.kind !== "horizontal" && a.kind !== "vertical") return null;
  const u: 0 | 1 = a.kind === "horizontal" ? 0 : 1;
  const p = a as unknown as { a: Vec2; b: Vec2 };
  const lo = Math.min(p.a[u], p.b[u]);
  const hi = Math.max(p.a[u], p.b[u]);
  if (hi - lo < 1e-6) return null;
  const vlo = u === 0 ? v.x0 : v.y0;
  const vhi = vlo + (u === 0 ? v.w : v.h);
  const edge = (x: number) => Math.abs(x - vlo) <= EXT_TOL || Math.abs(x - vhi) <= EXT_TOL;
  let best: Circ | null = null;
  for (const k of circlesOf(v)) {
    const cu = k.c[u];
    const tol = Math.max(EXT_TOL, 1e-4 * k.r);
    const exact = Math.abs(lo - (cu - k.r)) <= tol && Math.abs(hi - (cu + k.r)) <= tol;
    // obrys kulatého dílu: oba konce na krajích obrysu pohledu, uvnitř kružnice a skoro celý průměr (hlavy zubů)
    const outline = !exact && edge(lo) && edge(hi) && lo >= cu - k.r - tol && hi <= cu + k.r + tol && hi - lo >= 1.6 * k.r;
    // osa → kraj kulatého obrysu (poloha osy od hlavy zubu)
    const radial = !exact && !outline && ((Math.abs(lo - cu) <= tol && edge(hi) && hi <= cu + k.r + tol && hi - cu >= 0.8 * k.r) || (Math.abs(hi - cu) <= tol && edge(lo) && lo >= cu - k.r - tol && cu - lo >= 0.8 * k.r));
    if (!exact && !outline && !radial) continue;
    // výseč (jediný oblouk bez vrcholu na kraji): šířka 34,64 vede do jeho konce a z R40 neplyne – kus chybějící k vrcholu je
    // povolený jen hlavové kružnici ozubení, kterou tvoří řada oblouků
    const end = radial ? (Math.abs(lo - cu) <= tol ? hi : lo) : NaN;
    const short = radial ? Math.abs(Math.abs(end - cu) - k.r) > tol : outline;
    if (short && k.arcs.length < 3) continue;
    const ends = radial ? [Math.abs(lo - cu) <= tol ? hi : lo] : [lo, hi];
    if (ends.some((x) => flatAt(v, u, x))) continue;
    if (!best || k.r > best.r) best = { c: k.c, r: k.r };
  }
  return best;
}

/** kružnice pohledu, na které leží hrot popisu (Ø / R s hodnotou); null = popis nemíří na kružnici té hodnoty */
function calloutCircle(v: PlacedView, a: Extract<DrawingAnnotation, { type: "callout" }>): (Circ & { rad: boolean }) | null {
  const m = /^\s*(?:\d+×\s*)?([ØR⌀])\s*(\d+(?:[.,]\d+)?)/.exec(a.lines[0] ?? "");
  if (!m) return null;
  const val = Number(m[2].replace(",", "."));
  const rad = m[1] === "R";
  const r = rad ? val : val / 2;
  const tol = Math.max(0.01, 2e-3 * r);
  // popis díry nese svou kružnici (Chytré kóty / dokótovat) – jen když má hodnotu popisu (zahloubení: první řádek = díra)
  if (a.circle && Math.abs(a.circle.r - r) <= tol) return { c: a.circle.c, r: a.circle.r, rad };
  // nejbližší poloměr: u velkých průměrů (Ø726 a Ø726,8) vyhoví toleranci i sousední kružnice (MO28-22)
  let best: Circ | null = null;
  for (const k of circlesOf(v)) {
    if (Math.abs(k.r - r) > tol || (best && Math.abs(best.r - r) <= Math.abs(k.r - r))) continue;
    if (Math.abs(Math.hypot(a.tip[0] - k.c[0], a.tip[1] - k.c[1]) - k.r) <= Math.max(0.05, 0.02 * k.r)) best = { c: k.c, r: k.r };
  }
  return best && { ...best, rad };
}

/**
 * interval [lo, hi] na ose pohledu `u` (0 vodorovně, 1 svisle) pokrývá celý obrys pohledu – rozměr přes celý díl. Jen takový
 * průměr se porovnává napříč pohledy (`D`): kružnice v pohledu podél osy nenese polohu na ose (zápich Ø100 ↧5 nahoře a osazení
 * Ø100 dole jsou různé plochy), obrys dílu je ale na ose jen jeden (hlavová kružnice kola, příruba, válec).
 */
function covers(v: PlacedView, u: 0 | 1, lo: number, hi: number): boolean {
  const vlo = u === 0 ? v.x0 : v.y0;
  const vhi = vlo + (u === 0 ? v.w : v.h);
  return vhi - vlo > EXT_TOL && lo <= vlo + EXT_TOL && hi >= vhi - EXT_TOL;
}

/**
 * klíče kružnice v pohledu: kružnice v modelu (osa, střed, poloměr) a – jen u obrysu dílu (`covers`) – intervaly průměru na
 * kolmých osách
 */
function circleKeys(v: PlacedView, c: Circ, dia: boolean): string[] {
  const m = axMap(v.cam);
  if (!m) return [`R:${v.key}:${r3(c.c[0])},${r3(c.c[1])}:${r3(c.r)}`];
  const [cu, cv] = toModel(m, c.c);
  const at: [number, number, 0 | 1][] = [
    [m.ku, cu, 0],
    [m.kv, cv, 1],
  ];
  at.sort((x, y) => x[0] - y[0]);
  const keys = [`O:${m.kd}:${at.map(([k, x]) => `${k}=${r3(x)}`).join(",")}:${r3(c.r)}`];
  if (dia) for (const [k, x, u] of at) if (covers(v, u, c.c[u] - c.r, c.c[u] + c.r)) keys.push(`D:${m.kd}:${k}:${r3(x - c.r)}:${r3(x + c.r)}`);
  return keys;
}

/**
 * R oblouku rotační plochy: oblouk průřezu v pohledu s osou rotační plochy v rovině pohledu (čerchovaná osa) – klíč = osa,
 * poloha na ose, vzdálenost od osy a R; oba oblouky souměrné podle osy (vlevo i vpravo) mají týž klíč. Rotační plochu musí
 * potvrdit pohled podél té osy: kružnice se středem na ose v pásu vzdálenost ± R (zaoblení rohů desky souměrné podle osy
 * díry v něm kružnici nemají – to jsou dvě různá zaoblení).
 */
function torusKeys(views: readonly PlacedView[], v: PlacedView, c: Circ): string[] {
  const out: string[] = [];
  const m = axMap(v.cam);
  if (!m) return out;
  for (const [p, q] of v.axes ?? []) {
    const vert = Math.abs(p[0] - q[0]) < 1e-6;
    const horiz = Math.abs(p[1] - q[1]) < 1e-6;
    if (!vert && !horiz) continue;
    const off = vert ? p[0] : p[1];
    const d = Math.abs((vert ? c.c[0] : c.c[1]) - off);
    if (d < 1e-3) continue;
    // osa rotace v modelu: směr (svislá čára = osa v, vodorovná = osa u) a poloha na kolmé ose roviny pohledu
    const kAx = vert ? m.kv : m.ku;
    const kPos = vert ? m.ku : m.kv;
    const pos = vert ? off * m.su : -off * m.sv;
    const tol = Math.max(0.01, 1e-3 * (d + c.r));
    const seen = views.some((w) => {
      const mw = axMap(w.cam);
      if (!mw || mw.kd !== kAx) return false;
      return circlesOf(w).some((k) => {
        const [cu, cv] = toModel(mw, k.c);
        const at = mw.ku === kPos ? cu : mw.kv === kPos ? cv : NaN;
        return Math.abs(at - pos) <= tol && k.r >= d - c.r - tol && k.r <= d + c.r + tol;
      });
    });
    if (!seen) continue;
    const t = vert ? c.c[1] : c.c[0];
    out.push(`T:${v.key}:${vert ? "v" : "h"}${r3(off)}:${r3(t)}:${r3(d)}:${r3(c.r)}`);
  }
  return out;
}

/** Ø z boku: délková kóta s „Ø“ přes celý obrys pohledu – interval průměru na své ose, osa válce = druhá osa roviny pohledu */
function sideDiaKeys(v: PlacedView, a: DimA): string[] {
  if (a.kind !== "horizontal" && a.kind !== "vertical") return [];
  if (!/^\s*(?:\d+×\s*)?[Ø⌀]/.test(a.prefix ?? "")) return [];
  const m = axMap(v.cam);
  if (!m) return [];
  const p = a as unknown as { a: Vec2; b: Vec2 };
  const h = a.kind === "horizontal";
  const k = h ? m.ku : m.kv;
  const other = h ? m.kv : m.ku;
  const u: 0 | 1 = h ? 0 : 1;
  // jen Ø přes celý obrys pohledu (viz `covers`) – osazení stejného průměru jinde na ose je jiná plocha
  if (!covers(v, u, Math.min(p.a[u], p.b[u]), Math.max(p.a[u], p.b[u]))) return [];
  const x0 = h ? toModel(m, p.a)[0] : toModel(m, p.a)[1];
  const x1 = h ? toModel(m, p.b)[0] : toModel(m, p.b)[1];
  return [`D:${other}:${k}:${r3(Math.min(x0, x1))}:${r3(Math.max(x0, x1))}`];
}

/** popis slepé díry (hloubka ↧, ne „skrz“) */
const BLIND_RE = /↧/;
/** strana dílu, na kterou se pohled dívá (osa modelu a znaménko) */
const sideOf = (v: PlacedView): string | null => {
  const d = v.cam ? axisOf(v.cam.d) : null;
  return d ? `${d.k}${d.s > 0 ? "+" : "-"}` : null;
};
/** hrot popisu leží na díře pohledu – i na velkém průměru závitu „M6 ↧22“, kterému pohled nese jen kružnici vrtáku (Ø5) */
const onCircle = (v: PlacedView, tip: Vec2): boolean => circlesOf(v).some((k) => {
  const d = Math.hypot(tip[0] - k.c[0], tip[1] - k.c[1]) / k.r;
  return d > 0.98 && d < 1.3;
});
/** kružnice kóty platí z obou stran i jen pro stranu svého pohledu (shoda s popisem slepé díry) */
const bySide = (v: PlacedView, k: string): string[] => {
  const s = k.startsWith("O:") ? sideOf(v) : null;
  return s ? [k, `${k}~${s}`] : [k];
};

/**
 * Řada stejných radiálních děr rovnoměrně po obvodu popsaná z boku („9× M8 ↧16 rovnoměrně“ na stěně díry v řezu): dvě řady ve dvou
 * rovinách dílu mají stejný text, ale jsou to jiné díry. Rovinu řady určuje stěna, na kterou ukazuje odkaz.
 */
const rowPlane = (v: PlacedView, tip: Vec2): string => {
  for (const e of v.ents ?? []) {
    if (e.t !== "line" || e.hidden) continue;
    for (const i of [0, 1] as const) {
      const j = 1 - i;
      if (Math.abs(e.a[i] - e.b[i]) < 1e-3 && Math.abs(e.a[i] - tip[i]) < 0.05 && tip[j] > Math.min(e.a[j], e.b[j]) - 0.05 && tip[j] < Math.max(e.a[j], e.b[j]) + 0.05) return `@${v.key}:${i}:${r3(e.a[i])}`;
    }
  }
  return "";
};

/** klíče významu kóty (prázdné = kóta se neporovnává) */
export function dimMeaningKeys(views: readonly PlacedView[], a: DrawingAnnotation): string[] {
  const v = views.find((x) => x.key === a.view);
  const keys: string[] = [];
  if (a.type === "dim") {
    // počátek „0“ každé řady souřadnic není opakovaný rozměr (MO28-29)
    if ((a as { ord?: boolean }).ord && (a.kind === "horizontal" ? a.a[0] === a.b[0] : a.kind === "vertical" && a.a[1] === a.b[1])) return keys;
    if ((a.kind === "horizontal" || a.kind === "vertical") && v?.cam) keys.push(linMeaning(v.cam, a.kind === "horizontal" ? "h" : "v", (a as unknown as { a: Vec2 }).a, (a as unknown as { b: Vec2 }).b, a.prefix ?? a.text ?? "") + ownFitKey(a.auto));
    else if (a.kind === "aligned") keys.push(`A:${a.view}:${[a.a, a.b].map((p) => p.map((x) => x.toFixed(3)).join()).sort().join("|")}`);
    // pomocná kóta v závorce (výslovně informativní), souřadnicová kóta a kóta mimo pohled se do nových klíčů nepočítají
    if (!v || isAuxDim(a) || ownFitKey(a.auto) || (a as { ord?: boolean }).ord) return keys;
    // TXT-11: Ø12 a R6 na téže kružnici jsou totéž kótování (klíč = kružnice, ne druh kóty)
    if (isRadialDim(a)) {
      const c = { c: a.c, r: a.r };
      keys.push(...circleKeys(v, c, a.kind === "diameter").flatMap((k) => bySide(v, k)));
      if (a.kind === "radius") keys.push(...torusKeys(views, v, c));
      return keys;
    }
    const lc = linCircle(v, a);
    if (lc) keys.push(...circleKeys(v, lc, true).flatMap((k) => bySide(v, k)));
    else keys.push(...sideDiaKeys(v, a));
    return keys;
  }
  if (a.type === "callout") {
    const c = v ? calloutCircle(v, a) : null;
    // stejné díry rovnoměrně na dvou roztečných kružnicích (20× Ø18 a 12× Ø18) jsou dvě skupiny – popis patří své kružnici
    const own = c && v && EQS_RE().test(a.lines[0] ?? "") ? `@${v.key}:${r3(Math.hypot(c.c[0] - v.x0 - v.w / 2, c.c[1] - v.y0 - v.h / 2))}` : v && !c && EQS_RE().test(a.lines[0] ?? "") ? rowPlane(v, a.tip) : "";
    const text = `C:${a.lines.map((l) => l.replace(/^\d+× /, "")).join("|")}${own}`;
    // slepé díry z protilehlých stran (2× M6 ↧22 shora a 2× M6 ↧22 zespodu) jsou různé díry, i když leží proti sobě: popis platí
    // jen pro stranu, ze které se pohled dívá; popis mimo kružnici stranu neurčuje, a proto se porovná se všemi
    const blind = BLIND_RE.test(a.lines.join(" "));
    const side = blind && v && (c || a.circle || onCircle(v, a.tip)) ? sideOf(v) : null;
    // samotná hloubka „↧3“ patří tvaru, na který odkaz ukazuje – dvě stejně hluboké kapsy nejsou jeden rozměr dvakrát
    const spot = v && /^↧\S+$/.test(a.lines.join(" ").trim()) ? `@${v.key}:${r3(a.tip[0])}:${r3(a.tip[1])}` : "";
    keys.push(...(!blind ? [text] : spot ? [`${text}${spot}`] : side ? [`${text}@${side}`] : ["0+", "0-", "1+", "1-", "2+", "2-"].map((x) => `${text}@${x}`)));
    if (v && c) {
      keys.push(...circleKeys(v, c, !c.rad).flatMap((k) => (!k.startsWith("O:") ? [k] : side ? [`${k}~${side}`] : bySide(v, k))));
      if (c.rad) keys.push(...torusKeys(views, v, c));
    }
  }
  return keys;
}

/** Skupiny kót se stejným významem (sdílený klíč – viz hlavička) – duplicity v pořadí listu. */
export function dimDuplicates(views: readonly PlacedView[], anns: readonly DrawingAnnotation[]): DrawingAnnotation[][] {
  const parent = anns.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const first = new Map<string, number>();
  anns.forEach((a, i) => {
    if (a.type !== "dim" && a.type !== "callout") return;
    for (const k of new Set(dimMeaningKeys(views, a))) {
      const j = first.get(k);
      if (j === undefined) first.set(k, i);
      else parent[find(i)] = find(j);
    }
  });
  const groups = new Map<number, DrawingAnnotation[]>();
  anns.forEach((a, i) => {
    if (a.type !== "dim" && a.type !== "callout") return;
    const g = find(i);
    groups.set(g, [...(groups.get(g) ?? []), a]);
  });
  return [...groups.values()].filter((g) => g.length > 1);
}

/**
 * Pořadí kót duplicitní skupiny podle toho, jak snadno se dají postradat (dokótovat i rada ⚠ drawing.dim-duplicate):
 * 0 = popis (díra / zaoblení – nese i hloubku, počet), 1 = tolerovaná / funkční kóta, 2 = Ø / R (kulatý prvek), 3 = prostá
 * délková kóta. Nadbytečná je ta s nejvyšším číslem.
 */
export function dimDupRank(a: DrawingAnnotation, functional?: (a: DrawingAnnotation) => boolean): number {
  if (a.type !== "dim") return 0;
  if (a.tolerance || functional?.(a)) return 1;
  if (a.kind === "diameter" || a.kind === "radius" || /^\s*(?:\d+×\s*)?[Ø⌀R]/.test(a.prefix ?? "")) return 2;
  return 3;
}

/** kóty listu se stejným významem jako `a` (sdílený klíč) – bez `a` samotné */
export function dimSameMeaning(views: readonly PlacedView[], anns: readonly DrawingAnnotation[], a: DrawingAnnotation): DrawingAnnotation[] {
  const keys = new Set(dimMeaningKeys(views, a));
  if (!keys.size) return [];
  return anns.filter((b) => b !== a && b.id !== a.id && (b.type === "dim" || b.type === "callout") && dimMeaningKeys(views, b).some((k) => keys.has(k)));
}
