/**
 * Rozmístění pozic (balónků) sestavy na listu (vlna 22, bod 17) – čistý modul bez jádra.
 *
 * Dřív: jedna nebo dvě řady nad / pod hlavním pohledem, souřadnice oříznuté k rámu (`clampX`) → u 30–100 dílů se balónky
 * srazily na jednu hromadu, odkazové čáry se křížily přes celý pohled a nic se nehlásilo. Teď:
 * - každá pozice patří pohledu: ručně (`DrawingOptions.balloonViews`, `výkres pozice pohled horní 1-12`), jinak hlavnímu
 *   pohledu; co se k hlavnímu pohledu nevejde, přeteče do dalších pohledů, kde je komponenta vidět (auto);
 * - sloty po obvodu pohledu (4 strany, víc řad ven), pořadí podle úhlu kotvy ke středu pohledu, nejbližší volný slot,
 *   výměny dvojic proti křížení odkazových čar (2-opt); co pořád kříží nebo je delší než mez pohledu, se přesune na jiný volný
 *   slot bez křížení s kratším odkazem (kolo 7);
 * - balónek se nepoloží přes text, kótu, tabulku, razítko, jiný pohled, rám ani jiný balónek; co se nevejde nikam, zůstane
 *   na nejlepším místě a označí se `lost` (kontrola překryvů listu ho započte – nikdy tichý překryv);
 * - zamčená pozice (`GenEdit.lock`, absolutní střed na listu) a posunutá (`GenEdit.move`, relativně k automatické poloze)
 *   přežijí přepočet; zamčené jsou pevné překážky pro ostatní.
 * Klíče úprav zůstávají `pos:<číslo>` (vlna E, `výkres vygenerované …`).
 */
import type { Vec2, Vec3 } from "./types";
import { clockwiseRing, ringDisorder, ringSpots } from "./w26podsestavy/ring-order";

export type BRect = { x: number; y: number; w: number; h: number };
/** pohled pro pozice: klíč, obdélník geometrie na listu, promítnutí bodu modelu na list, místo pro kóty po stranách */
export type BView = { key: string; rect: BRect; project: (p: Vec3) => Vec2; pad?: Partial<Record<"l" | "t" | "r" | "b", number>>; /** co je v pohledu vidět (souřadnice listu, N22-08 – w26vykres/owner.ts): pořadí položky na místě, body uvnitř viditelných ploch položky, viditelná plocha [mm²] */ seen?: { at: (q: Vec2) => number; spots: (item: number) => { p: Vec2; d: number }[]; area: (item: number) => number } };
export type BItem = { pos: number; name?: string; /** obálky výskytů komponenty (svět) – kotva na prvním viditelném */ boxes: [Vec3, Vec3][]; /** podsestava – její pozice drží pohromadě v jednom pohledu */ group?: string };
export type BalloonMode = "auto" | "moved" | "locked";
export type PlacedBalloon = {
  id: string;
  pos: number;
  view: string;
  /** střed kroužku na listu */
  x: number;
  y: number;
  /** kotva (konec odkazové čáry) na listu */
  a: Vec2;
  mode: BalloonMode;
  /** přiřazení pohledu: ručně (`balloonViews`) nebo automaticky */
  assigned: "user" | "auto";
  /** nenašlo se volné místo – leží na nejlepším možném (kontrola překryvů ho započte) */
  lost?: boolean;
};
export type BalloonLayout = { /** pozice dílů, které v žádném pohledu nejsou vidět */ hidden: number[]; placed: PlacedBalloon[]; lost: number; crossings: number; /** pozice s přiřazeným pohledem, který na listu není */ missingView: number[]; /** pozice, jejichž odkaz vede přes jiný díl nebo pohled (jen s mapou viditelnosti, N22-08) */ through: number[] };

export type BalloonInput = {
  items: BItem[];
  /** pohledy v pořadí přednosti (hlavní první) */
  views: BView[];
  /** pos → klíč pohledu (ručně přiřazené) */
  assign?: Record<string, string>;
  /** úpravy vygenerovaných objektů (klíče pos:<n>) */
  edit?: { off?: string[]; move?: Record<string, Vec2>; lock?: Record<string, Vec2> };
  /** obsazená místa listu (texty, kóty, tabulky, razítko, izometrie …) */
  obstacles: BRect[];
  /** povolená plocha (vnitřek rámu s odstupem) */
  bounds: BRect;
  /** poloměr kroužku [mm] */
  R?: number;
  /** čáry kót listu (kótovací a pomocné čáry) – odkaz je nemá křížit (kolo 6) */
  lines?: [Vec2, Vec2][];
  /** osy souměrnosti: odkaz vedený po ose s ní splyne (MO28-47) */
  axes?: [Vec2, Vec2][];
  /** krok 3b (přesun na volný slot) – false jen pro testy: poloha pozice před přesunem */
  relocate?: boolean;
  /**
   * vlna 26: pohled v řezu – součásti v sobě (čep v pouzdru v desce). Kotva leží tam, kde průmět součásti nezakrývá průmět jiné;
   * střed obálky pouzdra jinak ukazoval na čep
   */
  nested?: boolean;
};

/** odkaz nesmí vést blíž než toto ke kotvě jiné pozice (kontrola listu hlásí pod 1 mm – drawing-overlaps.ts) [mm] */
const ANCHOR_GAP = 1.5;
/** nejvíc pozic, které se řadí podle čísel – víc jich obíhá pohled podle polohy dílů */
const ORDER_MAX = 12;
/** odkaz přes cizí součást: raději o tolik mm delší odkaz odjinud (N22-08) */
const FOREIGN = 40;
/** vzdálenost bodu c od úsečky ab */
function segDist(a: Vec2, b: Vec2, c: Vec2): number {
  const x = b[0] - a[0];
  const y = b[1] - a[1];
  const L2 = x * x + y * y;
  const t = L2 > 1e-12 ? Math.max(0, Math.min(1, ((c[0] - a[0]) * x + (c[1] - a[1]) * y) / L2)) : 0;
  return Math.hypot(a[0] + x * t - c[0], a[1] + y * t - c[1]);
}
/** klíč buňky mřížky (číslo – text by se skládal u každého dotazu) */
const cellOf = (gx: number, gy: number) => gx * 65536 + gy;
/** mřížka úseček (čáry kót) pro dotaz „kříží odkaz nějakou čáru“ (buňka 10 mm) */
class LineIndex {
  private cells = new Map<number, number[]>();
  private readonly C = 10;
  constructor(private readonly segs: [Vec2, Vec2][]) {
    segs.forEach(([a, b], i) => {
      for (let gx = Math.floor(Math.min(a[0], b[0]) / this.C); gx <= Math.floor(Math.max(a[0], b[0]) / this.C); gx++)
        for (let gy = Math.floor(Math.min(a[1], b[1]) / this.C); gy <= Math.floor(Math.max(a[1], b[1]) / this.C); gy++) {
          const k = cellOf(gx, gy);
          const l = this.cells.get(k);
          if (l) l.push(i);
          else this.cells.set(k, [i]);
        }
    });
  }
  crosses(p: Vec2, q: Vec2): boolean {
    for (let gx = Math.floor(Math.min(p[0], q[0]) / this.C); gx <= Math.floor(Math.max(p[0], q[0]) / this.C); gx++)
      for (let gy = Math.floor(Math.min(p[1], q[1]) / this.C); gy <= Math.floor(Math.max(p[1], q[1]) / this.C); gy++)
        for (const i of this.cells.get(cellOf(gx, gy)) ?? []) {
          if (segmentsCross(p, q, this.segs[i][0], this.segs[i][1])) return true;
        }
    return false;
  }
}

