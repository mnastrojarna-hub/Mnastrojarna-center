/**
 * ZV28-09: prvek, který se nepostavil (zaoblení, sražení, skořepina) nebo těleso nezasáhl (odečtení, průnik mimo). Největší
 * hodnota a hrany, které překážejí, se najdou skutečnými stavbami – rada, která neprošla stavbou, se nevydá.
 */
import { tr } from "../i18n";
import type { BuildResult, CadDoc, Feature, Vec3 } from "../types";

export type FeatureAdvice = {
  feature: string;
  cause: "value" | "edges" | "cross" | "miss";
  /** parametr, zadaná hodnota, největší ověřená hodnota (null = ani nejmenší zkoušená neprošla), krok hledání */
  param?: "radius" | "distance" | "thickness";
  value?: number;
  max?: number | null;
  step?: number;
  /** hrany (od 1), které s touto hodnotou samy neprojdou, se středem */
  edges?: { no: number; at: Vec3 }[];
  /** ostatní hrany s touto hodnotou projdou (ověřeno stavbou) */
  restOk?: boolean;
  /** nástroj mimo těleso: mezera a osa */
  gap?: { axis: 0 | 1 | 2; dist: number };
  at?: Vec3;
  /** příkazy, po kterých se prvek postaví (každý ověřený stavbou) */
  cmds: string[];
  /** tytéž opravy jako změna prvku (okno) */
  patches: Partial<Feature>[];
  /** hledání skončilo časem – neúplné */
  cut?: true;
  ms: number;
  builds: number;
};
export type AdviceKernel = {
  build(doc: CadDoc): Promise<BuildResult>;
  topology(doc: CadDoc): Promise<{ edges: { index: number; center?: Vec3 }[]; bbox: [Vec3, Vec3] } | null>;
};

const r6 = (v: number) => Math.round(v * 1e6) / 1e6 + 0;
const PARAM = { fillet: "radius", chamfer: "distance", shell: "thickness" } as const;
/** krok hledání podle velikosti hodnoty: 0,01 / 0,1 / 0,5 mm */
const stepOf = (v: number) => (v >= 10 ? 0.5 : v >= 1 ? 0.1 : 0.01);
const q = (name: string) => `"${name.replace(/"/g, "'")}"`;

/** umí k tomuto prvku poradit? (levná otázka před hledáním) */
export function canAdvise(f: Feature, err: { error?: string; warning?: string }): boolean {
  if (f.type === "fillet" || f.type === "chamfer") return !f.kind || f.kind === "constant" || f.kind === "equal";
  if (f.type === "shell") return f.faces.length > 0 && !f.thicknesses;
  return "position" in f && "mode" in f && (f.mode === "cut" || f.mode === "intersect") && !(f as { positionRef?: unknown }).positionRef && !!(err.error ?? err.warning);
}

