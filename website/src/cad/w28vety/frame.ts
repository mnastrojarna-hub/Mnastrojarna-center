/**
 * Značky věty → díl (vlna 28, AG28-02). Věta se rozdělí na úseky (tvar, prvek, údaj) a každý úsek si své údaje najde podle
 * významu, ne podle pořadí. Zásada R23: všechno musí mít místo. Jediná značka, kterou úsek nespotřeboval, znamená „nerozumím“
 * (null) a větu čte dosavadní čtečka; údaj, který v zadání chybí, je otázka (`missing`), výklad se přizná (`assumed`).
 */
import { tr } from "../i18n";
import { keyByWidth, keyForShaft } from "../library/tables";
import type { PartSpec, Vec } from "../w28agenti/task-spec";
import { lex, type Tok } from "./lex";

export type Sentence = { part: PartSpec; missing: string[]; assumed: string[]; /** táž věta zapsaná jednotně – čte ji kontrola modelu se zadáním */ canon: string };
/** úsek nejde přečíst */
class No extends Error {}
function no(): never {
  throw new No();
}
const eq = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const f = (v: number) => String(Math.round(v * 1000) / 1000).replace(".", ",");

/** úsek věty se značkou spotřeby */
class Clause {
  used: boolean[];
  constructor(readonly t: Tok[]) {
    this.used = t.map(() => false);
  }
  is(i: number, codes: string): boolean {
    const x = this.t[i];
    return !!x && !this.used[i] && (x.c.length === 1 ? codes.includes(x.c) : false);
  }
  find(codes: string, from = 0): number {
    for (let i = from; i < this.t.length; i++) if (this.is(i, codes)) return i;
    return -1;
  }
  has(codes: string): boolean {
    return this.find(codes) >= 0;
  }
  flag(codes: string): boolean {
    let hit = false;
    for (let i = this.find(codes); i >= 0; i = this.find(codes, i + 1)) {
      this.used[i] = true;
      hit = true;
    }
    return hit;
  }
  take(i: number): Tok {
    this.used[i] = true;
    return this.t[i];
  }
  num(i: number): number {
    return this.take(i).v!;
  }
  /** nejbližší nespotřebovaná značka vedle `i` ve směru `s` */
  near(i: number, s: 1 | -1): number {
    let k = i + s;
    while (k >= 0 && k < this.t.length && this.used[k]) k += s;
    return k;
  }
  /** číslo u slova: napřed za ním (`post` = napřed před ním) */
  at(i: number, post = false): number | null {
    for (const s of post ? ([-1, 1] as const) : ([1, -1] as const)) {
      const k = this.near(i, s);
      if (this.is(k, "n") && !(s === -1 && this.is(this.near(k, -1), "DOI")) && !(s === -1 && this.t[this.near(k, -1)]?.c === "*")) return k;
    }
    return null;
  }
  done(): boolean {
    return this.used.every((u, i) => u || this.t[i].c === "|");
  }
}

/** „40 mm diameter 60 mm high“ → „diameter 40 mm, …“: míra stojící před svým slovem se přesune za ně, jinak by si slovo vzalo sousední číslo */
function wordFirst(t0: Tok[]): Tok[] {
  const t = [...t0];
  const word = (x: Tok | undefined) => !!x && /^[DOI]$/.test(x.c) && x.s.trim().toLowerCase() !== "ø";
  // „Ø60 außen“, „Ø45 H7 innen“ = „außen 60“: znak Ø před číslem i slovo za ním patří témuž průměru
  for (let i = 0; i + 2 < t.length; i++) {
    const w = i + (t[i + 2].c === "f" ? 3 : 2);
    if (t[i].c !== "D" || word(t[i]) || t[i + 1].c !== "n" || !/^[OI]$/.test(t[w]?.c ?? "") || /^[nD]$/.test(t[w + 1]?.c ?? "")) continue;
    t[i] = t[w];
    t.splice(w, 1);
  }
  for (let i = 1; i < t.length; i++) {
    // „25 h6 diameter“ → „25 diameter h6“; o kus dál ji přesune před číslo pravidlo níže
    if (t[i - 1].c === "f" && word(t[i]) && !["n", "D"].includes(t[i + 1]?.c ?? "")) [t[i - 1], t[i]] = [t[i], t[i - 1]];
    // „rovinnost spodní plochy 0,02“ → „spodní plocha rovinnost 0,02“
    if (t[i - 1].c === "g" && /^[_^z]$/.test(t[i].c) && t[i + 1]?.c === "n") [t[i - 1], t[i]] = [t[i], t[i - 1]];
  }
  const n = (i: number) => t[i]?.c === "n";
  for (let i = 1; i < t.length; i++) {
    if (!/^[DLOIZ]$/.test(t[i].c) || t[i].s.trim().toLowerCase() === "ø" || !n(i - 1) || /^[DLOIZBGdeo*]$/.test(t[i - 2]?.c ?? "")) continue;
    let j = i + 1;
    while (n(j) && /^[DLOIZjkhwed]$/.test(t[j + 1]?.c ?? "")) j += 2;
    if (n(j)) continue; // řada končí číslem: slova stojí před čísly
    [t[i - 1], t[i]] = [t[i], t[i - 1]];
  }
  return t;
}

type Fit = { d: number; fit?: string };
type Hole = { n: number | null; d?: number; fit?: string; thread?: string; depth?: number; through?: true; corners?: true; opposite?: true; mid?: true; sym?: true; row?: true; first?: true; blind?: true; edge?: number; sides?: Partial<Record<"l" | "r" | "b" | "t", number>>; pcd?: number; pitch?: number[]; cb?: { d?: number; depth?: number }; screw?: string; text: string };
type Pocket = { a?: number; b?: number; depth?: number; mid?: true; r?: number };
type Key = { b?: number; fit?: string; l?: number; t?: number; mid?: true };
type Seg = { d: number; fit?: string; l?: number };
type Ref = { ra?: number; g?: string; v?: number; sides: Set<"top" | "bottom">; dias: number[]; inner?: true; outer?: true; faces?: true; general?: true; /** „na lagrových sedlech“ = průměry s uložením */ seats?: true };
type Shape = "P" | "K" | "R" | "V" | "U" | "W" | "A";

/** díra pro šroub se zapuštěnou válcovou hlavou: průchozí ISO 273 střední řada, zahloubení DIN 974-1 řada 1 (hloubka = výška hlavy ISO 4762 + 0,4 / 0,6) */
export const SCREW: Record<string, { clear: number; d: number; depth: number }> = { M3: { clear: 3.4, d: 6.5, depth: 3.4 }, M4: { clear: 4.5, d: 8, depth: 4.4 }, M5: { clear: 5.5, d: 10, depth: 5.4 }, M6: { clear: 6.6, d: 11, depth: 6.4 }, M8: { clear: 9, d: 15, depth: 8.6 }, M10: { clear: 11, d: 18, depth: 10.6 }, M12: { clear: 13.5, d: 20, depth: 12.6 }, M16: { clear: 17.5, d: 26, depth: 16.6 }, M20: { clear: 22, d: 33, depth: 20.6 } };

class Reader {
  shape: Shape | null = null;
  round = false;
  square = false;
  dims: number[] = [];
  od?: Fit;
  id?: Fit;
  len?: number;
  width?: number;
  /** délka čtvercové / kruhové věty zadaná slovem */
  lenWord?: number;
  total?: number;
  segs: Seg[] = [];
  hub?: { d?: number; h?: number; fit?: string };
  holes: Hole[] = [];
  pockets: Pocket[] = [];
  keys: Key[] = [];
  threads: { m: string; l?: number; end?: "left" | "right" | "both" }[] = [];
  chamfer?: number;
  chamferEnd?: "left" | "right" | "one";
  corner?: number;
  refs: Ref[] = [];
  materials: string[] = [];
  matWord?: string;
  general?: string;
  treat: string[] = [];
  last: { k: "hole" | "pocket" | "key" | "hub" | "ref" | "other"; i: number } | null = null;
  pending: Tok[] = [];
  missing: string[] = [];
  assumed: string[] = [];
  constructor(readonly text: string) {}

  /* ───────── tvar ───────── */

