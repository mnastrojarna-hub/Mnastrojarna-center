/**
 * Vlna 28, LT28-09 – veřejně publikované příklady pro zkoušky letu, převedené do SI. Jen pro testy.
 * jet: B. Etkin, L. D. Reid: Dynamics of Flight, 3. vyd., tab. 6.1 a 6.6, čtyřmotorový dopravní letoun v 40 000 ft, Mach 0,8 (kap. 6.2, 6.7).
 * light: R. C. Nelson: Flight Stability and Automatic Control, 2. vyd., příl. B a příklady v kap. 4 a 5, lehké letadlo u hladiny moře.
 */
import type { Engine, Plane } from "./plane";

const FT = 0.3048;
const SLUG = 14.593903;
const plain = (T0: number): Engine => ({ at: [0, 0, 0], kind: "plain", T0, idle: 0, tau: 1, rate: 10, sfc: 0 });
/** souřadnice zadání mají počátek v těžišti */
export const JET = { V: 235.9, rho: 0.3045, h: 40_000 * FT, CW: 0.654 };
const CD = 0.043;
const CLa = 4.92 - CD;
/** ∂CX/∂α = CL − ∂CD/∂α = 0,2193; ∂CX/∂û = −2 CD − M ∂CD/∂M = −0,108 při stálém tahu */
const k = (JET.CW - 0.2193) / (2 * JET.CW * CLa);
export const jet = (M: number): Plane => ({
  name: "jet",
  mass: { m: 2.83176e6 / 9.80665, cog: [0, 0, 0], I: [0.247e8, 0.449e8, 0.673e8, 0, -0.212e7, 0] },
  tanks: [],
  aero: {
    S: 511, b: 59.64, c: 8.324, ref: [0, 0, 0], axes: 0, beta: 0.3,
    sets: [{
      M, alpha: [-0.3, 0.3],
      c: {
        CL0: JET.CW, CLa, CLad: -5.896, CLq: 5.921, CLM: 0.106 / M, CD0: CD - k * JET.CW ** 2, CDk: k, CDM: (0.108 - 2 * CD) / M - 2 * k * JET.CW * (0.106 / M),
        Cma: -1.023, Cmad: -6.314, Cmq: -23.92, CmM: 0.1043 / M, CLde: 0.3648, Cmde: -1.444,
        CYb: -0.8771, Clb: -0.2797, Cnb: 0.1946, Clp: -0.3295, Cnp: -0.04073, Clr: 0.304, Cnr: -0.2737,
        Clda: -1.368e-2, Cnda: -1.973e-4, CYdr: 0.1146, Cldr: 6.976e-3, Cndr: -0.1257,
      },
    }],
  },
  ctrls: {}, engines: [plain(4e5)], gear: [],
});
export const LIGHT = { V: 176 * FT, rho: 0.002378 * 515.378818, CL: 0.41, CD: 0.05 };
export const light = (): Plane => ({
  name: "light",
  mass: { m: (2750 / 32.174) * SLUG, cog: [0, 0, 0], I: [1048, 3000, 3530, 0, 0, 0].map((v) => v * 1.355817948) as unknown as Plane["mass"]["I"] },
  tanks: [],
  aero: {
    S: 184 * FT * FT, b: 33.4 * FT, c: 5.7 * FT, ref: [0, 0, 0], axes: 0, beta: 0.3,
    sets: [{
      M: 0.158, alpha: [-0.3, 0.3],
      c: {
        CL0: 0.41, CLa: 4.44, CD0: 0.05, CDa: 0.33, Cma: -0.683, Cmad: -4.36, Cmq: -9.96, CLde: 0.355, Cmde: -0.923,
        CYb: -0.564, Clb: -0.074, Cnb: 0.071, Clp: -0.41, Cnp: -0.0575, Clr: 0.107, Cnr: -0.125, Clda: 0.134, Cnda: -0.0035, CYdr: 0.157, Cldr: 0.107, Cndr: -0.072,
      },
    }],
  },
  ctrls: {}, engines: [plain(3000)], gear: [],
});

/**
 * NASA/TM-2015-218675, Check-Cases for Verification of 6-DOF Flight Vehicle Simulations, atmosférické případy 2 až 5 (data NESC Academy):
 * kvádr padající s rotací bez tlumení a s tlumením, koule na kulaté zemi bez rotace a s rotací. Jednotky jako ve zdroji (stopy, stupně);
 * hodnoty v čase 10 a 30 s ze simulace 05 a 04.
 */
export const CHECK = {
  brick: {
    kg: 0.155404754 * SLUG, I: [0.00189422, 0.006211019, 0.007194665].map((v) => v * 1.355817948), S: 0.22222 * FT * FT, b: 0.33333 * FT, c: 0.66667 * FT,
    free: { rates10: [-2.41889, -23.55258, 28.12859], rates30: [12.61842, -17.39744, 31.1196], euler10: [-66.01904, 3.741342, -4.321312], euler30: [-56.15128, -3.819633, -4.289289], h30: 15598.9 },
    damped: { rates5: [-4.1357989512789075, 3.1883128713441793, 21.725381491522793], euler10: [14.54339, -36.55991, -142.9099] },
  },
  ball: {
    kg: SLUG, I: 3.6 * 1.355817948, S: 0.1963495 * FT * FT,
    still: { h10: 28401.29, v10: 318.1988, h30: 16231.31, v30: 867.1049, euler30: [17.9253, 17.74663, 37.45322] },
    spin: { h10: 28406.8, h30: 16276.39, v30: 864.48, east30: 1.843898, lon30: 5.346998e-5, euler30: [17.82074, 17.82286, 37.42128] },
  },
};
