/** Vlna 28, SI28-05 – společná cesta příkazu `proudění` a okna: otvory dílu, tekutina, zadání výpočtu a spuštění. */
import { tr } from "../i18n";
import type { KernelApi } from "../engine/kernel";
import type { CadDoc, MeshData } from "../types";
import { fluidOf, PATM, soundOf, type Fluid } from "../w28potrubi/fluid";
import { watched } from "../w28hlaseni/quiet";
import { runApart, TunnelInput, type Budget } from "../w28tunel/request";
import type { ChannelOut, ChannelReq, Port } from "./job";
import { openingsOf, type Opening } from "./openings";
import { pickText, type ChannelRunCmd, type Pick } from "./parse";

type Kernel = { build: KernelApi["build"] };
export type Cavity = { tri: Float32Array; face: Int32Array; openings: Opening[]; mesh: MeshData };
/** zadání, které spočítat nejde – věta pro uživatele */
const no = (t: string): never => {
  throw new TunnelInput(`${tr("proudění")}: ${t}`);
};

export function cavityFrom(m: MeshData): Cavity {
  const tri = new Float32Array(m.triangles.length * 3);
  const face = new Int32Array(m.triangles.length / 3);
  let t = 0;
  for (let g = 0; g < m.faceGroups.length; g += 3)
    for (let i = m.faceGroups[g]; i < m.faceGroups[g] + m.faceGroups[g + 1]; i += 3, t++) {
      for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) tri[9 * t + 3 * k + c] = m.vertices[3 * m.triangles[i + k] + c];
      face[t] = m.faceGroups[g + 2];
    }
  return { tri: tri.subarray(0, 9 * t), face: face.subarray(0, t), openings: openingsOf(m), mesh: m };
}
export async function cavityOf(k: Kernel, doc: CadDoc): Promise<Cavity> {
  if (doc.kind === "draft") return no(tr("otevřený dokument je 2D výkres, počítá se model dílu"));
  if (doc.kind === "assembly") return no(tr("počítá se v jednom dílu – otevřete díl s kanálem"));
  const m = (await k.build(doc)).mesh;
  return m ? cavityFrom(m) : no(tr("díl je prázdný"));
}

export function findOpening(all: Opening[], p: Pick): Opening {
  const hit = all.filter((o) => (p.by === "n" ? o.id === p.n : p.by === "E" ? o.edges.includes(p.n) : o.face === p.n || o.inner.includes(p.n)));
  if (hit.length === 1) return hit[0];
  if (!all.length) return no(tr("díl nemá otvor, kterým by tekutina mohla téct – otvor musí ústit do rovinné plochy"));
  const ids = (l: Opening[]) => l.map((o) => o.id).join(", ");
  return no(hit.length ? tr("„{0}“ sedí na víc otvorů ({1}) – použijte číslo otvoru", pickText(p), ids(hit)) : tr("otvor {0} díl nemá; otvory: {1} (vypíše je proudění otvory)", pickText(p), ids(all)));
}
/** otvory podle zadání; jediný zbylý otvor je výstup sám */
export function portsOf(c: ChannelRunCmd, all: Opening[]): Port[] {
  const out: Port[] = c.inlets.map((q) => {
    const o = findOpening(all, q.at);
    return { opening: o, flow: q.flow ?? q.speed! * o.area * 1e-6 };
  });
  for (const q of c.outlets) out.push({ opening: findOpening(all, q.at), p: q.p ?? 0 });
  if (!c.outlets.length) {
    const rest = all.filter((o) => !out.some((p) => p.opening.id === o.id));
    if (!rest.length) no(tr("díl nemá druhý otvor, kterým by tekutina odtékala"));
    if (rest.length > 1) no(tr("chybí výstup – vyberte z otvorů {0} (výstup {1})", rest.map((o) => o.id).join(", "), rest[0].id));
    out.push({ opening: rest[0], p: 0 });
  }
  const seen = new Set<number>();
  for (const p of out) {
    if (seen.has(p.opening.id)) no(tr("otvor {0} je zadaný dvakrát", p.opening.id));
    seen.add(p.opening.id);
  }
  return out;
}
/** tekutina; hustota vzduchu podle tlaku na výstupu */
export function mediumFor(c: ChannelRunCmd): Fluid {
  let f: Fluid;
  try {
    f = fluidOf(c.fluid);
  } catch (e) {
    return no((e as Error).message.replace(/^[^:]+: /, ""));
  }
  const p = Math.min(...c.outlets.map((q) => q.p ?? 0), ...(c.outlets.length ? [] : [0]));
  if (p <= -PATM) no(tr("tlak na výstupu je pod vakuem"));
  return f.R ? { ...f, rho: (f.rho * (p + PATM)) / PATM } : f;
}
export function channelReq(c: ChannelRunCmd, f: Fluid, b: Cavity, o: Budget): ChannelReq {
  const ports = portsOf(c, b.openings);
  if (f.R)
    for (const p of ports) {
      const v = p.flow === undefined ? 0 : p.flow / (p.opening.area * 1e-6);
      if (v > 0.3 * soundOf(f)) no(tr("v otvoru {0} by vzduch letěl {1} m/s; výpočet platí jen do 0,3 rychlosti zvuku, kde se vzduch ještě nestlačuje", p.opening.id, Math.round(v)));
    }
  return { tri: b.tri, face: b.face, openings: b.openings, ports, rho: f.rho, mu: f.mu, quality: c.quality, bytes: o.bytes, seconds: o.seconds[c.quality] };
}
export const runChannel = (q: ChannelReq, o: { signal?: AbortSignal; progress?: (part: number) => void } = {}): Promise<ChannelOut> =>
  runApart(q, "channel", () => watched(new Worker(new URL("./channel.worker.ts", import.meta.url), { type: "module" }), "channel"), async (w) => (await import("./job")).channel(q, w), o);