  /** průměry, délky a rozměry tělesa; co nepatří tvaru, zůstane */
  body(c: Clause): void {
    this.round ||= c.t.some((x) => x.c === "round");
    this.square ||= c.t.some((x) => x.c === "square");
    c.t.forEach((x, i) => (x.c === "round" || x.c === "square") && c.take(i));
    const s = this.shape!;
    if (s === "W") return this.shaft(c);
    this.pipe ||= c.t.some((x) => x.c === "U" && /^(?:trubk|tube|.*rohr)/.test(flatWord(x.s)));
    // „square plate 80 mm“
    const sq = c.find("P");
    if (this.square && s === "P" && sq >= 0 && !this.dims.length && !c.t.some((x) => x.c === "tuple") && c.is(sq + 1, "n")) this.dims = Array(2).fill(c.num(sq + 1)) as number[];
    const cube = s === "K" ? c.find("K") : -1;
    for (let i = 0; i < c.t.length; i++) {
      const x = c.t[i];
      if (x.c === "tuple" && !c.used[i]) {
        const v = x.vals!;
        if (s === "P" || s === "K" || s === "A") {
          if (this.dims.length) continue;
          this.dims = [...x.vals!];
          c.take(i);
        } else if (this.od) no();
        else if (v.length === 2 && s === "R") {
          [this.od, this.len] = [{ d: v[0] }, v[1]];
          this.assumed.push(tr("první rozměr {0} je průměr (zadání Ø neuvádí)", f(v[0])));
          c.take(i);
        } else if ("UV".includes(s) && v.length === 3 && !this.id) {
          // „pouzdro 60 × 40 × 50“ = vnější, vnitřní průměr, délka
          this.od = { d: Math.max(v[0], v[1]) };
          this.id = { d: Math.min(v[0], v[1]) };
          this.len = v[2];
          this.assumed.push(tr("rozměry {0} čtu jako vnější Ø, vnitřní Ø a délku", v.map(f).join(" × ")));
          c.take(i);
        } else if (s === "U" && v[1] <= v[0] / 5) {
          // „trubka 60 × 4“ = průměr a stěna
          this.od = { d: v[0] };
          this.id = { d: v[0] - 2 * v[1] };
          this.assumed.push(tr("rozměry {0} čtu jako vnější Ø a tloušťku stěny", v.map(f).join(" × ")));
          c.take(i);
        } else no();
      } else if (x.c === "pair" && !c.used[i] && "RVU".includes(s) && !this.od) {
        const [a, b] = x.pair!;
        this.od = a.d >= b.d ? a : b;
        this.id = a.d >= b.d ? b : a;
        c.take(i);
        this.times(c, i);
      }
    }
    if (cube >= 0 && !this.dims.length) {
      for (let i = c.find("aLc"); i >= 0; i = c.find("aLc", i + 1)) c.take(i); // „hrana 50“
      const k = c.at(cube);
      if (k !== null) this.dims = Array(3).fill(c.num(k)) as number[];
    }
    if ("RVU".includes(s) || (s === "P" && this.round)) {
      for (const [w, slot] of [["O", "od"], ["I", "id"], ["D", null]] as const)
        for (let i = c.find(w); i >= 0; i = c.find(w, i + 1)) {
          const k = c.at(i, false);
          if (k === null) continue;
          const v = c.t[k].v!;
          const to = slot ?? (!this.od ? "od" : (s === "U" || s === "V") && !this.id && v < this.od.d ? "id" : null);
          if (!to || this[to]) continue;
          c.take(i);
          c.take(k);
          this[to] = { d: v, ...this.fitAt(c, k) };
          if (to === "od") this.times(c, k);
        }
      // „Příruba 160 tl. 20“ se Ø nedomýšlí
    }
    for (const w of ["Z", "L", "j", "h", "k", "w"])
      for (let i = c.find(w); i >= 0; i = c.find(w, i + 1)) {
        const k = c.at(i, w === "j" || (w !== "Z" && /^(?:thick|dick|wide|breit|high|hoch|long|lang)$/.test(flatWord(c.t[i].s))));
        if (k === null) continue;
        const v = c.num(k);
        c.take(i);
        this.size(w, v);
      }
  }
  pipe = false;
  /** „Ø130 × 12“ */
  times(c: Clause, k: number): void {
    const a = c.near(k, 1);
    if (c.t[a]?.c !== "*" || c.used[a]) return;
    const b = a + 1;
    if (!c.is(b, "n") || this.len !== undefined) no();
    c.take(a);
    // „Rohr Ø48,3 x 3,2“ = průměr a stěna
    if (this.pipe && this.od && !this.id && c.t[b].v! <= this.od.d / 5) {
      const w = c.num(b);
      this.id = { d: Math.round((this.od.d - 2 * w) * 1000) / 1000 };
      this.assumed.push(tr("rozměry {0} čtu jako vnější Ø a tloušťku stěny", `${f(this.od.d)} × ${f(w)}`));
      return;
    }
    this.len = c.num(b);
  }
  fitAt(c: Clause, k: number): { fit?: string } {
    const i = c.near(k, 1);
    return c.is(i, "f") ? { fit: c.take(i).s } : {};
  }
  size(w: string, v: number): void {
    const s = this.shape!;
    const set = (k: "len" | "width" | "total" | "lenWord") => {
      if (this[k] !== undefined && !eq(this[k]!, v)) no();
      this[k] = v;
    };
    if (w === "Z") set("total");
    else if (s === "P" || s === "K") set(w === "w" ? "width" : w === "h" || w === "k" ? "len" : "lenWord");
    else if (s === "A") set(w === "w" || w === "L" || w === "j" ? "width" : w === "k" ? "len" : no());
    else if (w === "w" && s !== "V" && s !== "U") no(); // šířka kroužku je jeho výška
    else if ((s === "U") && w === "k") no(); // tloušťka stěny pouzdra není délka
    else set("len");
  }
  /** čep na konci hřídele, jehož délka je zadaná slovem („délka 200, průměr 35, na levém konci čep Ø25 × 40“): délka je celková */
  journal(c: Clause): void {
    const main = this.segs.find((s) => s === this.main);
    if (!main || main.l === undefined || !this.byWord || c.has("m")) no();
    const [b, l, r] = [c.flag("b"), c.flag("l"), c.flag("r")];
    if (Number(b) + Number(l) + Number(r) !== 1) no();
    c.flag("WB");
    const D = c.find("D");
    const k = D >= 0 ? c.at(D) : c.t.findIndex((x, i) => c.is(i, "n") && c.t[i + 1]?.c === "f");
    if (k === null || k < 0) no();
    if (D >= 0) c.take(D);
    const g: Seg = { d: c.num(k!), ...this.fitAt(c, k!) };
    const w = c.find("*Lj");
    const n = w >= 0 ? c.at(w, c.t[w].c === "j") : null;
    if (n === null) no();
    c.take(w);
    g.l = c.num(n!);
    const i = this.segs.indexOf(main!);
    if ((b || l) && i > 0) no();
    if ((b || r) && i < this.segs.length - 1) no();
    if (!(g.d < main!.d)) no();
    if (!this.segs.some((s) => s !== main)) this.assumed.push(tr("délka {0} je celková délka hřídele i s osazením", f(main!.l!)));
    main!.l = main!.l! - g.l * (b ? 2 : 1);
    if (!(main!.l > 0)) no();
    if (b || r) this.segs.push({ ...g });
    if (b || l) this.segs.unshift({ ...g });
  }
  main?: Seg;
  byWord = false;
  /** úseky hřídele zleva doprava */
  shaft(c: Clause): void {
    const main = this.main ?? (this.segs.length === 1 && this.segs[0].l !== undefined ? this.segs[0] : undefined);
    if (main && c.has("blr") && c.has("n")) {
      this.main = main;
      return this.journal(c);
    }
    if (this.main) no();
    if (c.has("B")) no(); // osazení bez místa
    if (c.has("blrm")) no();
    for (let i = 0; i < c.t.length; i++) {
      // „30 × 80“ bez Ø: u hřídele průměr × délka
      if (c.t[i].c === "tuple" && !c.used[i] && c.t[i].vals!.length === 2) {
        const [d, l] = c.take(i).vals!;
        if (this.segs.length && this.segs.at(-1)!.l === undefined) no();
        this.segs.push({ d, l });
        this.assumed.push(tr("{0} čtu jako průměr × délku úseku hřídele", `${f(d)} × ${f(l)}`));
        continue;
      }
      if (!c.is(i, "n")) continue;
      const prev = c.t[i - 1];
      const byWord = prev && "DOWB".includes(prev.c) && prev.c.length === 1;
      if (!byWord && c.t[i + 1]?.c !== "f") continue;
      const g: Seg = { d: c.num(i), ...this.fitAt(c, i) };
      if (prev?.c === "D" || prev?.c === "O") c.take(i - 1);
      const k = c.near(i, 1);
      if (c.is(k, "*") && c.is(k + 1, "n")) {
        c.take(k);
        g.l = c.num(k + 1);
      } else if (c.is(k, "L") && c.is(k + 1, "n")) {
        c.take(k);
        g.l = c.num(k + 1);
        this.byWord = true;
      } else if (c.is(k, "n") && c.is(k + 1, "jL")) {
        this.byWord = true;
        g.l = c.num(k);
        c.take(k + 1);
      }
      if (this.segs.length && this.segs.at(-1)!.l === undefined) no();
      this.segs.push(g);
    }
    for (const w of ["Z", "L", "j"])
      for (let i = c.find(w); i >= 0; i = c.find(w, i + 1)) {
        const k = c.at(i, w === "j");
        if (k === null) continue;
        const v = c.num(k);
        c.take(i);
        this.byWord = true;
        const g = this.segs.at(-1);
        if (w === "Z" && this.segs.length !== 1) this.total = v;
        else if (g && g.l === undefined) g.l = v;
        else if (!g && this.len === undefined) this.len = v;
        else no();
      }
    if (this.segs.length === 1 && this.segs[0].l === undefined && this.len !== undefined) this.segs[0].l = this.len;
  }

  /* ───────── prvky ───────── */

