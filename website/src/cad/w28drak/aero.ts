/**
 * LT28-08 – součinitele celého letounu: vírová mříž (vlm.ts) + trup jako štíhlé těleso + třecí a tvarový odpor po částech.
 * Výsledkem je `AeroTable` – rozhraní pro let v šesti stupních volnosti (LT28-09) a zatížení (LT28-13).
 *
 * Metody: trup – Munk, NACA Report 184 (1924), součinitele přidané hmoty rotačního elipsoidu; tření – Prandtl, Schlichting
 * s opravou na stlačitelnost a tvarové součinitele podle Raymer: Aircraft Design, A Conceptual Approach, kap. 12 (sčítání po
 * částech, vše turbulentní); mez okolozvukového proudění – Kornova rovnice s šípem (Mason, Applied Computational Aerodynamics).
 */
import { cadLocale, tr } from "../i18n";
import { cutAt, planform, RAD, ringAt, spanOf, stations, type Craft, type V3 } from "./craft";
import { at } from "./foil";
import { lattice, Vlm, type Coef, type Flow, type Loads } from "./vlm";

export type AeroSet = {
  /** úhly náběhu tabulky ° */ alphas: number[];
  /** úhel náběhu, pro který se vypisují derivace a zatížení ° */ alpha: number;
  /** místo úhlu zadaný součinitel vztlaku */ cl?: number;
  mach: number; /** výška [m] kvůli Reynoldsovu číslu */ h: number;
  /** vztažný bod momentů v osách modelu [mm]; jinak čtvrtina střední tětivy */ ref?: V3;
  half: number; nc: number; clMax: number; defl: Record<string, number>; beta: number;
};
export const defaults = (): AeroSet => ({ alphas: [-4, -2, 0, 2, 4, 6, 8, 10, 12], alpha: 2, mach: 0.3, h: 0, half: 20, nc: 8, clMax: 1.2, defl: {}, beta: 0 });

/** derivace: úhly v rad, rychlosti otáčení bezrozměrně pb/2V, qc/2V, rb/2V, výchylky v rad */
export type Deriv = Coef;
export type AeroRow = Coef & { alpha: number; /** CD celkem = CDi + CD0 */ CDi: number; d: { a: Deriv; b: Deriv; p: Deriv; q: Deriv; r: Deriv; ctrl: Record<string, Deriv> }; /** největší místní součinitel vztlaku na křídle kolmo k šípu */ clTop: number; reliable: boolean };
export type Part0 = { name: string; wet: number; re: number; cf: number; form: number; mix: number; cd: number };
export type StripLoad = { surf: string; side: 1 | -1; /** [m] v osách modelu */ c4: V3; chord: number; ds: number; /** síla / dynamický tlak [m²] */ f: V3; /** moment k c4 / dynamický tlak [m³] */ m: V3; cl: number; ctrl?: string };
export type AeroTable = {
  format: "mcad-aero/1"; name: string; mach: number; /** vybočení a výchylky, pro které tabulka platí; derivace se berou od nich */ beta: number; defl: Record<string, number>; h: number; re: number;
  /** vztažná plocha m², rozpětí m, střední tětiva m, její náběžná hrana a vztažný bod [m] (x dozadu, y doprava, z nahoru) */
  S: number; b: number; c: number; macX: number; ref: V3;
  rows: AeroRow[]; /** řádek v zadaném úhlu */ at: AeroRow; loads: StripLoad[];
  cd0: number; drag: Part0[]; /** neutrální bod [m] s trupem a bez něj */ np: number; npNoBody: number; margin: number;
  limits: { /** rozsah úhlů, kde výsledek platí */ alpha: [number, number] | null; mCrit: number; clMax: number; /** rozsah úhlů, kde se proud neodtrhává (bez ohledu na Machovo číslo) */ lift: [number, number] | null; /** kritické Machovo číslo = [0] − [1]·|CL| */ korn: [number, number] };
  /** zpoždění srázu na ocasní ploše: derivace podle α̇c/2V, podíl srázu dε/dα a rameno ocasu [m]; null = letoun nemá vodorovnou ocasní plochu */
  lag: { CLad: number; Cmad: number; eps: number; arm: number } | null;
  controls: { id: string; kind: string; min: number; max: number }[];
  panels: number; /** rozdíl sklonu vztlaku proti hrubší síti [%] */ grid: number; balance: number;
  reliable: boolean; why: string[]; notes: string[];
};

