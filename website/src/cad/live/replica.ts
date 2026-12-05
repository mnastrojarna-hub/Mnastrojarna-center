/**
 * Replika dokumentu živé relace (vlna 24, kolo 5 – K13, trvalá vrstva L2/L4): slévání bez ztráty, po položkách.
 *
 * Přenáší se DOKUMENT (strom JSON), nikdy geometrie – každý si model přepočítá svým jádrem. Strom se rozloží na registry:
 *  – list (číslo, text, pole bez id, prázdný objekt) = registr „poslední zápis platí“ (LWW) s razítkem (čas HLC, autor);
 *  – objekt = jen kontejner (hodnota = jeho položky);
 *  – pole prvků s jednoznačným `id` (prvky, entity skici, kóty, komponenty, listy, záložky…) = mapa podle id:
 *    registr pořadí + u každého prvku registr „žije“; prvek se pozná podle id, ne podle indexu, takže dva lidé mohou
 *    současně vkládat, mazat a měnit různé prvky. Prvek, který je živý, ale v registru pořadí chybí (souběžné vložení),
 *    se připojí na konec podle razítka – nic se neztratí. Smazání prvku vyhrává nad souběžnou změnou jeho pole (prvek se
 *    neoživí napůl); znovu vložení (Zpět) ho oživí novějším razítkem.
 * Stejné registry = stejný výsledek u všech (pořadí doručení nehraje roli) → stavy se shodnou.
 *
 * Změny místního dokumentu se zjistí porovnáním s posledním společným stavem (strukturální sdílení: nezměněné větve mají
 * tutéž identitu, porovnání je úměrné změně) – jedno místo pro GUI, textové příkazy, agenta i Zpět/Znovu.
 */

/** oddělovač úseků cesty / značka prvku pole s id (znaky, které v klíčích dokumentu nejsou) */
export const SEP = "\u001f";
export const EL = "\u001e";
/**
 * složka vektoru: krátké číselné pole (rozměr [x, y, z], bod [x, y], barva …) se slévá po složkách – dva lidé mění délku
 * a šířku téhož kvádru naráz → platí obojí (`size` + TUP + index). Změna délky pole = celý registr.
 */
export const TUP = "\u001d";
const isTuple = (v: unknown): v is number[] => Array.isArray(v) && v.length >= 2 && v.length <= 4 && v.every((x) => typeof x === "number");
/** razítko: čas HLC [ms + čítač] a autor (id účastníka) – porovnání lexikograficky */
export type Stamp = { t: number; a: string };
/**
 * operace: s = zápis listu, d = smazání listu, o = pořadí pole s id (null = pole zaniklo), l = prvek pole žije (1) / smazán (0)
 */
export type Op = ["s", string, unknown] | ["d", string] | ["o", string, string[] | null] | ["l", string, 0 | 1];
export type OpBatch = { t: number; a: string; ops: Op[] };
/** registr ve snímku: [cesta, druh, hodnota, t, a] */
/**
 * Výpis registru (snímek): cesta, druh, hodnota, razítko zápisu (t, a) a „zrod“ uzlu [t, a, i] – nejstarší zápis, který uzlem
 * prošel (i = pořadí operace v dávce). Podle zrodu se řadí položky objektu: pořadí klíčů je u všech stejné bez ohledu na
 * pořadí doručení (otisk modelu z JSON pak sedí u všech). Starší výpis bez zrodu = zrod z razítka zápisu.
 */
export type RegDump = [string, "s" | "d" | "o" | "l", unknown, number, string, Born?];
/** zrod uzlu: [čas HLC, autor, pořadí operace v dávce] */
export type Born = [number, string, number];
const bornLess = (x: Born, y: Born) => x[0] < y[0] || (x[0] === y[0] && (x[1] < y[1] || (x[1] === y[1] && x[2] < y[2])));

export const newer = (x: Stamp, y: Stamp | undefined) => !y || x.t > y.t || (x.t === y.t && x.a > y.a);
/**
 * Přepsaná vlastní změna (L4): cizí novější zápis přepsal pole, které jsem sám nedávno změnil (`set`), nebo cizí smazání
 * odstranilo prvek, ve kterém jsem nedávno měnil (`del`). `mine` = moje hodnota (u `del` celý prvek), `theirs` = nová,
 * `index` = poloha smazaného prvku v poli (Vrátit ho vloží zpět na totéž místo).
 */