  hole(c: Clause, h: Hole): void {
    const set = <K extends keyof Hole>(k: K, v: Hole[K]) => {
      if (h[k] !== undefined && h[k] !== null && h[k] !== v) no();
      h[k] = v;
    };
    // zahloubení a šroub, pro který díra je
    const cb = c.find("C");
    if (cb >= 0) {
      c.take(cb);
      h.cb ??= {};
      let k = c.near(cb, 1);
      if (c.t[k]?.c === "tuple" && c.t[k].vals!.length === 2) [h.cb.d, h.cb.depth] = c.take(k).vals!;
      else if (c.is(k, "D") && c.is(k + 1, "n")) {
        c.take(k);
        h.cb.d = c.num(k + 1);
        k = c.near(k + 1, 1);
        if (c.is(k, "*") && c.is(k + 1, "n")) {
          c.take(k);
          h.cb.depth = c.num(k + 1);
        }
      }
      k = c.near(cb, 1);
      if (h.cb.d !== undefined && h.cb.depth === undefined && c.is(k, "d") && c.is(k + 1, "n")) {
        c.take(k);
        h.cb.depth = c.num(k + 1);
      }
    }
    const j = c.find("J");
    if (j >= 0) set("screw", c.take(j).s);
    const m = c.find("M");
    if (m >= 0) set("thread", c.take(m).s.replace(/\s/g, "").replace(/-?6[Hg]$/, "").replace(/x/gi, "×").replace(".", ","));
    // polohy
    for (let i = c.find("E"); i >= 0; i = c.find("E", i + 1)) {
      const k = c.at(i, !/abstand|distance|vzdalenost|odstup/.test(flatWord(c.t[i].s)));
      if (k === null) no();
      set("edge", c.num(k!));
      c.take(i);
    }
    for (let i = c.find("o"); i >= 0; i = c.find("o", i + 1)) {
      if (c.is(c.near(i, -1), "n") && c.t[c.near(i, 1)]?.c === "D" && c.find("o", i + 1) >= 0) {
        // „na Ø100 PCD“ – předložka i zkratka jsou jedna kružnice
        c.take(i);
        continue;
      }
      let k = c.near(i, 1);
      if (c.is(k, "D") && c.is(k + 1, "n")) c.take(k++);
      else if (!c.is(k, "n")) {
        k = c.near(i, -1);
        if (!c.is(k, "n")) no();
        const d = c.near(k, -1);
        if (c.is(d, "D")) c.take(d);
      }
      set("pcd", c.num(k));
      c.take(i);
    }
    for (let i = c.find("p"); i >= 0; i = c.find("p", i + 1)) {
      const k = [c.near(i, 1), c.near(i, -1)].find((x) => c.t[x]?.c === "tuple" || c.is(x, "n"));
      if (k === undefined) {
        // „s roztečí … od sebe“
        if (!c.has("x")) no();
      } else set("pitch", c.t[k].c === "tuple" ? (c.t[k].vals!.length === 2 ? c.take(k).vals : no()) : [c.num(k)]);
      c.take(i);
    }
    for (let i = c.find("x"); i >= 0; i = c.find("x", i + 1)) {
      const k = c.near(i, -1);
      if (c.t[k]?.c === "tuple" && c.t[k].vals!.length === 2) set("pitch", c.take(k).vals);
      else if (c.is(k, "n")) set("pitch", [c.num(k)]);
      else if (!h.pitch) no();
      c.take(i);
    }
    c.t.forEach((x, i) => {
      if (x.c !== "V1" || c.used[i]) return;
      c.take(i);
      const k = c.near(i, 1);
      if (c.is(k, "n") && h.edge === undefined && !h.pitch) set("pitch", [c.num(k)]);
    });
    c.t.forEach((x, i) => {
      if (!/^E[lrbt]$/.test(x.c) || c.used[i]) return;
      const k = c.at(i, true);
      if (k === null) no();
      const s = x.c[1] as "l" | "r" | "b" | "t";
      h.sides ??= {};
      if (h.sides[s] !== undefined) no();
      h.sides[s] = c.num(k);
      c.take(i);
    });
    if (c.flag("!")) h.blind = true;
    if (c.has("1")) {
      if (this.shape !== "R") no();
      c.flag("1");
      h.mid = true;
    }
    if (c.flag("u")) h.through = true;
    if (c.flag("c")) h.corners = true;
    c.t.forEach((x, i) => x.c === "c2" && !c.used[i] && ((h.opposite = true), c.take(i)));
    if (c.flag("m")) h.mid = true;
    if (c.flag("S")) h.sym = true;
    if (c.flag("y")) h.row = true;
    if (c.flag("%")) h.first = true;
    c.flag("^T");
    // hloubka
    for (const w of ["d", "e"])
      for (let i = c.find(w); i >= 0; i = c.find(w, i + 1)) {
        const k = c.at(i, w === "e");
        if (k === null) no();
        set("depth", c.num(k!));
        c.take(i);
      }
    if (h.thread)
      for (let i = c.find("Lj"); i >= 0; i = c.find("Lj", i + 1)) {
        const k = c.at(i, c.t[i].c === "j");
        if (k === null) no();
        set("depth", c.num(k!));
        c.take(i);
      }
    // průměr a počet
    const v = c.find("v");
    if (v >= 0) set("n", c.num(v));
    const D = c.find("DI");
    if (D >= 0) {
      const k = c.at(D);
      if (k === null) no();
      c.take(D);
      set("d", c.num(k!));
      Object.assign(h, this.fitAt(c, k!));
    }
    for (let i = c.find("n"); i >= 0; i = c.find("n", i + 1)) if (c.is(i + 1, "f")) {
      if (h.d !== undefined) no();
      h.d = c.num(i);
      h.fit = c.take(i + 1).s;
    }
    const left = c.t.map((_, i) => i).filter((i) => c.is(i, "n"));
    const H = c.t.findIndex((x) => "HTC".includes(x.c) && x.c.length === 1);
    for (const i of left) {
      const x = c.t[i];
      const whole = Number.isInteger(x.v!) && x.v! >= 1 && x.v! <= 99 && !x.mm;
      // číslo před slovem díra je počet, když průměr stojí jinde; „20 mm hole“ a „díra 9“ je průměr
      if (whole && (H > i || H < 0) && h.n === null && (h.d !== undefined || h.thread || left.length === 2 || (h.screw && h.cb))) h.n = c.num(i);
      else if (h.d === undefined && !h.thread && (x.mm || H < i || (h.n !== null && left.length === 1))) h.d = c.num(i);
      else if (whole && h.n === null && H > i && h.d === undefined && c.t.slice(H).some((y) => /^(?:holes|bores|diry|der|\w*bohrungen|\w*locher|otvory|otvoru)$/.test(flatWord(y.s)))) h.n = c.num(i);
      else no();
    }
    if (c.flag("H") && h.n === null && h.d === undefined && !h.thread && !h.screw) h.n = null;
    // tvar jmenovaný jako místo („v desce“)
    if (this.shape) c.flag("PKRVUWA");
  }
  pocket(c: Clause, p: Pocket): void {
    c.flag("Q^");
    c.t.forEach((x, i) => {
      if (x.c !== "tuple" || c.used[i] || p.a !== undefined) return;
      const [a, b, d] = c.take(i).vals!;
      Object.assign(p, { a, b, ...(d !== undefined ? { depth: d } : {}) });
    });
    this.radius(c, (r) => (p.r = r));
    for (const [w, k] of [["d", "depth"], ["e", "depth"], ["L", "a"], ["j", "a"], ["w", "b"]] as const)
      for (let i = c.find(w); i >= 0; i = c.find(w, i + 1)) {
        const n = c.at(i, w === "e" || w === "j");
        if (n === null || p[k] !== undefined) no();
        p[k] = c.num(n!);
        c.take(i);
      }
    if (c.flag("m")) p.mid = true;
    if (this.shape) c.flag("PK");
  }
  /** „rádius v rozích 5“, „corner radius 6“, „R5“ */
  radius(c: Clause, set: (r: number) => void): void {
    const i = c.find("G");
    if (i < 0) return;
    const run = c.t.map((_, k) => k).filter((k) => c.is(k, "Gc"));
    const k = run.flatMap((x) => [c.near(x, 1), c.near(x, -1)]).find((x) => c.is(x, "n"));
    if (k === undefined) no();
    set(c.num(k!));
    run.forEach((x) => c.take(x));
  }
  key(c: Clause, y: Key): void {
    c.flag("Y");
    for (let i = c.find("n"); i >= 0; i = c.find("n", i + 1)) if (c.is(i + 1, "f")) {
      y.b = c.num(i);
      y.fit = c.take(i + 1).s;
      if (c.is(i + 2, "*") && c.is(i + 3, "n")) {
        c.take(i + 2);
        y.l = c.num(i + 3);
      }
    }
    c.t.forEach((x, i) => {
      if (x.c !== "tuple" || c.used[i]) return;
      const v = c.take(i).vals!;
      const h = keyByWidth(v[0])?.h;
      if (v.length === 2 && v[1] > v[0]) [y.b, y.l] = v;
      else if (v.length === 3 && v[1] === h) [y.b, , y.l] = v;
      else no();
    });
    for (const [w, k] of [["w", "b"], ["d", "t"], ["e", "t"], ["L", "l"], ["j", "l"]] as const)
      for (let i = c.find(w); i >= 0; i = c.find(w, i + 1)) {
        const n = c.at(i, w === "e" || w === "j");
        if (n === null || y[k] !== undefined) no();
        y[k] = c.num(n!);
        c.take(i);
      }
    if (c.flag("m")) y.mid = true;
    const n = c.find("n");
    if (n >= 0 && y.b === undefined) y.b = c.num(n);
    c.flag("W");
  }
  edgeBreak(c: Clause): void {
    if (this.last?.k === "hole" && c.has("HTCM")) no();
    c.flag("Fabz");
    if (this.shape === "W") {
      c.flag("W");
      const [one, l, r] = [c.flag("1"), c.flag("l"), c.flag("r")];
      if (one || l || r) this.chamferEnd = l ? "left" : r ? "right" : "one";
    }
    const ch = c.t.findIndex((x, i) => (x.c === "chamfer" || (x.c === "tuple" && x.vals!.length === 2 && x.vals![1] === 45)) && !c.used[i]);
    if (ch >= 0 && c.t[ch].c === "tuple") c.t[ch] = { ...c.t[ch], c: "chamfer", v: c.t[ch].vals![0] };
    const k = ch >= 0 ? ch : c.find("n");
    if (k < 0) {
      this.missing.push(tr("sražení: chybí velikost"));
      return;
    }
    if (this.chamfer !== undefined) no();
    this.chamfer = c.num(k);
  }

