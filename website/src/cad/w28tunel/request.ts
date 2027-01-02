/**
 * Vlna 28, SI28-04 – společná cesta příkazu `tunel` a okna: vlastnosti tekutiny, povrch dílu nebo sestavy a spuštění výpočtu
 * (v prohlížeči ve vlastním vlákně, v Node přímo).
 */
import { flattenLeaves } from "../asm-flatten";
import { cadLocale, tr } from "../i18n";
import { CadCancelled } from "../kernel-client";
import type { KernelApi } from "../engine/kernel";
import type { CadDoc, ComponentSource, MeshData } from "../types";
import { watched } from "../w28hlaseni/quiet";
import { fluidOf, PATM, soundOf } from "../w28potrubi/fluid";
import type { Quality, TunnelOut, TunnelReq, V3 } from "./job";
import type { TunnelCmd, TunnelFluid } from "./parse";

/** zadání, které spočítat nejde – věta pro uživatele */
export class TunnelInput extends Error {}
export type Medium = { name: string; t?: number; rho: number; mu: number; sound: number; pv?: number; notes: string[] };
export const MACH = 0.3;

export function mediumOf(f: TunnelFluid): Medium {
  if (f.kind === "own") return { name: tr("vlastní tekutina"), rho: f.rho, mu: f.mu, sound: Infinity, notes: [tr("u vlastní tekutiny program nezná rychlost zvuku – hlídejte sami, že proud je pomalejší než 0,3 její hodnoty")] };
  let m;
  try {
    m = fluidOf(f);
  } catch (e) {
    throw new TunnelInput(`${tr("tunel")}: ${(e as Error).message.replace(/^[^:]+: /, "")}`);
  }
  return { name: m.name, t: m.t, rho: m.rho, mu: m.mu, sound: f.kind === "air" ? soundOf(m) : 1480, ...(m.pv !== undefined ? { pv: m.pv } : {}), notes: m.notes };
}
export type Body = { tri: Float32Array; face: Int32Array; /** názvy dílů sestavy podle čísla v `face`; chybí = čísla ploch */ names?: string[] };
type Kernel = Pick<KernelApi, "build" | "asmParts">;

export async function bodyOf(k: Kernel, doc: CadDoc): Promise<Body> {
  if (doc.kind === "draft") throw new TunnelInput(tr("tunel: otevřený dokument je 2D výkres, počítá se model dílu nebo sestava"));
  const out: number[][] = [];
  const face: number[] = [];
  const put = (m: MeshData, at: number[] | null, part: number) => {
    const v = m.vertices;
    const p = (i: number): V3 => (at ? ([0, 1, 2].map((c) => at[c] * v[3 * i] + at[4 + c] * v[3 * i + 1] + at[8 + c] * v[3 * i + 2] + at[12 + c]) as V3) : [v[3 * i], v[3 * i + 1], v[3 * i + 2]]);
    const flip = at ? at[0] * (at[5] * at[10] - at[6] * at[9]) - at[4] * (at[1] * at[10] - at[2] * at[9]) + at[8] * (at[1] * at[6] - at[2] * at[5]) < 0 : false;
    const add = (from: number, to: number, f: number) => {
      for (let i = from; i < to; i += 3) {
        const [a, b, c] = [m.triangles[i], m.triangles[i + 1], m.triangles[i + 2]];
        out.push([...p(a), ...p(flip ? c : b), ...p(flip ? b : c)]);
        face.push(f);
      }
    };
    if (part >= 0) add(0, m.triangles.length, part);
    else for (let g = 0; g < m.faceGroups.length; g += 3) add(m.faceGroups[g], m.faceGroups[g] + m.faceGroups[g + 1], m.faceGroups[g + 2]);
  };
  let names: string[] | undefined;
  if (doc.kind === "assembly") {
    const leaves = flattenLeaves(doc).filter((l) => !l.hidden);
    const need = new Map<string, ComponentSource>();
    for (const l of leaves) if (!l.coil) need.set(l.key, l.comp.source);
    const got = new Map<string, MeshData | null>();
    if (need.size) for (const r of await k.asmParts([...need].map(([key, source]) => ({ key, source })))) got.set(r.key, r.result.mesh);
    names = leaves.map((l) => l.path[l.path.length - 1] ?? l.id);
    leaves.forEach((l, i) => {
      const m = l.coil?.mesh ?? got.get(l.key);
      if (!m) throw new TunnelInput(tr("tunel: díl „{0}“ se nepodařilo postavit – bez něj by výsledek neplatil", names![i]));
      put(m, l.matrix, i);
    });
  } else {
    const m = (await k.build(doc)).mesh;
    if (m) put(m, null, -1);
  }
  if (!out.length) throw new TunnelInput(tr("tunel: díl je prázdný, není co obtékat"));
  const tri = new Float32Array(out.length * 9);
  out.forEach((t, i) => tri.set(t, 9 * i));
  return { tri, face: Int32Array.from(face), ...(names ? { names } : {}) };
}