export type Overwrite = { kind: "set" | "del"; path: string; mine: unknown; theirs: unknown; by: string; t: number; index?: number };
/** okno „nedávno“ pro zprávu o přepsání [ms] – starší vlastní hodnotu kolega běžně mění dál, to není souběh */
export const OVERWRITE_WINDOW_MS = 30_000;
const stampOf = (t: number, a: string): Stamp => ({ t, a });

type Reg = { t: number; a: string; v: unknown; del: boolean };
class Node {
  leaf?: Reg;
  order?: Reg;
  alive?: Reg;
  kids?: Map<string, Node>;
  /** nejnovější zápis pod uzlem jako kontejnerem (potomci, pořadí) */
  ct?: Stamp;
  /** zrod: nejstarší zápis, který uzlem prošel – pořadí položek objektu (stejné u všech) */
  born?: Born;
  cache: unknown = undefined;
  dirty = true;
  kid(seg: string): Node {
    if (!this.kids) this.kids = new Map();
    let n = this.kids.get(seg);
    if (!n) this.kids.set(seg, (n = new Node()));
    return n;
  }
}

/**
 * Pořadí položek objektu podle zrodu: nový / starší uzel `n` přeřadí na jeho místo (běžný případ – nový klíč s nejnovějším
 * zrodem na konci – nic nepřeřazuje). Vrátí true, když se pořadí změnilo.
 */
function sortKids(parent: Node, n: Node): boolean {
  const kids = parent.kids!;
  let prev: Node | undefined;
  let ok = true;
  let seen = false;
  for (const k of kids.values()) {
    if (k === n) {
      seen = true;
      if (prev?.born && n.born && bornLess(n.born, prev.born)) ok = false;
    } else if (seen) {
      if (k.born && n.born && bornLess(k.born, n.born)) ok = false;
      break;
    }
    if (!ok) break;
    prev = k;
  }
  if (ok) return false;
  const all = [...kids.entries()];
  all.sort((x, y) => (x[1].born && y[1].born ? (bornLess(x[1].born, y[1].born) ? -1 : bornLess(y[1].born, x[1].born) ? 1 : 0) : 0));
  parent.kids = new Map(all);
  return true;
}

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
/** pole prvků s jednoznačným textovým id → mapa podle id */
export function isKeyed(v: unknown): v is { id: string }[] {
  if (!Array.isArray(v) || !v.length) return false;
  const seen = new Set<string>();
  for (const e of v) {
    if (!isPlain(e) || typeof e.id !== "string" || !e.id || seen.has(e.id)) return false;
    seen.add(e.id);
  }
  return true;
}
type Kind = "none" | "leaf" | "obj" | "keyed";
function kindOf(v: unknown): Kind {
  if (v === undefined) return "none";
  if (Array.isArray(v)) return isKeyed(v) ? "keyed" : "leaf";
  if (isPlain(v)) {
    for (const k in v) if (v[k] !== undefined) return "obj";
    return "leaf";
  }
  if (typeof v === "function") return "none";
  return "leaf";
}
/** prázdné pole / prázdný objekt – list, který obsah potomků nepřebije (OPP-1) */
const isEmptyBox = (v: unknown) => (Array.isArray(v) ? v.length === 0 : isPlain(v) && Object.keys(v).length === 0);
const leafEq = (a: unknown, b: unknown) => a === b || (typeof a === "object" && typeof b === "object" && a !== null && b !== null && JSON.stringify(a) === JSON.stringify(b));
const join = (p: string, seg: string) => (p ? p + SEP + seg : seg);