const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** strana bodu c od přímky ab */
const turnOf = (a: Vec2, b: Vec2, c: Vec2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

/** úsečky ab a cd se protínají (vlastní průnik, společný konec se nepočítá) */
export function segmentsCross(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  // bez dočasných polí: u stovek pozic se volá stomilionkrát (vlna 27, velká sestava)
  if (!(turnOf(a, b, c) * turnOf(a, b, d) < -1e-9)) return false;
  return turnOf(c, d, a) * turnOf(c, d, b) < -1e-9;
}

/** úsečka ab prochází kruhem (střed c, poloměr r) */
export function segmentHitsCircle(a: Vec2, b: Vec2, c: Vec2, r: number): boolean {
  return segDist(a, b, c) < r - 1e-6;
}

const rectHit = (a: BRect, b: BRect) => a.x < b.x + b.w - 1e-6 && b.x < a.x + a.w - 1e-6 && a.y < b.y + b.h - 1e-6 && b.y < a.y + a.h - 1e-6;
const inRect = (a: BRect, b: BRect) => a.x >= b.x - 1e-6 && a.y >= b.y - 1e-6 && a.x + a.w <= b.x + b.w + 1e-6 && a.y + a.h <= b.y + b.h + 1e-6;

/** mřížka obdélníků pro rychlý dotaz na překryv (buňka 20 mm) */
class RectIndex {
  private cells = new Map<number, number[]>();
  private rects: BRect[] = [];
  private readonly C = 20;
  add(r: BRect) {
    const i = this.rects.push(r) - 1;
    for (let gx = Math.floor(r.x / this.C); gx <= Math.floor((r.x + r.w) / this.C); gx++)
      for (let gy = Math.floor(r.y / this.C); gy <= Math.floor((r.y + r.h) / this.C); gy++) {
        const k = cellOf(gx, gy);
        const l = this.cells.get(k);
        if (l) l.push(i);
        else this.cells.set(k, [i]);
      }
  }
  hit(r: BRect): boolean {
    for (let gx = Math.floor(r.x / this.C); gx <= Math.floor((r.x + r.w) / this.C); gx++)
      for (let gy = Math.floor(r.y / this.C); gy <= Math.floor((r.y + r.h) / this.C); gy++) {
        for (const i of this.cells.get(cellOf(gx, gy)) ?? []) if (rectHit(this.rects[i], r)) return true;
      }
    return false;
  }
}

/** Kotvy komponenty v pohledu: střed prvního výskytu a body uvnitř jeho průmětu (záložní, když kotva splývá s jinou). */
function anchorsOf(it: BItem, v: BView): Vec2[] {
  const out: Vec2[] = [];
  for (const [lo, hi] of it.boxes.slice(0, 4)) {
    const pts: Vec2[] = [];
    for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) pts.push(v.project([x, y, z]));
    const x0 = Math.min(...pts.map((p) => p[0]));
    const x1 = Math.max(...pts.map((p) => p[0]));
    const y0 = Math.min(...pts.map((p) => p[1]));
    const y1 = Math.max(...pts.map((p) => p[1]));
    out.push([(x0 + x1) / 2, (y0 + y1) / 2]);
    for (const fx of [0.3, 0.7, 0.5]) for (const fy of [0.3, 0.7, 0.5]) if (fx !== 0.5 || fy !== 0.5) out.push([x0 + (x1 - x0) * fx, y0 + (y1 - y0) * fy]);
  }
  return out;
}

/** komponenta je v pohledu vidět (průmět první obálky má nenulovou plochu a leží v obdélníku pohledu) */
function visibleIn(it: BItem, v: BView): boolean {
  const b = it.boxes[0];
  if (!b) return false;
  const c = v.project([(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2, (b[0][2] + b[1][2]) / 2]);
  return c[0] >= v.rect.x - 1 && c[0] <= v.rect.x + v.rect.w + 1 && c[1] >= v.rect.y - 1 && c[1] <= v.rect.y + v.rect.h + 1;
}

/** sloty po obvodu pohledu: řady ven od obdélníku (s místem pro kóty), rozteč 2R + 2 */
function slotsOf(v: BView, R: number, rings: number): { p: Vec2; ring: number }[] {
  const out: { p: Vec2; ring: number }[] = [];
  const step = 2 * R + 2;
  for (let k = 0; k < rings; k++) {
    const off = (side: "l" | "t" | "r" | "b") => Math.max(8, (v.pad?.[side] ?? 0) + 3) + R + k * step;
    const x0 = v.rect.x - off("l");
    const x1 = v.rect.x + v.rect.w + off("r");
    const y0 = v.rect.y - off("t");
    const y1 = v.rect.y + v.rect.h + off("b");
    const edge = (a: Vec2, b: Vec2) => {
      const L = dist(a, b);
      const n = Math.max(1, Math.floor(L / step));
      for (let i = 0; i < n; i++) out.push({ p: [a[0] + ((b[0] - a[0]) * (i + 0.5)) / n, a[1] + ((b[1] - a[1]) * (i + 0.5)) / n], ring: k });
    };
    edge([x0, y0], [x1, y0]);
    edge([x1, y0], [x1, y1]);
    edge([x1, y1], [x0, y1]);
    edge([x0, y1], [x0, y0]);
  }
  return out;
}

/** „1-12,15 20“ → [1…12, 15, 20] (čárky, mezery, rozsahy s pomlčkou / en-dash) */
export function parsePositions(s: string): number[] {
  const out: number[] = [];
  for (const part of s.split(/[\s,;]+/).filter(Boolean)) {
    const m = /^(\d+)(?:\s*[-–…]\s*(\d+))?$/.exec(part);
    if (!m) throw new Error(part);
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    for (let i = Math.min(a, b); i <= Math.max(a, b) && out.length < 10000; i++) if (!out.includes(i)) out.push(i);
  }
  return out;
}

/** pozice jako krátký text rozsahů: [1,2,3,5,7,8] → „1–3, 5, 7–8“ */
export function rangesText(ps: number[]): string {
  const s = [...new Set(ps)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < s.length; ) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(j > i ? `${s[i]}–${s[j]}` : String(s[i]));
    i = j + 1;
  }
  return out.join(", ");
}