  /* ───────── drsnost a geometrické tolerance ───────── */

  /** odkazy na plochy; vrací false, když úsek obsahuje i něco jiného */
  refOf(c: Clause, r: Ref): void {
    if (c.flag("^")) r.sides.add("top");
    if (c.flag("_")) r.sides.add("bottom");
    if (c.flag("zb")) r.faces = true;
    if (c.flag("I")) r.inner = true;
    if (c.flag("O")) r.outer = true;
    for (let i = c.find("D"); i >= 0; i = c.find("D", i + 1)) {
      const k = c.at(i);
      if (k === null) no();
      r.dias.push(c.num(k!));
      c.take(i);
    }
    if (c.flag("H")) r.inner = true;
    if (c.flag("a")) r.general = true;
    if (c.flag("$")) r.seats = true;
    c.flag("s");
  }
  known(d: number): boolean {
    return [this.od?.d, this.id?.d, this.hub?.d, ...this.segs.map((s) => s.d), ...this.holes.map((h) => h.d)].some((x) => x !== undefined && eq(x, d));
  }
  surface(c: Clause): void {
    const mine: Ref[] = [];
    c.t.forEach((x, i) => {
      if (c.used[i]) return;
      if (x.c === "q") mine.push({ ra: c.take(i).v!, sides: new Set(), dias: [] });
      else if (x.c === "g") {
        c.take(i);
        let k = c.near(i, 1);
        while (c.is(k, "zsDHIOB")) k = c.near(k, 1);
        if (!c.is(k, "n")) no();
        mine.push({ g: x.s, v: c.num(k), sides: new Set(), dias: [] });
      }
    });
    const rest = c.t.filter((_, i) => !c.used[i]);
    // průměr, který díl ještě nemá, je nový prvek s drsností („Ø25 k6 × 60 Ra 0,8“)
    const fresh = rest.some((x, i) => x.c === "f" || x.c === "*" || (x.c === "n" && !this.known(x.v!)) || (x.c === "D" && !rest[i + 1]));
    const to: Ref = { sides: new Set(), dias: [] };
    if (fresh) {
      const before = new Set([this.od, this.id, ...this.segs, ...this.holes]);
      this.clause(rest);
      const now = [this.od, this.id, ...this.segs, ...this.holes].filter((x) => x && !before.has(x));
      if (now.length !== 1 || now[0]!.d === undefined) no();
      to.dias.push(now[0]!.d!);
    } else {
      const r = new Clause(rest);
      this.refOf(r, to);
      if (this.shape) r.flag("PKRVUWAB");
      if (!r.done()) no();
      const prev = this.last?.k === "ref" ? this.refs[this.last.i] : null;
      if (!rest.length && prev && (mine[0].g ? !!(prev.sides.size || prev.faces) : false)) Object.assign(to, { sides: new Set(prev.sides), faces: prev.faces });
    }
    for (const r of mine) this.refs.push({ ...to, sides: new Set(to.sides), dias: [...to.dias], ...(r.ra !== undefined ? { ra: r.ra } : { g: r.g, v: r.v }) });
    this.last = { k: "ref", i: this.refs.length - 1 };
  }

  /* ───────── úseky ───────── */

  clause(t1: Tok[]): void {
    const t0 = wordFirst(t1);
    // „Bushing 30 mm bore H7“ – číslo před slovem díra patří díře, ne tělesu
    const b = t0.findIndex((x) => x.c === "U" || x.c === "V");
    if (b >= 0 && t0[b + 1]?.c === "n" && t0[b + 1].mm && t0[b + 2]?.c === "H" && t0[b + 2].s) [t0[b + 1], t0[b + 2]] = [t0[b + 2], t0[b + 1]];
    const t: Tok[] = this.pending.length ? [...this.pending, { c: "|", at: t0[0].at, end: t0[0].at, s: "" }, ...t0] : t0;
    this.pending = [];
    if (!t.length) return;
    const c = new Clause(t);
    const has = (codes: string) => c.has(codes);
    if (has("qg")) return this.surface(c);
    if (has("F") || (t.some((x) => x.c === "chamfer") && !has("HTMQYPKRVUW"))) {
      this.edgeBreak(c);
      if (!c.done()) no();
      this.last = { k: "other", i: 0 };
      return;
    }
    if (has("Y")) {
      this.keys.push({});
      this.last = { k: "key", i: this.keys.length - 1 };
      this.key(c, this.keys.at(-1)!);
      if (!c.done()) no();
      return;
    }
    if (has("Q")) {
      const p: Pocket = this.last?.k === "pocket" && !has("tuple") && c.has("G") ? this.pockets[this.last.i] : {};
      if (!this.pockets.includes(p)) this.pockets.push(p);
      this.last = { k: "pocket", i: this.pockets.length - 1 };
      this.pocket(c, p);
      if (!c.done()) no();
      return;
    }
    if (has("G")) {
      const p = this.last?.k === "pocket" ? this.pockets[this.last.i] : null;
      if (!p && (!has("c") || this.pockets.length)) no();
      if (p && has("P")) no();
      this.radius(c, (r) => {
        if (p) {
          if (p.r !== undefined) no();
          p.r = r;
          this.assumed.push(tr("poloměr rohů R{0} platí pro kapsu", f(r)));
        } else this.corner = r;
      });
      if (!c.done()) no();
      return;
    }
    const shape = t.findIndex((x) => "PKRVUWA".includes(x.c) && x.c.length === 1);
    const feature = t.findIndex((x) => "HTMCJ".includes(x.c) && x.c.length === 1);
    // náboj na přírubě; samotné slovo před dvojtečkou je název dílu
    if (has("B") && !(this.shape === "W")) {
      if (t.length === 1 && !this.shape) return;
      if (this.shape && this.shape !== "R") no();
      const i = c.find("B");
      c.take(i);
      this.hub ??= {};
      const D = c.find("D");
      const k = D >= 0 ? c.at(D) : null;
      if (k === null || this.hub.d !== undefined) no();
      c.take(D);
      this.hub.d = c.num(k!);
      Object.assign(this.hub, this.fitAt(c, k!));
      const w = c.find("*hLkj");
      if (w >= 0) {
        const n = c.at(w, c.t[w].c === "j");
        if (n === null) no();
        c.take(w);
        this.hub.h = c.num(n!);
      }
      this.last = { k: "hub", i: 0 };
      if (!c.done()) no();
      return;
    }
    if (shape >= 0 && (feature < 0 || !this.hasBody() || shape < feature)) {
      // „Druckplatte Ø80“ – deska s průměrem je kruhová
      const disc = t[shape].c === "P" && t[shape + 1]?.c === "D" && t[shape + 2]?.c === "n" && !has("tuple") && !t.some((x) => x.c === "tuple") && feature < 0 && !this.hasBody();
      const s = (disc ? "R" : t[shape].c) as Shape;
      // „Přírubové pouzdro: příruba Ø80 …“ – platí tvar, u kterého jsou rozměry
      if (!this.shape || !this.hasBody()) this.shape = s;
      else if (this.shape !== s && !(this.shape === "V" && s === "U") && t.some((x) => x.v !== undefined && x.c === "n")) no();
      if (this.shape === "V" && t.some((x) => x.c === "U")) this.shape = "U";
      const n = feature >= 0 ? this.splitAt(t, feature) : t.length;
      const b = new Clause(t.slice(0, n));
      this.body(b);
      b.flag("PKRVUWA");
      b.t.forEach((x, i) => x.c === "v" && x.v === 1 && b.take(i)); // „eine Scheibe“
      const rest = b.t.filter((x, i) => !b.used[i] && x.c !== "|");
      if (rest.length && feature < 0) no();
      if (feature >= 0) this.clause([...rest, ...t.slice(n)]);
      return;
    }
    if (feature >= 0 && this.shape === "W") {
      const m = c.find("M");
      if (m < 0 || has("H") || has("C")) no();
      const th: Reader["threads"][number] = { m: c.take(m).s.replace(/\s/g, "").replace(/x/gi, "×").replace(".", ",") };
      c.flag("T");
      th.end = c.flag("b") ? "both" : c.flag("l") ? "left" : c.flag("r") ? "right" : undefined;
      const w = c.find("Ljde*");
      const k = w >= 0 ? c.at(w, "je".includes(c.t[w].c)) : null;
      if (k !== null) {
        c.take(w);
        th.l = c.num(k);
      }
      this.threads.push(th);
      if (!c.done()) no();
      return;
    }
    if (feature >= 0) {
      // „se zahloubením pro šroub M6“ patří k předchozí díře
      const add = !has("HTM") && this.last?.k === "hole";
      const h: Hole = add ? this.holes[this.last!.i] : { n: null, text: "" };
      if (!add) this.holes.push(h);
      this.last = { k: "hole", i: this.holes.length - 1 };
      h.text = [h.text, this.text.slice(Math.min(...t.map((x) => x.at)), Math.max(...t.map((x) => x.end)))].filter(Boolean).join(", ");
      this.hole(c, h);
      if (!c.done()) no();
      return;
    }
    // úsek jen s údaji
    const attr = has("%EcoxpymSude!1") || t.some((x) => /^(?:V1|c2|E[lrbt])$/.test(x.c));
    const D = c.find("D");
    const full = this.last?.k !== "hole" || this.holes[this.last.i].d !== undefined || !!this.holes[this.last.i].thread;
    // „6× Ø11 na roztečné kružnici“, „uprostřed Ø80 H7“ – díra bez slova díra
    if (this.shape && this.shape !== "W" && full && (has("v") || attr) && (D >= 0 || t.some((x, i) => x.c === "n" && t[i + 1]?.c === "f")) && !(D >= 0 && c.t[D - 1]?.c === "o") && this.last?.k !== "key") {
      const h: Hole = { n: null, text: this.text.slice(t[0].at, t.at(-1)!.end) };
      this.holes.push(h);
      this.last = { k: "hole", i: this.holes.length - 1 };
      this.hole(c, h);
      if (!c.done()) no();
      return;
    }
    if (this.last?.k === "key" && !has("DOIhk") && !(has("Lj") && !this.hasLength())) this.key(c, this.keys[this.last.i]);
    else if (this.last?.k === "pocket" && !has("DOIhkEcoxp")) this.pocket(c, this.pockets[this.last.i]);
    else if (this.last?.k === "hole" && (attr || (this.holes[this.last.i].d === undefined && has("D")))) this.hole(c, this.holes[this.last.i]);
    else if (attr) this.pending = t; // „v rozích, 4× M6“
    else if (this.last?.k === "hub" && this.hub!.h === undefined && has("hLkj")) {
      const w = c.find("hLkj");
      const n = c.at(w, c.t[w].c === "j");
      if (n === null) no();
      c.take(w);
      this.hub!.h = c.num(n!);
    } else if (this.shape) this.body(c);
    else this.pending = t; // „100 mm diameter, 15 mm thick disc“
    if (!this.pending.length && !c.done()) no();
  }
  hasBody(): boolean {
    return !!(this.dims.length || this.od || this.id || this.segs.length || this.len !== undefined || this.lenWord !== undefined || this.width !== undefined);
  }
  hasLength(): boolean {
    return this.shape === "W" ? !!this.segs.length && this.segs.every((s) => s.l !== undefined) : true;
  }
  /** kde v úseku bez čárky začíná prvek: počet, průměr a poloha před slovem díra patří díře */
  splitAt(t: Tok[], feature: number): number {
    let k = feature;
    while (k > 0 && (/^(?:[vucmfnDEoxS!^_1]|tuple)$/.test(t[k - 1].c) || (t[k - 1].c === "count"))) k--;
    // Ø a čísla těsně za tvarem jsou jeho rozměry
    const s = t.slice(0, feature).findLastIndex((x) => "PKRVUWA".includes(x.c) && x.c.length === 1);
    while (k <= s + 2 && k < feature && !/^[vucm!]$/.test(t[k].c)) k++;
    return k;
  }
}
const flatWord = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/* ───────── čísla k sobě ───────── */

