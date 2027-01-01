/**
 * Vlna 28, SI28-08 – odstředivý kompresor na středním průměru: skluz podle Wiesnera, ztráty v kole podle souboru Oh, Yoon a Chung (1997) –
 * náraz (Conrad), zatížení lopatek (Coppage), tření (Jansen), spára (Jansen), úplav (Johnston a Dean), zpětné proudění (Oh), tření kotouče (Daily a Nece); bezlopatkový
 * difuzor integrací hybnosti a tření (Stanitz), lopatkový difuzor součinitelem tlakové ztráty.
 */
import { tr } from "../i18n";
import { machOf, TurboError, type Gas } from "./gas";

export type RadIn = {
  gas: Gas; T0: number; p0: number; m: number; om: number;
  /** průměry vstupu (náboj, špička), výstupu a šířka výstupu m */
  hub: number; tip: number; D2: number; b2: number;
  n: number; split: number;
  /** úhel lopatky na špičce vstupu od osy, sklon lopatky na výstupu od poloměru (dozadu kladný), rad */
  b1?: number; back: number;
  gap: number;
  /** konec bezlopatkového difuzoru m; lopatkový difuzor za ním */
  D3: number; vaned: boolean;
  /** rozvod na vstupu, rad */
  pre: number;
  /** volný podíl průřezu na výstupu kola */
  open?: number;
};
export type RadLoss = { id: "incidence" | "loading" | "friction" | "gap" | "wake" | "recirc" | "disc" | "diffuser" | "vaned"; dh: number };
export type RadOut = {
  U2: number; slip: number; pr: number; eta: number; poly: number; prRotor: number; etaRotor: number; P: number; T0: number; p0: number; work: number; losses: RadLoss[]; df: number; haller: number;
  in: { U: number; ca: number; cu: number; wu: number; w: number; beta: number; mach: number; i: number }; out: { U: number; cm: number; cu: number; wu: number; c: number; alpha: number; mach: number; beta: number }; re: number; ns: number; phi: number; psi: number; diffuser: { alpha: number; mach: number };
};
export const wiesner = (back: number, z: number): number => 1 - Math.sqrt(Math.cos(back)) / z ** 0.7;

