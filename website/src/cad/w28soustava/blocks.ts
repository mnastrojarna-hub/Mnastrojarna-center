/**
 * Vlna 28, LT28-06 – bloky řízení: zdroje, počty, přenosy, nelinearity, logika, regulátory. Co skáče (relé, logika, vzorkovač), drží
 * svůj výstup jako režim a přepíná se v dohledaném okamžiku; mezi přepnutími je výpočet hladký.
 */
import { tr } from "../i18n";
import type { Board } from "./board";
import { derived, integrated, SysError, type Dim, type El, type SignalEl } from "./model";

type Sig = { name: string } & SignalEl;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** lineární čtení z tabulky; mimo rozsah drží krajní hodnotu a ohlásí to */
function lookup(xs: readonly number[], x: number): { i: number; s: number; out: boolean } {
  const n = xs.length;
  if (!(x > xs[0])) return { i: 0, s: 0, out: x < xs[0] - 1e-9 * Math.abs(xs[n - 1] - xs[0]) };
  if (x >= xs[n - 1]) return { i: n - 2, s: 1, out: x > xs[n - 1] + 1e-9 * Math.abs(xs[n - 1] - xs[0]) };
  let [a, b] = [0, n - 1];
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (xs[m] <= x) a = m;
    else b = m;
  }
  return { i: a, s: (x - xs[a]) / (xs[b] - xs[a]), out: false };
}

/** rozměr výstupu bloku podle vstupů; různé rozměry v součtu a porovnání = chyba zapojení */
export function dimOf(e: Sig, dim: (ref: string) => Dim): Dim {
  const same = (refs: readonly (string | number)[], own: readonly (Dim | undefined)[] = []): Dim => {
    let got: { d: Dim; r: string } | undefined;
    for (const [i, q] of refs.entries()) {
      const d = typeof q === "number" ? (own[i] ?? "") : dim(q);
      const r = String(q);
      if (!d) continue;
      if (got && got.d !== d) throw new SysError(e.name, tr("{0} je v {1}, ale {2} v {3}", got.r, got.d, r, d), tr("porovnávej a sčítej jen stejné veličiny"));
      got ??= { d, r };
    }
    return got?.d ?? "";
  };
  switch (e.k) {
    case "const": case "step": case "ramp": case "sine": case "series": case "input": return e.dim;
    case "sum": return same(e.in.map((q) => q.s), e.in.map((q) => q.dim));
    case "limit": case "slew": case "dead": case "play": case "delay": case "hold": return dim(e.in);
    case "gain": return e.K === 1 || e.K === -1 ? dim(e.in) : "";
    case "func": return e.f === "abs" || e.f === "wrap" ? dim(e.in) : "";
    case "int": return integrated(dim(e.in));
    case "der": return derived(dim(e.in));
    case "cmp": same([e.a, e.b], [undefined, e.dim]); return "";
    case "switch": return same([e.a, e.b]);
    case "table": {
      const got = dim(e.in);
      if (e.xdim && got && e.xdim !== got) throw new SysError(e.name, tr("{0} je v {1}, ale {2} v {3}", e.in, got, tr("tabulka"), e.xdim), tr("za vstup tabulky napiš jednotku téže veličiny, jako má vstup"));
      return e.dim ?? "";
    }
    default: return "";
  }
}
/** jména signálů na vstupu prvku – pro schéma a rozměry */
export function inputsOf(e: El): string[] {
  const s = (...a: (string | number | undefined)[]) => a.filter((x): x is string => typeof x === "string");
  switch (e.k) {
    case "sum": return s(...e.in.map((q) => q.s));
    case "mul": case "and": case "or": case "model": return s(...e.in);
    case "div": return s(e.a, e.b);
    case "map": case "cmp": return s(e.a, e.b);
    case "switch": return s(e.c, e.a, e.b);
    case "latch": return s(e.set, e.reset);
    case "states": return s(...e.jumps.map((j) => j.when));
    case "force": return s(e.v);
    case "circuit": case "motor": return Object.values(e.ctl);
    case "hydro": case "pneu": return [e.u];
    default: return "in" in e ? [e.in as string] : [];
  }
}

