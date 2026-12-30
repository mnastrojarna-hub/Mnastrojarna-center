/**
 * KT28-07: co drží pružinu v nynější délce. NASTAVENÁ poloha = délku určují vazby (Vzdálenost, Zámek, ukotvení) a síla je jejich
 * reakce; ROVNOVÁHA = díl se smí po ose pružiny hýbat a stojí tam, kde se síly vyrovnají (proti jiné pružině), nebo kde ho pružina
 * přitlačí na doraz (mez vazby, délka na doraz). Poloha volného dílu mimo rovnováhu se pozná zkušební rovnováhou.
 * Rozhoduje gradient délky pružiny v nulovém prostoru vazeb – tytéž rovnice jako řešič a `sestava volnosti`. Polohy se nemění.
 */
import { fmt } from "../agent-asm";
import { geoProvider, type AsmEnv } from "../asm-agent";
import { studyDoc } from "../asm-agent-kin";
import { springComps, springStates } from "../asm-spring";
import { tr } from "../i18n";
import { equilibrate } from "../mates-static";
import { hasFixedMate, kinCluster, kinCtx, mateLost, MATE_LABEL, memoGeo, type GeoProvider } from "../mates";
import { initMate, pivotOf, poseOf } from "../mates-kin";
import { isLimitMate, limitGap, springTerms } from "../motion-quasi";
import type { CadDoc, Mate } from "../types";
import { nudge, nullSpace, rows } from "../w26m1/volnosti";

/**
 * `set` délku drží vazby · `stop` rovnováha na dorazu (`at` = názvy dorazů) · `balance` rovnováha volného dílu · `off` volný díl mimo
 * rovnováhu (`to` = délka v rovnováze) · `loose` pružina netlačí · `unknown` skupina je na rozbor moc velká nebo chybí geometrie
 */
export type SpringHold = { kind: "set" | "stop" | "balance" | "off" | "loose" | "unknown"; at?: string[]; to?: { length: number; force?: number } };

/** největší skupina svázaných dílů pro rozbor (matice 6n × rovnice) */
const MAX = 60;
const H = 1e-3;
const EPS = 1e-4;

const labelOf = (m: Mate) => m.name ?? tr(MATE_LABEL[m.type]);