export async function featureAdvice(doc: CadDoc, f: Feature, k: AdviceKernel, o: { ms?: number; now?: () => number } = {}): Promise<FeatureAdvice | null> {
  const now = o.now ?? Date.now;
  const t0 = now();
  const limit = t0 + (o.ms ?? 8000);
  const idx = doc.features.findIndex((x) => x.id === f.id);
  if (idx < 0) return null;
  const before = doc.features.slice(0, idx);
  let builds = 0;
  let cut = false;
  /** postaví díl jen po tento prvek; platný = bez chyby i bez výhrady */
  const ok = async (g: Feature): Promise<boolean> => {
    if (now() > limit) return ((cut = true), false);
    builds++;
    const s = (await k.build({ ...doc, features: [...before, g] })).status.find((x) => x.id === g.id);
    return !!s?.ok && !s.warning;
  };
  const done = (a: Omit<FeatureAdvice, "feature" | "ms" | "builds">): FeatureAdvice => ({ feature: f.name, ...a, ...(cut ? { cut: true as const } : {}), ms: Math.round(now() - t0), builds });

  if (f.type !== "fillet" && f.type !== "chamfer" && f.type !== "shell") return miss(doc, f, before, k, ok, done);

  const param = PARAM[f.type];
  const value = (f as unknown as Record<string, number>)[param];
  if (!(value > 0)) return null;
  const withV = (v: number): Feature => ({ ...f, [param]: v }) as Feature;
  if (await ok(f)) return null; // chyba je jinde (navazující prvek, výhrada jiného druhu)
  const step = stepOf(value);
  // největší násobek kroku, který projde; stavba roste s hodnotou jen zhruba, proto se bere poslední skutečně postavená
  let lo = 0;
  let hi = Math.ceil(value / step - 1e-9);
  while (hi - lo > 1 && !cut) {
    const m = Math.floor((lo + hi) / 2);
    if (await ok(withV(r6(m * step)))) lo = m;
    else hi = m;
  }
  const max = lo ? r6(lo * step) : null;
  const cmds = max ? [`upravit ${q(f.name)} ${param}=${max}`] : [];
  const patches = max ? [{ [param]: max } as Partial<Feature>] : [];
  if (f.type === "shell") return done({ cause: "value", param, value, max, step, cmds, patches });

  const topo = await k.topology({ ...doc, features: before });
  const all = f.edges === "all" ? (topo?.edges ?? []).map((e) => e.index) : f.edges;
  // půlením najde hrany, které s touto hodnotou neprojdou ani samy
  const bad: number[] = [];
  const only = (edges: number[]): Feature => ({ ...f, edges, edgeSigs: undefined }) as Feature;
  const split = async (l: number[]): Promise<void> => {
    if (!l.length || cut || builds > 48 || (await ok(only(l)))) return;
    if (cut) return;
    if (l.length === 1) return void bad.push(l[0]);
    const h = l.length >> 1;
    await split(l.slice(0, h));
    await split(l.slice(h));
  };
  if (all.length > 1) await split(all);
  const rest = all.filter((e) => !bad.includes(e));
  const restOk = bad.length > 0 && rest.length > 0 && !cut && (await ok(only(rest)));
  if (restOk) {
    cmds.push(`upravit ${q(f.name)} edges=${rest.map((e) => `E${e + 1}`).join(";")}`);
    patches.push({ edges: rest, edgeSigs: undefined } as Partial<Feature>);
  }
  // každá hrana zvlášť projde, dohromady ne: nejmenší začátek seznamu, který selže, a k jeho poslední hraně nejbližší další
  let cross: number[] = [];
  if (all.length > 1 && !bad.length && !cut) {
    const firstBad = async (len: number, part: (i: number) => number[]): Promise<number> => {
      let [a, b] = [1, len];
      while (b - a > 1 && !cut) {
        const m = (a + b) >> 1;
        if (await ok(only(part(m)))) a = m;
        else b = m;
      }
      return b;
    };
    const k = await firstBad(all.length, (i) => all.slice(0, i));
    const j = k - (await firstBad(k, (i) => all.slice(k - i, k)));
    const pair = [all[j], all[k - 1]];
    if (!cut && pair[0] !== pair[1] && !(await ok(only(pair)))) cross = pair;
  }
  const mid = (e: number): Vec3 | undefined => topo?.edges.find((x) => x.index === e)?.center;
  const edges = (bad.length ? bad : cross.length ? cross : all.length === 1 ? all : []).flatMap((e) => {
    const at = mid(e);
    return at ? [{ no: e + 1, at: at.map(r6) as Vec3 }] : [];
  });
  return done({ cause: bad.length ? "edges" : cross.length ? "cross" : "value", param, value, max, step, ...(edges.length ? { edges, at: edges[0].at } : {}), ...(restOk ? { restOk } : {}), cmds, patches });
}

/** nástroj mimo těleso: o kolik a kam ho posunout, aby se protnuly (přesah polovina menšího rozměru) */
async function miss(doc: CadDoc, f: Feature, before: Feature[], k: AdviceKernel, ok: (g: Feature) => Promise<boolean>, done: (a: Omit<FeatureAdvice, "feature" | "ms" | "builds">) => FeatureAdvice): Promise<FeatureAdvice | null> {
  const p = (f as { position?: Vec3 }).position;
  if (!p) return null;
  const body = (await k.topology({ ...doc, features: before }))?.bbox;
  const tool = (await k.topology({ ...doc, features: [{ ...f, mode: "new" } as Feature] }))?.bbox;
  if (!body || !tool) return null;
  const at = [...p] as Vec3;
  let gap: FeatureAdvice["gap"];
  for (const i of [0, 1, 2] as const) {
    const half = Math.min(body[1][i] - body[0][i], tool[1][i] - tool[0][i]) / 2;
    const d = tool[0][i] >= body[1][i] - 1e-6 ? body[1][i] - tool[0][i] - half : tool[1][i] <= body[0][i] + 1e-6 ? body[0][i] - tool[1][i] + half : 0;
    if (!d) continue;
    at[i] = r6(at[i] + d);
    const dist = r6(Math.abs(d) - half);
    if (!gap || dist > gap.dist) gap = { axis: i, dist };
  }
  if (!gap) return null;
  const center = tool[0].map((v, i) => r6((v + tool[1][i]) / 2)) as Vec3;
  const good = await ok({ ...f, position: at } as Feature);
  return done({ cause: "miss", gap, at: center, cmds: good ? [`upravit ${q(f.name)} position=${at.join(";")}`] : [], patches: good ? [{ position: at } as Partial<Feature>] : [] });
}