function addAll(v: unknown, path: string, out: Op[]) {
  switch (kindOf(v)) {
    case "leaf":
      out.push(["s", path, v]);
      return;
    case "obj":
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) addAll(x, join(path, k), out);
      return;
    case "keyed": {
      const arr = v as { id: string }[];
      out.push(["o", path, arr.map((e) => e.id)]);
      for (const e of arr) {
        const ep = join(path, EL + e.id);
        out.push(["l", ep, 1]);
        for (const [k, x] of Object.entries(e)) addAll(x, join(ep, k), out);
      }
    }
  }
}
function removeAll(v: unknown, path: string, out: Op[]) {
  switch (kindOf(v)) {
    case "leaf":
      out.push(["d", path]);
      return;
    case "obj":
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) removeAll(x, join(path, k), out);
      return;
    case "keyed":
      out.push(["o", path, null]);
      for (const e of v as { id: string }[]) out.push(["l", join(path, EL + e.id), 0]);
  }
}
function diffObj(a: Record<string, unknown>, b: Record<string, unknown>, path: string, out: Op[]) {
  for (const k in a) if (a[k] !== b[k]) diffInto(a[k], b[k], join(path, k), out);
  for (const k in b) if (!(k in a) && b[k] !== undefined) diffInto(undefined, b[k], join(path, k), out);
}
/** operace, které z hodnoty `a` udělají `b` (strukturální sdílení: shodná identita = beze změny) */
export function diffInto(a: unknown, b: unknown, path: string, out: Op[]) {
  if (a === b) return;
  const ka = kindOf(a);
  const kb = kindOf(b);
  if (ka === "leaf" && kb === "leaf") {
    if (isTuple(a) && isTuple(b) && a.length === b.length) {
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) out.push(["s", join(path, TUP + i), b[i]]);
      return;
    }
    if (!leafEq(a, b)) out.push(["s", path, b]);
    return;
  }
  if (ka === "obj" && kb === "obj") return diffObj(a as Record<string, unknown>, b as Record<string, unknown>, path, out);
  // OPP-1: pole s id → prázdné pole = prázdné POŘADÍ (+ smazání viděných prvků), ne nový list „[]“ – souběžně vložený prvek
  // (mazající ho neviděl) tak zůstane živý mimo pořadí a nic se neztratí (stejně jako při mazání jednotlivých prvků)
  if (ka === "keyed" && Array.isArray(b) && b.length === 0) {
    out.push(["o", path, []]);
    for (const e of a as { id: string }[]) out.push(["l", join(path, EL + e.id), 0]);
    return;
  }
  // prázdný kontejner ([] / {}) → obsah: list „prázdný“ zůstane (souběžné vyprázdnění a přidání se pak neperou o list)
  if (ka === "leaf" && isEmptyBox(a) && (kb === "obj" || kb === "keyed") && Array.isArray(a) === Array.isArray(b)) return addAll(b, path, out);
  if (ka === "keyed" && kb === "keyed") {
    const A = a as { id: string }[];
    const B = b as { id: string }[];
    const ma = new Map(A.map((e) => [e.id, e]));
    const ids = B.map((e) => e.id);
    if (A.length !== B.length || A.some((e, i) => e.id !== ids[i])) out.push(["o", path, ids]);
    const inB = new Set(ids);
    for (const e of A) if (!inB.has(e.id)) out.push(["l", join(path, EL + e.id), 0]);
    for (const e of B) {
      const ep = join(path, EL + e.id);
      const old = ma.get(e.id);
      if (!old) {
        out.push(["l", ep, 1]);
        for (const [k, x] of Object.entries(e)) addAll(x, join(ep, k), out);
      } else if (old !== e) diffObj(old as Record<string, unknown>, e as Record<string, unknown>, ep, out);
    }
    return;
  }
  if (ka !== "none") removeAll(a, path, out);
  if (kb !== "none") addAll(b, path, out);
}
export function diff(a: unknown, b: unknown): Op[] {
  const out: Op[] = [];
  diffInto(a, b, "", out);
  return out;
}

/**
 * Replika: registry + hodnota sestavená z nich (s mezipamětí po uzlech – nezměněné větve drží identitu).
 * `actor` = id tohoto účastníka (razítka zápisů), `now` = hodiny (testy).
 */