/** „100 × 60 × 15“, „1 × 45°“, „4×“, „Ø60/Ø32“ → jedna značka */
function group(t: Tok[]): Tok[] {
  const out: Tok[] = [];
  for (let i = 0; i < t.length; i++) {
    const x = t[i];
    const prev = out.at(-1);
    if (x.c === "n") {
      // „kvádr 100/50/40“
      if (t[i + 1]?.c === "/" && t[i + 2]?.c === "n" && t[i + 3]?.c === "/" && t[i + 4]?.c === "n") {
        out.push({ c: "tuple", at: x.at, end: t[i + 4].end, s: "", vals: [x.v!, t[i + 2].v!, t[i + 4].v!] });
        i += 4;
        continue;
      }
      const j0 = t[i + 1]?.c === "f" ? i + 2 : i + 1;
      if (t[j0]?.c === "/") {
        const k = t[j0 + 1]?.c === "D" ? j0 + 2 : j0 + 1;
        if (t[k]?.c === "n") {
          const fit2 = t[k + 1]?.c === "f";
          if (prev && "DOI".includes(prev.c)) out.pop();
          out.push({ c: "pair", at: x.at, end: t[k].end, s: "", pair: [{ d: x.v!, ...(j0 > i + 1 ? { fit: t[i + 1].s } : {}) }, { d: t[k].v!, ...(fit2 ? { fit: t[k + 1].s } : {}) }] });
          i = fit2 ? k + 1 : k;
          continue;
        }
      }
      if (t[i + 1]?.c === "*") {
        if (t[i + 2]?.c === "°") {
          if (!eq(t[i + 2].v!, 45)) return [{ ...x, c: "?" }];
          out.push({ c: "chamfer", at: x.at, end: t[i + 2].end, s: "", v: x.v });
          i += 2;
          continue;
        }
        const first = t[i + 2];
        if (first?.c !== "n") {
          if (Number.isInteger(x.v!) && x.v! > 0) {
            out.push({ ...x, c: "v" });
            i++;
            continue;
          }
        } else if (!(prev && ["D", "O", "I"].includes(prev.c))) {
          const vals = [x.v!, first.v!];
          let k = i + 2;
          while (t[k + 1]?.c === "*" && t[k + 2]?.c === "n") vals.push(t[(k += 2)].v!);
          if (vals.length > 3) return [{ ...x, c: "?" }];
          // „4x 9 mm holes“ = počet × průměr
          if (vals.length === 2 && !x.mm && Number.isInteger(x.v!) && x.v! <= 48 && first!.mm && (t[k + 1]?.c === "H" || (t[k + 1]?.c === "u" && t[k + 2]?.c === "H"))) {
            out.push({ ...x, c: "v" });
            i++;
            continue;
          }
          out.push({ c: "tuple", at: x.at, end: t[k].end, s: "", vals });
          i = k;
          continue;
        }
      }
    }
    // „vnější Ø“, „průměr Ø“ = jedna značka
    if (x.c === "D" && prev && "DOI".includes(prev.c) && prev.c.length === 1) continue;
    if ((x.c === "O" || x.c === "I") && prev?.c === "D") {
      out[out.length - 1] = x;
      continue;
    }
    out.push(x);
  }
  return out;
}

/** úseky: čárka, spojka, „s / with / mit“ před prvkem; „s roztečí“ úsek nezačíná */
function split(t: Tok[]): Tok[][] {
  const out: Tok[][] = [[]];
  t.forEach((x, i) => {
    if (x.c.length === 1 && ",;&:".includes(x.c)) out.push([]);
    else if (x.c === "+") {
      const stop = t.findIndex((y, k) => k > i && y.c.length === 1 && ",;&:+".includes(y.c));
      const seg = t.slice(i + 1, stop < 0 ? undefined : stop);
      if (seg.some((y) => y.c.length === 1 && "HTMCQFGYBU".includes(y.c))) out.push([]);
    } else out[out.length - 1].push(x);
  });
  return out.filter((c) => c.length);
}

const cache = new Map<string, Sentence | null>();
/** slova, kterým čtení věty nerozumí (starší čtečka je mlčky přeskakuje) – číslo u nich nesmí projít jen shodou s jiným údajem */
export function unknownWords(brief: string): { words: string[]; near: number[]; screws: string[] } {
  const t = lex(brief);
  const word = (x: Tok | undefined) => x?.c === "?" && /\p{L}{3}/u.test(x.s);
  return { screws: t.filter((x) => x.c === "J").map((x) => x.s), words: [...new Set(t.filter(word).map((x) => x.s.replace(/[.:;]+$/, "")))], near: t.flatMap((x, i) => (x.c === "n" && (word(t[i - 1]) || word(t[i + 1])) ? [x.v!] : [])) };
}

/** přečte větu, nebo null (nerozumí jí celé) */
export function readSentence(brief: string): Sentence | null {
  const hit = cache.get(brief);
  if (hit !== undefined) return hit && structuredClone(hit);
  let r: Sentence | null = null;
  try {
    r = read(brief);
  } catch (e) {
    if (!(e instanceof No)) throw e;
  }
  if (cache.size > 200) cache.clear();
  cache.set(brief, r);
  return r && structuredClone(r);
}

function read(brief: string): Sentence | null {
  const toks = lex(brief);
  if (toks.some((x) => x.c === "?") || !toks.some((x) => x.c === "n")) return null;
  const r = new Reader(brief);
  const rest = toks.filter((x) => {
    if (x.c === "X") r.materials.push(x.s.trim());
    else if (x.c === "mat") r.matWord ??= x.s;
    else if (x.c === "i") r.general = x.s;
    else if (x.c === "t") r.treat.push(x.s);
    else if (x.c !== "~" && x.c !== "N") return true;
    return false;
  });
  const g = group(rest);
  if (g.some((x) => x.c === "?" || x.c === "/" || x.c === "°")) return null;
  for (const c of split(g)) r.clause(c);
  if (r.pending.length || !r.shape) return null;
  return build(r);
}