/** co drží pružiny `ids` (výchozí všechny) v polohách dokumentu */
export function springHolds(doc: CadDoc, geo0: GeoProvider, ids?: ReadonlySet<string>): Map<string, SpringHold> {
  const out = new Map<string, SpringHold>();
  const geo = memoGeo(geo0);
  const comps = doc.components ?? [];
  const pinned = (id: string) => !!comps.find((c) => c.id === id)?.fixed || hasFixedMate(doc, id);
  const anyFixed = comps.some((c) => pinned(c.id));
  const isFixed = (id: string) => pinned(id) || (!anyFixed && comps[0]?.id === id);
  const poses = new Map(comps.map((c) => [c.id, poseOf(c.placement)] as const));
  const ctx = kinCtx(poses, geo);
  const mates = (doc.mates ?? []).filter((m) => !m.suppressed && !mateLost(m)).map((m) => initMate(m, ctx));
  const states = new Map(springStates(doc, geo0).map((s) => [s.id, s] as const));
  const terms = springTerms(doc, ctx);
  const free: string[] = [];
  for (const sp of terms) {
    if (ids && !ids.has(sp.id)) continue;
    const st = states.get(sp.id);
    if (!st) {
      out.set(sp.id, { kind: "unknown" });
      continue;
    }
    if (st.length >= st.free - EPS) {
      out.set(sp.id, { kind: "loose" });
      continue;
    }
    const seeds = [...sp.seats, sp.id].filter((id) => !isFixed(id));
    const { vars, mates: own } = kinCluster(mates, new Set(seeds), isFixed);
    // bez geometrie některé vazby by díl vypadal volnější, než je
    if (vars.length > MAX || own.some((m) => !rows(m, ctx))) {
      out.set(sp.id, { kind: "unknown" });
      continue;
    }
    // dorazy, na kterých díly právě stojí: meze vazeb a délka na doraz jiných pružin i této
    const stops: { name: string; f: () => number }[] = [];
    for (const m of own.filter(isLimitMate)) {
      const x = limitGap(m, ctx);
      const tol = x?.unit === "°" ? 1e-2 : H;
      if (x && ((x.min !== undefined && Math.abs(x.g - x.min) < tol) || (x.max !== undefined && Math.abs(x.g - x.max) < tol))) stops.push({ name: `„${labelOf(m)}“`, f: () => limitGap(m, ctx)?.g ?? 0 });
    }
    for (const t of terms) if (t.solid !== undefined && Math.abs((t.seat() ?? Infinity) - t.solid) < H) stops.push({ name: tr("délka na doraz „{0}“", t.name), f: () => t.seat() ?? 0 });
    const eq = own.filter((m) => rows(m, ctx)?.length);
    const f = () => [sp.seat() ?? 0, ...stops.map((s) => s.f()), ...eq.flatMap((m) => rows(m, ctx) ?? [])];
    const cols: number[][] = [];
    for (const id of vars) {
      const P0 = poses.get(id)!;
      const pivot = pivotOf(id, own, ctx);
      for (let k = 0; k < 6; k++) {
        poses.set(id, nudge(P0, pivot, k, H));
        const p = f();
        poses.set(id, nudge(P0, pivot, k, -H));
        const m = f();
        poses.set(id, P0);
        cols.push(p.map((v, i) => (v - m[i]) / (2 * H)));
      }
    }
    const row = (i: number) => cols.map((c) => c[i] ?? 0);
    const nRows = cols[0]?.length ?? 0;
    const unit = (r: number[]) => {
      const s = Math.hypot(...r);
      return s > 1e-9 ? r.map((x) => x / s) : r;
    };
    const J = Array.from({ length: Math.max(0, nRows - 1 - stops.length) }, (_, i) => unit(row(i + 1 + stops.length)));
    /** největší změna veličiny `g` pohybem, který rovnice `A` dovolí */
    const moves = (A: number[][], g: number[]) => Math.max(0, ...nullSpace(A, cols.length).map((v) => Math.abs(v.reduce((s, x, i) => s + x * g[i], 0)) / (Math.hypot(...v) || 1)));
    const g = row(0);
    if (!cols.length || moves(J, g) < EPS) {
      out.set(sp.id, { kind: "set" });
      continue;
    }
    const at = stops.map((s, i) => ({ name: s.name, g: unit(row(i + 1)) }));
    const live = at.filter((s) => moves(J, s.g) > EPS);
    const held = live.length > 0 && moves([...J, ...live.map((s) => s.g)], g) < EPS;
    // z dorazů jen ty, které délku skutečně drží (bez nich by se pružina pohnula)
    out.set(sp.id, held ? { kind: "stop", at: live.filter((s) => live.length === 1 || moves([...J, ...live.filter((x) => x !== s).map((x) => x.g)], g) > EPS || moves([...J, s.g], g) < EPS).map((s) => s.name) } : { kind: "balance" });
    free.push(sp.id);
  }
  if (!free.length) return out;
  // zkušební rovnováha: pohnul by se volný díl jinam?
  const eq = equilibrate(doc, geo0, doc.mates ?? [], comps);
  if (!eq.size) return out;
  const moved = new Map(springStates({ ...doc, components: comps.map((c) => (eq.has(c.id) ? { ...c, placement: eq.get(c.id)! } : c)) }, geo0).map((s) => [s.id, s] as const));
  for (const id of free) {
    const a = states.get(id)!;
    const b = moved.get(id);
    if (b && Math.abs(b.length - a.length) > 0.01) out.set(id, { kind: "off", to: { length: b.length, ...(b.force !== undefined ? { force: b.force } : {}) } });
  }
  return out;
}

/** věta o tom, co pružinu drží; prázdná = nejde určit */
export function holdText(h: SpringHold | undefined): string {
  switch (h?.kind) {
    case "set":
      return tr("nastavená poloha – délku drží vazby, síla pružiny je jejich zatížení");
    case "stop":
      return tr("rovnováha – pružina tlačí díl na doraz {0}", (h.at ?? []).join(", "));
    case "balance":
      return tr("rovnováha – díl je po ose pružiny volný a síly se vyrovnaly");
    case "off":
      return h.to?.force !== undefined ? tr("nastavená poloha mimo rovnováhu – volný díl by pružina posunula na délku {0} mm ({1} N)", fmt(h.to.length, 3), fmt(h.to.force, 1)) : tr("nastavená poloha mimo rovnováhu – volný díl by pružina posunula na délku {0} mm", fmt(h.to?.length ?? 0, 3));
    case "loose":
      return tr("pružina netlačí");
    default:
      return "";
  }
}
/** dovětek „ · rovnováha – …“ za řádek pružiny */
export const holdLine = (h: SpringHold | undefined): string => {
  const t = holdText(h);
  return t ? ` · ${t}` : "";
};

/** co drží pružiny, po načtení geometrie všech vazeb (příkaz i panel) */
export async function springHoldsOf(doc: CadDoc, env: AsmEnv, ids?: ReadonlySet<string>): Promise<Map<string, SpringHold>> {
  if (!springComps(doc).length) return new Map();
  const ready = await studyDoc(doc, env);
  return springHolds(ready, geoProvider(ready, env), ids);
}