export class Replica {
  private root = new Node();
  private clock = 0;
  readonly actor: string;
  private readonly now: () => number;
  /** počet registrů (měření) */
  regs = 0;
  /** kdy jsem naposledy zapsal danou cestu (místní hodiny) – pro zprávu o přepsání (L4) */
  private localAt = new Map<string, number>();
  private overwrites: Overwrite[] = [];
  readonly windowMs: number;
  constructor(actor: string, now: () => number = Date.now, windowMs = OVERWRITE_WINDOW_MS) {
    this.actor = actor;
    this.now = now;
    this.windowMs = windowMs;
  }
  /** přepsané vlastní změny od posledního volání (L4) */
  takeOverwrites(): Overwrite[] {
    return this.overwrites.splice(0);
  }
  /** hybridní logické hodiny: čas zápisu ≥ hodiny a > každé dosud viděné razítko */
  tick(): number {
    this.clock = Math.max(this.clock + 1, Math.floor(this.now()));
    return this.clock;
  }
  observe(t: number) {
    if (t > this.clock) this.clock = t;
  }
  /** společná hodnota (strom JSON) */
  value(): unknown {
    return val(this.root);
  }
  /**
   * Místní změna: operace z rozdílu proti společné hodnotě → zapíše je do replik s novým razítkem a vrátí dávku k odeslání
   * (null = beze změny).
   */
  commitLocal(next: unknown): OpBatch | null {
    const ops = diff(this.value(), next);
    if (!ops.length) return null;
    const t = this.tick();
    const b: OpBatch = { t, a: this.actor, ops };
    this.apply(b);
    const at = this.now();
    for (const op of ops) this.localAt.set(op[1], at);
    if (this.localAt.size > 4000) for (const [p, x] of this.localAt) if (at - x > this.windowMs) this.localAt.delete(p);
    return b;
  }
  /** nedávný vlastní zápis na cestě `p` (nebo pod ní, `under`) */
  private recentMine(p: string, under: boolean): boolean {
    const lim = this.now() - this.windowMs;
    const x = this.localAt.get(p);
    if (x !== undefined && x >= lim) return true;
    if (!under) return false;
    const pre = p + SEP;
    for (const [k, at] of this.localAt) if (at >= lim && k.startsWith(pre)) return true;
    return false;
  }
  /** použije dávku (vlastní i cizí); vrátí true, když se něco změnilo */
  apply(b: OpBatch): boolean {
    this.observe(b.t);
    const st = stampOf(b.t, b.a);
    // stav před dávkou (z mezipaměti – levné): poloha smazaného prvku pro „Vrátit“
    this.pre = b.a !== this.actor && this.localAt.size ? this.value() : undefined;
    let changed = false;
    for (let i = 0; i < b.ops.length; i++) if (this.applyOp(b.ops[i], st, [st.t, st.a, i])) changed = true;
    this.pre = undefined;
    return changed;
  }
  private pre: unknown = undefined;
  private applyOp(op: Op, st: Stamp, born: Born): boolean {
    const segs = op[1] ? op[1].split(SEP) : [];
    let n = this.root;
    const chain: Node[] = [n];
    let moved = false;
    for (const s of segs) {
      const parent = n;
      n = n.kid(s);
      chain.push(n);
      if (!n.born || bornLess(born, n.born)) {
        n.born = born;
        if (!s.startsWith(EL) && !s.startsWith(TUP) && sortKids(parent, n)) moved = true;
      }
    }
    // položky objektu přeřazené podle zrodu (zápis doručený dřív než vznik prvku) – hodnota předků se musí přepočítat
    if (moved) for (const c of chain) c.dirty = true;
    const target = n;
    let reg: Reg | undefined;
    let slot: "leaf" | "order" | "alive";
    const v = op[0] === "s" ? op[2] : op[0] === "o" ? op[2] : op[0] === "l" ? op[2] === 1 : undefined;
    const del = op[0] === "d" || (op[0] === "o" && op[2] === null);
    if (op[0] === "s" || op[0] === "d") slot = "leaf";
    else if (op[0] === "o") slot = "order";
    else slot = "alive";
    reg = target[slot];
    if (reg && !newer(st, reg)) return false;
    // L4: cizí novější zápis přes moji nedávnou změnu → zpráva „X změnil 20 → 22“ s možností vrátit
    if (reg && st.a !== this.actor) {
      if (slot === "leaf" && reg.a === this.actor && !reg.del && this.recentMine(op[1], false) && !leafEq(reg.v, del ? undefined : v))
        this.overwrites.push({ kind: "set", path: op[1], mine: reg.v, theirs: del ? undefined : v, by: st.a, t: st.t });
      else if (slot === "alive" && reg.v === true && v === false && this.recentMine(op[1], true)) {
        const cut = op[1].lastIndexOf(SEP);
        const arr = getPath(this.pre, cut < 0 ? "" : op[1].slice(0, cut));
        const id = segs[segs.length - 1]?.slice(1);
        const index = Array.isArray(arr) ? arr.findIndex((e) => isPlain(e) && e.id === id) : -1;
        this.overwrites.push({ kind: "del", path: op[1], mine: getPath(this.pre, op[1]) ?? elemVal(target), theirs: undefined, by: st.a, t: st.t, ...(index >= 0 ? { index } : {}) });
      }
    }
    if (!reg) this.regs++;
    target[slot] = { t: st.t, a: st.a, v: del ? undefined : v, del };
    // kontejnerové razítko předků (a u pořadí i samotného uzlu)
    for (let i = 0; i < chain.length - 1; i++) {
      const c = chain[i];
      if (newer(st, c.ct)) c.ct = st;
      c.dirty = true;
    }
    if (slot === "order" && newer(st, target.ct)) target.ct = st;
    target.dirty = true;
    return true;
  }
  /** všechny registry (snímek pro pozdě příchozího / dorovnání po výpadku) */
  dump(): RegDump[] {
    const out: RegDump[] = [];
    const walk = (n: Node, path: string) => {
      const b = n.born;
      if (n.leaf) out.push([path, n.leaf.del ? "d" : "s", n.leaf.v, n.leaf.t, n.leaf.a, ...(b ? [b] : [])] as RegDump);
      if (n.order) out.push([path, "o", n.order.del ? null : n.order.v, n.order.t, n.order.a, ...(b ? [b] : [])] as RegDump);
      if (n.alive) out.push([path, "l", n.alive.v ? 1 : 0, n.alive.t, n.alive.a, ...(b ? [b] : [])] as RegDump);
      if (n.kids) for (const [s, k] of n.kids) walk(k, join(path, s));
    };
    walk(this.root, "");
    return out;
  }
  /** sloučí snímek (LWW po registrech); `reset` = zahodit vlastní registry a převzít snímek celý */
  load(regs: RegDump[], reset = false): boolean {
    if (reset) {
      this.root = new Node();
      this.regs = 0;
    }
    let changed = reset;
    for (const [p, k, v, t, a, b] of regs) {
      this.observe(t);
      const op: Op = k === "s" ? ["s", p, v] : k === "d" ? ["d", p] : k === "o" ? ["o", p, (v as string[] | null) ?? null] : ["l", p, v ? 1 : 0];
      const born: Born = Array.isArray(b) && b.length === 3 && typeof b[0] === "number" && typeof b[1] === "string" && typeof b[2] === "number" ? b : [t, a, 0];
      if (this.applyOp(op, stampOf(t, a), born)) changed = true;
    }
    return changed;
  }
  /** nejnovější razítko v replice (pro porovnání stavů) */
  latest(): number {
    return this.clock;
  }
}