/**
 * Pozice v řadě nad / pod / vedle pohledu v pořadí čísel: kotvy i balónky jdou stejným směrem (odkazy se nekříží), řada má
 * stálou rozteč a leží na volném místě. null = nevejde se (zůstane běžné rozmístění).
 */
function orderedRow(v: BView, items: { it: BItem; a: Vec2[] }[], R: number, free: (p: Vec2) => boolean, hits: (p: Vec2, a: Vec2) => boolean, extra: (p: Vec2, a: Vec2, i: number) => number = () => 0, turned = false): { row: { p: Vec2; a: Vec2 }[]; cost: number } | null {
  const n = items.length;
  const step = 2 * R + 2;
  let best: { row: { p: Vec2; a: Vec2 }[]; cost: number } | null = null;
  const dirs = turned ? ([1, -1] as const) : ([1] as const); // −1 = čísla zdola nahoru / zprava doleva
  for (const dir of dirs) for (const side of ["b", "t", "r", "l"] as const)
    for (let ring = 0; ring < 3; ring++) {
      const off = Math.max(8, (v.pad?.[side] ?? 0) + 3) + R + ring * step;
      const k: 0 | 1 = side === "b" || side === "t" ? 0 : 1; // podél které osy řada běží
      const c = side === "b" ? v.rect.y + v.rect.h + off : side === "t" ? v.rect.y - off : side === "r" ? v.rect.x + v.rect.w + off : v.rect.x - off;
      const [lo, hi] = k === 0 ? [v.rect.x, v.rect.x + v.rect.w] : [v.rect.y, v.rect.y + v.rect.h];
      for (const gap of [step, 1.6 * step, 2.4 * step])
        for (let s = lo - step; s + (n - 1) * gap <= hi + step; s += 4) {
          const ps = items.map((_, j): Vec2 => ((i) => (k === 0 ? [s + i * gap, c] : [c, s + i * gap]) as Vec2)(dir > 0 ? j : n - 1 - j));
          if (!ps.every(free)) continue;
          // VE28-16: co už teď není levnější než nejlepší řada, nemůže vyhrát (odkazy cenu jen přidávají) – nezkouší se dál
          const base = ring * 10 + (k ? 10 : 0) + (dir < 0 ? 10 : 0);
          const over = (cost: number) => !!best && cost + base >= best.cost + 1e-6;
          // kotvy: nejkratší součet odkazů, souřadnice podél řady roste (dynamicky po položkách)
          let st: { a: Vec2[]; cost: number; at: number }[] = [{ a: [], cost: 0, at: -Infinity }];
          for (let i = 0; i < n && st.length; i++) {
            const next: typeof st = [];
            for (const q of items[i].a) {
              let prev: (typeof st)[number] | null = null;
              for (const t of st) if (t.at + ANCHOR_GAP < dir * q[k] && (!prev || t.cost < prev.cost)) prev = t;
              if (!prev) continue;
              const near = prev.cost + dist(ps[i], q) + Math.abs(q[k] - ps[i][k]);
              if (over(near) || hits(ps[i], q)) continue;
              const cost = near + extra(ps[i], q, i);
              if (!over(cost)) next.push({ a: [...prev.a, q], cost, at: dir * q[k] });
            }
            st = next;
          }
          const w = st.sort((x, y) => x.cost - y.cost)[0];
          if (!w) continue;
          const row = ps.map((p, i) => ({ p, a: w.a[i] }));
          const clean = row.every((x, i) => row.every((y, j) => i === j || (!segmentsCross(x.p, x.a, y.p, y.a) && !segmentHitsCircle(x.p, x.a, y.p, R + 0.3) && segDist(x.p, x.a, y.a) >= ANCHOR_GAP)));
          const cost = w.cost + ring * 10 + (k ? 10 : 0) + (dir < 0 ? 10 : 0);
          if (clean && (!best || cost < best.cost)) best = { row, cost };
        }
    }
  return best;
}

