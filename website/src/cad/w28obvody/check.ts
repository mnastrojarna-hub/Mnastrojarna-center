/** Vlna 28, LT28-04 – kontrola zapojení před výpočtem: nula, plovoucí uzly, zkratovaný zdroj, smyčka zdrojů, nesmyslné hodnoty. */
import { tr } from "../i18n";
import { CircuitError, isAc, isCurved, isLogic, nodesOf, type El, type Net } from "./net";

export type Mode = "dc" | "ac" | "time";
const list = (w: readonly string[]) => w.join(", ");

class Sets {
  private up = new Map<string, string>();
  of(a: string): string {
    let r = a;
    while (this.up.has(r)) r = this.up.get(r)!;
    return r;
  }
  join(a: string, b: string): void {
    const [x, y] = [this.of(a), this.of(b)];
    if (x !== y) this.up.set(x, y);
  }
}
/** les spojů s cestou: kudy se dá dojít mezi uzly a přes které prvky */
class Forest {
  private adj = new Map<string, { to: string; e: El }[]>();
  /** cesta a → b jako prvky; null = nejsou spojené */
  path(a: string, b: string): El[] | null {
    const from = new Map<string, { at: string; e: El } | null>([[a, null]]);
    const q = [a];
    while (q.length && !from.has(b)) {
      const n = q.shift()!;
      for (const x of this.adj.get(n) ?? []) if (!from.has(x.to)) from.set(x.to, { at: n, e: x.e }), q.push(x.to);
    }
    if (!from.has(b)) return null;
    const out: El[] = [];
    for (let s = from.get(b); s; s = from.get(s.at)) out.push(s.e);
    return out;
  }
  add(e: El): void {
    for (const [x, y] of [[e.a, e.b], [e.b, e.a]]) this.adj.set(x, [...(this.adj.get(x) ?? []), { to: y, e }]);
  }
}

/** druh výpočtu podle zdrojů a zadaného času; co v ustáleném stavu nejde, řekne i proč */
export function modeOf(net: Net): { mode: Mode; f?: number } {
  const ac = net.els.filter(isAc);
  const f = [...new Set(ac.map((e) => e.src.f))];
  if (net.time !== undefined) return { mode: "time", ...(f.length ? { f: Math.min(...f) } : {}) };
  const rect = net.els.find((e) => (e.k === "U" || e.k === "I") && e.src.k === "rect");
  if (rect) throw new CircuitError(rect.name, tr("obdélníkový průběh nemá ustálenou hodnotu"), tr("zadej délku výpočtu, třeba: čas 20 ms"));
  const clocked = net.els.find((e) => isLogic(e) && ["ad", "pid", "out", "ton", "tof", "tp"].includes(e.fn));
  if (clocked || net.program) throw new CircuitError(clocked?.name ?? tr("program"), tr("pracuje v čase a ustálený stav nemá"), tr("zadej délku výpočtu, třeba: čas 20 ms"));
  // frekvenční charakteristika si střídavé zdroje nahradí vstupem; hodnoty se počítají pro stejnosměrný pracovní bod
  if (!ac.length || net.sweep) return { mode: "dc", ...(f.length ? { f: f[0] } : {}) };
  if (f.length > 1) throw new CircuitError(list(ac.map((e) => e.name)), tr("zdroje mají různý kmitočet ({0} Hz)", list(f.map(String))), tr("zadej délku výpočtu, třeba: čas 20 ms"));
  const logic = net.els.find(isLogic);
  if (logic) throw new CircuitError(logic.name, tr("číslicový blok se střídavým zdrojem potřebuje průběh v čase"), tr("zadej délku výpočtu, třeba: čas 20 ms"));
  return { mode: "ac", f: f[0] };
}
/** střídavý výpočet kolem stejnosměrného pracovního bodu */
export const mixed = (net: Net): boolean => net.els.some((e) => isCurved(e) || ((e.k === "U" || e.k === "I") && (!isAc(e) || e.src.off !== 0)));