/** mezinárodní standardní atmosféra (ISO 2533) do 20 km */
export function isa(h: number): { T: number; p: number; rho: number; a: number; mu: number } {
  const g = 9.80665;
  const R = 287.05287;
  const t = 288.15 - 0.0065 * Math.min(h, 11_000);
  let p = 101_325 * (t / 288.15) ** (g / (0.0065 * R));
  if (h > 11_000) p *= Math.exp((-g * (h - 11_000)) / (R * t));
  return { T: t, p, rho: p / (R * t), a: Math.sqrt(1.4 * R * t), mu: (1.458e-6 * t ** 1.5) / (t + 110.4) };
}

/** rozdíl součinitelů přidané hmoty napříč a podél rotačního elipsoidu (Lamb, Hydrodynamics, čl. 114) */
export function munk(fineness: number): number {
  const e = Math.sqrt(1 - 1 / Math.max(1.0001, fineness) ** 2);
  const L = Math.log((1 + e) / (1 - e));
  const a = ((2 * (1 - e * e)) / e ** 3) * (L / 2 - e);
  const b = 1 / (e * e) - ((1 - e * e) / (2 * e ** 3)) * L;
  return b / (2 - b) - a / (2 - a);
}

export const bodyOf = (c: Craft): { vol: number; wet: number; len: number; d: number } | null => {
  const r = c.body?.rings;
  if (!r) return null;
  let vol = 0;
  let wet = 0;
  const N = 400;
  const [x0, x1] = [r[0].x, r[r.length - 1].x];
  const per = (w: number, h: number) => (Math.PI / 2) * (3 * (w + h) - Math.sqrt((3 * w + h) * (w + 3 * h)));
  for (let i = 0; i < N; i++) {
    const q = ringAt(c.body!, x0 + ((x1 - x0) * (i + 0.5)) / N);
    vol += ((Math.PI / 4) * q.w * q.h * (x1 - x0)) / N;
    wet += (per(q.w, q.h) * (x1 - x0)) / N;
  }
  return { vol: vol / 1e9, wet: wet / 1e6, len: (x1 - x0) / 1000, d: Math.sqrt(Math.max(...r.map((q) => q.w * q.h))) / 1000 };
};

/** tření turbulentní desky s opravou na stlačitelnost */
export const skinFriction = (re: number, m: number): number => 0.455 / (Math.log10(re) ** 2.58 * (1 + 0.144 * m * m) ** 0.65);