function val(n: Node): unknown {
  if (!n.dirty) return n.cache;
  n.dirty = false;
  n.cache = compute(n);
  return n.cache;
}
function compute(n: Node): unknown {
  const leafLive = n.leaf && !n.leaf.del;
  if (leafLive && n.kids && Array.isArray(n.leaf!.v)) {
    // vektor: celé pole + novější zápisy jednotlivých složek
    let out: unknown[] | null = null;
    for (const [s, k] of n.kids) {
      if (!s.startsWith(TUP) || !k.leaf || k.leaf.del || !newer(k.leaf, n.leaf)) continue;
      const i = Number(s.slice(1));
      const base = n.leaf!.v as unknown[];
      if (!(i >= 0 && i < base.length)) continue;
      (out ??= [...base])[i] = k.leaf.v;
    }
    if (out) return out;
  }
  // prázdný kontejner („[]“ / „{}“) obsah potomků nepřebije: kdo pole / objekt vyprázdnil, smazal jen položky, které viděl
  // (registry „d“ / „l 0“); položka přidaná souběžně (mazající ji neviděl) zůstane – OPP-1
  const box = leafLive && isEmptyBox(n.leaf!.v);
  if (leafLive && !box && (!n.ct || !newer(n.ct, n.leaf!) || onlyTupleKids(n))) return n.leaf!.v;
  if (n.order && !n.order.del) {
    const ids = (n.order.v as string[]) ?? [];
    const out: unknown[] = [];
    const used = new Set<string>();
    for (const id of ids) {
      if (used.has(id)) continue;
      const k = n.kids?.get(EL + id);
      if (!k || !k.alive || !k.alive.v) continue;
      const v = elemVal(k);
      if (v === undefined) continue;
      used.add(id);
      out.push(v);
    }
    // živé prvky mimo registr pořadí (souběžné vložení) – na konec podle razítka
    const extra: { id: string; st: Stamp; k: Node }[] = [];
    if (n.kids)
      for (const [s, k] of n.kids) {
        if (!s.startsWith(EL)) continue;
        const id = s.slice(1);
        if (used.has(id) || !k.alive || !k.alive.v) continue;
        extra.push({ id, st: { t: k.alive.t, a: k.alive.a }, k });
      }
    extra.sort((x, y) => (newer(y.st, x.st) ? -1 : newer(x.st, y.st) ? 1 : x.id < y.id ? -1 : 1));
    for (const e of extra) {
      const v = elemVal(e.k);
      if (v !== undefined) out.push(v);
    }
    return out.length ? out : leafLive ? n.leaf!.v : out;
  }
  if (n.kids) {
    let obj: Record<string, unknown> | null = null;
    for (const [s, k] of n.kids) {
      if (s.startsWith(EL) || s.startsWith(TUP)) continue;
      const v = val(k);
      if (v === undefined) continue;
      (obj ??= {})[s] = v;
    }
    if (obj) return obj;
  }
  return leafLive ? n.leaf!.v : undefined;
}
function onlyTupleKids(n: Node): boolean {
  if (!n.kids || n.order) return false;
  for (const s of n.kids.keys()) if (!s.startsWith(TUP)) return false;
  return true;
}
function elemVal(k: Node): unknown {
  if (!k.dirty) return k.cache;
  k.dirty = false;
  // prvek = objekt z položek (vlastní list prvek nemá)
  let obj: Record<string, unknown> | undefined;
  if (k.kids)
    for (const [s, c] of k.kids) {
      if (s.startsWith(EL)) continue;
      const v = val(c);
      if (v !== undefined) (obj ??= {})[s] = v;
    }
  k.cache = obj;
  return obj;
}

