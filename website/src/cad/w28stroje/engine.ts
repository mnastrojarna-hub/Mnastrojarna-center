/**
 * Vlna 28, SI28-08 – dvouproudový dvouhřídelový motor s oddělenými tryskami jako oběh. Návrhový bod z celkových parametrů (postup podle
 * Mattingly, Elements of Propulsion, kap. 5), mimo návrh referenční metoda (kap. 8): turbíny drží hltnost a teplotní spád, otáčky hřídele
 * jdou s odmocninou práce stlačení, účinnosti stupňů se drží. Podzvukový let, trysky smí být ucpané, za nimi se dopočítá tlakový tah.
 */
import { tr } from "../i18n";
import { isa, TurboError, type Air } from "./gas";

export type EngineIn = {
  /** celkový průtok vzduchu kg/s, obtokový poměr, stlačení dmychadla (obtok), nízkotlakého (jádro, s dmychadlem) a celé */
  m: number; bpr: number; fpr: number; lpr: number; opr: number;
  /** teplota před turbínou K */
  T4: number;
  /** návrhový bod */
  h: number; M: number;
  /** účinnosti polytropické; u turbín také */
  eF: number; eL: number; eH: number; eTH: number; eTL: number;
  /** tlakové poměry: vstup, spalovací komora, trysky */
  pd: number; pb: number; pn: number; pnf: number;
  etaB: number; etaM: number; /** výhřevnost J/kg */ fuel: number;
  /** největší teplota před turbínou mimo návrh K a otáčky % */
  T4max: number; Nmax: number;
  /** nejnižší tah, který řízení drží: otáčky dmychadla % */
  idle: number;
};
export const ENGINE0: Omit<EngineIn, "m" | "bpr" | "fpr" | "opr" | "T4"> = { h: 0, M: 0, lpr: 0, eF: 0.9, eL: 0.89, eH: 0.89, eTH: 0.89, eTL: 0.9, pd: 0.99, pb: 0.95, pn: 0.99, pnf: 0.985, etaB: 0.995, etaM: 0.99, fuel: 43.1e6, T4max: 0, Nmax: 105, idle: 25 };
const [KC, KT, RG] = [1.4, 1.333, 287.05];
const [CPC, CPT] = [(KC * RG) / (KC - 1), (KT * RG) / (KT - 1)];
/** výhřevnost platí pro 25 °C, od ní se počítá i teplo vzduchu a spalin */
const HOT = 298.15;
const [EC, ET] = [(KC - 1) / KC, (KT - 1) / KT];

