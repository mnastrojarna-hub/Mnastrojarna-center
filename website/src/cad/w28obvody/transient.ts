/**
 * Vlna 28, LT28-04 – průběh v čase. Třístupňová diagonálně implicitní metoda Runge–Kutta 3. řádu (Alexander), L-stabilní a tuhá
 * přesná: nerozkmitá se ani po skoku a algebraické rovnice uzlů splní přesně. Krok řídí odhad chyby z vnořené metody 2. řádu.
 * Skoky zdrojů, spínače a rozjezd či zastavení motoru začínají nový krok. Energie se sčítá zvlášť z výkonů a ze stavu zásobníků.
 */
import { tr } from "../i18n";
import { pointOf } from "./devices";
import { solveLu, type Lu } from "./linalg";
import { Logic } from "./logic";
import { biasPoint, inductance, layout, matrices, noPoint, OPEN, resistance, rhs, solveAc, solveDc, solver, stateOf, type Layout, type State } from "./mna";
import { CircuitError, isCurved, isLogic, sourceAt, type El, type Net } from "./net";
import { TripWatch } from "./protect";

const g = 0.43586652150845906;
const c2 = (1 + g) / 2;
const b1 = -(6 * g * g - 16 * g + 1) / 4;
const b2 = (6 * g * g - 20 * g + 5) / 4;
const TAB = [[g], [(1 - g) / 2, g], [b1, b2, g]];
const NODES = [g, c2, 1];
const h2 = (0.5 - g) / (c2 - g);
const DIFF = [b1 - (1 - h2), b2 - h2, g];

export type Track = { min: number; max: number; tmin: number; tmax: number; end: number; rms: number; avg: number };
export type Energy = {
  /** dodaly zdroje, změnilo se v teplo, odvedla hřídel, přibylo v zásobnících [J] */
  source: number; heat: number; shaft: number; stored: number;
  /** rozdíl vůči největšímu toku energie */
  err: number;
};
export type Run = {
  q: Layout;
  t: number[];
  x: Float64Array[];
  tracks: Track[];
  /** energie spotřebovaná prvkem [J] */
  energy: Map<string, number>;
  balance: Energy;
  trips: Map<string, { fast: number; slow: number }>;
  steps: number;
  /** začátek okna, ze kterého jsou efektivní hodnoty a průměry */
  from: number;
  /** čas a velikost napětí rozepnutého spínače, které přeskočí jako jiskra */
  spark?: { name: string; t: number; u: number };
  cut?: number;
  st: State;
  logic?: Logic;
  /** největší okamžitý a průměrný ztrátový výkon součástek [W] */
  power: Map<string, { max: number; avg: number }>;
};
const KEEP = 4000;

/** uložená energie prvku při stavu x */
function stored(e: El, x: Float64Array, q: Layout, f?: number): number {
  if (e.k === "A" || e.k === "I" || isCurved(e) || isLogic(e)) return 0;
  const i = x[q.cur.get(e.name)!];
  const v = (q.at.get(e.a)! < 0 ? 0 : x[q.at.get(e.a)!]) - (q.at.get(e.b)! < 0 ? 0 : x[q.at.get(e.b)!]);
  return (e.k === "C" ? 0.5 * e.c * v * v : 0.5 * inductance(e, f) * i * i) + (e.k === "M" ? 0.5 * e.J * x[q.speed.get(e.name)!] ** 2 : 0);
}

