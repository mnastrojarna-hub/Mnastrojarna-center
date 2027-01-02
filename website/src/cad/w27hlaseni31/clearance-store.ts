/**
 * Vlna 27: vzdálenosti a dráhy spojité kontroly pohybu z výstupní složky. Přerušená kontrola mezi polohami tak při novém spuštění
 * nepočítá jádrem nic, co už bylo hotové – prokázané i neprokázané úseky vyjdou z uložených čísel stejně. Klíč nese obsah obou
 * komponent, jejich polohy a zadání dotazu.
 */
import { hashPair, rotMatrix } from "../assembly";
import type { ClrReq, ClrRes, ClrSpin } from "../clearance-types";
import type { AsmComponent, ComponentSource, Placement } from "../types";
import { stablePartKey } from "../w26pohyb/part-key";

export type ClearanceStore = { load(): Record<string, unknown>; append(fresh: Record<string, unknown>): void };
type Ask = (req: ClrReq) => Promise<ClrRes>;

const sha = (s: string) => `${hashPair(s).map((v) => v.toString(36)).join("")}${s.length.toString(36)}`;
/** JSON neumí ∞ a NaN (vůle bez tělesa, průchod dráhou) */
const pack = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === "number" && !Number.isFinite(x) ? `#${x}` : x)));
const unpack = <T>(v: unknown): T => JSON.parse(JSON.stringify(v), (_k, x) => (typeof x === "string" && /^#(?:-?Infinity|NaN)$/.test(x) ? Number(x.slice(1)) : x)) as T;
const pl = (p: Placement) => [...rotMatrix(p.rotation), ...p.position].map((v) => Math.round(v * 1e9)).join(",");

/** `clearance` jádra s úložištěm; `count.seeded` sčítá převzaté výsledky */
export function storedClearance(ask: Ask, store: ClearanceStore, count: { seeded: number }): Ask {
  let old: Record<string, unknown> | null = null;
  const srcKeys = new WeakMap<ComponentSource, string>();
  const srcKey = (s: ComponentSource): string => {
    let k = srcKeys.get(s);
    if (!k) srcKeys.set(s, (k = s.kind === "part" ? stablePartKey(s.doc) : sha(JSON.stringify(s))));
    return k;
  };
  const rest = (c: AsmComponent) => {
    // bez údajů, které tvar nemění (v každém běhu skriptu jsou jiné)
    const { id: _i, placement: _p, name: _n, origin: _o, fixed: _f, source, ...x } = c;
    return `${srcKey(source)}${sha(JSON.stringify(x))}`;
  };
  return async (req) => {
    old ??= store.load();
    const comps = new Map((req.doc.components ?? []).map((c) => [c.id, c] as const));
    const parts = new Map<string, string>();
    const part = (id: string) => {
      let k = parts.get(id);
      const c = comps.get(id);
      if (k === undefined) parts.set(id, (k = c && !c.hidden ? rest(c) : "-"));
      return k;
    };
    const at = (id: string, pose: number) => pl((pose > 0 ? req.poses?.[pose - 1]?.[id] : undefined) ?? comps.get(id)?.placement ?? { position: [0, 0, 0], rotation: [0, 0, 0] });
    const pair = (q: { a: string; b: string }) => `${part(q.a)}|${part(q.b)}`;
    const out: ClrRes = {};
    const miss: ClrReq = { doc: req.doc, ...(req.poses ? { poses: req.poses } : {}) };
    const fresh: Record<string, unknown> = {};
    const todo: ((r: ClrRes) => void)[] = [];
    let need = false;
    // cesta listu začíná id komponenty – to je v každém běhu skriptu jiné
    const paths = <T extends { aPath?: string[]; bPath?: string[] }>(v: T, q: { a: string; b: string }): T => ({ ...v, ...(v.aPath ? { aPath: [q.a, ...v.aPath.slice(1)] } : {}), ...(v.bPath ? { bPath: [q.b, ...v.bPath.slice(1)] } : {}) });
    const list = <Q extends { a: string; b: string }, R extends { aPath?: string[]; bPath?: string[] }>(qs: Q[], key: (q: Q) => string, put: (qs: Q[]) => void, got: (r: ClrRes) => R[] | undefined, set: (v: R[]) => void) => {
      const keys = qs.map(key);
      const res: (R | undefined)[] = keys.map((k, i) => (old![k] === undefined ? undefined : paths(unpack<R>(old![k]), qs[i])));
      const idx = res.flatMap((v, i) => (v ? [] : [i]));
      count.seeded += qs.length - idx.length;
      if (idx.length) {
        need = true;
        put(idx.map((i) => qs[i]));
        todo.push((r) => {
          const g = got(r) ?? [];
          idx.forEach((i, j) => {
            if (!g[j]) return;
            res[i] = g[j];
            fresh[keys[i]] = pack(g[j]);
          });
          set(res as R[]);
        });
      } else set(res as R[]);
    };
    const byId = <R,>(what: "local" | "hull" | "revolve") => {
      const ids = req[what];
      if (!ids) return;
      const res: Record<string, R | null> = {};
      const left: string[] = [];
      for (const id of ids) {
        const v = old![`${what}|${part(id)}`];
        if (v === undefined) left.push(id);
        else res[id] = v === null ? null : unpack<R>(v);
      }
      (out as Record<string, unknown>)[what] = res;
      if (!left.length) return;
      need = true;
      miss[what] = left;
      todo.push((r) => {
        for (const id of left) {
          res[id] = ((r as Record<string, Record<string, R | null> | undefined>)[what]?.[id] ?? null) as R | null;
          fresh[`${what}|${part(id)}`] = pack(res[id]);
        }
      });
    };
    byId("local");
    byId("hull");
    byId("revolve");
    if (req.dist) list(req.dist, (q) => sha(`d|${pair(q)}|${at(q.a, q.pose)}|${at(q.b, q.pose)}|${q.cutoff ?? "-"}`), (q) => (miss.dist = q), (r) => r.dist, (v) => (out.dist = v));
    if (req.sweep) list(req.sweep, (q) => sha(`s|${pair(q)}|${[q.from, q.to].flatMap((p) => [at(q.a, p), at(q.b, p)]).join("|")}|${q.cutoff ?? "-"}|${q.touch ? 1 : 0}${q.locate ? 1 : 0}`), (q) => (miss.sweep = q), (r) => r.sweep, (v) => (out.sweep = v));
    if (req.spin) list(req.spin, (q) => sha(`o|${pair(q)}|${[q.axis.a, q.axis.ua, q.axis.b, q.axis.ub, [q.at]].flat().map((v) => Math.round(v * 1e5)).join(",")}`), (q) => (miss.spin = q), (r) => r.spin as (ClrSpin & { aPath?: string[]; bPath?: string[] })[] | undefined, (v) => (out.spin = v));
    if (need) {
      const r = await ask(miss);
      for (const f of todo) f(r);
      store.append(fresh);
    }
    return out;
  };
}