/* ───────── díl ───────── */

function build(r: Reader): Sentence | null {
  const { missing, assumed } = r;
  const part = { shape: "plate" } as PartSpec;
  const canon: string[] = [];
  const s = r.shape!;
  const thick = r.len;
  if (s === "P" || s === "K") {
    if (r.round) {
      if (r.dims.length || !r.od) return null;
      return build(Object.assign(r, { shape: "R" as Shape, round: false }));
    }
    const d = r.dims.length ? [...r.dims] : r.lenWord !== undefined && r.width !== undefined ? [r.lenWord, r.width] : [];
    if (r.dims.length && (r.lenWord !== undefined || r.width !== undefined)) no();
    if (d.length === 2 && thick !== undefined) d.push(thick);
    else if (d.length === 3 && thick !== undefined && !eq(d[2], thick)) no();
    if (d.length === 3) Object.assign(part, { length: d[0], width: d[1], thickness: d[2] });
    else {
      if (d.length === 2) Object.assign(part, { length: d[0], width: d[1] });
      missing.push(tr("deska: chybí rozměry délka × šířka × tloušťka"));
    }
    canon.push(`Deska ${d.map(f).join(" × ")}`);
  } else if (s === "A") {
    part.shape = "angle";
    const [a, b, w = r.width] = r.dims;
    if (r.dims.length === 3 && r.width !== undefined) no();
    if (a === undefined) missing.push(tr("úhelník: chybí délky ramen (60 × 40)"));
    if (w === undefined) missing.push(tr("úhelník: chybí šířka plechu"));
    if (thick === undefined) missing.push(tr("úhelník: chybí tloušťka stěny"));
    Object.assign(part, { length: a, height: b, width: w, thickness: thick });
    assumed.push(tr("úhelník má ostrý vnitřní roh (zadání rádius ani ohyb neuvádí)"));
    if (a !== undefined && w !== undefined && thick !== undefined) canon.push(`Úhelník ${f(a)} × ${f(b)} × ${f(w)}, tloušťka ${f(thick)}`);
  } else if (s === "W") {
    part.shape = "shaft";
    if (!r.segs.length || r.segs.some((x) => x.l === undefined)) missing.push(tr("hřídel: chybí úseky (průměr × délka)"));
    else {
      part.segments = r.segs.map((x) => ({ diameter: x.d, length: x.l! }));
      const sum = r.segs.reduce((q, x) => q + x.l!, 0);
      if (r.total !== undefined && !eq(sum, r.total)) missing.push(tr("celková délka {0} nesedí se součtem úseků {1}", f(r.total), f(sum)));
      canon.push(`Hřídel ${r.segs.map((x) => `Ø${f(x.d)} × ${f(x.l!)}`).join(", ")}`);
    }
  } else {
    // víko a kotouč s otvorem jsou „kotouč“, pouzdro „trubka“
    if (s === "U" && !r.hub) {
      part.shape = "tube";
      const bore = r.id ? -1 : r.holes.findIndex((h) => h.d !== undefined && !h.thread && (h.n ?? 1) === 1 && h.pcd === undefined && h.edge === undefined && h.depth === undefined && !h.cb && !h.pitch);
      if (bore >= 0) r.id = r.holes.splice(bore, 1)[0] as Fit;
      if (!r.od || !r.id || r.len === undefined) missing.push(tr("trubka / pouzdro: potřebuji vnější Ø, vnitřní Ø a délku"));
      Object.assign(part, { diameter: r.od?.d, inner_diameter: r.id?.d, length: r.len });
      if (r.od && r.id) canon.push(`Pouzdro vnější Ø${f(r.od.d)}, vnitřní Ø${f(r.id.d)}, délka ${f(r.len ?? 0)}`);
    } else {
      part.shape = "disc";
      if (!r.od || r.len === undefined) missing.push(tr("kotouč / příruba: chybí průměr nebo tloušťka"));
      Object.assign(part, { diameter: r.od?.d, thickness: r.len });
      if (r.od) canon.push(`Kotouč Ø${f(r.od.d)} × ${f(r.len ?? 0)}`);
      if (r.id) part.holes = [{ diameter: r.id.d, positions: [[0, 0]] }];
      if (r.id) canon.push(`díra Ø${f(r.id.d)} skrz uprostřed`);
      if (r.hub) {
        if (r.hub.h === undefined && r.total !== undefined && r.len !== undefined) r.hub.h = r.total - r.len;
        if (r.hub.d === undefined || !(r.hub.h! > 0)) missing.push(tr("náboj: chybí průměr nebo výška nad kotoučem"));
        else {
          part.hub = { diameter: r.hub.d, height: r.hub.h! };
          canon.push(`náboj Ø${f(r.hub.d)} × ${f(r.hub.h!)}`);
          assumed.push(tr("výška náboje {0} je nad kotoučem, celkem {1}", f(r.hub.h!), f((r.len ?? 0) + r.hub.h!)));
        }
        if (r.total !== undefined && r.len !== undefined && !eq(r.total, r.len + r.hub.h!)) missing.push(tr("celková výška {0} nesedí s tloušťkou a nábojem", f(r.total)));
      } else if (r.total !== undefined) no();
    }
    if (r.od && r.id && r.id.d >= r.od.d) missing.push(tr("vnitřní průměr {0} musí být menší než vnější {1}", f(r.id.d), f(r.od.d)));
  }
  if (s !== "W" && r.threads.length) no();
  if (r.hub && part.shape !== "disc") no();

  const fits: Fit[] = [];
  const addFit = (x?: Fit) => x?.fit && !fits.some((y) => eq(x.d, y.d) && x.fit === y.fit) && fits.push(x);
  if (s !== "W") [r.od, r.id].forEach(addFit);
  if (r.hub?.fit) addFit({ d: r.hub.d!, fit: r.hub.fit });

  if (part.shape === "angle" && (r.holes.length || r.pockets.length)) {
    missing.push(tr("díry v úhelníku: napiš, ve kterém rameni jsou, jak daleko od jeho konce a jak daleko od bočních hran"));
    return { part, missing, assumed, canon: "" };
  }
  r.holes.forEach((h, i) => holeSpec(h, i, r, part, canon));
  for (const h of r.holes) if (h.d !== undefined) addFit(h as Fit);
  pockets(r, part, canon);
  shaftExtras(r, part, canon);

  if (r.chamfer !== undefined) {
    part.chamfer = r.chamfer;
    canon.push(`sražení hran ${f(r.chamfer)} × 45°`);
    if (r.chamferEnd) {
      if (r.chamferEnd === "one" && (part.segments?.length ?? 0) > 1) missing.push(tr("sražení: zadání neříká, na kterém konci"));
      part.chamfer_end = r.chamferEnd === "left" ? "left" : "right";
      if (r.chamferEnd === "one") assumed.push(tr("sražení je na pravém konci (zadání konec neuvádí)"));
    }
  }
  if (r.corner !== undefined) {
    if (part.shape !== "plate") no();
    part.corner_radius = r.corner;
    canon.push(`zaoblení rohů R${f(r.corner)}`);
  }
  if (part.shape === "shaft" && part.segments) {
    // uložení patří úseku: dva stejné průměry můžou mít každý jiné
    const own = r.segs.filter((x) => x.fit);
    for (const x of own) {
      const same = r.segs.filter((y) => eq(y.d, x.d));
      if (same.every((y) => y.fit === x.fit)) addFit(x);
      else part.segments[r.segs.indexOf(x)].fit = x.fit;
    }
    if (own.length) canon.push(`uložení ${[...new Set(own.map((x) => `Ø${f(x.d)} ${x.fit}`))].join(", ")}`);
  } else if (fits.length) canon.push(`uložení ${fits.map((x) => `Ø${f(x.d)} ${x.fit}`).join(", ")}`);
  if (fits.length) part.tolerances = fits.map((x) => ({ diameter: x.d, fit: x.fit! }));

  surfaces(r, part);
  const mats = [...new Set(r.materials.map((x) => x.replace(/\s+/g, " ")))];
  if (mats.length === 1) {
    part.material = mats[0].replace(/^(?=[1-8]\d{3}(?:-T\d+)?$)/, "EN AW-").replace(/^AW/, "EN AW").replace(/^W\.?\s?Nr\.?\s*/, "");
    canon.push(`materiál ${part.material}`);
  } else if (mats.length > 1) missing.push(tr("zadání má víc materiálů: {0}", mats.join(", ")));
  else if (r.matWord) {
    assumed.push(tr("materiál „{0}“ je bez označení jakosti", flatWord(r.matWord)));
    canon.push(`materiál ${r.matWord}`);
  }
  else assumed.push(tr("materiál zadání neuvádí – razítko zůstane bez něj"));
  if (r.general) {
    const m = /([fmcv])\s*([HKL])?$/iu.exec(r.general)!;
    part.general_tolerance = `ISO 2768-${m[1].toLowerCase()}${(m[2] ?? "").toUpperCase()}`;
  }
  for (const x of new Set(r.treat)) assumed.push(tr("úprava „{0}“ ze zadání není v modelu – ověř, že je v razítku nebo v poznámce výkresu", x));
  return { part, missing, assumed, canon: `${canon.join(". ")}.` };
}