const soft = (e: El) => (e.k === "S" || e.k === "F") && e.r <= 1e-5;
/** smyčky bez odporu při daném stavu spínačů */
function loops(els: readonly El[], mode: Mode, closed: (e: El) => boolean): void {
  const g = new Forest();
  const names = (p: readonly El[]) => list(p.map((x) => x.name));
  for (const e of els) if (soft(e) && closed(e)) g.add(e);
  for (const e of els) {
    if (e.k !== "U" || e.r || (mode !== "dc" && e.l)) continue;
    const p = e.a === e.b ? [] : g.path(e.a, e.b);
    if (p) {
      const other = p.filter((x) => x.k === "U");
      if (other.length) throw new CircuitError(names([e, ...p]), tr("smyčka zdrojů napětí bez odporu, proud v ní není určený"), tr("přidej jednomu zdroji vnitřní odpor, třeba: {0} … Ri 0,1", e.name));
      throw new CircuitError(e.name, p.length ? tr("zdroj je zkratovaný přes {0}", names(p)) : tr("zdroj je zkratovaný, oba konce jsou v uzlu {0}", e.a), tr("zařaď do smyčky spotřebič, nebo zadej vnitřní odpor zdroje: {0} … Ri 0,1", e.name));
    }
    g.add(e);
  }
  for (const e of els) {
    const store = mode === "dc" ? e.k === "L" && !e.r : mode === "time" && e.k === "C";
    if (!store) continue;
    const p = g.path(e.a, e.b);
    if (p?.some((x) => x.k === "U")) {
      if (e.k === "L") throw new CircuitError(e.name, tr("cívka bez odporu je v ustáleném stejnosměrném stavu zkrat na zdroji {0}", names(p.filter((x) => x.k === "U"))), tr("zadej odpor vinutí: {0} … R 0,5", e.name));
      throw new CircuitError(e.name, tr("kondenzátor je přímo na zdroji {0}, nabíjecí proud by byl nekonečný", names(p.filter((x) => x.k === "U"))), tr("zadej vnitřní odpor zdroje (Ri 0,1), nebo dej do série odpor"));
    }
    if (p && e.k === "L" && p.some((x) => x.k === "L")) throw new CircuitError(names([e, ...p]), tr("cívky bez odporu vedle sebe, rozdělení proudu není určené"), tr("zadej odpor vinutí: {0} … R 0,5", e.name));
    g.add(e);
  }
}

