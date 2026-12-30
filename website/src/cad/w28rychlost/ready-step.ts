/**
 * Vlna 28 (VE28-08): hotový konec stavby samostatného dílu ze souboru. Těžký díl se po otevření stavěl celý znovu (skříň turbíny
 * přes minutu), i když soubor jeho přesné těleso nesl. Vedle tělesa se proto uloží i to, co stavba potřebuje, aby na něj šlo navázat
 * (vyřešené skici a roviny, stav prvků), a stavba začne tímto stavem jako kterýmkoli jiným ze své mezipaměti.
 *
 * Platí jen pro přesně tentýž postup (celý text prvků, proměnných i materiálu, ne jen otisk). Nástrojová tělesa prvků se neukládají:
 * nový prvek, který je potřebuje (pole, zrcadlení, rozšíření), i úprava uvnitř historie stavějí díl z postupu jako dřív.
 */
import type { Shape3D } from "replicad";
import type { Checkpoint } from "../build";
import type { CadDoc, Feature } from "../types";

/** stav stavby bez těles; `key` = na čem všem závisí */
type StepData = Omit<Checkpoint, "body" | "others" | "tools" | "ready" | "features"> & { key: string; /** prvky, které stavba proti dokumentu doplnila (pořadí, prvek) */ changed: [number, Feature][] };

/** nastaví jádro sestav, které uložená tělesa drží; bez něj se staví z postupu */
export const readyStep: { of: ((input: CadDoc, docKey: string, keys: string[], features: Feature[]) => Promise<Checkpoint | null>) | null } = { of: null };
const NEEDS_TOOLS = new Set<string>(["pattern", "mirror", "ext"]);
/** jde na uložený stav navázat prvky `next`? */
export const canFollow = (next: readonly Feature[]): boolean => next.every((f) => f.suppressed || !NEEDS_TOOLS.has(f.type));
export const stepKey = (docKey: string, keys: readonly string[]): string => `${docKey}\n${keys.join("\n")}`;

/** zápis konce stavby; null = víc těles, nález u prvku, nebo číslo, které zápis neunese */
export function packStep(docKey: string, keys: readonly string[], p: Checkpoint | undefined): string | null {
  if (!p?.body || p.ready || p.n !== keys.length || p.others.length || p.status.length !== p.n || p.status.some((s) => !s.ok || s.warning)) return null;
  const { body: _b, others: _o, tools: _t, ready: _r, features, ...rest } = p;
  void [_b, _o, _t, _r];
  const changed = features.map((f, i): [number, Feature] => [i, f]).filter(([i, f]) => JSON.stringify(f) !== keys[i]);
  const data: StepData = { ...rest, key: stepKey(docKey, keys), changed };
  let whole = true;
  const text = JSON.stringify(data, (_, v: unknown) => (typeof v === "number" && !Number.isFinite(v) ? (whole = false) : v));
  return whole ? text : null;
}

/** uložený stav jako bod mezipaměti stavby; null = patří jinému postupu */
export function openStep(text: string, docKey: string, keys: readonly string[], features: readonly Feature[], body: Shape3D): Checkpoint | null {
  const { key, changed, ...rest } = JSON.parse(text) as StepData;
  if (key !== stepKey(docKey, keys) || rest.n !== keys.length) return null;
  const all = features.slice(0, rest.n);
  for (const [i, f] of changed) all[i] = f;
  return { ...rest, body, others: [], tools: [], features: all, ready: true };
}