/** pevný strop paměti a času [s] podle jemnosti; telefon má přísnější */
export type Budget = { bytes: number; seconds: Record<Quality, number> };
export const DESK: Budget = { bytes: 520e6, seconds: { quick: 180, normal: 420, fine: 900 } };
/**
 * Rozpočet počítače oříznutý na čas, který běhu zbývá (`mcad run --timeout 180`): raději výsledek s větší nejistotou
 * než zabitý běh bez výsledku. Desetina a 5 s zůstává na obrázek a uložení.
 */
export function deskFor(until: number | undefined, now = Date.now()): Budget {
  if (until === undefined) return DESK;
  const most = Math.max(15, 0.9 * ((until - now) / 1000) - 5);
  const cut = (v: number) => Math.min(v, most);
  return { ...DESK, seconds: { quick: cut(DESK.seconds.quick), normal: cut(DESK.seconds.normal), fine: cut(DESK.seconds.fine) } };
}
export const PHONE: Budget = { bytes: 170e6, seconds: { quick: 120, normal: 240, fine: 360 } };

export function tunnelReq(c: TunnelCmd, m: Medium, b: Body, o: Budget): TunnelReq {
  const mach = c.speed / m.sound;
  const n = (v: number, d: number) => v.toLocaleString(cadLocale(), { maximumFractionDigits: d });
  if (mach > MACH)
    throw new TunnelInput(tr("tunel: {0} m/s je {1} rychlosti zvuku; výpočet platí jen do {2} ({3} m/s), kde se tekutina ještě nestlačuje – při vyšší rychlosti by odpor i tlak vyšly špatně", n(c.speed, 0), n(mach, 2), n(MACH, 1), n(MACH * m.sound, 0)));
  return { tri: b.tri, face: b.face, dir: c.dir, up: c.up ?? [0, 0, 1], speed: c.speed, rho: m.rho, mu: m.mu, ...(c.area ? { area: c.area * 1e6 } : {}), ...(c.length ? { length: c.length * 1000 } : {}), quality: c.quality, bytes: o.bytes, seconds: o.seconds[c.quality] };
}

/** zprávy vlákna výpočtu */
export type Say<R> = { part: number } | { out: R } | { error: string };
/** výpočet; v prohlížeči ve vlákně, které zrušení ukončí i s pamětí, v Node přímo */
export async function runApart<Q, R>(q: Q, name: string, make: () => Worker, here: (w: { check: () => void; progress?: (part: number) => void }) => Promise<R>, o: { signal?: AbortSignal; progress?: (part: number) => void }): Promise<R> {
  const stop = () => {
    if (o.signal?.aborted) throw new CadCancelled();
  };
  stop();
  if (typeof Worker === "undefined" || typeof window === "undefined") return here({ check: stop, progress: o.progress });
  const w = make();
  const abort = new AbortController();
  try {
    return await new Promise<R>((ok, no) => {
      o.signal?.addEventListener("abort", () => no(new CadCancelled()), { signal: abort.signal });
      w.onmessage = (e: MessageEvent<Say<R>>) => {
        const d = e.data;
        if ("part" in d) o.progress?.(d.part);
        else if ("out" in d) ok(d.out);
        else if ("error" in d) no(new Error(d.error));
      };
      w.onerror = (e) => no(new Error(e.message || `${name} worker`));
      w.postMessage(q);
    });
  } finally {
    abort.abort();
    w.terminate();
  }
}
export const runTunnel = (q: TunnelReq, o: { signal?: AbortSignal; progress?: (part: number) => void } = {}): Promise<TunnelOut> =>
  runApart(q, "tunnel", () => watched(new Worker(new URL("./tunnel.worker.ts", import.meta.url), { type: "module" }), "tunnel"), async (w) => (await import("./job")).tunnel(q, w), o);
/** přetlak v místě [Pa] ze součinitele tlaku */
export const paOf = (cp: number, m: Medium, speed: number): number => 0.5 * m.rho * speed * speed * cp;
export { PATM };