/* ───────── operace na obyčejném stromu JSON (historie aplikace, místní stav) ───────── */
const SKIP = Symbol("skip");
/**
 * Použije operace (z `diff`) na obyčejný strom JSON – bez razítek, s copy-on-write (nezměněné větve drží identitu).
 * Slouží k přenesení cizí změny do MÍSTNÍHO stavu a do kroků historie (L11 – Zpět vrací jen moje kroky): kroky Zpět/Znovu
 * dostanou kolegovu změnu, takže Ctrl+Z ji nevrátí. Operace na prvek, který v daném stavu není (smazaný), se přeskočí;
 * pořadí pole s id se srovná podle operace a prvky, které v ní nejsou (vložené jen místně), zůstanou za svým předchůdcem.
 */
export function applyOps(root: unknown, ops: Op[]): unknown {
  const fresh = new WeakSet<object>();
  const own = <T extends object>(o: T): T => {
    if (fresh.has(o)) return o;
    const c = (Array.isArray(o) ? [...o] : { ...o }) as T;
    fresh.add(c);
    return c;
  };
  const orders = new Map<string, string[]>();
  /** projde cestu a na jejím konci zavolá `fn`; `create` = chybějící objekty po cestě založit */
  const upd = (node: unknown, segs: string[], i: number, fn: (v: unknown) => unknown, create: boolean): unknown => {
    if (i === segs.length) return fn(node);
    const seg = segs[i];
    if (seg.startsWith(TUP)) {
      const k = Number(seg.slice(1));
      if (!Array.isArray(node) || !(k >= 0 && k < node.length) || i !== segs.length - 1) return SKIP;
      const nv = fn(node[k]);
      if (nv === node[k] || nv === undefined) return node;
      const arr = own(node);
      arr[k] = nv;
      return arr;
    }
    if (seg.startsWith(EL)) {
      if (!Array.isArray(node)) return SKIP;
      const id = seg.slice(1);
      const idx = node.findIndex((e) => isPlain(e) && e.id === id);
      if (idx < 0) return SKIP;
      const cur = node[idx];
      const nv = upd(cur, segs, i + 1, fn, create);
      if (nv === SKIP || nv === cur) return nv === SKIP ? SKIP : node;
      const arr = own(node);
      if (nv === undefined) arr.splice(idx, 1);
      else arr[idx] = nv;
      return arr;
    }
    let obj: Record<string, unknown>;
    if (isPlain(node)) obj = node;
    else if (create) obj = {};
    else return node === undefined ? node : SKIP;
    const cur = obj[seg];
    const nv = upd(cur, segs, i + 1, fn, create);
    if (nv === SKIP) return SKIP;
    if (nv === cur && obj === node) return node;
    const o = obj === node ? own(obj) : obj;
    if (!fresh.has(o)) fresh.add(o);
    if (nv === undefined) {
      delete o[seg];
      // jako replika: objekt, kterému zmizely všechny položky, zanikne
      for (const _k in o) return o;
      return undefined;
    }
    o[seg] = nv;
    return o;
  };
  let r = root;
  const run = (path: string, fn: (v: unknown) => unknown, create: boolean) => {
    const segs = path ? path.split(SEP) : [];
    const nv = upd(r, segs, 0, fn, create);
    if (nv !== SKIP) r = nv;
  };
  for (const op of ops) {
    const path = op[1];
    switch (op[0]) {
      case "s": {
        const v = op[2];
        run(path, (cur) => (leafEq(cur, v) ? cur : v), true);
        break;
      }
      case "d":
        run(path, () => undefined, false);
        break;
      case "o": {
        const ids = op[2];
        if (ids === null) {
          run(path, () => undefined, false);
          break;
        }
        orders.set(path, ids);
        run(path, (cur) => (Array.isArray(cur) ? reorder(cur, ids) : []), true);
        break;
      }
      case "l": {
        const cut = path.lastIndexOf(SEP);
        const parent = cut < 0 ? "" : path.slice(0, cut);
        const id = path.slice(cut + 1).slice(1);
        const alive = op[2] === 1;
        run(
          parent,
          (cur) => {
            const arr = Array.isArray(cur) ? cur : alive ? [] : cur;
            if (!Array.isArray(arr)) return cur;
            const idx = arr.findIndex((e) => isPlain(e) && e.id === id);
            if (alive) {
              if (idx >= 0) return cur;
              const ord = orders.get(parent);
              let at = arr.length;
              if (ord) {
                const k = ord.indexOf(id);
                for (let j = k + 1; k >= 0 && j < ord.length; j++) {
                  const x = arr.findIndex((e) => isPlain(e) && e.id === ord[j]);
                  if (x >= 0) {
                    at = x;
                    break;
                  }
                }
              }
              const out = [...arr];
              out.splice(at, 0, { id });
              fresh.add(out);
              fresh.add(out[at] as object);
              return out;
            }
            if (idx < 0) return cur;
            const out = [...arr];
            out.splice(idx, 1);
            fresh.add(out);
            return out;
          },
          alive,
        );
        break;
      }
    }
  }
  return r;
}
/** pole s id seřazené podle `ids`; prvky mimo `ids` zůstanou za svým (původním) předchůdcem */
function reorder(cur: unknown[], ids: string[]): unknown[] {
  const byId = new Map<string, unknown>();
  for (const e of cur) if (isPlain(e) && typeof e.id === "string") byId.set(e.id, e);
  const out: unknown[] = [];
  const used = new Set<string>();
  for (const id of ids) {
    const e = byId.get(id);
    if (e === undefined || used.has(id)) continue;
    used.add(id);
    out.push(e);
  }
  let prev: unknown = undefined;
  for (const e of cur) {
    const id = isPlain(e) && typeof e.id === "string" ? e.id : null;
    if (id !== null && used.has(id)) {
      prev = e;
      continue;
    }
    const at = prev === undefined ? 0 : out.indexOf(prev) + 1;
    out.splice(at, 0, e);
    prev = e;
  }
  return out.length === cur.length && out.every((e, i) => e === cur[i]) ? cur : out;
}
/**
 * cizí dávka použitá na společný stav: kdy, které cesty změnila, stav PŘED ní (pro poznání zastaralé místní hodnoty), od koho
 * a kdy aplikace poprvé ohlásila stav po jejím přijetí (`ackAt` – změnu už zobrazila)
 */