/** poznámky k zapojení; chyba zadání = výjimka */
export function checkNet(net: Net, mode: Mode): string[] {
  const { els, ground } = net;
  if (!els.length) throw new CircuitError(tr("elektrický obvod"), tr("není v něm žádný prvek"), tr("napiš aspoň zdroj a spotřebič: U1 A 0 24 V; R1 A 0 100"));
  const seen = new Set<string>();
  for (const e of els) {
    if (seen.has(e.name)) throw new CircuitError(e.name, tr("jméno má víc prvků"), tr("dej každému prvku jiné číslo"));
    seen.add(e.name);
  }
  if (!els.some((e) => e.k === "U" || e.k === "I" || isLogic(e) || (e.k === "C" && e.v0) || (e.k === "L" && e.i0))) throw new CircuitError(tr("elektrický obvod"), tr("chybí zdroj"), tr("přidej zdroj napětí, třeba: U1 A 0 24 V"));
  const at = new Map<string, string[]>();
  for (const e of els) for (const n of new Set(nodesOf(e))) at.set(n, [...(at.get(n) ?? []), e.name]);
  if (!at.has(ground)) throw new CircuitError(tr("elektrický obvod"), tr("chybí uzel 0 (zem), ke kterému se napětí počítá"), tr("pojmenuj jeden uzel 0, obvykle záporný pól nebo střední vodič"));
  for (const e of els) {
    if (isLogic(e) || e.k === "Q" || e.k === "N" || e.k === "O") continue; // diodové a sledovačové zapojení spojuje vývody schválně
    if (e.k === "A" ? new Set([e.a, e.b, e.c]).size < 3 : e.k === "T" ? e.a === e.b || e.c === e.d : e.a === e.b && e.k !== "U")
      throw new CircuitError(e.name, tr("oba konce jsou ve stejném uzlu {0}", e.a), tr("zkontroluj jména uzlů"));
    if (mode === "dc" && e.k === "T") throw new CircuitError(e.name, tr("transformátor stejnosměrné napětí nepřenáší"), tr("dej na primár střídavý zdroj, třeba: 230 V 50 Hz"));
    if (mode === "ac" && e.k === "M") throw new CircuitError(e.name, tr("stejnosměrný motor je na střídavém zdroji"), tr("napáj ho stejnosměrně, nebo zadej délku výpočtu: čas 1 s"));
    if (mode === "dc" && e.k === "A") throw new CircuitError(e.name, tr("asynchronní motor potřebuje třífázovou síť"), tr("přidej síť, třeba: G1 L1 L2 L3 N 400 V 50 Hz"));
    if (mode === "time" && e.k === "A") throw new CircuitError(e.name, tr("asynchronní motor umí jen ustálený stav, průběh v čase ne"), tr("vynech čas"));
  }
  // ideální výstup převodníku nebo regulátoru přímo na kondenzátoru: proud by byl nekonečný
  const stiff = new Set([ground, ...els.flatMap((e) => (isLogic(e) && !e.ro ? e.outs : []))]);
  if (mode === "time") for (const e of els) if (e.k === "C" && e.a !== e.b && stiff.has(e.a) && stiff.has(e.b)) throw new CircuitError(e.name, tr("kondenzátor je přímo na výstupu bloku, nabíjecí proud by byl nekonečný"), tr("dej mezi ně odpor, nebo bloku zadej výstupní odpor: Ro 50"));
  const s = new Sets();
  for (const e of els) {
    if (e.k === "I" || (e.k === "C" && mode === "dc")) continue;
    if (isLogic(e)) {
      for (const o of e.outs) s.join(o, ground);
      continue;
    }
    if (e.k === "O") {
      s.join(e.c, ground);
      continue;
    }
    if (e.k === "N") {
      s.join(e.a, e.c);
      continue;
    }
    s.join(e.a, e.b);
    if (e.k === "T") {
      // primár a sekundár jsou oddělené
      s.join(e.c, e.d);
    }
    if (e.k === "A" || e.k === "Q") s.join(e.a, e.c);
  }
  const lost = [...at.keys()].filter((n) => s.of(n) !== s.of(ground));
  if (lost.length) {
    const group = lost.filter((n) => s.of(n) === s.of(lost[0]));
    const who = [...new Set(group.flatMap((n) => at.get(n)!))];
    const where = group.length > 1 ? tr("uzly {0}", list(group)) : tr("uzel {0}", group[0]);
    const on = (k: El["k"]) => els.find((e) => who.includes(e.name) && e.k === k);
    const t = on("T");
    const cap = mode === "dc" ? on("C") : undefined;
    const src = on("I");
    const input = els.find((e) => who.includes(e.name) && (e.k === "N" || e.k === "O" || isLogic(e)));
    if (t) throw new CircuitError(where, tr("sekundár transformátoru {0} není spojený s nulou, jeho napětí není určené", t.name), tr("spoj jeden jeho konec s uzlem {0}", ground));
    if (cap) throw new CircuitError(where, tr("nemá stejnosměrnou cestu k nule, {0} v ustáleném stavu proud nevede", cap.name), tr("přidej odpor k nule, nebo počítej v čase: čas 20 ms"));
    if (input && !src) throw new CircuitError(where, tr("vstup prvku {0} nemá stejnosměrnou cestu k nule, jeho napětí není určené", input.name), tr("připoj ho přes odpor k uzlu {0} nebo ke zdroji", ground));
    if (src) throw new CircuitError(where, tr("proud zdroje {0} nemá kudy téct k nule", src.name), tr("připoj k uzlu spotřebič vedoucí do uzlu {0}", ground));
    throw new CircuitError(where, tr("nemá cestu k nule (připojeno: {0})", list(who)), tr("spoj jeden z uzlů s uzlem {0}, nebo oprav překlep ve jménu uzlu", ground));
  }
  const sw = els.filter((e) => e.k === "S");
  const times = mode === "time" ? [0, ...new Set(sw.flatMap((e) => (e.k === "S" ? e.at.map((x) => x.t) : [])).filter((t) => t > 0 && t < net.time!))] : [Infinity];
  for (const t of times) loops(els, mode, (e) => e.k !== "S" || stateAt(e, t));
  const single = [...at].filter(([n, w]) => w.length === 1 && n !== ground && !els.some((e) => e.name === w[0] && (isLogic(e) || e.k === "O"))).map(([n, w]) => `${n} (${w[0]})`);
  return single.length ? [tr("jediný prvek je připojený k uzlu {0} – neteče jím proud; není to překlep ve jménu uzlu?", list(single))] : [];
}
/** stav spínače v čase t (v okamžiku přepnutí už nový) */
export function stateAt(e: El, t: number): boolean {
  if (e.k !== "S") return true;
  let on = e.on;
  for (const x of e.at) if (x.t <= t * (1 + 1e-12)) on = x.on;
  return on;
}