function parasite(c: Craft, m: number, reM: number, S: number): Part0[] {
  const out: Part0[] = [];
  const put = (name: string, wet: number, len: number, form: number, mix: number) => {
    const re = reM * len;
    const cf = skinFriction(re, m);
    out.push({ name, wet, re, cf, form, mix, cd: (cf * form * mix * wet) / S });
  };
  const b = bodyOf(c);
  if (b) {
    const f = b.len / b.d;
    put(tr("Trup"), b.wet, b.len, 1 + 60 / f ** 3 + f / 400, 1);
  }
  const names = { wing: tr("Křídlo"), htail: tr("Vodorovná ocasní plocha"), vtail: tr("Svislá ocasní plocha") };
  for (const f of c.surfs) {
    const sts = stations(c, f);
    const L = spanOf(f);
    const q = cutAt(sts, L * 0.4);
    let [t, xt] = [0, 0.3];
    for (let i = 2; i < 80; i++) {
      const d = at(q.a.foil.up, i / 100) - at(q.a.foil.lo, i / 100);
      if (d > t) [t, xt] = [d, i / 100];
    }
    let area = 0;
    for (let i = 0; i < 100; i++) area += (cutAt(sts, (L * (i + 0.5)) / 100).chord * L) / 100;
    const [r0, r1] = [sts[0], sts[sts.length - 1]];
    const sweep = Math.atan((r1.le[0] + xt * r1.chord - r0.le[0] - xt * r0.chord) / L);
    const form = (1 + (0.6 / xt) * t + 100 * t ** 4) * Math.max(1, 1.34 * m ** 0.18 * Math.cos(sweep) ** 0.28);
    const two = f.kind === "vtail" ? 1 : 2;
    put(names[f.kind], (two * area * (1.977 + 0.52 * t)) / 1e6, planform(c, f).mac / 1000, form, f.kind === "wing" ? 1 : 1.04);
  }
  for (const p of c.pods) put(tr("Gondola {0}", tr(p.id)), ((p.at[1] ? 2 : 1) * Math.PI * p.d * p.len * 0.9) / 1e6, p.len / 1000, 1 + (0.35 * p.d) / p.len, 1.3);
  return out;
}

const KEYS = ["CL", "CD", "CY", "Cl", "Cm", "Cn"] as const;