export type RemoteNote = { at: number; paths: string[]; prev: unknown; by?: string; ackAt?: number };
/** jak dlouho po cizí změně se místní zápis staré hodnoty bere jako zastaralý (příkaz / formulář spočítaný ze stavu před ní) */
export const STALE_MS = 4000;
/**
 * OPP-3: kolik po zobrazení cizí změny ještě může dorazit zápis spočítaný ze stavu PŘED ní (překreslení, krátký asynchronní
 * příkaz). Pozdější zápis staré hodnoty je VĚDOMÉ vrácení (člověk změnu viděl a nesouhlasí) – odešle se a platí.
 */
export const ACK_GRACE_MS = 250;
const touches = (path: string, q: string) => q === path || path.startsWith(q + SEP) || q.startsWith(path + SEP);
const opVal = (op: Op): unknown => (op[0] === "s" || op[0] === "o" ? op[2] : op[0] === "l" ? op[2] === 1 : undefined);
function valBefore(op: Op, prev: unknown): unknown {
  const v = getPath(prev, op[1]);
  if (op[0] === "l") return v !== undefined;
  if (op[0] === "o") return Array.isArray(v) ? v.map((e) => (isPlain(e) ? e.id : e)) : null;
  return v;
}
/**
 * Zastaralá místní hodnota (L4): textový příkaz nebo formulář spočítal dokument ze stavu PŘED cizí změnou, která mezitím
 * dorazila, a zapsal ho celý – rozdíl proti společnému stavu by kolegovu změnu potichu vrátil (ztracená změna). Operace
 * na cestě, kterou kolega nedávno změnil, s místní hodnotou rovnou hodnotě PŘED jeho změnou, se zahodí (platí kolegova).
 * Záměrně zapsaná jiná hodnota zůstane (pozdější platí, kolega dostane hlášení s Vrátit).
 */