/** počáteční ustálený stav: stejnosměrná část a zvlášť každý kmitočet */
function fromSteady(net: Net, q: Layout): { x: Float64Array; st: State } {
  if (net.els.some(isCurved)) {
    // křivé prvky nejdou skládat z kmitočtů: začíná se ze stejnosměrného pracovního bodu
    return biasPoint({ ...net, els: net.els.map((e): El => (e.k === "S" ? { ...e, at: [] } : (e.k === "U" || e.k === "I") && (e.src.k === "step" || e.src.k === "rect") ? { ...e, src: { k: "dc", v: 0 } } : e)) }, q);
  }
  const at0 = net.els.map((e): El => (e.k === "S" ? { ...e, at: [] } : e.k === "U" || e.k === "I" ? { ...e, src: e.src.k === "sin" ? { k: "dc", v: e.src.off } : e.src.k === "dc" ? e.src : { k: "dc", v: 0 } } : e));
  const r = solveDc({ ...net, els: at0 }, q);
  const fs = [...new Set(net.els.flatMap((e) => ((e.k === "U" || e.k === "I") && e.src.k === "sin" ? [e.src.f] : [])))];
  if (fs.length && net.els.some((e) => e.k === "M")) throw new CircuitError(tr("start z ustáleného stavu"), tr("s motorem na střídavém zdroji ho neumím"), tr("vynech ho, výpočet začne z klidu"));
  for (const f of fs) {
    const els = at0.map((e, k): El => {
      const o = net.els[k];
      if ((e.k !== "U" && e.k !== "I") || (o.k !== "U" && o.k !== "I")) return e;
      return { ...e, src: o.src.k === "sin" && o.src.f === f ? { ...o.src, off: 0 } : { k: "dc", v: 0 } };
    });
    const a = solveAc({ ...net, els }, q, f, new Map());
    for (let i = 0; i < q.n; i++) r.x[i] += Math.SQRT2 * a.im[i];
  }
  return r;
}