export function aeroTable(c: Craft, set: AeroSet): { table: AeroTable; map: AeroMap } {
  const wing = c.surfs.find((s) => s.kind === "wing") ?? c.surfs[0];
  if (!wing) throw new Error(tr("součinitele: letoun nemá křídlo ani jinou nosnou plochu"));
  if (!(set.mach < 0.95)) throw new Error(tr("součinitele: Machovo číslo {0} je mimo; počítá se jen podzvuk do 0,95", set.mach));
  const unknown = Object.keys(set.defl).find((k) => !c.ctrls.some((x) => x.id === k));
  if (unknown) throw new Error(tr("součinitele: letoun nemá pohyblivou část „{0}“; má: {1}", unknown, c.ctrls.map((x) => tr(x.id)).join(", ") || "–"));
  const pf = planform(c, wing);
  const size = { S: pf.area, b: pf.span, c: pf.mac };
  const ref: V3 = set.ref ?? [pf.macLe[0] + 0.25 * pf.mac, 0, pf.macLe[2]];
  const grid = lattice(c, ref, size, set.half, set.nc);
  if (grid.panels.length > 2200) throw new Error(tr("součinitele: síť má {0} panelů, nejvýš 2200; zmenši síť", grid.panels.length));
  const v = new Vlm(grid, set.mach);
  const { S, b, c: mac } = grid;
  const body = bodyOf(c);
  const kb = body ? munk(body.len / body.d) * body.vol : 0;
  const defl = Object.fromEntries(c.ctrls.map((x) => [x.id, set.defl[x.id] ?? x.defl]));
  const air = isa(set.h);
  const reM = (air.rho * set.mach * air.a) / air.mu;
  const drag = parasite(c, set.mach, reM, S);
  const cd0 = drag.reduce((t, x) => t + x.cd, 0);

  const solve = (f: Partial<Flow>): Loads => {
    const s: Flow = { alpha: 0, beta: set.beta, p: 0, q: 0, r: 0, ...f, defl: { ...defl, ...f.defl } };
    const r = v.solve(s);
    // trup: dvojice štíhlého tělesa, bez výsledné síly
    return { ...r, Cm: r.Cm + (kb * Math.sin(2 * s.alpha * RAD)) / (S * mac), Cn: r.Cn - (kb * Math.sin(2 * s.beta * RAD)) / (S * b) };
  };
  const diff = (p: Coef, m: Coef, h: number): Deriv => Object.fromEntries(KEYS.map((k) => [k, (p[k] - m[k]) / (2 * h)])) as Deriv;
  const strips = grid.strips;
  const isWing = strips.map((s) => s.surf === wing.kind && !s.inner);
  const korn = ((): [number, number] => {
    const sts = stations(c, wing);
    const L = spanOf(wing);
    const [r0, r1] = [sts[0], sts[sts.length - 1]];
    const cs = Math.cos(Math.atan((r1.le[0] + 0.5 * r1.chord - r0.le[0] - 0.5 * r0.chord) / L));
    const t = Math.max(...sts.map((s) => Math.max(...[0.2, 0.3, 0.4, 0.5].map((x) => at(s.foil.up, x) - at(s.foil.lo, x)))));
    return [0.87 / cs - t / cs ** 2 - (0.1 / 80) ** (1 / 3), 1 / (10 * cs ** 3)];
  })();
  const wave = (cl: number): number => korn[0] - korn[1] * Math.abs(cl);
  const row = (alpha: number): { row: AeroRow; r: Loads } => {
    const r = solve({ alpha });
    const [da, h] = [0.5, 0.01];
    const D = (f: (s: number) => Partial<Flow>, step: number) => diff(solve({ alpha, ...f(1) }), solve({ alpha, ...f(-1) }), step);
    const clTop = Math.max(...r.cl.map((q, i) => (isWing[i] ? Math.abs(q) / strips[i].cosL ** 2 : 0)));
    return {
      r,
      row: {
        alpha, CL: r.CL, CDi: r.CD, CD: r.CD + cd0, CY: r.CY, Cl: r.Cl, Cm: r.Cm, Cn: r.Cn, clTop,
        reliable: clTop <= set.clMax && set.mach <= wave(r.CL),
        d: {
          a: D((s) => ({ alpha: alpha + s * da }), da * RAD), b: D((s) => ({ beta: set.beta + s * da }), da * RAD),
          p: D((s) => ({ p: s * h }), h), q: D((s) => ({ q: s * h }), h), r: D((s) => ({ r: s * h }), h),
          ctrl: Object.fromEntries(c.ctrls.map((x) => [x.id, D((s) => ({ defl: { [x.id]: defl[x.id] + s } }), RAD)])),
        },
      },
    };
  };
  let alpha = set.alpha;
  if (set.cl !== undefined) {
    for (let i = 0; i < 12; i++) {
      const [q, u] = [solve({ alpha }).CL, solve({ alpha: alpha + 0.5 }).CL];
      const step = ((set.cl - q) * 0.5) / (u - q);
      alpha += Math.max(-10, Math.min(10, step));
      if (Math.abs(step) < 1e-6) break;
    }
    if (!(Math.abs(alpha) < 30)) throw new Error(tr("součinitele: vztlaku CL {0} letoun v rozsahu do 30° nedosáhne", set.cl));
  }
  const here = row(alpha);
  const rows = set.alphas.map((a) => row(a).row);
  const a = here.row.d.a;
  const noBody = a.Cm - (2 * kb * Math.cos(2 * alpha * RAD)) / (S * mac);
  const x0 = ref[0] / 1000;
  const np = x0 - (a.Cm / a.CL) * mac;
  // tatáž úloha na hrubší síti: odhad chyby sítě
  const rough = new Vlm(lattice(c, ref, size, Math.max(6, Math.round(set.half / 2)), Math.max(3, Math.round(set.nc / 2))), set.mach);
  const f0 = { beta: set.beta, p: 0, q: 0, r: 0, defl };
  const slope = (m: Vlm) => m.solve({ ...f0, alpha: alpha + 0.5 }).CL - m.solve({ ...f0, alpha: alpha - 0.5 }).CL;
  const err = (slope(rough) / slope(v) - 1) * 100;
  // vztlak z tlakových sil a z rychlostí daleko za letounem se musí shodnout; rozdíl je kontrola výpočtu
  const far = strips.reduce((t, s, i) => {
    let g = 0;
    for (let k = s.from; k < s.to; k++) g += here.r.gamma[k];
    return t + 2 * g * s.ds * s.n0[2];
  }, 0) / S;
  const safe = rows.filter((r) => r.reliable).map((r) => r.alpha);
  const calm = rows.filter((r) => r.clTop <= set.clMax).map((r) => r.alpha);
  const mCrit = wave(here.row.CL);
  const why: string[] = [];
  const n1 = (q: number, d = 1) => q.toLocaleString(cadLocale(), { minimumFractionDigits: d, maximumFractionDigits: d });
  if (here.row.clTop > set.clMax) why.push(tr("při úhlu náběhu {0}° je místní vztlak na křídle {1} nad mezí {2}: proud se může odtrhávat a to mříž nezná", n1(alpha), n1(here.row.clTop, 2), n1(set.clMax, 2)));
  if (set.mach > mCrit) why.push(tr("Machovo číslo {0} je nad odhadem kritického {1}: na křídle začíná nadzvuková oblast a vlnový odpor, které výpočet nemá", n1(set.mach, 2), n1(mCrit, 2)));
  const big = c.ctrls.filter((x) => Math.abs(defl[x.id]) > 15);
  if (big.length) why.push(tr("výchylka nad 15° ({0}): skutečný účinek je menší, proud na klapce se odtrhává", big.map((x) => tr(x.id)).join(", ")));
  if (Math.abs(set.beta) > 10) why.push(tr("vybočení nad 10°"));
  if (Math.min(...drag.map((x) => x.re)) < 3e5) why.push(tr("Reynoldsovo číslo pod 300 000: třecí odpor plně turbulentní deskou neplatí"));
  const notes = [
    tr("Vztlak, momenty a derivace: vírová mříž, {0} panelů, stlačitelnost podle Prandtla a Glauerta. Hrubší síť dává sklon vztlaku o {1} % jiný.", grid.panels.length, n1(Math.abs(err), 2)),
    ...(body ? [tr("Trup: jen klopný a zatáčivý moment štíhlého tělesa (Munk); ve skutečnosti bývá o něco menší. Vliv trupu na proud u křídla a ocasu chybí.")] : []),
    tr("Odpor bez vztlaku: tření turbulentní desky a tvarové součinitele po částech (Raymer, kap. 12). Nejsou v něm spáry, drsnost, vysunutý podvozek a klapky; skutečný bývá o 10 až 30 % větší."),
    ...(c.pods.length ? [tr("Gondoly se počítají jen do odporu; tah a proud motorů ve výsledku nejsou.")] : []),
  ];
  const x = new Float32Array(12 * grid.panels.length);
  grid.panels.forEach((_, i) => v.corners(i, defl).forEach((p, k) => x.set(p.map((q) => q * 1000), 12 * i + 3 * k)));
  const map: AeroMap = { x, dcp: v.dcp(here.r), lines: strips.map((s, i) => ({ at: s.c4.map((q) => q * 1000) as V3, n: s.n0, load: here.r.cl[i] * s.chord, surf: s.surf, side: s.side })) };
  const table: AeroTable = {
    format: "mcad-aero/1", name: c.name, mach: set.mach, beta: set.beta, defl, h: set.h, re: reM * mac,
    S, b, c: mac, macX: pf.macLe[0] / 1000, ref: grid.ref, rows, at: here.row, cd0, drag, np, npNoBody: x0 - (noBody / a.CL) * mac, margin: ((np - x0) / mac) * 100,
    loads: strips.map((s, i) => ({ surf: s.surf, side: s.side, c4: s.c4, chord: s.chord, ds: s.ds, f: here.r.strip[i], m: here.r.torque[i], cl: here.r.cl[i], ...(s.ctrl ? { ctrl: s.ctrl } : {}) })),
    limits: { alpha: safe.length ? [safe[0], safe[safe.length - 1]] : null, mCrit, clMax: set.clMax, lift: calm.length ? [calm[0], calm[calm.length - 1]] : null, korn },
    lag: downwash(c, ref, size, set, alpha, (a) => solve({ alpha: a })),
    controls: c.ctrls.map((x) => ({ id: x.id, kind: x.kind, min: x.min, max: x.max })),
    panels: grid.panels.length, grid: err, balance: (far / here.r.CL - 1) * 100, reliable: !why.length, why, notes,
  };
  return { table, map };
}