const LOGIC = 0.5;
export function addSignal(b: Board, e: Sig): void {
  const out = b.find(e.name, e.name);
  const { val } = b;
  const arg = (a: string | number) => b.arg(e.name, a);
  const cell = (needs: readonly number[], f: (t: number, y: Float64Array) => number) => b.cell(e.name, needs, [out], (t, y) => void (val[out] = f(t, y)));
  /** režim 0/1, který se přepne, když `want` řekne jinak */
  const flag = (start: number, want: (now: number) => number, turn?: (t: number, now: number) => void) => {
    let now = start;
    cell([], () => now);
    b.guards.push({ n: 1, look: (_t, _y, to) => void to.push(want(now) === now ? 1 : -1), fire: (_i, t) => ((now = want(now)), turn?.(t, now)) });
    b.warm.push(() => void (now = want(now)));
  };
  /** totéž s hladkým hlídačem, aby se okamžik přepnutí trefil přesně */
  const edge = (gap: () => number, up: number, down: number, high: number, low: number) => {
    let on = false;
    cell([], () => (on ? high : low));
    b.guards.push({ n: 1, look: (_t, _y, to) => void to.push(on ? gap() - down : up - gap()), fire: () => void (on = !on) });
    b.warm.push(() => void (on = on ? gap() >= down : gap() > up));
  };
  const jump = (at: number, turn: () => void) => b.clock({ name: e.name, at, move() { this.at = Infinity; }, out: turn });
  switch (e.k) {
    case "const": return cell([], () => e.v);
    case "input": {
      val[out] = e.v;
      return b.cell(e.name, [], [out], () => {});
    }
    case "step": {
      let v = e.from;
      cell([], () => v);
      return void jump(e.t, () => (v = e.v));
    }
    case "ramp": {
      cell([], (t) => e.from + (e.v - e.from) * clamp((t - e.t) / e.T, 0, 1));
      jump(e.t, () => {});
      return void jump(e.t + e.T, () => {});
    }
    case "sine": {
      const w = 2 * Math.PI * e.f;
      b.hmax = Math.min(b.hmax, 1 / e.f / 20);
      return cell([], (t) => e.off + e.a * Math.sin(w * t + e.ph));
    }
    case "series": {
      const xs = e.pts.map((p) => p[0]);
      // stejný čas dvakrát = skok; platí hodnoty toho úseku, ve kterém výpočet právě je
      let seg = 0;
      xs.forEach((x, i) => i > 0 && jump(x, () => (seg = Math.max(seg, i))));
      return cell([], (t) => {
        const [p, q] = [e.pts[seg], e.pts[seg + 1]];
        if (!q) return p[1];
        if (t <= p[0]) return p[1];
        return p[1] + ((q[1] - p[1]) * (t - p[0])) / (q[0] - p[0] || 1);
      });
    }
    case "sum": {
      const q = e.in.map((i) => ({ ...arg(i.s), m: i.m }));
      return cell(q.flatMap((i) => i.needs), () => q.reduce((s, i) => s + i.m * i.get(), 0));
    }
    case "mul": {
      const q = e.in.map(arg);
      return cell(q.flatMap((i) => i.needs), () => q.reduce((s, i) => s * i.get(), 1));
    }
    case "div": {
      const [a, d] = [arg(e.a), arg(e.b)];
      return cell([...a.needs, ...d.needs], () => {
        const v = d.get();
        if (!v) throw new SysError(e.name, tr("dělení nulou"), tr("omez dělitele mezí, která nulu neobsahuje"));
        return a.get() / v;
      });
    }
    case "gain": {
      const a = arg(e.in);
      return cell(a.needs, () => e.K * a.get() + e.off);
    }
    case "func": {
      const a = arg(e.in);
      const f = { abs: Math.abs, sin: Math.sin, cos: Math.cos, square: (v: number) => v * v, wrap: (v: number) => v - 2 * Math.PI * Math.round(v / (2 * Math.PI)), sqrt: (v: number) => (v < 0 ? (b.alarms.add(tr("{0}: odmocnina ze záporného čísla, počítá se 0", e.name)), 0) : Math.sqrt(v)) }[e.f];
      return cell(a.needs, () => f(a.get()));
    }
    case "int": {
      const a = arg(e.in);
      const i = b.state(e.y0, 1e-3);
      const bound = Number.isFinite(e.lo) || Number.isFinite(e.hi);
      let held: -1 | 0 | 1 = 0;
      cell([], (_t, y) => y[i]);
      b.rates.push((_t, _y, dy) => void (dy[i] = held && held * a.get() > 0 ? 0 : a.get()));
      if (bound) b.guards.push({
        n: 1,
        look: (_t, y, to) => void to.push(held ? held * a.get() + 1e-300 : Math.min(y[i] - e.lo, e.hi - y[i])),
        fire: (_i, _t, y) => {
          if (held) return void (held = 0);
          held = y[i] - e.lo < e.hi - y[i] ? -1 : 1;
          y[i] = held < 0 ? e.lo : e.hi;
          if (held * a.get() <= 0) held = 0;
        },
      });
      return;
    }
    case "der": {
      const a = arg(e.in);
      const i = b.state(0, 1e-3);
      b.warm.push((y) => void (y[i] = a.get()));
      cell(a.needs, (_t, y) => (a.get() - y[i]) / e.T);
      b.rates.push((_t, y, dy) => void (dy[i] = (a.get() - y[i]) / e.T));
      return;
    }
    case "tf": {
      const a = arg(e.in);
      const den = e.den.map((v) => v / e.den[0]);
      const n = den.length - 1;
      const num = [...Array<number>(Math.max(0, n + 1 - e.num.length)).fill(0), ...e.num].map((v) => v / e.den[0]);
      const d = num[0];
      const at = Array.from({ length: n }, () => b.state(0, 1e-3));
      // stavy: vstup prošlý jmenovatelem a jeho derivace
      const c = num.slice(1).map((v, k) => v - d * den[k + 1]).reverse();
      cell(d ? a.needs : [], (_t, y) => at.reduce((s, i, k) => s + c[k] * y[i], d ? d * a.get() : 0));
      b.rates.push((_t, y, dy) => {
        let top = a.get();
        for (let k = 0; k < n; k++) top -= den[n - k] * y[at[k]];
        for (let k = 0; k + 1 < n; k++) dy[at[k]] = y[at[k + 1]];
        if (n) dy[at[n - 1]] = top;
      });
      return;
    }
    case "limit": {
      const a = arg(e.in);
      return cell(a.needs, () => clamp(a.get(), e.lo, e.hi));
    }
    case "slew": {
      // dohání vstup nejvýš zadanou rychlostí; dohnaný vstup sleduje s nepatrným zpožděním
      const a = arg(e.in);
      const i = b.state(0, 1e-3);
      b.warm.push((y) => void (y[i] = a.get()));
      cell([], (_t, y) => y[i]);
      b.after.push((_t, y) => void (size = Math.max(size, Math.abs(y[i]), Math.abs(a.get()))));
      let size = 1e-9;
      b.rates.push((_t, y, dy) => void (dy[i] = clamp((a.get() - y[i]) * (e.T ? 1 / e.T : (1000 * e.rate) / size), -e.rate, e.rate)));
      return;
    }
    case "dead": {
      const a = arg(e.in);
      return cell(a.needs, () => {
        const v = a.get();
        return Math.abs(v) <= e.d ? 0 : v - Math.sign(v) * e.d;
      });
    }
    case "play": {
      const a = arg(e.in);
      let held = 0;
      const now = () => clamp(held, a.get() - e.d / 2, a.get() + e.d / 2);
      cell(a.needs, now);
      b.warm.push(() => void (held = a.get()));
      b.after.push(() => void (held = now()));
      return;
    }
    case "delay": return delay(b, e, out);
    case "relay": {
      const a = arg(e.in);
      return edge(a.get, e.on, e.off, e.hi, e.lo);
    }
    case "cmp": {
      const [p, q] = [arg(e.a), arg(e.b)];
      const m = e.op === ">" ? 1 : -1;
      return edge(() => m * (p.get() - q.get()), 0, 0, 1, 0);
    }
    case "table": {
      const a = arg(e.in);
      const xs = e.pts.map((p) => p[0]);
      return cell(a.needs, () => {
        const q = lookup(xs, a.get());
        if (q.out) b.alarms.add(tr("{0}: vstup vyšel z rozsahu tabulky, drží se krajní hodnota", e.name));
        return e.pts[q.i][1] + q.s * (e.pts[q.i + 1][1] - e.pts[q.i][1]);
      });
    }
    case "map": {
      const [p, q] = [arg(e.a), arg(e.b)];
      return cell([...p.needs, ...q.needs], () => {
        const [u, v] = [lookup(e.xs, p.get()), lookup(e.ys, q.get())];
        if (u.out || v.out) b.alarms.add(tr("{0}: vstup vyšel z rozsahu tabulky, drží se krajní hodnota", e.name));
        const at = (i: number, j: number) => e.z[j][i];
        const row = (j: number) => at(u.i, j) + u.s * (at(u.i + 1, j) - at(u.i, j));
        return row(v.i) + v.s * (row(v.i + 1) - row(v.i));
      });
    }
    case "and": case "or": {
      const q = e.in.map(arg);
      const f = e.k === "and" ? () => q.every((i) => i.get() > LOGIC) : () => q.some((i) => i.get() > LOGIC);
      return flag(0, () => (f() ? 1 : 0));
    }
    case "not": {
      const a = arg(e.in);
      return flag(0, () => (a.get() > LOGIC ? 0 : 1));
    }
    case "switch": {
      const [c, p, q] = [arg(e.c), arg(e.a), arg(e.b)];
      let on = false;
      const want = () => c.get() > LOGIC;
      b.guards.push({ n: 1, look: (_t, _y, to) => void to.push(want() === on ? 1 : -1), fire: () => void (on = want()) });
      b.warm.push(() => void (on = want()));
      return cell([...p.needs, ...q.needs], () => (on ? p.get() : q.get()));
    }
    case "latch": {
      const [s, r] = [arg(e.set), arg(e.reset)];
      return flag(0, (now) => (r.get() > LOGIC ? 0 : s.get() > LOGIC ? 1 : now));
    }
    case "timer": {
      const a = arg(e.in);
      let [run, done] = [false, 0];
      cell([], () => done);
      const c = b.clock({ name: e.name, at: Infinity, out: () => void (done = 1), move() { this.at = Infinity; } });
      b.guards.push({
        n: 1,
        look: (_t, _y, to) => void to.push(a.get() > LOGIC === run ? 1 : -1),
        fire: (_i, t) => {
          run = !run;
          c.at = run ? t + e.T : Infinity;
          if (!run) done = 0;
        },
      });
      return;
    }
    case "states": {
      const q = e.jumps.map((j) => ({ ...j, on: j.when === undefined ? null : arg(j.when) }));
      let now = e.from;
      cell([], () => now);
      const c = b.clock({ name: e.name, at: Infinity, move() {} });
      const enter = (s: number, t: number) => {
        now = s;
        const wait = q.filter((j) => j.a === s && j.after !== undefined);
        c.at = wait.length ? t + Math.min(...wait.map((j) => j.after!)) : Infinity;
      };
      c.out = (t) => enter(q.filter((j) => j.a === now && j.after !== undefined).reduce((a, j) => (j.after! < a.after! ? j : a)).b, t);
      const go = () => q.find((j) => j.a === now && j.on && j.on.get() > LOGIC);
      b.warm.push(() => c.at === Infinity && enter(now, 0));
      b.guards.push({ n: 1, look: (_t, _y, to) => void to.push(go() ? -1 : 1), fire: (_i, t) => enter(go()!.b, t) });
      return;
    }
    case "pid": return e.Ts ? sampledPid(b, e, out) : pid(b, e, out);
    case "hold": {
      const a = arg(e.in);
      let v = 0;
      cell([], () => v);
      b.warm.push(() => void (v = a.get()));
      return void sampler(b, e.name, e.Ts, a.needs, out, () => (v = a.get()));
    }
    case "ztf": {
      const a = arg(e.in);
      const [num, den] = [e.num.map((v) => v / e.den[0]), e.den.map((v) => v / e.den[0])];
      const [u, y] = [Array<number>(num.length).fill(0), Array<number>(den.length).fill(0)];
      let v = 0;
      cell([], () => v);
      const now = (x: number) => num.reduce((s, c, k) => s + c * (k ? u[k - 1] : x), 0) - den.slice(1).reduce((s, c, k) => s + c * y[k], 0);
      sampler(b, e.name, e.Ts, num[0] ? a.needs : [], out, () => (v = now(num[0] ? a.get() : 0)), () => {
        u.unshift(a.get()), u.pop();
        y.unshift(v), y.pop();
      });
    }
  }
}
function sampler(b: Board, name: string, Ts: number, needs: readonly number[], out: number, f: (t: number) => void, keep?: (t: number) => void): void {
  let k = 0;
  b.clock({ name, at: 0, needs, gives: [out], out: f, ...(keep ? { keep } : {}), move() { this.at = ++k * Ts; } });
}