export function dropStale(ops: Op[], notes: RemoteNote[], now = Date.now()): { keep: Op[]; drop: Op[]; by: (string | undefined)[] } {
  const keep: Op[] = [];
  const drop: Op[] = [];
  /** u každé zahozené operace: čí změnu by vrátila */
  const by: (string | undefined)[] = [];
  // změna druhu uzlu (pole s id ↔ hodnota, pole zaniklo) se bere celá – část takové změny by rozbila tvar stromu
  const n = new Map<string, number>();
  for (const o of ops) n.set(o[1], (n.get(o[1]) ?? 0) + 1);
  const hard = ops.filter((o) => (o[0] === "o" && o[2] === null) || (n.get(o[1]) ?? 0) > 1).map((o) => o[1]);
  for (const op of ops) {
    const mine = opVal(op);
    let stale = false;
    if (hard.some((h) => op[1] === h || op[1].startsWith(h + SEP))) {
      keep.push(op);
      continue;
    }
    let who: string | undefined;
    for (const x of notes) {
      // aplikace cizí změnu už zobrazila a od té doby uplynulo víc než ACK_GRACE_MS → vědomé vrácení, ne zastaralý příkaz
      if (x.ackAt !== undefined && now - x.ackAt > ACK_GRACE_MS) continue;
      if (!x.paths.some((q) => touches(op[1], q))) continue;
      const before = valBefore(op, x.prev);
      if (before === mine || leafEq(before, mine)) {
        stale = true;
        who = x.by;
        break;
      }
    }
    if (stale) {
      drop.push(op);
      by.push(who);
    } else keep.push(op);
  }
  return { keep, drop, by };
}

/** hodnota na cestě (úseky SEP, prvek pole s id = EL + id) */
export function getPath(root: unknown, path: string): unknown {
  let n = root;
  for (const seg of path ? path.split(SEP) : []) {
    if (seg.startsWith(EL)) {
      if (!Array.isArray(n)) return undefined;
      const id = seg.slice(1);
      n = n.find((e) => isPlain(e) && e.id === id);
    } else if (seg.startsWith(TUP)) n = Array.isArray(n) ? n[Number(seg.slice(1))] : undefined;
    else n = isPlain(n) ? n[seg] : undefined;
    if (n === undefined) return undefined;
  }
  return n;
}