export type Station = { id: "0" | "2" | "13" | "25" | "3" | "4" | "45" | "5"; T: number; p: number; m: number };
export type Point = {
  F: number; Fcore: number; Ffan: number; mf: number; sfc: number; m0: number; bpr: number; fpr: number; lpr: number; hpr: number; opr: number; T4: number; N1: number; N2: number; stations: Station[];
  /** rychlosti trysek, ucpání */ v9: number; v19: number; choked: [boolean, boolean]; /** účinnost oběhu, pohonná, celková */ etaT: number; etaP: number; eta0: number;
  /** práce W: dmychadlo s nízkotlakým, vysokotlaký, turbíny */ work: { lp: number; hp: number; tlp: number; thp: number };
  /** nesoulad bilance energie celého motoru */ energy: number; /** co otáčky omezilo */ cap?: "T4" | "N1";
};
type Ref = { tauTH: number; tauTL: number; tT5: number; mCore: number; mFan: number; A9: number; A19: number; A4: number; N1: number; N2: number; m: number; kLP: number; d: Point };
/** hltnost: m√T/(A·p) při daném tlakovém poměru trysky, plná nad kritickým */
function nozzle(T0: number, p0: number, pa: number, k: number, cp: number): { v: number; p: number; per: number; choked: boolean } {
  const e = (k - 1) / k;
  const crit = ((k + 1) / 2) ** (1 / e);
  const choked = p0 / pa >= crit;
  const p = choked ? p0 / crit : pa;
  const T = T0 * (p / p0) ** e;
  const v = Math.sqrt(Math.max(0, 2 * cp * (T0 - T)));
  return { v, p, per: (p / (RG * T)) * v, choked };
}
export function checkEngine(e: EngineIn): void {
  const bad = (t: string, f?: string) => {
    throw new TurboError(t, f);
  };
  if (!(e.m > 0)) bad(tr("chybí průtok vzduchu motorem"), tr("napiš třeba průtok 120 kg/s"));
  if (!(e.bpr >= 0 && e.bpr <= 15)) bad(tr("obtokový poměr má být od 0 do 15"));
  if (!(e.fpr > 1 && e.fpr <= 4)) bad(tr("stlačení dmychadla má být od 1 do 4"));
  if (!(e.opr > e.lpr && e.opr <= 60)) bad(tr("celkové stlačení musí být větší než nízkotlaké a nejvýš 60"));
  if (!(e.T4 >= 900 && e.T4 <= 2000)) bad(tr("teplota před turbínou má být od 900 do 2000 K"));
  if (!(e.M >= 0 && e.M < 1)) bad(tr("program počítá jen podzvukový let, Mach pod 1"));
}
function build(e: EngineIn, air: Air, V: number, s: { fpr: number; lpr: number; hpr: number; T4: number; bpr: number; tauTH?: number; tauTL?: number }): { st: Station[]; f: number; T5: number; p5: number; T13: number; p13: number; T25: number; T3: number; T2: number; T45: number; tauTH: number; tauTL: number; V: number } {
  const T2 = air.T + (V * V) / (2 * CPC);
  const p2 = air.p * (T2 / air.T) ** (1 / EC) * e.pd;
  const T13 = T2 * s.fpr ** (EC / e.eF);
  const T25 = T2 * s.lpr ** (EC / e.eL);
  const T3 = T25 * s.hpr ** (EC / e.eH);
  const p3 = p2 * s.lpr * s.hpr;
  if (!(s.T4 > T3 + 50)) throw new TurboError(tr("teplota za kompresorem {0} K je skoro tak velká jako před turbínou", Math.round(T3)), tr("zmenši stlačení nebo zvětši teplotu před turbínou"));
  const f = (CPT * (s.T4 - HOT) - CPC * (T3 - HOT)) / (e.etaB * e.fuel - CPT * (s.T4 - HOT));
  const T45 = s.tauTH === undefined ? s.T4 - (CPC * (T3 - T25)) / (e.etaM * (1 + f) * CPT) : s.T4 * s.tauTH;
  const T5 = s.tauTL === undefined ? T45 - (CPC * (T25 - T2 + s.bpr * (T13 - T2))) / (e.etaM * (1 + f) * CPT) : T45 * s.tauTL;
  if (!(T5 > air.T * 0.9 && T45 > 0)) throw new TurboError(tr("turbína nemá dost energie na pohon dmychadla a kompresoru"), tr("zvětši teplotu před turbínou nebo zmenši obtokový poměr a stlačení dmychadla"));
  const p4 = p3 * e.pb;
  const p45 = p4 * (T45 / s.T4) ** (1 / (ET * e.eTH));
  const p5 = p45 * (T5 / T45) ** (1 / (ET * e.eTL));
  return {
    f, T5, p5, T13, p13: p2 * s.fpr, T25, T3, T2, T45, tauTH: T45 / s.T4, tauTL: T5 / T45, V,
    st: [{ id: "0", T: air.T, p: air.p, m: 0 }, { id: "2", T: T2, p: p2, m: 0 }, { id: "13", T: T13, p: p2 * s.fpr, m: 0 }, { id: "25", T: T25, p: p2 * s.lpr, m: 0 }, { id: "3", T: T3, p: p3, m: 0 }, { id: "4", T: s.T4, p: p4, m: 0 }, { id: "45", T: T45, p: p45, m: 0 }, { id: "5", T: T5, p: p5, m: 0 }],
  };
}
function finish(e: EngineIn, air: Air, V: number, c: ReturnType<typeof build>, mc: number, mb: number, N1: number, N2: number, T4: number, s: { fpr: number; lpr: number; hpr: number }): Point & { a9: number; a19: number } {
  const n9 = nozzle(c.T5, c.p5 * e.pn, air.p, KT, CPT);
  const n19 = nozzle(c.T13, c.p13 * e.pnf, air.p, KC, CPC);
  const m9 = mc * (1 + c.f);
  const [a9, a19] = [m9 / n9.per, mb / n19.per];
  const Fcore = m9 * n9.v - mc * V + a9 * (n9.p - air.p);
  const Ffan = mb * (n19.v - V) + (mb > 0 ? a19 * (n19.p - air.p) : 0);
  const F = Fcore + Ffan;
  const mf = mc * c.f;
  const heat = mf * e.fuel;
  const lp = CPC * (mc * (c.T25 - c.T2) + mb * (c.T13 - c.T2));
  const hp = mc * CPC * (c.T3 - c.T25);
  const thp = m9 * CPT * (T4 - c.T45);
  const tlp = m9 * CPT * (c.T45 - c.T5);
  // rovnocenná rychlost výtoku po plné expanzi, aby se tlakový tah počítal do kinetické energie
  const veq = (m: number, v: number, a: number, p: number) => (m > 0 ? v + (a * (p - air.p)) / m : 0);
  const [e9, e19] = [veq(m9, n9.v, a9, n9.p), veq(mb, n19.v, a19, n19.p)];
  const kin = 0.5 * (m9 * e9 * e9 + mb * e19 * e19 - (mc + mb) * V * V);
  // celková entalpie ven − dovnitř = teplo z paliva − ztráty hoření − ložiska
  const inn = (mc + mb) * CPC * (c.T2 - HOT) + heat * e.etaB;
  const outH = m9 * CPT * (c.T5 - HOT) + mb * CPC * (c.T13 - HOT) + (lp + hp) * (1 / e.etaM - 1);
  const put = (id: Station["id"]) => (id === "13" ? mb : id === "4" || id === "45" || id === "5" ? m9 : id === "0" || id === "2" ? mc + mb : mc);
  return {
    F, Fcore, Ffan, mf, sfc: mf / F, m0: mc + mb, bpr: mb / mc, ...s, opr: s.lpr * s.hpr, T4, N1, N2, stations: c.st.map((q) => ({ ...q, m: put(q.id) })), v9: n9.v, v19: n19.v, choked: [n9.choked, n19.choked],
    etaT: kin / heat, etaP: V > 0 ? (F * V) / kin : 0, eta0: (F * V) / heat, work: { lp, hp, tlp, thp }, energy: (inn - outH) / (heat * e.etaB), a9, a19,
  };
}
export type Engine = { in: EngineIn; ref: Ref; design: Point; at: (air: Air, V: number, throttle: number) => Point; /** rovnováha při dané teplotě před turbínou */ run: (air: Air, V: number, T4: number) => Point; sea: number };