export function transient(net: Net, f: number | undefined, o: { ms?: number; rtol?: number } = {}): Run {
  const T = net.time!;
  const q = layout(net);
  const { n } = q;
  const rtol = o.rtol ?? 1e-6;
  const started = Date.now();
  // ── začátek
  let x = new Float64Array(n);
  const st = stateOf(net, 0);
  const logic = new Logic(net, q, st);
  const curved = net.els.filter(isCurved);
  if (net.steady) {
    const r = fromSteady(net, q);
    x = Float64Array.from(r.x);
    for (const [k, v] of r.st.dir) st.dir.set(k, v);
  } else for (const e of net.els) {
    if (e.k === "L") x[q.cur.get(e.name)!] = e.i0;
    if (e.k === "M") st.dir.set(e.name, e.load ? 0 : 1);
  }
  /** C·x zásobníků; kondenzátor nese napětí, i když uzly ještě nejsou spočtené */
  const charge = (C: Float64Array, y: Float64Array): Float64Array => {
    const r = new Float64Array(n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (C[i * n + j]) r[i] += C[i * n + j] * y[j];
    return r;
  };
  let next = 0;
  let stops: number[] = [];
  /** čas uvnitř právě počítaného úseku mezi skoky */
  const inside = () => ((next ? stops[next - 1] : 0) + (stops[next] ?? T * 1.001)) / 2;
  let first = !net.steady;
  let M = matrices(net, q, st, f);
  /** hodnoty těsně po skoku: nepatrný implicitní krok zachová náboj kondenzátorů a proud cívek */
  const tiny = Math.max(1e-12 * T, 1e-15);
  const settle = (t: number) => {
    // přidané kapacity spojů na začátku náboj nemají předepsaný, převezmou ho z prvního řešení
    M = matrices(first ? { ...net, stray: undefined } : net, q, st, f);
    const A = M.G.map((v, i) => v + M.C[i] / tiny);
    const r = charge(M.C, x);
    if (first) for (const e of net.els) if (e.k === "C" && e.v0) r[q.cur.get(e.name)!] = -e.c * e.v0;
    const b = rhs(net, q, st, t, inside());
    for (let i = 0; i < n; i++) b[i] += r[i] / tiny;
    const s = solver(net, q, A);
    x = Float64Array.from(s(b, x)?.x ?? s.static(b));
    if (first) M = matrices(net, q, st, f);
    first = false;
  };
  /** motor stojí, dokud moment kotvy nepřekoná zátěž */
  const motors = net.els.filter((e) => e.k === "M" && e.load > 0) as Extract<El, { k: "M" }>[];
  const wake = (): boolean => {
    let any = false;
    for (const m of motors) {
      if (st.dir.get(m.name)) continue;
      const k = m.km * x[q.cur.get(m.name)!];
      if (Math.abs(k) > m.load + 1e-15) st.dir.set(m.name, k > 0 ? 1 : -1), (any = true);
    }
    return any;
  };
  const edges = new Set<number>([T]);
  for (const e of net.els) {
    if (e.k === "S") e.at.forEach((s) => edges.add(s.t));
    if ((e.k === "U" || e.k === "I") && e.src.k === "step") edges.add(e.src.t);
    if ((e.k === "U" || e.k === "I") && e.src.k === "rect") {
      if (T * e.src.f > 20_000) throw new CircuitError(e.name, tr("na zadaný čas připadá přes 20 000 period"), tr("zkrať čas výpočtu"));
      const t0 = e.src.t0 ?? 0;
      for (let k = t0 ? -1 : 0; k <= T * e.src.f; k++) edges.add(t0 + k / e.src.f), edges.add(t0 + (k + e.src.duty) / e.src.f);
    }
  }
  const per = net.els.flatMap((e) => ((e.k === "U" || e.k === "I") && (e.src.k === "sin" || e.src.k === "rect") ? [e.src.f] : []));
  const from = per.length && T >= 1 / Math.min(...per) ? T - 1 / Math.min(...per) : 0;
  const jumps = [...edges];
  // pouhý vzorek není skok: krok se na něm jen zastaví
  for (const t of logic.samples(T)) edges.add(t);
  edges.add(from);
  stops = [...edges].filter((t) => t > 0 && t <= T).sort((a, b) => a - b).filter((t, i, a) => !i || t - a[i - 1] > 1e-12 * T);
  stops[stops.length - 1] = T;
  const hard = new Set<number>();
  {
    let k = 0;
    for (const t of jumps.sort((a, b) => a - b)) {
      while (k < stops.length && stops[k] < t - 1e-12 * T) k++;
      if (k < stops.length && Math.abs(stops[k] - t) <= 2e-12 * T) hard.add(stops[k]);
    }
  }
  const hmax = Math.min(T / 250, ...(per.length ? [1 / Math.max(...per) / 50] : []));

  settle(0);
  for (let k = 0; k <= motors.length && wake(); k++) settle(0);
  /** naplánované změny číslicové části se vloží mezi zarážky */
  const book = () => {
    const at = logic.nextAt();
    if (!(at < T)) return;
    let k = next;
    while (k < stops.length && stops[k] < at - 1e-12 * T) k++;
    if (Math.abs(stops[k] - at) > 1e-12 * T) stops.splice(k, 0, at);
    hard.add(stops[k]);
  };
  if (logic.any || net.program) {
    for (let k = 0; logic.read(x, 0, true); k++) {
      if (k > 100) throw new CircuitError(tr("elektrický obvod"), tr("číslicová část nemá klidový stav, na začátku kmitá"), tr("přidej do smyčky kondenzátor nebo nulovací vstup"));
      settle(0);
    }
    if (logic.fire(x, 0)) settle(0);
    logic.read(x, 0), book();
  }
  // ── sledované veličiny
  const E0 = net.els.reduce((s, e) => s + (e.k === "C" && !net.steady ? 0.5 * e.c * e.v0 ** 2 : e.k === "L" && !net.steady ? 0.5 * e.l * e.i0 ** 2 : net.steady ? stored(e, x, q, f) : 0), 0);
  const peak = new Float64Array(n);
  const tracks: Track[] = Array.from({ length: n }, (_, i) => ({ min: x[i], max: x[i], tmin: 0, tmax: 0, end: x[i], rms: 0, avg: 0 }));
  const ts = [0];
  const xs = [Float64Array.from(x)];
  let every = 1;
  const work = new Map(net.els.map((e) => [e.name, 0]));
  let [heat, shaft, given] = [0, 0, 0];
  const watch = net.els.flatMap((e) => (e.k === "F" ? [{ e, w: new TripWatch(e.type, e.In) }] : []));
  const volts = net.els.reduce((s, e) => s + (e.k === "U" ? (e.src.k === "sin" ? e.src.rms * Math.SQRT2 + Math.abs(e.src.off) : Math.abs(e.src.v)) : e.k === "C" ? Math.abs(e.v0) : 0), 0);
  let spark: Run["spark"];
  /** měřítko pro dovolenou chybu: vlastní dosud největší hodnota, nejmíň tisícina největší téhož druhu */
  const scale = (y: Float64Array): Float64Array => {
    const top = [0, 0, 0];
    const kind = (i: number) => q.kind[i];
    for (let i = 0; i < n; i++) {
      peak[i] = Math.max(peak[i], Math.abs(x[i]));
      top[kind(i)] = Math.max(top[kind(i)], peak[i], Math.abs(y[i]));
    }
    return peak.map((v, i) => Math.max(v, Math.abs(y[i]), 1e-3 * top[kind(i)], 1e-12));
  };
  const look = (t: number) => {
    for (let i = 0; i < n; i++) {
      const k = tracks[i];
      if (x[i] < k.min) (k.min = x[i]), (k.tmin = t);
      if (x[i] > k.max) (k.max = x[i]), (k.tmax = t);
    }
    for (const e of net.els) {
      if (e.k !== "S" || st.on.get(e.name)) continue;
      const u = Math.abs(x[q.cur.get(e.name)!]) * OPEN;
      if (u > Math.max(200 * volts, 1000) && u > (spark?.u ?? 0)) spark = { name: e.name, t, u };
    }
  };
  look(0);
  // ── kroky
  let t = 0;
  let h = Math.min(hmax, stops[0]) / 100;
  let steps = 0;
  let cut: number | undefined;
  let lu: { h: number; solve: ReturnType<typeof solver> } | null = null;
  const power = new Map(curved.map((e) => [e.name, { max: 0, avg: 0 }]));
  while (t < T) {
    if (++steps > 400_000 || (steps % 50 === 0 && Date.now() - started > (o.ms ?? 20_000))) {
      cut = t;
      break;
    }
    const left = stops[next] - t;
    const use = h >= left * (1 - 1e-9) ? left : h > left / 2 ? left / 2 : h;
    if (!lu || lu.h !== use) {
      lu = { h: use, solve: solver(net, q, M.G.map((v, i) => v + M.C[i] / (use * g))) };
    }
    // stupeň: (C/(hγ) + G)·X = C·(x + hΣa·K)/(hγ) + b; K = derivace z rozdílu stavů, pro algebraické řádky nula
    const base = charge(M.C, x);
    const X: Float64Array[] = [];
    const K: Float64Array[] = [];
    let back: Lu | undefined;
    let lost = false;
    for (let s = 0; s < 3; s++) {
      const b = rhs(net, q, st, t + NODES[s] * use, inside());
      const known = Float64Array.from(base);
      for (let j = 0; j < s; j++) for (let i = 0; i < n; i++) known[i] += use * TAB[s][j] * K[j][i];
      for (let i = 0; i < n; i++) b[i] += known[i] / (use * g);
      const a = lu.solve(b, X[s - 1] ?? x);
      if (!a) {
        lost = true;
        break;
      }
      const y = Float64Array.from(a.x);
      back = a.lu;
      const cy = charge(M.C, y);
      X.push(y);
      K.push(cy.map((v, i) => (v - known[i]) / (use * g)));
    }
    if (lost) {
      // křivé prvky se v kroku neustálily: kratší krok, pod nejmenším odmítnout
      if (use < Math.max(1e-15, 1e-13 * T)) throw noPoint(net);
      h = use / 8;
      continue;
    }
    const y = X[2];
    const d = new Float64Array(n);
    for (let i = 0; i < n; i++) d[i] = (DIFF[0] * K[0][i] + DIFF[1] * K[1][i] + DIFF[2] * K[2][i]) / g;
    const e = back ? solveLu(back, d) : lu.solve(d, x)!.x;
    const sc = scale(y);
    let err = 0;
    for (let i = 0; i < n; i++) err = Math.max(err, Math.abs(e[i]) / (rtol * sc[i]));
    const grow = err > 0 ? 0.9 * err ** (-1 / 3) : 5;
    const floor = Math.max(1e-15, 1e-14 * t, 1e-14 * T);
    if (err > 1 && use > floor) {
      h = use * Math.max(0.1, grow);
      continue;
    }
    // motor se během kroku zastavil nebo rozjel: krok se zkrátí k tomu okamžiku
    let hit: El | undefined;
    let part = 1;
    for (const m of motors) {
      const dir = st.dir.get(m.name)!;
      const at = dir ? q.speed.get(m.name)! : q.cur.get(m.name)!;
      const gap = (z: Float64Array) => (dir ? -z[at] * dir : Math.abs(m.km * z[at]) - m.load);
      const [g0, g1] = [gap(x), gap(y)];
      if (g1 > 1e-12 && g0 < 0) {
        const p = -g0 / (g1 - g0);
        if (!hit || p < part) (hit = m), (part = p);
      }
    }
    if (hit && use * part > 0 && part < 0.999 && use > 1e-9 * T) {
      h = use * Math.max(part * 1.0005, 1e-3);
      if (h < use) continue;
    }
    // vstup číslicového bloku prošel prahem: krok se zkrátí k tomu okamžiku
    if (logic.any) {
      const at = logic.cross(x, y);
      if (at < 0.999 && use > 1e-9 * T) {
        h = use * Math.max(at * 1.0005, 1e-3);
        if (h < use) continue;
      }
    }
    // ── krok platí
    const B = [b1, b2, g];
    const mid = inside();
    for (const el of net.els) {
      if (el.k === "A") continue;
      const i = q.cur.get(el.name)!;
      if (isLogic(el)) {
        const lev = st.lev.get(el.name)!;
        let w = 0;
        for (let s = 0; s < 3; s++) for (let k = 0; k < lev.length; k++) {
          const c = X[s][i + k];
          given -= use * B[s] * c * lev[k];
          heat += use * B[s] * el.ro * c * c;
          w += B[s] * c * (lev[k] + el.ro * c);
        }
        work.set(el.name, work.get(el.name)! + use * w);
        continue;
      }
      if (isCurved(el)) {
        let [w, mx] = [0, 0];
        for (let s = 0; s < 3; s++) {
          const p = pointOf(el, q, X[s]).p;
          const c = X[s][i];
          if (el.k === "O") (given -= use * B[s] * (p - el.ro * c * c)), (heat += use * B[s] * el.ro * c * c);
          else heat += use * B[s] * p;
          w += B[s] * p;
          mx = Math.max(mx, p);
        }
        work.set(el.name, work.get(el.name)! + use * w);
        const pw = power.get(el.name)!;
        pw.max = Math.max(pw.max, mx);
        if (t >= from - 1e-12 * T) pw.avg += use * w;
        continue;
      }
      const v = (z: Float64Array) => (q.at.get(el.a)! < 0 ? 0 : z[q.at.get(el.a)!]) - (q.at.get(el.b)! < 0 ? 0 : z[q.at.get(el.b)!]);
      const R = el.k === "S" && !st.on.get(el.name) ? OPEN : resistance(el);
      let [w, ht, sh] = [0, 0, 0];
      for (let s = 0; s < 3; s++) {
        const c = X[s][i];
        // zdroj dodává svým vnitřním napětím; jeho odpor a indukčnost se počítají mezi spotřebiče
        if (el.k === "U") given -= use * B[s] * c * sourceAt(el.src, t + NODES[s] * use, mid);
        if (el.k === "I") given -= use * B[s] * c * v(X[s]);
        w += B[s] * (el.k === "T" ? 0 : v(X[s]) * c);
        ht += B[s] * R * c * c;
        if (el.k === "M") {
          const om = X[s][q.speed.get(el.name)!];
          sh += B[s] * (st.dir.get(el.name)! * el.load * om + el.b0 * om * om);
        }
      }
      work.set(el.name, work.get(el.name)! + use * w);
      heat += use * ht;
      shaft += use * sh;
    }
    if (t >= from - 1e-12 * T) for (let i = 0; i < n; i++) {
      const k = tracks[i];
      for (let s = 0; s < 3; s++) (k.rms += use * B[s] * X[s][i] ** 2), (k.avg += use * B[s] * X[s][i]);
    }
    for (const { e: f1, w } of watch) w.step(t + use, use, x[q.cur.get(f1.name)!], y[q.cur.get(f1.name)!]);
    t = use === left ? stops[next] : t + use;
    x = Float64Array.from(y);
    look(t);
    if (steps % every === 0 || use === left) ts.push(t), xs.push(x);
    if (ts.length > KEEP) {
      every *= 2;
      for (const a of [ts, xs] as unknown[][]) a.splice(0, a.length, ...a.filter((_, i) => i % 2 === 0 || i === a.length - 1));
    }
    const want = use * Math.min(5, Math.max(0.2, grow));
    // stejný krok = hotový rozklad matice; mění se, jen když to stojí za to
    h = use < h && use === left ? h : want > 1.3 * use ? Math.min(want, hmax) : want < use ? want : use;
    let jump = false;
    if (use === left) {
      next++;
      for (const s of net.els) if (s.k === "S") {
        const now = stateOf(net, t).on.get(s.name)!;
        if (now !== st.on.get(s.name)) st.on.set(s.name, now);
      }
      jump = t < T && hard.has(t);
      if ((logic.any || net.program) && logic.fire(x, t)) jump = true;
    }
    for (const m of motors) {
      const dir = st.dir.get(m.name)!;
      if (dir && x[q.speed.get(m.name)!] * dir < 0) {
        st.dir.set(m.name, 0);
        x[q.speed.get(m.name)!] = 0;
        jump = true;
      }
    }
    if (wake()) jump = true;
    if (logic.any && !jump) logic.read(x, t), book();
    if (jump) {
      settle(t);
      if (logic.any) logic.read(x, t), book();
      for (let k = 0; k < motors.length && wake(); k++) settle(t);
      look(t);
      ts.push(t), xs.push(Float64Array.from(x));
      h = Math.min(h, hmax, (stops[next] - t) || h) / 100;
      lu = null;
    }
  }
  if (ts[ts.length - 1] !== t) ts.push(t), xs.push(x);
  const span = Math.max(t - from, 1e-300);
  for (const p of power.values()) p.avg /= span;
  tracks.forEach((k, i) => ((k.end = x[i]), (k.rms = Math.sqrt(Math.max(0, k.rms / span))), (k.avg /= span)));
  const E1 = net.els.reduce((s, e) => s + stored(e, x, q, f), 0);
  const stock = E1 - E0;
  const err = Math.abs(given - heat - shaft - stock) / Math.max(Math.abs(given), heat + Math.abs(shaft) + Math.abs(stock), 1e-300);
  return { q, t: ts, x: xs, tracks, energy: work, balance: { source: given, heat, shaft, stored: stock, err }, trips: new Map(watch.map(({ e, w }) => [e.name, { fast: w.fast, slow: w.slow }])), steps, from, ...(spark ? { spark } : {}), ...(cut !== undefined ? { cut } : {}), st, power, ...(logic.any || net.program ? { logic } : {}) };
}