function holeSpec(h: Hole, i: number, r: Reader, part: PartSpec, canon: string[]): void {
  const { missing, assumed } = r;
  const round = part.shape === "disc" || part.shape === "tube";
  const norm = h.screw ? SCREW[h.screw] : undefined;
  if (h.screw && !norm) no();
  if (h.screw && h.d === undefined && !h.thread) {
    h.d = norm!.clear;
    assumed.push(tr("díra pro šroub {0} má Ø{1} (ISO 273, střední řada)", h.screw, f(h.d)));
  }
  const name = h.thread ?? (h.d !== undefined ? `Ø${f(h.d)}` : "?");
  if (h.d === undefined && !h.thread) {
    missing.push(tr("díra {0}: chybí průměr (diameter) nebo závit (thread)", i + 1));
    return;
  }
  if (h.thread && h.d !== undefined) no();
  const spec: NonNullable<PartSpec["holes"]>[number] = h.thread ? { thread: h.thread } : { diameter: h.d };
  if (h.depth !== undefined && h.through) no();
  if (h.blind && h.depth === undefined) missing.push(tr("díra {0}: slepá díra potřebuje hloubku", name));
  if (h.depth !== undefined) spec.depth = h.depth;
  else if (!h.through) assumed.push(tr("díra {0} je skrz (zadání hloubku neuvádí)", name));
  if (h.cb) {
    if (h.cb.d === undefined && h.cb.depth === undefined && norm) {
      h.cb = { d: norm.d, depth: norm.depth };
      assumed.push(tr("zahloubení pro šroub {0} s válcovou hlavou: Ø{1} hloubka {2} (DIN 974-1)", h.screw!, f(norm.d), f(norm.depth)));
    }
    if (h.cb.d === undefined || h.cb.depth === undefined) missing.push(tr("díra {0}: zahloubení potřebuje průměr i hloubku", name));
    else spec.counterbore = { diameter: h.cb.d, depth: h.cb.depth };
  }
  const top = (part.thickness ?? part.length ?? Infinity) + (part.hub?.height ?? 0);
  if (h.depth !== undefined && h.depth >= top) missing.push(tr("díra {0}: hloubka {1} je stejná nebo větší než díl ({2})", name, f(h.depth), f(top)));
  if (h.cb?.depth !== undefined && h.cb.depth >= top) missing.push(tr("díra {0}: hloubka {1} je stejná nebo větší než díl ({2})", name, f(h.cb.depth), f(top)));
  const [L, W] = [part.length ?? 0, part.width ?? 0];
  const n = h.n ?? 1;
  const text = `${h.thread ? "závit" : "díra"} ${name}${h.depth !== undefined ? ` hloubka ${f(h.depth)}` : " skrz"}${spec.counterbore ? ` se zahloubením Ø${f(spec.counterbore.diameter)} hloubky ${f(spec.counterbore.depth)}` : ""}`;
  const put = (at: Vec[]) => {
    const rad = Math.max(h.cb?.d ?? 0, h.d ?? Number(/\d+(?:,\d+)?/.exec(h.thread!)![0].replace(",", "."))) / 2;
    const out = round ? at.some(([x, y]) => Math.hypot(x, y) + rad >= (part.diameter ?? Infinity) / 2) : part.width !== undefined && at.some(([x, y]) => x - rad <= 0 || y - rad <= 0 || x + rad >= L || y + rad >= W);
    if (out) missing.push(tr("díra {0} by zasahovala mimo díl", name));
    part.holes = [...(part.holes ?? []), { ...spec, positions: at }];
    const mid = at.length === 1 && (round ? eq(at[0][0], 0) && eq(at[0][1], 0) : !!h.mid && eq(at[0][0], L / 2) && eq(at[0][1], W / 2));
    canon.push(`${at.length > 1 ? `${at.length}× ` : ""}${text}${mid ? " uprostřed" : ` v ${at.map(([x, y]) => `(${f(x)}; ${f(y)})`).join(", ")}`}`);
  };
  const what = tr("díra {0}: zadání neurčuje polohu („{1}“)", name, h.text);
  if (h.sides) {
    const { l, r: rr, b, t: tt } = h.sides;
    if (h.corners || h.edge !== undefined || h.pitch || h.pcd !== undefined || h.row || round) no();
    const mid = h.mid || h.sym;
    const x = l !== undefined && rr === undefined ? l : rr !== undefined && l === undefined ? L - rr : l === undefined && mid ? L / 2 : undefined;
    const y = b !== undefined && tt === undefined ? b : tt !== undefined && b === undefined ? W - tt : b === undefined && mid ? W / 2 : undefined;
    if (x === undefined || y === undefined || n !== 1) missing.push(what);
    else put([[x, y]]);
    return;
  }
  if (h.opposite) {
    if (h.pitch || h.pcd !== undefined || h.row || round) no();
    if (h.edge === undefined || (h.n !== null && h.n !== 2)) return void missing.push(what);
    assumed.push(tr("díry {0} jsou v levém spodním a pravém horním rohu (zadání úhlopříčku neuvádí)", name));
    put([[h.edge, h.edge], [L - h.edge, W - h.edge]]);
    return;
  }
  if (h.pcd !== undefined) {
    if (h.corners || h.edge !== undefined || h.pitch) no();
    if (h.n === null) missing.push(tr("díra {0}: chybí počet děr na roztečné kružnici", name));
    else if (!round) {
      if (part.shape !== "plate" || part.length === undefined || part.width === undefined) return;
      // na desce: souosá s jedinou středovou dírou nebo výslovně uprostřed
      const central = r.holes.some((x) => x !== h && x.mid && (x.n ?? 1) === 1 && x.d !== undefined);
      if (!h.mid && !central) return void missing.push(tr("díra {0}: střed roztečné kružnice na desce zadání neuvádí – zadej positions", name));
      if (!h.mid) assumed.push(tr("roztečná kružnice Ø{0} má střed uprostřed desky jako středová díra", f(h.pcd)));
      const R0 = h.pcd / 2;
      put(Array.from({ length: n }, (_, k): Vec => [0, 1].map((q) => Math.round(((q ? W : L) / 2 + R0 * (q ? Math.sin((2 * Math.PI * k) / n) : Math.cos((2 * Math.PI * k) / n))) * 1000) / 1000) as Vec));
    }
    else {
      const rad = Math.max(h.cb?.d ?? 0, h.d ?? 0) / 2;
      const hubR = (part.hub?.diameter ?? 0) / 2;
      if (part.diameter !== undefined && (h.pcd / 2 + rad >= part.diameter / 2 || h.pcd / 2 - rad <= Math.max(hubR, (r.id?.d ?? 0) / 2))) missing.push(tr("díra {0} by zasahovala mimo díl", name));
      part.holes = [...(part.holes ?? []), { ...spec, pitch_circle: { diameter: h.pcd, count: n } }];
      canon.push(`${n}× ${text} na roztečné kružnici Ø${f(h.pcd)}`);
    }
    return;
  }
  if (part.shape === "plate" && (part.length === undefined || part.width === undefined)) return;
  if (h.pitch?.length === 2 && !round) {
    if (h.n !== null && h.n !== 4) return void missing.push(what);
    const [a, b] = h.pitch;
    if (!h.mid && !h.sym && h.edge === undefined) assumed.push(tr("díry {0} s roztečí {1} × {2} leží souměrně ke středu desky (zadání polohu neuvádí)", name, f(a), f(b)));
    if (h.edge !== undefined && !(eq((L - a) / 2, h.edge) && eq((W - b) / 2, h.edge))) return void missing.push(tr("díra {0}: rozteč a vzdálenost od hran si odporují", name));
    put([[L / 2 - a / 2, W / 2 - b / 2], [L / 2 + a / 2, W / 2 - b / 2], [L / 2 - a / 2, W / 2 + b / 2], [L / 2 + a / 2, W / 2 + b / 2]]);
  } else if (h.pitch?.length === 1 && !round && n > 1) {
    if (h.first && h.row && h.edge !== undefined && !h.corners && !eq(L, W)) {
      // „5 děr v řadě uprostřed šířky, rozteč 60, první 30 od kraje“
      const [p, e] = [h.pitch[0], h.edge];
      if (!(e + (n - 1) * p < Math.max(L, W))) return void missing.push(tr("díra {0} by zasahovala mimo díl", name));
      return void put(Array.from({ length: n }, (_, k): Vec => (L > W ? [e + k * p, W / 2] : [L / 2, e + k * p])));
    }
    if (h.edge !== undefined || h.corners || !(h.mid || h.sym || h.row)) return void missing.push(what);
    const p = h.pitch[0];
    const along = L >= W;
    if (!eq(L, W)) assumed.push(tr("{0}× {1} leží v řadě podél delší strany uprostřed desky", n, name));
    else return void missing.push(what);
    put(Array.from({ length: n }, (_, k): Vec => { const q = (k - (n - 1) / 2) * p; return along ? [L / 2 + q, W / 2] : [L / 2, W / 2 + q]; }));
  } else if (h.pitch) missing.push(what);
  else if (h.edge !== undefined && !round && n === 4) {
    const e = h.edge;
    put([[e, e], [L - e, e], [e, W - e], [L - e, W - e]]);
  } else if (h.edge !== undefined && h.row && !h.corners && !round && n === 2 && !eq(L, W)) {
    // „dvě díry na podélné ose, každá 40 od kraje“
    const e = h.edge;
    put(L > W ? [[e, W / 2], [L - e, W / 2]] : [[L / 2, e], [L / 2, W - e]]);
  } else if (h.corners || h.edge !== undefined) missing.push(what);
  else if (n === 1 && (h.mid || h.sym || (round && i === 0 && !r.id))) put([round ? [0, 0] : [L / 2, W / 2]]);
  else missing.push(what);
}