export function engine(q: EngineIn): Engine {
  const e = { ...q, lpr: q.lpr || q.fpr, T4max: q.T4max || q.T4 };
  checkEngine(e);
  const air0 = isa(e.h);
  const V0 = e.M * air0.a;
  const c = build(e, air0, V0, { fpr: e.fpr, lpr: e.lpr, hpr: e.opr / e.lpr, T4: e.T4, bpr: e.bpr });
  const mc = e.m / (1 + e.bpr);
  const d = finish(e, air0, V0, c, mc, mc * e.bpr, 100, 100, e.T4, { fpr: e.fpr, lpr: e.lpr, hpr: e.opr / e.lpr });
  if (!(d.F > 0)) throw new TurboError(tr("motor v návrhovém bodě netáhne"), tr("zvětši stlačení nebo teplotu před turbínou"));
  const p4r = c.st.find((s) => s.id === "4")!.p;
  const ref: Ref = { tauTH: c.tauTH, tauTL: c.tauTL, tT5: c.T5, mCore: mc, mFan: mc * e.bpr, A9: d.a9, A19: d.a19, A4: (mc * (1 + c.f) * Math.sqrt(e.T4)) / p4r, N1: Math.sqrt(c.T13 - c.T2), N2: Math.sqrt(c.T3 - c.T25), m: e.m, kLP: (c.T25 - c.T2) / (c.T13 - c.T2), d };
  /** rovnováha při dané teplotě před turbínou */
  const run = (air: Air, V: number, T4: number): Point & { a9: number; a19: number } => {
    const T2 = air.T + (V * V) / (2 * CPC);
    const p2 = air.p * (T2 / air.T) ** (1 / EC) * e.pd;
    let [tL, tauTL, bpr] = [ref.tauTL, ref.tauTL, e.bpr];
    let dT = (c.T13 - c.T2) * Math.min(1.2, T4 / e.T4);
    let out: (Point & { a9: number; a19: number }) | null = null;
    let [soft, last] = [0.5, Infinity];
    for (let i = 0; i < 900; i++) {
      // nízkotlaký hřídel: práce turbíny = dmychadlo + nízkotlaký stupeň
      const fpr = (1 + dT / T2) ** (e.eF / EC);
      const lpr = (1 + (ref.kLP * dT) / T2) ** (e.eL / EC);
      const T25 = T2 + ref.kLP * dT;
      const f0 = out ? out.mf / (out.m0 / (1 + out.bpr)) : c.f;
      const T3 = T25 + (T4 * (1 - ref.tauTH) * (1 + f0) * CPT * e.etaM) / CPC;
      const hpr = (T3 / T25) ** (e.eH / EC);
      const s = { fpr, lpr, hpr };
      const b = build(e, air, V, { ...s, T4, bpr, tauTH: ref.tauTH, tauTL });
      const p4 = p2 * lpr * hpr * e.pb;
      const mcore = (ref.A4 * p4) / Math.sqrt(T4) / (1 + b.f);
      const n19 = nozzle(b.T13, b.p13 * e.pnf, air.p, KC, CPC);
      const mb = ref.A19 * n19.per;
      // jádrová tryska určuje spád nízkotlaké turbíny
      const n9 = nozzle(b.T5, b.p5 * e.pn, air.p, KT, CPT);
      const gap = Math.min(3, Math.max(0.3, (ref.A9 * n9.per) / (mcore * (1 + b.f))));
      tL = Math.min(0.999, Math.max(0.3, tauTL * gap ** -0.25));
      const need = (T4 * ref.tauTH * (1 - tauTL) * (1 + b.f) * CPT * e.etaM) / (CPC * (ref.kLP + mb / mcore));
      out = finish(e, air, V, b, mcore, mb, (100 * Math.sqrt(dT)) / ref.N1, (100 * Math.sqrt(b.T3 - b.T25)) / ref.N2, T4, s);
      const err = Math.abs(need / dT - 1) + Math.abs(tL / tauTL - 1) + Math.abs(mb / mcore - bpr);
      if (err < 1e-8) return out;
      // když se chyba nezmenšuje, postupuje se po menších krocích
      if (err > 0.98 * last) soft = Math.max(0.03, soft * 0.8);
      last = err;
      dT += 0.6 * soft * (Math.max(0.05, need) - dT);
      tauTL += soft * (tL - tauTL);
      bpr += soft * (mb / mcore - bpr);
    }
    throw new TurboError(tr("rovnováha motoru se při teplotě {0} K nenašla", Math.round(T4)), tr("bod leží mimo rozsah metody"));
  };
  const at = (air: Air, V: number, throttle: number): Point => {
    if (V / air.a >= 1) throw new TurboError(tr("program počítá jen podzvukový let, Mach pod 1"));
    const x = Math.min(1, Math.max(0, throttle));
    const top = run(air, V, e.T4max);
    let cap: Point["cap"] = "T4";
    let Tmax = e.T4max;
    if (top.N1 > e.Nmax) {
      cap = "N1";
      let [lo, hi] = [Math.min(900, 0.6 * e.T4max), e.T4max];
      for (let i = 0; i < 40; i++) {
        const t = (lo + hi) / 2;
        if (run(air, V, t).N1 > e.Nmax) hi = t;
        else lo = t;
      }
      Tmax = lo;
    }
    const full = Tmax === e.T4max ? top : run(air, V, Tmax);
    if (x === 1) return { ...full, cap };
    // páka určuje otáčky dmychadla mezi volnoběhem a největšími
    const want = e.idle + x * (full.N1 - e.idle);
    let [lo, hi] = [0.2 * Tmax, Tmax];
    for (let i = 0; i < 45; i++) {
      const t = (lo + hi) / 2;
      let n: number;
      try {
        n = run(air, V, t).N1;
      } catch (err) {
        if (!(err instanceof TurboError)) throw err;
        n = 0;
      }
      if (n > want) hi = t;
      else lo = t;
    }
    return run(air, V, hi);
  };
  const sl = isa(0);
  return { in: e, ref, design: d, at, run, sea: at(sl, 0, 1).F };
}
