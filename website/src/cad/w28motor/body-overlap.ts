/**
 * KT28-16: tělesa jednoho dílu nesmějí sahat do sebe. Kontrola kolizí porovnává díly sestavy mezi sebou, takže dvě tělesa
 * zaříznutá do sebe uvnitř dílu dřív nikdo neohlásil – objem a hmotnost se přitom v průniku počítaly dvakrát.
 *
 * Výsledek je ⚠ u prvku, který těleso založil: vidí ho člověk v historii i agent v protokolu. Pouhý dotyk (průnik tenčí
 * než výchozí tolerance dotyku) se nehlásí. Tělesa z jednoho prvku (import, pole) se mezi sebou neporovnávají.
 */
import * as r from "replicad";
import { areaOf, volumeOf } from "./spline-mass";
import { CLASH_TOUCH_TOL } from "../clash-rules";
import { tr } from "../i18n";
import type { Feature, FeatureStatus, Vec3 } from "../types";
import { noteBug } from "../w28hlaseni/quiet";

type Shape = r.Shape3D;
export type Body = { name: string; shape: Shape };
export type BodyOverlap = { a: string; b: string; volume: number; depth: number };
/** nejdelší doba kontroly při jedné stavbě; zbytek dvojic se ohlásí jako nezkontrolovaný */
const BUDGET_MS = 2000;

const fmt = (v: number) => (v >= 100 ? v.toFixed(0) : v.toFixed(v >= 1 ? 1 : 3)).replace(".", ",");

/** výsledek dvojice platí, dokud se nezmění ani jedno těleso (stavba po úpravě jiného prvku je nepočítá znovu) */
const memo = new Map<string, { volume: number; depth: number } | null>();
const MEMO_MAX = 400;

function pair(a: Shape, b: Shape): { volume: number; depth: number } | null {
  let x: Shape | null = null;
  try {
    x = a.intersect(b);
    const volume = Math.abs(volumeOf(x));
    if (!(volume > 1e-6)) return null;
    const area = areaOf(x);
    return { volume, depth: area > 0 ? (2 * volume) / area : 0 };
  } finally {
    x?.delete();
  }
}

type Meas = { box: [Vec3, Vec3]; key: string };
const measure = (s: Shape): Meas => {
  const box = s.boundingBox.bounds as [Vec3, Vec3];
  return { box, key: [s.faces.length, s.edges.length, volumeOf(s).toPrecision(12), areaOf(s).toPrecision(12), ...box.flat().map((v) => v.toFixed(5))].join(",") };
};
const deep = (a: Meas, b: Meas) => [0, 1, 2].every((k) => Math.min(a.box[1][k], b.box[1][k]) - Math.max(a.box[0][k], b.box[0][k]) > CLASH_TOUCH_TOL);

export function bodyOverlaps(bodies: readonly Body[], budgetMs = BUDGET_MS): { overlaps: BodyOverlap[]; unchecked: number } {
  const overlaps: BodyOverlap[] = [];
  let unchecked = 0;
  if (bodies.length < 2) return { overlaps, unchecked };
  const until = Date.now() + budgetMs;
  const m = bodies.map((b) => measure(b.shape));
  for (let i = 0; i < bodies.length; i++)
    for (let j = i + 1; j < bodies.length; j++) {
      if (!deep(m[i], m[j])) continue;
      const key = `${m[i].key}|${m[j].key}`;
      let hit = memo.get(key);
      if (hit === undefined) {
        if (Date.now() > until) {
          unchecked++;
          continue;
        }
        try {
          hit = pair(bodies[i].shape, bodies[j].shape);
        } catch (bug0) {
          noteBug(bug0, "body-overlap.pair");
          unchecked++;
          continue;
        }
        if (memo.size >= MEMO_MAX) memo.clear();
        memo.set(key, hit);
      }
      if (hit && hit.depth >= CLASH_TOUCH_TOL) overlaps.push({ a: bodies[i].name, b: bodies[j].name, ...hit });
    }
  return { overlaps, unchecked };
}

/** ⚠ k prvku, který založil mladší z obou těles (jinak k poslednímu postavenému prvku) */
export function flagBodyOverlaps(bodies: readonly Body[], features: readonly Feature[], status: FeatureStatus[], budgetMs?: number): FeatureStatus[] {
  if (bodies.length < 2) return status;
  const { overlaps, unchecked } = bodyOverlaps(bodies, budgetMs);
  if (!overlaps.length && !unchecked) return status;
  const born = (name: string) => features.findIndex((f) => (f as { body?: string }).body === name || (f as { nameB?: string }).nameB === name);
  const lastOk = () => status.map((s, i) => (s.ok && !s.suppressed ? i : -1)).reduce((a, b) => Math.max(a, b), -1);
  const out = status.map((s) => ({ ...s }));
  const add = (id: string | undefined, text: string) => {
    const s = out.find((x) => x.id === id && x.ok) ?? out[lastOk()];
    if (s) s.warning = s.warning ? `${s.warning} · ${text}` : text;
  };
  for (const o of overlaps) {
    const at = Math.max(born(o.a), born(o.b));
    add(features[at]?.id, tr("tělesa „{0}“ a „{1}“ v dílu sahají do sebe (společný objem {2} mm³, hloubka asi {3} mm) – objem a hmotnost se tam počítají dvakrát; tělesa spoj, jedno od druhého odečti, nebo posuň", o.a, o.b, fmt(o.volume), fmt(o.depth)));
  }
  if (unchecked) add(undefined, tr("překryv těles uvnitř dílu není ověřen u {0} dvojic (příliš složité)", unchecked));
  return out;
}