type Pid = Extract<Sig, { k: "pid" }>;
/**
 * Spojitý regulátor PID: u = P·e + I·∫e + D·de/dt s filtrem. Mimo meze se integrátor vrací k hodnotě, při které je výstup právě na mezi
 * (časová konstanta P/I), takže se nenabije. Bez složky P se integrátor na mezi rovnou zastaví.
 */
function pid(b: Board, e: Pid, out: number): void {
  const a = b.arg(e.name, e.in);
  const { val } = b;
  const [i, d] = [e.I ? b.state(0, 1e-3) : -1, e.D ? b.state(0, 1e-3) : -1];
  const raw = (y: Float64Array) => e.P * a.get() + (i < 0 ? 0 : y[i]) + (d < 0 ? 0 : (e.D * (a.get() - y[d])) / e.Tf);
  const direct = !!(e.P || e.D);
  b.cell(e.name, direct ? a.needs : [], [out], (_t, y) => void (val[out] = clamp(raw(y), e.lo, e.hi)));
  if (d >= 0) b.warm.push((y) => void (y[d] = a.get()));
  const back = e.P ? e.I / e.P : 0;
  let held: -1 | 0 | 1 = 0;
  if (i >= 0 && !direct && (Number.isFinite(e.lo) || Number.isFinite(e.hi))) b.guards.push({
    n: 1,
    look: (_t, y, to) => void to.push(held ? held * e.I * a.get() + 1e-300 : Math.min(y[i] - e.lo, e.hi - y[i])),
    fire: (_i, _t, y) => {
      if (held) return void (held = 0);
      held = y[i] - e.lo < e.hi - y[i] ? -1 : 1;
      y[i] = held < 0 ? e.lo : e.hi;
      if (held * e.I * a.get() <= 0) held = 0;
    },
  });
  b.rates.push((_t, y, dy) => {
    if (i >= 0) {
      const r = raw(y);
      dy[i] = held && held * e.I * a.get() > 0 ? 0 : e.I * a.get() + back * (clamp(r, e.lo, e.hi) - r);
    }
    if (d >= 0) dy[d] = (a.get() - y[d]) / e.Tf;
  });
}
/** vzorkovaný PID: integrál i derivace zpětným rozdílem, výstup drží do dalšího vzorku; na mezi se vzorek, který by ji zhoršil, nepřičte */
function sampledPid(b: Board, e: Pid, out: number): void {
  const a = b.arg(e.name, e.in);
  const Ts = e.Ts!;
  let [sum, dif, last, v] = [0, 0, 0, 0];
  b.cell(e.name, [], [out], () => void (b.val[out] = v));
  b.warm.push(() => void (last = a.get()));
  sampler(b, e.name, Ts, a.needs, out, () => {
    const x = a.get();
    dif = (e.Tf * dif + e.D * (x - last)) / (e.Tf + Ts);
    last = x;
    const next = sum + e.I * Ts * x;
    const raw = e.P * x + next + dif;
    v = clamp(raw, e.lo, e.hi);
    if (v === raw || (raw - v) * e.I * x < 0) sum = next;
    else v = clamp(e.P * x + sum + dif, e.lo, e.hi);
  });
}
/** dopravní zpoždění: pamatuje si průběh; skok na vstupu se na výstupu objeví přesně o T později */
function delay(b: Board, e: Extract<Sig, { k: "delay" }>, out: number): void {
  const a = b.arg(e.name, e.in);
  const [ts, vs] = [[] as number[], [] as number[]];
  /** místa skoků v paměti: index hodnoty těsně po skoku */
  const jumps: number[] = [];
  let [from, v0] = [0, 0];
  b.hmax = Math.min(b.hmax, e.T);
  b.warm.push(() => void (v0 = a.get()));
  const c = b.clock({ name: e.name, at: Infinity, move() { this.at = jumps.length ? ts[jumps[0]] + e.T : Infinity; }, out: () => void (from = jumps.shift()!) });
  b.cell(e.name, [], [out], (t) => {
    const x = t - e.T;
    const end = jumps.length ? jumps[0] - 1 : ts.length - 1;
    if (end < from || x < ts[from]) return void (b.val[out] = from ? vs[from] : v0);
    let [p, q] = [from, end];
    if (x >= ts[q]) return void (b.val[out] = vs[q]);
    while (q - p > 1) {
      const m = (p + q) >> 1;
      if (ts[m] <= x) p = m;
      else q = m;
    }
    // křivka 3. stupně čtyřmi nejbližšími body téhož úseku (Lagrange)
    const lo = Math.max(from, Math.min(p - 1, end - 3));
    const hi = Math.min(end, lo + 3);
    // těsně u sebe zapsané body (krok kolem události) by křivku rozkmitaly zaokrouhlením: tam stačí přímka
    for (let i = lo; i < hi; i++) if (ts[i + 1] - ts[i] < 1e-5 * (ts[hi] - ts[lo])) return void (b.val[out] = vs[p] + ((x - ts[p]) / (ts[q] - ts[p])) * (vs[q] - vs[p]));
    let v = 0;
    for (let i = lo; i <= hi; i++) {
      let w = vs[i];
      for (let k = lo; k <= hi; k++) if (k !== i) w *= (x - ts[k]) / (ts[i] - ts[k]);
      v += w;
    }
    b.val[out] = v;
  });
  b.after.push((t) => {
    const [n, v] = [ts.length, a.get()];
    if (!n && v !== v0) {
      // skok hned na začátku
      ts.push(t), vs.push(v0);
      return add(t, v);
    }
    if (n && t === ts[n - 1]) {
      if (v === vs[n - 1]) return;
      // víc přepnutí v jednom okamžiku: platí poslední hodnota
      if (jumps.length && jumps[jumps.length - 1] === n - 1) return void (vs[n - 1] = v);
      return add(t, v);
    }
    ts.push(t), vs.push(v);
  });
  const add = (t: number, v: number) => {
    ts.push(t), vs.push(v);
    jumps.push(ts.length - 1);
    if (jumps.length === 1) c.at = t + e.T;
  };
}