/**
 * Derivace podle rychlosti změny úhlu náběhu ze zpoždění srázu: sráz za křídlem dojde k ocasu o čas l/V později, proto
 * CLα̇ = 2·a·(St/S)·dε/dα·(l/c), Cmα̇ = −CLα̇·(rameno k vztažnému bodu/c) – Etkin, Reid: Dynamics of Flight, 3. vyd., kap. 5.5
 * (derivace podle α̇); Nelson: Flight Stability and Automatic Control, kap. 3. Součin a·(St/S)·dε/dα se bere z mříže: o kolik je
 * sklon vztlaku ocasu v celém letounu menší než ocasu samotného. Zpoždění vztlaku samotného křídla a trupu v tom není.
 */
function downwash(c: Craft, ref: V3, size: { S: number; b: number; c: number }, set: AeroSet, alpha: number, whole: (a: number) => Loads): AeroTable["lag"] {
  const [wing, tail] = [c.surfs.find((s) => s.kind === "wing"), c.surfs.find((s) => s.kind === "htail")];
  if (!wing || !tail) return null;
  const alone = new Vlm(lattice({ ...c, body: undefined, surfs: [tail], ctrls: [], pods: [] }, ref, size, set.half, set.nc), set.mach);
  const slope = (f: (a: number) => Loads) => (f(alpha + 0.5).bySurf.htail.CL - f(alpha - 0.5).bySurf.htail.CL) / RAD;
  const free = slope((a) => alone.solve({ alpha: a, beta: 0, p: 0, q: 0, r: 0, defl: {} }));
  const lost = free - slope(whole);
  const quarter = (f: Craft["surfs"][0]) => ((p) => p.macLe[0] + 0.25 * p.mac)(planform(c, f));
  const mac = size.c;
  const arm = quarter(tail) - quarter(wing);
  const CLad = (2 * lost * arm) / mac;
  return { CLad, Cmad: (-CLad * (quarter(tail) - ref[0])) / mac, eps: lost / free, arm: arm / 1000 };
}