export function radial(q: RadIn): RadOut {
  const g = q.gas;
  if (!(q.tip > q.hub && q.hub >= 0)) throw new TurboError(tr("průměr špičky musí být větší než průměr patky"));
  if (!(q.D2 > q.tip)) throw new TurboError(tr("výstupní průměr kola musí být větší než vstupní"));
  if (!(q.D3 >= q.D2)) throw new TurboError(tr("difuzor musí končit za kolem"), tr("zadej jeho průměr větší než průměr kola"));
  const e = (g.k - 1) / g.k;
  const A1 = (Math.PI * (q.tip ** 2 - q.hub ** 2)) / 4;
  const M1 = machOf(g, q.m / (0.98 * A1 * Math.cos(q.pre)), q.T0, q.p0);
  if (M1 === null) throw new TurboError(tr("vstupní průřez je ucpaný, průtok {0} kg/s neprojde", q.m.toPrecision(3)), tr("zvětši průřez nebo zmenši průtok"));
  const T1 = q.T0 / (1 + ((g.k - 1) / 2) * M1 * M1);
  const c1 = M1 * Math.sqrt(g.k * g.R * T1);
  const [ca, cu1] = [c1 * Math.cos(q.pre), c1 * Math.sin(q.pre)];
  const rho1 = (q.p0 * (T1 / q.T0) ** (1 / e)) / (g.R * T1);
  const [r1, r1h, r2] = [q.tip / 2, q.hub / 2, q.D2 / 2];
  const rm = Math.sqrt((r1 * r1 + r1h * r1h) / 2);
  const U1 = q.om * r1;
  const U2 = q.om * r2;
  const wu1 = U1 - cu1;
  const w1 = Math.hypot(ca, wu1);
  const beta1 = Math.atan(wu1 / ca);
  const Mw = w1 / Math.sqrt(g.k * g.R * T1);
  const Z = q.n + q.split / 2;
  const slip = wiesner(q.back, Z);
  const open = q.open ?? 0.85;
  const A2 = Math.PI * q.D2 * q.b2 * open;
  const inc = q.b1 === undefined ? 0 : beta1 - q.b1;
  const dInc = 0.6 * 0.5 * (w1 * Math.sin(inc)) ** 2;
  const L = Math.PI / 8 * (q.D2 - (q.tip + q.hub) / 2 - q.b2 + 2 * 0.35 * q.D2) * (2 / ((Math.cos(beta1) + Math.cos(Math.atan((q.om * r1h) / ca))) / 2 + Math.cos(q.back)));
  const w1h = Math.hypot(ca, q.om * r1h);
  let [cm, T02, p02] = [ca, q.T0 * 1.3, q.p0 * 2];
  let now = { cu2: 0, w2: 0, df: 0, in: 0, T2: T1, p2: q.p0, rho2: rho1, dhs: [] as RadLoss[], eul: 0, alpha: 0, c2: 0 };
  for (let it = 0; it < 200; it++) {
    const cu2 = slip * U2 - cm * Math.tan(q.back);
    const eul = U2 * cu2 - q.om * rm * cu1;
    if (eul <= 0) throw new TurboError(tr("lopatky proudu práci nepředávají, odebírají ji"), tr("zvětši otáčky nebo zmenši průtok"));
    const w2 = Math.hypot(cm, U2 - cu2);
    const c2 = Math.hypot(cm, cu2);
    const alpha = Math.atan(cu2 / cm);
    const df = 1 - w2 / w1 + (0.75 * eul) / U2 ** 2 / ((w1 / w2) * ((Z / Math.PI) * (1 - q.tip / q.D2) + (2 * q.tip) / q.D2));
    const load = 0.05 * df * df * U2 * U2;
    const T2 = T02 - (c2 * c2) / (2 * g.cp);
    const p2 = p02 * (T2 / T02) ** (1 / e);
    const rho2 = p2 / (g.R * T2);
    const Dh = q.D2 * (Math.cos(q.back) / (Z / Math.PI + (q.D2 * Math.cos(q.back)) / q.b2) + ((0.5 * (q.tip + q.hub)) / q.D2 * ((Math.cos(beta1) + Math.cos(Math.atan((q.om * r1h) / ca))) / 2)) / (Z / Math.PI + ((q.tip + q.hub) / (q.tip - q.hub)) * ((Math.cos(beta1) + Math.cos(Math.atan((q.om * r1h) / ca))) / 2)));
    const wm = (c1 + c2 + w1 + 2 * w1h + 3 * w2) / 8;
    const re = (((rho1 + rho2) / 2) * wm * Dh) / g.mu(T2);
    // tření v zakřiveném kanálu: poloměr zakřivení v meridiálu zhruba polovina rozdílu poloměrů a šířky
    const bend = 1 + 0.075 * re ** 0.25 * Math.sqrt(Dh / (r2 - rm));
    const fric = ((2 * bend * 0.0791 * L) / re ** 0.25 / Dh) * wm * wm;
    const gap = 0.6 * (q.gap / q.b2) * cu2 * Math.sqrt(((4 * Math.PI) / (q.b2 * Z)) * ((r1 * r1 - r1h * r1h) / ((r2 - r1) * (1 + rho2 / rho1))) * cu2 * ca);
    const recirc = 8e-5 * Math.sinh(3.5 * alpha ** 3) * df * df * U2 * U2;
    const reD = (rho2 * U2 * r2) / g.mu(T2);
    const disc = ((reD < 3e5 ? 2.67 / Math.sqrt(reD) : 0.0622 / reD ** 0.2) * ((rho1 + rho2) / 2) * r2 * r2 * U2 ** 3) / (4 * q.m);
    // promíchání úplavu za kolem (Johnston a Dean), úplav zabírá zaplněnou část průřezu
    const wake = ((1 - open) / open) ** 2 * Math.cos(alpha) ** 2 * 0.5 * c2 * c2;
    now = { cu2, w2, df, in: dInc + load + fric + gap + wake, T2, p2, rho2, eul, alpha, c2, dhs: [{ id: "incidence", dh: dInc }, { id: "loading", dh: load }, { id: "friction", dh: fric }, { id: "gap", dh: gap }, { id: "wake", dh: wake }, { id: "recirc", dh: recirc }, { id: "disc", dh: disc }] };
    const T02n = q.T0 + (eul + recirc + disc) / g.cp;
    const p02n = q.p0 * Math.max(0.1, 1 + (eul - now.in) / (g.cp * q.T0)) ** (1 / e);
    const cmn = q.m / (rho2 * A2);
    const done = Math.abs(cmn - cm) < 1e-6 * cm && Math.abs(T02n - T02) < 1e-6 * T02;
    cm += 0.4 * (Math.min(cmn, 1.2 * U2) - cm);
    T02 += 0.5 * (T02n - T02);
    p02 += 0.5 * (p02n - p02);
    if (done) break;
    if (it === 199 || !Number.isFinite(cm)) throw new TurboError(tr("výstup kola nemá ustálené řešení, průtok {0} kg/s neprojde", q.m.toPrecision(3)), tr("zvětši šířku na výstupu nebo zmenši průtok"));
  }
  // bezlopatkový difuzor: moment hybnosti ubývá třením, průtok a energie se zachovají
  const nSt = 60;
  const dr = (q.D3 / 2 - r2) / nSt;
  let [r, cu, p0d, al, Md] = [r2, now.cu2, p02, now.alpha, now.c2 / Math.sqrt(g.k * g.R * now.T2)];
  let [rho, T, c] = [now.rho2, now.T2, now.c2];
  if (dr > 0) for (let i = 0; i < nSt; i++) {
    const cf = 0.01 * (1.8e5 / Math.max(1e4, (rho * c * 2 * q.b2) / g.mu(T))) ** 0.2;
    const cmr = Math.sqrt(Math.max(1, c * c - cu * cu));
    const ds = (cf * c * c * c * dr) / (q.b2 * cmr);
    cu = (r * cu - (cf * r * c * cu * dr) / (q.b2 * cmr)) / (r + dr);
    p0d *= Math.exp(-ds / (g.R * T));
    r += dr;
    // spojitost v novém poloměru
    let x = cmr;
    for (let k = 0; k < 40; k++) {
      T = T02 - (x * x + cu * cu) / (2 * g.cp);
      rho = ((p0d / (g.R * T02)) * (T / T02) ** (1 / (g.k - 1)));
      x += 0.5 * (q.m / (rho * 2 * Math.PI * r * q.b2) - x);
    }
    c = Math.hypot(x, cu);
    al = Math.atan(cu / x);
    Md = c / Math.sqrt(g.k * g.R * T);
  }
  const p3 = p0d * (T / T02) ** (1 / e);
  // lopatkový difuzor: ztráta 0,2 dynamického tlaku; bez lopatek se v plášti ztratí radiální složka a čtvrtina obvodové
  const cmr = c * Math.cos(al);
  const k = q.vaned ? 0.2 : (cmr * cmr + 0.25 * cu * cu) / (c * c);
  const p0e = p0d - k * (p0d - p3);
  const pr = p0e / q.p0;
  const dT = T02 - q.T0;
  const back = (a: number, b: number) => g.R * T02 * Math.log(a / b);
  return {
    U2, slip, pr, eta: (q.T0 * (pr ** e - 1)) / dT, poly: (e * Math.log(pr)) / Math.log(T02 / q.T0), prRotor: p02 / q.p0, etaRotor: (q.T0 * ((p02 / q.p0) ** e - 1)) / dT, P: q.m * g.cp * dT, T0: T02, p0: p0e, work: (g.cp * dT) / U2 ** 2,
    losses: [...now.dhs, { id: "diffuser", dh: back(p02, p0d) }, { id: "vaned", dh: back(p0d, p0e) }], df: now.df, haller: now.w2 / w1,
    in: { U: U1, ca, cu: cu1, wu: wu1, w: w1, beta: beta1, mach: Mw, i: inc }, out: { U: U2, cm, cu: now.cu2, wu: U2 - now.cu2, c: now.c2, alpha: now.alpha, mach: now.c2 / Math.sqrt(g.k * g.R * now.T2), beta: Math.atan((U2 - now.cu2) / cm) },
    re: (rho1 * U2 * q.D2) / g.mu(T1), ns: (q.om * Math.sqrt(q.m / rho1)) / Math.max(1, g.cp * q.T0 * (pr ** e - 1)) ** 0.75, phi: q.m / (rho1 * U2 * q.D2 ** 2), psi: now.eul / U2 ** 2, diffuser: { alpha: al, mach: Md },
  };
}