function pockets(r: Reader, part: PartSpec, canon: string[]): void {
  for (const k of r.pockets) {
    if (part.shape !== "plate") no();
    const name = `${f(k.a ?? 0)} × ${f(k.b ?? 0)}`;
    if (k.a === undefined || k.b === undefined) r.missing.push(tr("kapsa: chybí rozměry"));
    else if (k.depth === undefined) r.missing.push(tr("kapsa {0} × {1}: chybí hloubka nebo deska", f(k.a), f(k.b)));
    else if (!k.mid) r.missing.push(tr("kapsa {0} × {1}: zadání neurčuje polohu", f(k.a), f(k.b)));
    else {
      if (part.length !== undefined && (k.a >= part.length || k.b >= part.width! || k.depth >= (part.thickness ?? Infinity))) r.missing.push(tr("kapsa {0} je větší než deska", name));
      if (k.r !== undefined && 2 * k.r > Math.min(k.a, k.b)) r.missing.push(tr("kapsa {0}: poloměr rohů {1} se do ní nevejde", name, f(k.r)));
      part.pockets = [...(part.pockets ?? []), { length: k.a, width: k.b, depth: k.depth, center: [(part.length ?? 0) / 2, (part.width ?? 0) / 2], ...(k.r !== undefined ? { corner_radius: k.r } : {}) }];
      canon.push(`vybrání ${name} hloubky ${f(k.depth)} uprostřed horní plochy`);
      if (k.r !== undefined) canon.push(`zaoblení rohů kapsy R${f(k.r)}`);
    }
  }
}

function shaftExtras(r: Reader, part: PartSpec, canon: string[]): void {
  if (!r.keys.length && !r.threads.length) return;
  if (part.shape !== "shaft") no();
  const seg = part.segments ?? [];
  for (const t of r.threads) {
    const d = Number(/\d+(?:,\d+)?/.exec(t.m)![0].replace(",", "."));
    const ends = ([["left", seg[0]], ["right", seg.at(-1)]] as const).filter(([, x]) => x && eq(x.diameter, d));
    if (t.l === undefined) r.missing.push(tr("závit {0}: chybí délka", t.m));
    else if (!ends.length) r.missing.push(tr("závit {0}: žádný konec hřídele nemá Ø{1}", t.m, f(d)));
    else {
      const pick = t.end === "both" ? ends : t.end ? ends.filter(([e]) => e === t.end) : ends.length === 1 ? ends : seg.length > 1 ? [] : ends.slice(-1);
      if (!pick.length || (t.end === "both" && pick.length !== 2)) r.missing.push(tr("závit {0}: zadání neříká, na kterém konci", t.m));
      else if (!t.end && ends.length > 1) r.assumed.push(tr("závit {0} je na pravém konci (zadání konec neuvádí)", t.m));
      part.threads = [...(part.threads ?? []), ...pick.map(([end]) => ({ designation: t.m, length: t.l!, end }))];
      canon.push(`závit ${t.m} délka ${f(t.l)}`);
    }
  }
  if (r.keys.length > 1) no();
  for (const y of r.keys) {
    if (y.l === undefined) r.missing.push(tr("drážka pro pero: chybí délka"));
    if (!seg.length) continue;
    // úsek: jediný, jinak ten, jehož průměru šířka pera podle normy odpovídá
    const fit = y.b === undefined ? [] : seg.filter((x) => keyForShaft(x.diameter).b === y.b);
    const on = seg.length === 1 ? seg[0] : fit.length === 1 ? fit[0] : null;
    if (!on) {
      r.missing.push(tr("drážka pro pero: zadání neurčuje úsek hřídele"));
      continue;
    }
    const norm = keyForShaft(on.diameter);
    const b = y.b ?? norm.b;
    const t = y.t ?? (norm.b === b ? norm.t1 : undefined);
    if (t === undefined) {
      r.missing.push(tr("drážka pro pero: chybí hloubka (šířka {0} pro Ø{1} v DIN 6885 není)", f(b), f(on.diameter)));
      continue;
    }
    if (y.l === undefined) continue;
    if (y.l <= b || y.l > on.length || t >= on.diameter / 2) {
      r.missing.push(tr("drážka pro pero {0} × {1} se na úsek Ø{2} × {3} nevejde", f(b), f(y.l), f(on.diameter), f(on.length)));
      continue;
    }
    const x0 = seg.slice(0, seg.indexOf(on)).reduce((q, x) => q + x.length, 0);
    part.keyway = { width: b, length: y.l, depth: t, center: x0 + on.length / 2, ...(y.fit ? { fit: y.fit } : {}) };
    if (y.t === undefined) r.assumed.push(tr("hloubka drážky pro pero {0} je podle DIN 6885 pro Ø{1}", f(t), f(on.diameter)));
    if (y.b === undefined) r.assumed.push(tr("šířka drážky pro pero {0} je podle DIN 6885 pro Ø{1}", f(b), f(on.diameter)));
    if (!y.mid) r.assumed.push(tr("drážka pro pero délky {0} je uprostřed úseku Ø{1} (zadání polohu neuvádí)", f(y.l), f(on.diameter)));
    canon.push(`drážka pro pero šířka ${f(b)}${y.fit ? ` ${y.fit}` : ""}, délka ${f(y.l)}, hloubka ${f(t)}, střed drážky ${f(part.keyway.center)} od čela`);
  }
}

function surfaces(r: Reader, part: PartSpec): void {
  const flatShape = part.shape === "plate" || ((part.shape === "disc" || part.shape === "tube") && !part.hub);
  const face = (side: "top" | "bottom") => {
    part.faces ??= [];
    return part.faces.find((x) => x.side === side) ?? part.faces[part.faces.push({ side }) - 1];
  };
  const bore = part.shape === "tube" ? part.inner_diameter : part.holes?.find((h) => h.positions?.length === 1 && eq(h.positions[0][0], 0) && eq(h.positions[0][1], 0))?.diameter;
  const once = (k: "roughness" | "flatness", o: { roughness?: number; flatness?: number }, v: number) => {
    if (o[k] !== undefined && !eq(o[k]!, v)) no();
    o[k] = v;
  };
  for (const x of r.refs) {
    const sides = [...x.sides, ...(x.faces ? (["top", "bottom"] as const) : [])];
    const dias = [...x.dias];
    if (x.g === "conc" || x.g === "runout") x.inner = x.outer = undefined;
    if (x.inner) dias.push(bore ?? no());
    if (x.seats) {
      const d = [...new Set(r.segs.filter((g) => g.fit).map((g) => g.d))];
      if (!d.length) no();
      dias.push(...d);
    }
    if (x.outer) dias.push(part.shape === "disc" || part.shape === "tube" ? part.diameter! : part.segments?.length === 1 ? part.segments[0].diameter : no());
    if (x.ra !== undefined) {
      if (x.general && (sides.length || dias.length)) no();
      if (!sides.length && !dias.length) once("roughness", part, x.ra);
      if (sides.length && !flatShape && !(part.hub && sides.every((s) => s === "bottom"))) no();
      sides.forEach((s) => once("roughness", face(s), x.ra!));
      for (const d of dias) (part.surfaces ??= []).push({ diameter: d, roughness: x.ra });
      continue;
    }
    const v = x.v!;
    const label = `${{ flat: tr("rovinnost"), par: tr("rovnoběžnost"), conc: tr("souosost"), runout: tr("házení"), perp: tr("kolmost"), circ: tr("kruhovitost"), cyl: tr("válcovitost") }[x.g!] ?? x.g} ${f(v)}`;
    if (x.g === "flat" && sides.length && (flatShape || (part.hub && sides.every((s) => s === "bottom"))) && !dias.length) sides.forEach((s) => once("flatness", face(s), v));
    else if (x.g === "par" && flatShape && !dias.length && (part.shape !== "plate" || x.faces || sides.length)) {
      if (part.parallelism !== undefined) no();
      part.parallelism = v;
      if (!x.faces) r.assumed.push(tr("{0} platí pro horní plochu vůči spodní (základna A)", label));
    } else if ((x.g === "conc" || x.g === "runout") && bore !== undefined && (part.shape === "tube" || part.shape === "disc") && !sides.length) {
      const k = x.g === "conc" ? "concentricity" : "runout";
      if (part[k] !== undefined) no();
      part[k] = v;
      r.assumed.push(tr("{0} platí pro vnější průměr vůči díře Ø{1} (základna)", label, f(bore)));
    } else if ((x.g === "circ" || x.g === "cyl") && !sides.length && (dias.length === 1 || part.segments?.length === 1)) (part.surfaces ??= []).push({ diameter: dias[0] ?? part.segments![0].diameter, [x.g === "circ" ? "circularity" : "cylindricity"]: v });
    else r.missing.push(tr("{0}: zadání neříká, které plochy se týká a vůči čemu", label));
  }
}