/** obrázek rozložení: rohy panelů [mm], rozdíl tlaku a čára vztlaku nad plochami */
export type AeroMap = { x: Float32Array; dcp: Float64Array; /** pásy za sebou: místo ve čtvrtině tětivy, normála, zatížení cl·c [m] */ lines: { at: V3; n: V3; load: number; surf: string; side: 1 | -1 }[] };
/** okamžitý stav letu pro tabulku: úhly °, výchylky ° (celkové, ne změna), rychlosti bezrozměrně */
export type State = { alpha: number; beta: number; p: number; q: number; r: number; defl: Record<string, number> };
/** součinitele v daném stavu: mezi úhly náběhu přímkově, ostatní přes derivace; mimo tabulku `reliable: false` */
export function coefAt(t: AeroTable, s: State): Coef & { reliable: boolean } {
  const R = t.rows;
  let k = 0;
  while (k < R.length - 2 && R[k + 1].alpha <= s.alpha) k++;
  const [a, b] = [R[k], R[Math.min(k + 1, R.length - 1)]];
  const u = b === a ? 0 : (s.alpha - a.alpha) / (b.alpha - a.alpha);
  const val = (r: AeroRow, n: (typeof KEYS)[number]): number => {
    let v = r[n] + r.d.b[n] * (s.beta - t.beta) * RAD + r.d.p[n] * s.p + r.d.q[n] * s.q + r.d.r[n] * s.r;
    for (const [id, d] of Object.entries(r.d.ctrl)) v += d[n] * ((s.defl[id] ?? t.defl[id]) - t.defl[id]) * RAD;
    return v;
  };
  const out = Object.fromEntries(KEYS.map((n) => [n, val(a, n) + (val(b, n) - val(a, n)) * u])) as Coef;
  return { ...out, reliable: u >= 0 && u <= 1 && a.reliable && b.reliable && Math.abs(s.beta) <= 10 };
}