const n = (v: number) => String(r6(v)).replace(".", ",");
const pt = (v: Vec3) => `[${v.map((x) => n(Math.round(x * 100) / 100)).join("; ")}]`;
const WORD = { radius: "poloměr", distance: "sražení", thickness: "tloušťka" } as const;
/** věty pro člověka (první nese příčinu, další rady) */
export function featureAdviceLines(a: FeatureAdvice): string[] {
  const out: string[] = [];
  if (a.cause === "miss" && a.gap!.dist < 0.005) out.push(tr("„{0}“ se tělesa jen dotýká ve směru {1}, nemá co ubrat", a.feature, "XYZ"[a.gap!.axis]));
  else if (a.cause === "miss") out.push(tr("„{0}“ leží mimo těleso – chybí {1} mm ve směru {2}", a.feature, n(a.gap!.dist), "XYZ"[a.gap!.axis]));
  else {
    const e = a.edges?.length ? a.edges.slice(0, 6).map((x) => `E${x.no} ${pt(x.at)}`).join(", ") + (a.edges.length > 6 ? tr(" a další {0}", a.edges.length - 6) : "") : "";
    const w = tr(WORD[a.param!]);
    if (a.cause === "edges") out.push(tr("„{0}“: {1} {2} mm neprojde u hran {3}", a.feature, w, n(a.value!), e));
    else if (a.cause === "cross") out.push(tr("„{0}“: {1} {2} mm se kříží u hran {3} – každá zvlášť projde, spolu ne", a.feature, w, n(a.value!), e));
    else if (e) out.push(tr("„{0}“: {1} {2} mm neprojde u hrany {3}", a.feature, w, n(a.value!), e));
    else if (a.param === "thickness") out.push(tr("„{0}“: {1} {2} mm se do tělesa nevejde", a.feature, w, n(a.value!)));
    else out.push(tr("„{0}“: {1} {2} mm projde na každé hraně zvlášť, ale ne najednou – plochy se na společných rozích kříží", a.feature, w, n(a.value!)));
    if (a.max) out.push(tr(" největší hodnota, která se postavila: {0} mm (zkoušeno po {1} mm)", n(a.max), n(a.step!)));
    else if (!a.cut) out.push(tr(" neprošla ani nejmenší zkoušená hodnota {0} mm – překáží tvar, ne velikost", n(a.step!)));
    if (a.restOk) out.push(tr(" ostatní hrany s {0} mm projdou", n(a.value!)));
  }
  if (a.cut) out.push(tr(" hledání skončilo po {0} s, výsledek nemusí být úplný", n(Math.round(a.ms / 100) / 10)));
  for (const c of a.cmds) out.push(tr(" oprava ověřená stavbou: {0}", c));
  return out;
}
export const featureAdviceKv = (a: FeatureAdvice): string =>
  [
    `feature="${a.feature.replace(/"/g, "'")}"`,
    `cause=${a.cause}`,
    ...(a.param ? [`param=${a.param}`, `value=${a.value}`, `max=${a.max ?? "none"}`, `step=${a.step}`] : []),
    ...(a.gap ? [`gap=${a.gap.dist}`, `axis=${"xyz"[a.gap.axis]}`] : []),
    ...(a.edges?.length ? [`edges=${a.edges.map((e) => `E${e.no}`).join(",")}`] : []),
    ...(a.at ? [`at=${a.at.join(",")}`] : []),
    `verified=${a.cmds.length ? "yes" : "no"}`,
    ...(a.cut ? ["cut=1"] : []),
    ...a.cmds.map((c) => `cmd=${JSON.stringify(c)}`),
  ].join(" ");
