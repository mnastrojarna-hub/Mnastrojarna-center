/** Vlna 28, SI28-16 – zadání z okna jako řádek příkazu: tentýž výpočet zapíše do protokolu a jde ho zopakovat textem. */
import { ROUGH, type Fitting, type RoughId } from "./flow";
import type { FlowCmd } from "./parse";

const N = (v: number) => String(Number(v.toPrecision(8)));
const ROUGH_WORD: Record<RoughId, string> = { steel: "ocel", stainless: "nerez", drawn: "tažená", plastic: "plast", hose: "hadice", zinc: "pozink", iron: "litina", rust: "zrezivělá" };
const FIT: Record<Exclude<Fitting["id"], "K" | "Kv">, string> = { elbow: "koleno", elbowThread: "koleno závit", elbow45: "koleno45", teeRun: "t-přímo", teeBranch: "t-odbočka", ball: "ventil kulový", gate: "šoupátko", globe: "ventil sedlový", angle: "ventil rohový", check: "zpětný ventil", inlet: "vtok", inletRound: "vtok zaoblený", exit: "výtok" };

export function flowLine(c: FlowCmd): string {
  const w: string[] = [];
  const put = (k: string, v: number | undefined, unit: string, m = 1) => void (v !== undefined && w.push(`${k} ${N(v * m)} ${unit}`.trim()));
  if (c.k === "cylinder") {
    const q = c.in;
    w.push(`hydraulika válec ${N(q.D * 1000)}/${N(q.d * 1000)}`);
    put("tlak", q.p, "bar", 1e-5);
    put("průtok", q.q, "l/min", 60_000);
    put("rychlost", q.v, "m/s");
    put("zdvih", q.stroke, "mm", 1000);
    if (q.need) w.push(`síla ${N(q.need.f)} N${q.need.pull ? " tahem" : ""}`);
    put("protitlak", q.back, "bar", 1e-5);
    put("účinnost", q.eta, "", 100);
    return w.join(" ");
  }
  const q = c.in;
  const f = q.fluid;
  w.push("potrubí", f.kind === "oil" ? `olej ${f.vg}` : { water: "voda", air: "vzduch", liquid: "kapalina", gas: "plyn" }[f.kind]);
  put("teplota", f.t, "°C");
  if (f.kind === "liquid") {
    put("hustota", f.rho, "kg/m3");
    put("viskozita", f.nu, "mm2/s", 1e6);
  }
  if (f.kind === "gas") put("molární", f.M, "");
  if (f.kind === "liquid" || f.kind === "gas") put("viskozita", f.mu, "cP", 1000);
  if (q.q) put("průtok", q.q.v, q.q.normal ? "Nl/min" : "l/min", 60_000);
  put("rychlost", q.v, "m/s");
  put("rozdíl", q.drop, "bar", 1e-5);
  put("tlak", q.pin, "bar", 1e-5);
  put("konec", q.pout, "bar", 1e-5);
  put("dovoleno", q.allow, "bar", 1e-5);
  put("rychlost max", q.vmax, "m/s");
  if (q.pump) w.push("čerpadlo");
  put("účinnost", q.pump?.eta, "", 100);
  put("NPSH", q.pump?.npsh, "m");
  const split = q.sections.some((s) => s.suction);
  q.sections.forEach((s, i) => {
    if (q.sections.length > 1) w.push(s.suction ? "sání" : split && q.sections[i - 1]?.suction ? "výtlak" : "úsek");
    else if (s.suction) w.push("sání");
    if (s.tube) w.push("trubka");
    else {
      put("průměr", s.d, "mm", 1000);
      put("délka", s.l, "m");
    }
    const r = (Object.keys(ROUGH) as RoughId[]).find((k) => s.eps !== undefined && Math.abs(ROUGH[k] / 1000 - s.eps) < 1e-12 && k !== "plastic");
    if (s.eps !== undefined) w.push(r ? `drsnost ${ROUGH_WORD[r]}` : `drsnost ${N(s.eps * 1000)} mm`);
    if (s.rise) put("převýšení", s.rise, "m");
    for (const k of s.fittings) w.push(k.id === "K" || k.id === "Kv" ? `${k.id} ${N(k.v!)} ${k.n}` : `${FIT[k.id]} ${k.n}`);
  });
  if (c.chart) w.push("graf");
  return w.join(" ");
}
