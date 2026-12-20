/**
 * Vlna 25 kolo 19 (stopa pravda, N19-15, P0): přesné měření má u TÉŽE revize přednost před odhadem ze sítě.
 *
 * Nález: `měřit těleso` po přesné kontrole dalo 430 × 430 × 168,59 mm / 5071,743 cm³ (přesně z B-rep), následný `stav` téže
 * revize 429,81 × 429,91 / 5073,46 cm³ (objem a obálka ze sítě velkého tělesa – `metrics.approx`) se značkou `vcheck=exact`,
 * která patří k PLATNOSTI, ne k rozměrům. Agent nevěděl, kterému číslu věřit.
 *
 * Teď:
 *  - `měřit těleso` (díl, ne komponenta) uloží změřenou obálku, objem a plochu k otisku geometrie (`geometrySig`) a revizi;
 *  - `stav` téže geometrie ukáže přesné hodnoty (obálka, objem, hmotnost) a strojově metodu a revizi každé veličiny:
 *    `V.src=exact:r·… bbox.src=exact:r·…`; odhad ze sítě má vlastní značku `V.src=mesh:r·… bbox.src=mesh:r·…`;
 *  - změna geometrie měření zneplatní (jiný otisk → zpět na výsledek stavby; `measure.stale=1` řekne result-key.ts).
 * Díl bez přesného měření a bez odhadu ze sítě se nemění (žádné nové klíče – zlaté snímky beze změny).
 */
import { tr } from "../i18n";
import type { MeasureBody } from "../measure";
import type { BuildResult, CadDoc, Vec3 } from "../types";
import { geometrySig, modelRev } from "../engine/result-key";
import type { Workspace } from "../engine/workspace";

type Exact = { sig: string; rev: string; bbox: [Vec3, Vec3]; volume: number; area: number };
const stores = new WeakMap<object, Map<string, Exact>>();

/** zapamatuje přesné měření tělesa dílu k otisku geometrie */
export function noteExactMeasure(ws: Workspace, key: string, doc: CadDoc, b: MeasureBody): void {
  if ((doc.kind ?? "part") !== "part" || !(b.volume > 0)) return;
  let m = stores.get(ws.asm);
  if (!m) stores.set(ws.asm, (m = new Map()));
  m.set(key, { sig: geometrySig(doc), rev: modelRev(doc), bbox: [[...b.bbox[0]], [...b.bbox[1]]], volume: b.volume, area: b.area });
}

/** přesné měření pro NYNĚJŠÍ geometrii, jinak undefined */
export function exactMeasureOf(ws: Workspace, key: string, doc: CadDoc): Exact | undefined {
  const e = stores.get(ws.asm)?.get(key);
  return e && e.sig === geometrySig(doc) ? e : undefined;
}

export type MeasureSrc = { method: "exact" | "mesh"; rev: string } | null;

/** výsledek stavby s přesnými rozměry téže geometrie (přednost před odhadem ze sítě) + zdroj veličin */
export function withExactMeasure(ws: Workspace, key: string, doc: CadDoc, res: BuildResult | null): { res: BuildResult | null; src: MeasureSrc } {
  if (!res?.metrics || (doc.kind ?? "part") !== "part") return { res, src: null };
  const e = exactMeasureOf(ws, key, doc);
  if (e) return { res: { ...res, metrics: { ...res.metrics, bbox: e.bbox, volume: e.volume, area: e.area, approx: false } }, src: { method: "exact", rev: e.rev } };
  return { res, src: res.metrics.approx ? { method: "mesh", rev: modelRev(doc) } : null };
}

/** strojové klíče zdroje veličin pro `stav` („“ = bez přesného měření i bez odhadu) */
export const measureSrcKv = (src: MeasureSrc): string => (src ? `V.src=${src.method}:${src.rev} bbox.src=${src.method}:${src.rev}` : "");

/** věta do lidského výpisu `stav` */
export const measureSrcText = (src: MeasureSrc): string =>
  !src ? "" : src.method === "exact" ? tr("Rozměry a objem: přesné měření (měřit těleso) revize {0} – má přednost před odhadem ze sítě", src.rev) : tr("Rozměry a objem: odhad ze sítě (revize {0}) – přesně: měřit těleso", src.rev);