/** Rozmístí pozice na listu. */
export function layoutBalloons(inp: BalloonInput): BalloonLayout {
  const R = inp.R ?? 4;
  const views = inp.views;
  const vmap = new Map(views.map((v) => [v.key, v]));
  const occ = new RectIndex();
  for (const o of inp.obstacles) occ.add(o);
  // pohledy jsou překážky pro balónky (i vlastní – sloty leží vně)
  for (const v of views) occ.add({ x: v.rect.x - 1, y: v.rect.y - 1, w: v.rect.w + 2, h: v.rect.h + 2 });
  const placed: PlacedBalloon[] = [];
  const box = (p: Vec2): BRect => ({ x: p[0] - R - 0.6, y: p[1] - R - 0.6, w: 2 * R + 1.2, h: 2 * R + 1.2 });
  const free = (p: Vec2) => inRect(box(p), inp.bounds) && !occ.hit(box(p)) && placed.every((b) => Math.hypot(b.x - p[0], b.y - p[1]) >= 2 * R + 1);
  const lines = new LineIndex(inp.lines ?? []);
  /** odkaz leží na ose nebo těsně vedle ní (do 1 mm na obou koncích překrytí, aspoň 3 mm dlouho) */
  const axes = (inp.axes ?? []).flatMap(([s, e]) => {
    const L = dist(s, e);
    return L < 10 ? [] : [{ x: s[0], y: s[1], L, ux: (e[0] - s[0]) / L, uy: (e[1] - s[1]) / L }];
  });
  // ptá se na to každý zkoušený odkaz (statisíce dotazů na list sestavy) – bez polí a s rychlým vyřazením (VE28)
  const alongAxis = (p: Vec2, a: Vec2): boolean => {
    for (const o of axes) {
      const [px, py, ax, ay] = [p[0] - o.x, p[1] - o.y, a[0] - o.x, a[1] - o.y];
      const d0 = px * o.uy - py * o.ux;
      const d1 = ax * o.uy - ay * o.ux;
      if ((d0 > 1.001 && d1 > 1.001) || (d0 < -1.001 && d1 < -1.001)) continue; // celý odkaz na jedné straně osy
      const t0 = px * o.ux + py * o.uy;
      const t1 = ax * o.ux + ay * o.uy;
      const lo = Math.max(0, Math.min(t0, t1));
      const hi = Math.min(o.L, Math.max(t0, t1));
      if (hi - lo < 3) continue;
      const k = (d1 - d0) / (t1 - t0);
      if (Math.abs(d0 + k * (lo - t0)) < 1 && Math.abs(d0 + k * (hi - t0)) < 1) return true;
    }
    return false;
  };
  /**
   * odkaz z `p` ke kotvě `a` nevede přes jiný balónek, balónek v `p` neleží na cizím odkazu; odkaz nevede přes kotvu jiné
   * pozice ani cizí odkaz přes kotvu `a` (nešlo by poznat, kam vede – kolo 6), nekříží čáry kót ani odkaz zamčené pozice
   * (ten výměny proti křížení nepřesunou)
   */
  const leaderClear = (p: Vec2, a: Vec2, self?: { x: number; y: number }, anchors = true) =>
    !alongAxis(p, a) && placed.every((b) => b === self || (!segmentHitsCircle(p, a, [b.x, b.y], R + 0.3) && !segmentHitsCircle([b.x, b.y], b.a, p, R + 0.3) && (!anchors || (segDist(p, a, b.a) >= ANCHOR_GAP && segDist([b.x, b.y], b.a, a) >= ANCHOR_GAP)) && (b.mode !== "locked" || !segmentsCross(p, a, [b.x, b.y], b.a)))) && !lines.crosses(p, a);
  /** nejdelší rozumný odkaz pohledu: dál od kotvy je pozice nečitelná (kolo 6 – na A3 byl odkaz 243 mm) */
  const maxLead = (v: BView) => Math.max(40, 0.3 * (v.rect.w + v.rect.h));
  /** odkaz, který se tím vyhne cizímu dílu, smí být o něco delší – u velkých pohledů ne, tam je mez dlouhá už sama (N22-08) */
  const clearLead = (v: BView) => Math.max(maxLead(v), Math.min(100, 1.4 * maxLead(v)));
  const missingView: number[] = [];
  // klíče úprav (opakovaná pozice → pos:<n>#k jako vlna E)
  const seen = new Map<number, number>();
  const items = inp.items.map((it) => {
    const k = (seen.get(it.pos) ?? 0) + 1;
    seen.set(it.pos, k);
    return { it, id: k > 1 ? `pos:${it.pos}#${k}` : `pos:${it.pos}` };
  });
  const edit = inp.edit ?? {};
  const shown = items.filter((x) => !edit.off?.includes(x.id));
  const indexOf = new Map(inp.items.map((it, i) => [it, i]));
  /**
   * cizí součásti, přes které odkaz z balónku `p` ke kotvě `a` vede (N22-08): počet součástí, u jiného pohledu na trase
   * pohled jako celek. Bez mapy viditelnosti 0 (rozmístění po obálkách jako dřív).
   */
  const foreignIds = (p: Vec2, a: Vec2, it: BItem, v: BView): Set<number | string> => {
    if (!v.seen) return new Set();
    const me = indexOf.get(it)!;
    const L = dist(p, a);
    const ids = new Set<number | string>();
    for (let t = R; t < L; t += 0.5) {
      const q: Vec2 = [p[0] + ((a[0] - p[0]) * t) / L, p[1] + ((a[1] - p[1]) * t) / L];
      const o = v.seen.at(q);
      if (o !== -1 && o !== me) ids.add(o);
      for (const w of views) if (w !== v && q[0] > w.rect.x && q[0] < w.rect.x + w.rect.w && q[1] > w.rect.y && q[1] < w.rect.y + w.rect.h) ids.add(w.key);
    }
    return ids;
  };
  // tentýž odkaz zkouší řada i kruh pozic v několika kolech (vlna 27)
  const foreignMemo = new Map<string, number>();
  const foreign = (p: Vec2, a: Vec2, it: BItem, v: BView): number => {
    if (!v.seen) return 0;
    const k = `${v.key}|${indexOf.get(it)}|${p[0]}|${p[1]}|${a[0]}|${a[1]}`;
    const m = foreignMemo.get(k) ?? foreignIds(p, a, it, v).size;
    foreignMemo.set(k, m);
    return m;
  };
  const rectOf = (b: [Vec3, Vec3], v: BView): [number, number, number, number] => {
    const q = [0, 1, 2, 3, 4, 5, 6, 7].map((m) => v.project([b[m & 1][0], b[(m >> 1) & 1][1], b[(m >> 2) & 1][2]]));
    return [Math.min(...q.map((c) => c[0])), Math.min(...q.map((c) => c[1])), Math.max(...q.map((c) => c[0])), Math.max(...q.map((c) => c[1]))];
  };
  // průměty obálek a kotvy se během rozmístění nemění – počítají se jednou na pohled (vlna 27: u 260 pozic šly na ně minuty)
  const boxRects = new Map<string, [number, number, number, number][][]>();
  const boxRectsIn = (v: BView) => boxRects.get(v.key) ?? boxRects.set(v.key, inp.items.map((x) => x.boxes.slice(0, 4).map((b) => rectOf(b, v)))).get(v.key)!;
  const anchorMemo = new Map<string, Map<BItem, Vec2[]>>();
  const anchorsIn = (it: BItem, v: BView): Vec2[] => {
    const m = anchorMemo.get(v.key) ?? anchorMemo.set(v.key, new Map()).get(v.key)!;
    let a = m.get(it);
    if (!a) m.set(it, (a = findAnchors(it, v)));
    return a;
  };
  const findAnchors = (it: BItem, v: BView): Vec2[] => {
    // skutečně viditelné plochy součásti; tečka se na ni musí vejít (0,7 mm), jinak nejhlubší bod
    const sp = v.seen?.spots(indexOf.get(it)!);
    if (sp?.length) return sp.filter((x, i) => i === 0 || x.d >= 1).map((x) => x.p);
    const all = anchorsOf(it, v);
    if (!inp.nested || !it.boxes[0]) return all;
    const r = rectOf(it.boxes[0], v);
    const others = boxRectsIn(v).flatMap((l, i) => (inp.items[i] === it ? [] : l));
    // tenká stěna (pouzdro) je vidět jen u kraje průmětu
    const edge: Vec2[] = [0.06, 0.94].flatMap((fx) => [0.3, 0.7, 0.5].map((fy): Vec2 => [r[0] + (r[2] - r[0]) * fx, r[1] + (r[3] - r[1]) * fy]));
    // bod patří nejužší součásti, jejíž průmět ho obsahuje (čep v pouzdru v desce)
    const wide = (q: number[]) => Math.min(q[2] - q[0], q[3] - q[1]);
    // (jen v její ose – krajní body obálky stupňovitého čepu leží mimo čep)
    const mid = (c: Vec2) => Math.abs(c[0] - (r[0] + r[2]) / 2) < 0.01 * (r[2] - r[0]) + 0.01;
    const own = [...all, ...edge].filter((c) => !others.some((q) => (!mid(c) || wide(q) < wide(r) + 0.3) && c[0] > q[0] - 0.3 && c[0] < q[2] + 0.3 && c[1] > q[1] - 0.3 && c[1] < q[3] + 0.3));
    return own.length ? own : all;
  };
  const usedAnchors = new Map<string, Vec2[]>();
  /** kotva v pohledu: střed prvního výskytu; splývá-li s kotvou jiné pozice, bod uvnitř průmětu nejdál od ostatních */
  const anchorPick = (it: BItem, v: BView): Vec2 => {
    const cands = anchorsIn(it, v);
    const used = usedAnchors.get(v.key) ?? [];
    let best = cands[0] ?? [v.rect.x + v.rect.w / 2, v.rect.y + v.rect.h / 2];
    if (used.some((u) => dist(u, best) < 1.5)) {
      let bd = -1;
      for (const c of cands) {
        const d = used.length ? Math.min(...used.map((u) => dist(u, c))) : Infinity;
        if (d > bd) {
          bd = d;
          best = c;
        }
      }
    }
    return best;
  };
  const anchorUse = (v: BView, a: Vec2) => usedAnchors.set(v.key, [...(usedAnchors.get(v.key) ?? []), a]);
  const anchorFor = (it: BItem, v: BView): Vec2 => {
    const a = anchorPick(it, v);
    anchorUse(v, a);
    return a;
  };
  /**
   * Pohledy pro automatické přiřazení v pořadí vhodnosti: v pohledu, kde průmět komponenty zakrývá méně jiných komponent
   * (pole desek shora × zepředu, kde splývají), je pozice jednoznačná; při shodě pořadí pohledů (hlavní první).
   */
  const rects = new Map<string, [number, number, number, number][]>();
  for (const v of views)
    rects.set(
      v.key,
      shown.map(({ it }) => {
        const b = it.boxes[0];
        if (!b) return [0, 0, -1, -1];
        const pts: Vec2[] = [];
        for (const x of [b[0][0], b[1][0]]) for (const y of [b[0][1], b[1][1]]) for (const z of [b[0][2], b[1][2]]) pts.push(v.project([x, y, z]));
        return [Math.min(...pts.map((q) => q[0])), Math.min(...pts.map((q) => q[1])), Math.max(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[1]))];
      }),
    );
  const crowd = (i: number, v: BView) => {
    const rs = rects.get(v.key)!;
    const r = rs[i];
    const c: Vec2 = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
    let n = 0;
    rs.forEach((q, j) => {
      if (j !== i && c[0] > q[0] + 0.2 && c[0] < q[2] - 0.2 && c[1] > q[1] + 0.2 && c[1] < q[3] - 0.2) n++;
    });
    return n;
  };
  /** pohledy s mapou viditelnosti: 0 = díl je dobře vidět, 1 = jen kousek, ∞ = schovaný za jinými */
  const visible = (it: BItem, v: BView): number => {
    const s = v.seen?.spots(indexOf.get(it)!)[0];
    return !s ? Infinity : s.d >= 1 ? 0 : 1;
  };
  const mapped = views.length > 0 && views.every((v) => v.seen || v.key === "iso");
  /**
   * N22-08: rozdělení pozic před kreslením – podsestava drží v jednom pohledu (tam, kde je jejích dílů vidět nejvíc), pohled
   * dostane nejvýš tolik pozic, kolik se jich vejde do první řady kolem něj; jinak další pohled, kde je díl vidět.
   */
  const planned = new Map<BItem, BView>();
  if (mapped) {
    const open = shown.map((x) => x.it).filter((it) => !inp.assign?.[String(it.pos)]);
    const groups = new Map<string, BItem[]>();
    open.forEach((it) => {
      const k = it.group ? `g:${it.group}` : "";
      groups.set(k, [...(groups.get(k) ?? []), it]);
    });
    const step = 2 * R + 2;
    const cap = new Map(views.map((v) => [v.key, Math.floor((1.4 * (v.rect.w + v.rect.h)) / step)]));
    const load = new Map<string, number>();
    const put = (it: BItem, v: BView) => (planned.set(it, v), load.set(v.key, (load.get(v.key) ?? 0) + 1));
    const room = (v: BView) => cap.get(v.key)! - (load.get(v.key) ?? 0);
    const flat = views.filter((v) => v.seen);
    for (const [k, list] of [...groups].sort((a, b) => (a[0] ? 0 : 1) - (b[0] ? 0 : 1) || b[1].length - a[1].length)) {
      const best = k ? flat.map((v, i) => ({ v, i, n: list.filter((it) => visible(it, v) === 0).length })).sort((a, b) => (room(b.v) >= b.n ? 1 : 0) - (room(a.v) >= a.n ? 1 : 0) || b.n - a.n || a.i - b.i)[0]?.v : undefined;
      for (const it of list) {
        const c = flat.map((v, i) => ({ v, c: visible(it, v), i })).filter((x) => x.c < Infinity).sort((a, b) => a.c - b.c || (b.v === best ? 1 : 0) - (a.v === best ? 1 : 0) || (room(b.v) > 0 ? 1 : 0) - (room(a.v) > 0 ? 1 : 0) || a.i - b.i);
        if (c[0]) put(it, c[0].v);
      }
    }
  }
  const prefsOf = (i: number, it: BItem) => {
    const v0 = planned.get(it);
    const rest = views.filter((v) => v !== v0 && v.seen && visible(it, v) < Infinity).sort((a, b) => visible(it, a) - visible(it, b));
    return v0 ? [v0, ...rest] : prefsByBox(i, it);
  };
  const prefsByBox = (i: number, it: BItem) =>
    views
      .map((v, k) => ({ v, k, c: visibleIn(it, v) ? crowd(i, v) : Infinity }))
      .filter((x) => x.c < Infinity)
      .sort((p, q) => p.c - q.c || p.k - q.k)
      .map((x) => x.v);

  // 1) zamčené: absolutní poloha (pevná překážka pro ostatní)
  type Rest = { it: BItem; id: string; prefs: BView[]; assigned: "user" | "auto" };
  const rest: Rest[] = [];
  shown.forEach((x, i) => {
    const want = inp.assign?.[String(x.it.pos)];
    const wv = want ? vmap.get(want) : undefined;
    if (want && !wv) missingView.push(x.it.pos);
    const prefs = wv ? [wv] : prefsOf(i, x.it);
    if (!prefs.length && views[0]) prefs.push(views[0]);
    if (!prefs.length) return;
    const assigned = wv ? "user" : "auto";
    const lk = edit.lock?.[x.id];
    if (lk) {
      placed.push({ id: x.id, pos: x.it.pos, view: prefs[0].key, x: lk[0], y: lk[1], a: anchorFor(x.it, prefs[0]), mode: "locked", assigned });
      return;
    }
    rest.push({ ...x, prefs, assigned });
  });

  // 2) automaticky: nejdřív první řada kolem všech pohledů, pak další řady (odkaz vnější řady by vedl přes vnitřní
  //    balónky); v pohledu pořadí podle úhlu kotvy ke středu pohledu, nejbližší volný slot, odkaz nevede přes balónek
  // nejvýš 5 řad kolem pohledu (~50 mm) – dál od pohledu je pozice nečitelná
  const RINGS = 5;
  const slotsAll = new Map(views.map((v) => [v.key, slotsOf(v, R, RINGS)]));
  const results: PlacedBalloon[] = [];
  const angleIn = (x: Rest) => {
    const v = x.prefs[0];
    const a = anchorPick(x.it, v);
    return Math.atan2(a[1] - (v.rect.y + v.rect.h / 2), a[0] - (v.rect.x + v.rect.w / 2));
  };
  const angles = new Map(rest.map((x) => [x, angleIn(x)]));
  let pending = [...rest].sort((p, q) => views.indexOf(p.prefs[0]) - views.indexOf(q.prefs[0]) || angles.get(p)! - angles.get(q)!);
  /**
   * kotvy k vyzkoušení: zvolená (střed prvního výskytu, nebo bod nejdál od použitých) a body uvnitř průmětu prvního výskytu,
   * které nesplývají s kotvou jiné pozice a neleží na cizím odkazu – kotva se volí spolu s místem balónku tak, aby odkaz
   * nevedl přes kotvu jiné pozice (kolo 6)
   */
  const anchorCands = (it: BItem, v: BView): Vec2[] => {
    const first = anchorPick(it, v);
    const used = usedAnchors.get(v.key) ?? [];
    const okA = (c: Vec2) => used.every((u) => dist(u, c) >= ANCHOR_GAP) && placed.every((b) => b.view !== v.key || segDist([b.x, b.y], b.a, c) >= ANCHOR_GAP);
    const out = [first, ...anchorsIn(it, v).slice(0, v.seen ? 14 : 9)].filter((c, i, all) => all.findIndex((d) => dist(c, d) < 1e-6) === i && okA(c));
    return out.length ? out : [first];
  };
  const tryPlace = (x: Rest, lim: number, strict: boolean, long = false): boolean => {
    for (const v of x.prefs) {
      const cands = strict ? anchorCands(x.it, v) : [anchorPick(x.it, v)];
      const Lmax = long ? clearLead(v) : maxLead(v);
      let best: { p: Vec2; a: Vec2; cost: number } | null = null;
      const slots = slotsAll.get(v.key)!.filter((sl) => sl.ring < lim && free(sl.p));
      cands.forEach((a, ai) => {
        for (const sl of slots) {
          const L = dist(sl.p, a);
          if (strict && L > Lmax) continue;
          const cost = L + sl.ring * 6 + ai * 1.5;
          if (best && cost >= best.cost) continue;
          if (strict && !leaderClear(sl.p, a)) continue;
          const full = cost + FOREIGN * foreign(sl.p, a, x.it, v);
          if (best && full >= best.cost) continue;
          best = { p: sl.p, a, cost: full };
        }
      });
      if (best) {
        const { a, p } = best as { p: Vec2; a: Vec2; cost: number };
        anchorUse(v, a);
        const b: PlacedBalloon = { id: x.id, pos: x.it.pos, view: v.key, x: p[0], y: p[1], a, mode: "auto", assigned: x.assigned };
        placed.push(b);
        results.push(b);
        return true;
      }
    }
    return false;
  };
  for (let lim = 1; lim <= RINGS && pending.length; lim++) pending = pending.filter((x) => !tryPlace(x, lim, true));
  // vlna 27 (V26-11): o něco delší čistý odkaz je lepší než krátký přes kótu (`výkres auto` by kvůli němu vzalo větší formát)
  pending = pending.filter((x) => !tryPlace(x, RINGS, true, true));
  // odkaz bez průchodu balónkem nejde: volné místo i tak (kontrola překryvů ho započte)
  pending = pending.filter((x) => !tryPlace(x, RINGS, false));
  // nikde místo: nejbližší slot v rámu (i přes překážky) – kontrola překryvů listu ho započte
  for (const x of pending) {
    const v = x.prefs[0];
    const a = anchorFor(x.it, v);
    const all = slotsAll.get(v.key)!.filter((sl) => inRect(box(sl.p), inp.bounds));
    const p = all.sort((m, n) => dist(m.p, a) - dist(n.p, a))[0]?.p ?? [Math.max(inp.bounds.x + R, Math.min(inp.bounds.x + inp.bounds.w - R, a[0])), inp.bounds.y + R];
    placed.push({ id: x.id, pos: x.it.pos, view: v.key, x: p[0], y: p[1], a, mode: "auto", assigned: x.assigned, lost: true });
  }

  /** jiná kotva pozice `b` uvnitř průmětu její komponenty, se kterou odkaz nevede přes cizí kotvu ani balónek (false = není) */
  const itemOf = new Map(rest.map((x) => [x.id, x.it]));
  const reAnchor = (b: PlacedBalloon): boolean => {
    const it = itemOf.get(b.id);
    const v = vmap.get(b.view);
    if (!it || !v) return false;
    const others = placed.filter((o) => o !== b && o.view === b.view);
    for (const c of anchorsIn(it, v).slice(0, 9)) {
      if (others.some((o) => dist(o.a, c) < ANCHOR_GAP)) continue;
      if (leaderClear([b.x, b.y], c, b)) {
        b.a = c;
        return true;
      }
    }
    return false;
  };
  // 3) výměny proti křížení odkazových čar (jen automaticky umístěné ve stejném pohledu)
  const lead = (b: { x: number; y: number; a: Vec2 }): [Vec2, Vec2] => [[b.x, b.y], b.a];
  for (let pass = 0; pass < 6; pass++) {
    let swapped = false;
    for (let i = 0; i < results.length; i++)
      for (let j = i + 1; j < results.length; j++) {
        const p = results[i];
        const q = results[j];
        if (p.view !== q.view) continue;
        const [p1, p2] = lead(p);
        const [q1, q2] = lead(q);
        if (!segmentsCross(p1, p2, q1, q2)) continue;
        const before = Math.max(dist([p.x, p.y], p.a), dist([q.x, q.y], q.a));
        const [pa, qa] = [p.a, q.a];
        [p.x, q.x] = [q.x, p.x];
        [p.y, q.y] = [q.y, p.y];
        // výměna, po které by odkaz vedl přes jiný balónek, kotvu nebo kótu, nebo by se odkaz nad míru prodloužil, se vrátí;
        // odkaz přes cizí kotvu zkusí nejdřív jinou kotvu uvnitř průmětu téže komponenty (kolo 6)
        const v = vmap.get(p.view);
        const ok = (b: PlacedBalloon) => leaderClear([b.x, b.y], b.a, b) || reAnchor(b);
        const after = () => Math.max(dist([p.x, p.y], p.a), dist([q.x, q.y], q.a));
        if (!ok(p) || !ok(q) || (v && after() > before + 1e-6 && after() > 2 * maxLead(v))) {
          [p.x, q.x] = [q.x, p.x];
          [p.y, q.y] = [q.y, p.y];
          [p.a, q.a] = [pa, qa];
          continue;
        }
        swapped = true;
      }
    if (!swapped) break;
  }

  // 3b) přesun na jiné volné místo (vlna 22, bod 17 – kolo 7): pozice, jejíž odkaz po výměnách pořád kříží jiný odkaz (i odkaz
  //     jiného pohledu – výměny jsou jen v pohledu), nebo je delší než mez pohledu, se zkusí přesunout na volný slot (s kotvou
  //     uvnitř průmětu), odkud odkaz nekříží žádný jiný, nevede přes balónek / kotvu / kótu a je kratší. Každý přesun počet
  //     křížení nezvýší a odkaz nezdlouží – výsledek je vždy aspoň tak dobrý jako před tímto krokem.
  const crossesAny = (p: Vec2, a: Vec2, self: PlacedBalloon) => placed.some((o) => o !== self && segmentsCross(p, a, [o.x, o.y], o.a));
  // místo proti rámu a překážkám se nemění (jednou na místo), jen ostatní balónky
  const still = new Map<Vec2, boolean>();
  const gapR = 2 * R + 1;
  const freeFor = (p: Vec2, self: PlacedBalloon) => {
    let ok = still.get(p);
    if (ok === undefined) still.set(p, (ok = inRect(box(p), inp.bounds) && !occ.hit(box(p))));
    return ok && placed.every((b) => b === self || Math.hypot(b.x - p[0], b.y - p[1]) >= gapR);
  };
  for (let pass = 0; pass < (inp.relocate === false ? 0 : 3); pass++) {
    let moved = false;
    for (const b of results) {
      // ručně posunutá pozice (`GenEdit.move` je relativní k automatické poloze) se nepřesouvá: přesun by po nesouvisející změně
      // listu posunul i místo, kam ji uživatel odtáhl (kolo 7b – nález oponenta)
      if (b.lost || edit.move?.[b.id]) continue;
      const v = vmap.get(b.view);
      const it = itemOf.get(b.id);
      if (!v || !it) continue;
      const L0 = dist([b.x, b.y], b.a);
      const c0 = crossesAny([b.x, b.y], b.a, b);
      const Lmax = maxLead(v);
      if (!c0 && L0 <= Lmax + 1e-6) continue;
      const others = placed.filter((o) => o !== b && o.view === b.view);
      const anchors = [b.a, ...anchorsIn(it, v).slice(0, 9)].filter((c, i, all) => all.findIndex((d) => dist(c, d) < 1e-6) === i && (i === 0 || others.every((o) => dist(o.a, c) >= ANCHOR_GAP)));
      // s křížením: kratší než 2× mez pohledu (jako výměny); bez křížení: jen kratší odkaz. Kandidáti od nejkratšího odkazu,
      // první vyhovující je nejlepší (levné testy první – přepočet listu v okně výkresu nesmí zdržet)
      const bound = (c0 ? Math.max(L0, 2 * Lmax) : L0) - 1e-6;
      const cands: { p: Vec2; a: Vec2; L: number }[] = [];
      const open = slotsAll.get(v.key)!.filter((sl) => freeFor(sl.p, b)); // volnost místa nezávisí na kotvě
      for (const a of anchors)
        for (const sl of open) {
          const L = dist(sl.p, a);
          if (L < bound) cands.push({ p: sl.p, a, L });
        }
      cands.sort((x, y) => x.L - y.L);
      // zkrácení nesmí vést odkaz přes další cizí díl (vlna 26, N22-08); hodně dlouhý odkaz je ale horší než ten přes díl
      const f0 = L0 > clearLead(v) ? Infinity : foreign([b.x, b.y], b.a, it, v);
      const best = cands.find((c) => !crossesAny(c.p, c.a, b) && leaderClear(c.p, c.a, b) && foreign(c.p, c.a, it, v) <= f0) ?? null;
      if (best) {
        b.x = best.p[0];
        b.y = best.p[1];
        b.a = best.a;
        moved = true;
      }
    }
    if (!moved) break;
  }

  // 3c) přeplněný list (vlna 26, N22-08 zbytek): řady kolem pohledu se plní zevnitř, takže pozice mohla dostat blízké místo,
  //     odkud odkaz vede přes cizí díl, i když vnější řada nebo jiný pohled nabízí čisté. Taková pozice se zkusí přesunout –
  //     nejdřív ve svém pohledu, pak v dalším, kde je díl vidět. Přesun nikdy nepřidá křížení a cizích dílů musí ubýt.
  for (let pass = 0; pass < (inp.relocate === false || !mapped ? 0 : 3); pass++) {
    let moved = false;
    for (const b of results) {
      const it = itemOf.get(b.id);
      const v0 = vmap.get(b.view);
      if (!it || !v0 || b.lost || edit.move?.[b.id]) continue;
      let now = foreign([b.x, b.y], b.a, it, v0);
      if (!now) continue;
      const from = b.view;
      for (const v of b.assigned === "user" ? [v0] : [v0, ...views.filter((w) => w !== v0 && w.key !== "iso" && w.seen && visible(it, w) === 0)]) {
        if (!now) break;
        const others = placed.filter((o) => o !== b && o.view === v.key);
        const cands: { p: Vec2; a: Vec2; L: number }[] = [];
        const open = slotsAll.get(v.key)!.filter((sl) => freeFor(sl.p, b));
        for (const a of anchorsIn(it, v).slice(0, 14)) {
          if (others.some((o) => dist(o.a, a) < ANCHOR_GAP)) continue;
          for (const sl of open) {
            const L = dist(sl.p, a);
            if (L <= clearLead(v)) cands.push({ p: sl.p, a, L });
          }
        }
        cands.sort((x, y) => x.L - y.L);
        for (const c of cands) {
          if (crossesAny(c.p, c.a, b)) continue;
          const n = foreign(c.p, c.a, it, v);
          if (n >= now || (v !== v0 && n > 0) || !leaderClear(c.p, c.a, b)) continue;
          Object.assign(b, { view: v.key, x: c.p[0], y: c.p[1], a: c.a });
          now = n;
          moved = true;
          if (!n) break;
        }
        if (b.view !== from) break;
      }
    }
    if (!moved) break;
  }

  // vlna 26 (B11), vlna 27: pozice v řadách podle čísel – jedna řada u řezu 1-2-3, jinak po směru hodin kolem pohledu
  // ruční posun pořadí nevypíná: je to rozdíl proti automatické poloze (krok 4), jinak by posun jedné pozice přeskládal ostatní
  const hands = placed.some((b) => b.mode === "locked");
  if (views[0] && !hands && results.length > 1 && results.length === placed.length - placed.filter((b) => b.lost).length && placed.length <= ORDER_MAX) {
    const freeBut = (p: Vec2, own: readonly PlacedBalloon[]) => inRect(box(p), inp.bounds) && !occ.hit(box(p)) && placed.every((b) => own.includes(b) || dist([b.x, b.y], p) >= 2 * R + 1);
    type Lead = { p: Vec2; a: Vec2; it: BItem; v: BView };
    const over = (l: Lead[]) => l.reduce((n, q) => n + foreign(q.p, q.a, q.it, q.v), 0);
    /**
     * Řada má přednost před volným rozmístěním, jen když se list nezhorší (N22-08): odkazy nevedou přes víc cizích součástí,
     * nebo vedou jen přes ty, přes které už stejně vedou (deska pod řezem: tři pozice pod ní, čtvrtá se přidá do řady).
     */
    const better = (row: { p: Vec2; a: Vec2 }[], own: PlacedBalloon[], v: BView) => {
      if (!v.seen || own.some((b) => b.lost) || countCrossings(placed) > 0) return true;
      const ids = (l: Lead[]) => l.map((q) => foreignIds(q.p, q.a, q.it, q.v));
      const now = ids(own.map((b) => ({ p: [b.x, b.y], a: b.a, it: itemOf.get(b.id)!, v: vmap.get(b.view)! })));
      const then = ids(row.map((q, i) => ({ ...q, it: itemOf.get(own[i].id)!, v })));
      const sum = (l: Set<number | string>[]) => l.reduce((n, x) => n + x.size, 0);
      const known = new Set(now.flatMap((x) => [...x]));
      return sum(then) <= sum(now) || (Math.max(...then.map((x) => x.size)) <= 1 && then.every((x) => [...x].every((k) => known.has(k))));
    };
    const put = (row: { p: Vec2; a: Vec2 }[], own: PlacedBalloon[], v: BView) =>
      own.forEach((b, i) => {
        Object.assign(b, { view: v.key, x: row[i].p[0], y: row[i].p[1], a: row[i].a });
        delete b.lost;
      });
    type Ln = { p: Vec2; a: Vec2 };
    /** pozice `own` (podle čísel) kolem pohledu po směru hodin */
    const ring = (v: BView, own: PlacedBalloon[]) => {
      const its = own.map((b) => itemOf.get(b.id)!);
      const rest0 = placed.filter((b) => !own.includes(b));
      const gap = 2 * R + 2;
      // odkazy s obálkami dál od sebe než kterákoli mez se nesrazí nikdy
      const M = Math.max(R + 0.3, ANCHOR_GAP) + 1e-6;
      const off1 = (x: Ln, y: Ln, k: 0 | 1) => Math.max(x.p[k], x.a[k]) + M < Math.min(y.p[k], y.a[k]) || Math.max(y.p[k], y.a[k]) + M < Math.min(x.p[k], x.a[k]);
      const apart = (x: Ln, y: Ln) => off1(x, y, 0) || off1(x, y, 1);
      let best: { row: { p: Vec2; a: Vec2 }[]; cost: number } | null = null;
      for (let k = 0; k < 3; k++) {
        const spots = ringSpots(v.rect, (s) => Math.max(8, (v.pad?.[s] ?? 0) + 3) + R + k * gap).filter((s) => freeBut(s.p, own));
        const found = clockwiseRing({
          spots, gap, anchors: its.map((it) => anchorsIn(it, v).slice(0, v.seen ? 14 : 9)),
          cost: (p, a, i) => {
            const L = dist(p, a);
            if (L > clearLead(v) || lines.crosses(p, a) || alongAxis(p, a) || rest0.some((o) => segmentsCross(p, a, [o.x, o.y], o.a) || segmentHitsCircle(p, a, [o.x, o.y], R + 0.3))) return null;
            return L + FOREIGN * foreign(p, a, its[i], v);
          },
          clash: (x, y) => !apart(x, y) && (segmentsCross(x.p, x.a, y.p, y.a) || segmentHitsCircle(x.p, x.a, y.p, R + 0.3) || segmentHitsCircle(y.p, y.a, x.p, R + 0.3) || segDist(x.p, x.a, y.a) < ANCHOR_GAP || segDist(y.p, y.a, x.a) < ANCHOR_GAP),
        });
        if (found && (!best || found.cost + 10 * k < best.cost)) best = { row: found.row, cost: found.cost + 10 * k };
      }
      return best && better(best.row, own, v) ? best : null;
    };
    const line = (v: BView, own: PlacedBalloon[], turned: boolean) => {
      const its = own.map((b) => itemOf.get(b.id)!);
      const rest0 = placed.filter((b) => !own.includes(b));
      const hits = (p: Vec2, a: Vec2) => lines.crosses(p, a) || alongAxis(p, a) || rest0.some((o) => segmentsCross(p, a, [o.x, o.y], o.a) || segmentHitsCircle(p, a, [o.x, o.y], R + 0.3) || segmentHitsCircle([o.x, o.y], o.a, p, R + 0.3));
      const r = orderedRow(v, its.map((it) => ({ it, a: anchorsIn(it, v) })), R, (p) => freeBut(p, own), hits, (p, a, i) => FOREIGN * foreign(p, a, its[i], v), turned);
      return r && better(r.row, own, v) ? r : null;
    };
    /** nejlepší uspořádání podle čísel: jedna řada, jinak po směru hodin; `turned` = nouzově i řada čtená obráceně */
    const arrange = (v: BView, own: PlacedBalloon[], turned: boolean) => {
      const cross = (r: { row: { p: Vec2; a: Vec2 }[] }) => over(r.row.map((q, i) => ({ ...q, it: itemOf.get(own[i].id)!, v })));
      const one = line(v, own, false);
      const round = !one || cross(one) ? ring(v, own) : null;
      return one && (!round || cross(one) <= cross(round)) ? one : (round ?? (turned ? line(v, own, true) : null));
    };
    const all = [...placed].sort((p, q) => p.pos - q.pos);
    const v = views[0];
    let done = false;
    if (inp.nested && placed.every((b) => b.assigned === "auto") && (!v.seen || all.every((b) => visible(itemOf.get(b.id)!, v) < Infinity))) {
      const found = arrange(v, all, !!v.seen);
      if (found) put(found.row, all, v);
      done = !!found;
    }
    // pozice rozdělené do víc pohledů: řada u každého zvlášť
    if (!done && mapped)
      for (const w of views) {
        const own = all.filter((b) => b.view === w.key);
        if (own.length < 2 || !ringDisorder(own.map((b) => ({ n: b.pos, c: [b.x, b.y] })))) continue;
        const r = arrange(w, own, false);
        if (r) put(r.row, own, w);
      }
  }

  // 4) ručně posunuté (relativně k automatické poloze)
  for (const b of placed) {
    const mv = b.mode === "locked" ? undefined : edit.move?.[b.id];
    if (mv) {
      b.x += mv[0];
      b.y += mv[1];
      b.mode = "moved";
    }
  }
  const itemAt = new Map(shown.map((x) => [x.id, x.it]));
  const through = placed.filter((b) => vmap.get(b.view)?.seen && foreign([b.x, b.y], b.a, itemAt.get(b.id)!, vmap.get(b.view)!) > 0).map((b) => b.pos);
  // MO28-96: díl schovaný za jinými ve všech pohledech – odkaz by ukazoval na cizí součást
  const hidden = mapped ? shown.filter((x) => views.every((v) => !v.seen || visible(x.it, v) === Infinity)).map((x) => x.it.pos) : [];
  return { placed, lost: placed.filter((b) => b.lost).length, crossings: countCrossings(placed), missingView, through, hidden };
}

/** počet křížení odkazových čar (dvojice) */
export function countCrossings(bs: { x: number; y: number; a: Vec2 }[]): number {
  let n = 0;
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) if (segmentsCross([bs[i].x, bs[i].y], bs[i].a, [bs[j].x, bs[j].y], bs[j].a)) n++;
  return n;
}
