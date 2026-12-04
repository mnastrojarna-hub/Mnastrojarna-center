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
/** razítko: čas HLC [ms + čítač] a autor (id účastníka) – porovnání lexikograficky */
export type Stamp = { t: number; a: string };
/**
 * operace: s = zápis listu, d = smazání listu, o = pořadí pole s id (null = pole zaniklo), l = prvek pole žije (1) / smazán (0)
 */
export type Op = ["s", string, unknown] | ["d", string] | ["o", string, string[] | null] | ["l", string, 0 | 1];
export type OpBatch = { t: number; a: string; ops: Op[] };
/** registr ve snímku: [cesta, druh, hodnota, t, a] */
export type RegDump = [string, "s" | "d" | "o" | "l", unknown, number, string];

export const newer = (x: Stamp, y: Stamp | undefined) => !y || x.t > y.t || (x.t === y.t && x.a > y.a);
const stampOf = (t: number, a: string): Stamp => ({ t, a });

type Reg = { t: number; a: string; v: unknown; del: boolean };
class Node {
  leaf?: Reg;
  order?: Reg;
  alive?: Reg;
  kids?: Map<string, Node>;
  /** nejnovější zápis pod uzlem jako kontejnerem (potomci, pořadí) */
  ct?: Stamp;
  cache: unknown = undefined;
  dirty = true;
  kid(seg: string): Node {
    if (!this.kids) this.kids = new Map();
    let n = this.kids.get(seg);
    if (!n) this.kids.set(seg, (n = new Node()));
    return n;
  }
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
    if (!leafEq(a, b)) out.push(["s", path, b]);
    return;
  }
  if (ka === "obj" && kb === "obj") return diffObj(a as Record<string, unknown>, b as Record<string, unknown>, path, out);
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
  constructor(actor: string, now: () => number = Date.now) {
    this.actor = actor;
    this.now = now;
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
    return b;
  }
  /** použije dávku (vlastní i cizí); vrátí true, když se něco změnilo */
  apply(b: OpBatch): boolean {
    this.observe(b.t);
    const st = stampOf(b.t, b.a);
    let changed = false;
    for (const op of b.ops) if (this.applyOp(op, st)) changed = true;
    return changed;
  }
  private applyOp(op: Op, st: Stamp): boolean {
    const segs = op[1] ? op[1].split(SEP) : [];
    let n = this.root;
    const chain: Node[] = [n];
    for (const s of segs) {
      n = n.kid(s);
      chain.push(n);
    }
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
      if (n.leaf) out.push([path, n.leaf.del ? "d" : "s", n.leaf.v, n.leaf.t, n.leaf.a]);
      if (n.order) out.push([path, "o", n.order.del ? null : n.order.v, n.order.t, n.order.a]);
      if (n.alive) out.push([path, "l", n.alive.v ? 1 : 0, n.alive.t, n.alive.a]);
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
    for (const [p, k, v, t, a] of regs) {
      this.observe(t);
      const op: Op = k === "s" ? ["s", p, v] : k === "d" ? ["d", p] : k === "o" ? ["o", p, (v as string[] | null) ?? null] : ["l", p, v ? 1 : 0];
      if (this.applyOp(op, stampOf(t, a))) changed = true;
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
  if (leafLive && (!n.ct || !newer(n.ct, n.leaf!))) return n.leaf!.v;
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
      if (s.startsWith(EL)) continue;
      const v = val(k);
      if (v === undefined) continue;
      (obj ??= {})[s] = v;
    }
    if (obj) return obj;
  }
  return leafLive ? n.leaf!.v : undefined;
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
