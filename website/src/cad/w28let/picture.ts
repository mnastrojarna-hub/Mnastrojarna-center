/** Vlna 28, LT28-09 – grafy letu: průběhy veličin pod sebou; u vyváženého letu potřebný a dostupný tah podle rychlosti. */
import { tr } from "../i18n";
import { chartSvg } from "../w28potrubi/chart";
import { stack, thin } from "../w28pneu/chart";
import { noteBug } from "../w28hlaseni/quiet";
import { FlightError } from "./plane";
import { envOf } from "./job";
import { signalName, slotName, unitOf, type FlightResult } from "./result";
import { trim } from "./trim";

const [DARK, RED] = ["#272425", "#E03930"];
export type Size = { width?: number; height?: number };
export function flightChart(r: FlightResult, o: Size = {}): string {
  const [W, H] = [o.width ?? 620, o.height ?? 200];
  const f = r.flight;
  if (!f) return thrustChart(r, W, Math.round(H * 1.5));
  const keys = r.traces.map((t) => t.key).slice(0, 8);
  const at = thin(f.sim.ts.map((t, i) => ({ t, i })), (q) => q.t, 400);
  const first = f.events.find((e) => ["liftoff", "touch", "crash"].includes(e.what));
  return stack(
    keys.map((k, n) => {
      const s = f.sim.slot(slotName(k));
      const u = unitOf(k);
      const bound = r.cmd.bounds.find((b) => b.key === k);
      const line = bound?.max ?? bound?.min;
      let turn = 0;
      let last: number | undefined;
      // kurz a náklon bez skoku přes ±180°
      const pts = at.map(({ t, i }): [number, number] => {
        let v = f.sim.rows[i][s];
        if (k === "psi" || k === "track" || k === "phi") {
          if (last !== undefined) turn -= 2 * Math.PI * Math.round((v + turn - last) / (2 * Math.PI));
          last = v += turn;
        }
        return [t, v * u.k];
      });
      // šum zaokrouhlení u stálé veličiny se nekreslí jako děj
      const [lo, hi] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
      const mid = (lo + hi) / 2;
      const flat = hi - lo < 1e-4 * Math.max(Math.abs(mid), 1);
      return chartSvg({
        x: `${tr("čas")} [s]`, y: u.u ? `[${u.u}]` : "", width: W, height: H,
        series: [{ name: signalName(k), color: n % 2 ? RED : DARK, pts: flat ? pts.map((p) => [p[0], mid]) : pts }],
        ...(line === undefined ? {} : { line: { y: line * u.k, text: tr("mez") } }),
        ...(first && n === 0 ? { mark: { x: first.t, y: pts.reduce((a, b) => (Math.abs(b[0] - first.t) < Math.abs(a[0] - first.t) ? b : a))[1], text: first.what === "liftoff" ? tr("odlepení") : first.what === "touch" ? tr("dosednutí") : tr("náraz do země") } } : {}),
      });
    }),
    W, H,
  );
}
/** potřebný tah z vyvážení v jiných rychlostech proti tahu při plném plynu */
function thrustChart(r: FlightResult, W: number, H: number): string {
  const { job: j } = r.cmd;
  const t0 = r.trim!;
  const [need, have]: [number, number][][] = [[], []];
  for (let i = 0; i <= 40; i++) {
    const V = t0.V * (0.5 + i * 0.0225);
    try {
      const t = trim({ ...j.plane, ctrls: {} }, envOf(j, j.want.h, 0), { ...j.want, speed: { kind: "V", v: V }, thr: 1, gamma: undefined });
      if (t.tell.over > 1e-3) continue;
      const D = t.CD * 0.5 * t.body.air.rho * V * V * j.plane.aero.S;
      need.push([V, D / 1000]), have.push([V, t.tell.T / 1000]);
    } catch (e) {
      // v této rychlosti letadlo neletí
      if (!(e instanceof FlightError)) noteBug(e, "flight.curve");
    }
  }
  return chartSvg({
    x: `${tr("rychlost vůči vzduchu")} [m/s]`, y: `${tr("tah")} [kN]`, width: W, height: H, zero: true,
    series: [{ color: DARK, name: tr("odpor letadla"), pts: need }, { color: RED, name: tr("tah při plném plynu"), pts: have }],
    mark: { x: t0.V, y: (t0.CD * 0.5 * t0.body.air.rho * t0.V ** 2 * j.plane.aero.S) / 1000, text: tr("zadaný let") },
  });
}
