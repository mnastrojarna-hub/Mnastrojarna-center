/**
 * Vlna 26 (N22-09): stejný díl ve více polohách. Díl vymodelovaný nebo importovaný zvlášť pro každou montážní polohu je v
 * kusovníku dvanáctkrát a každý kus by chtěl vlastní výkres v souřadnicích sestavy. `sestava stejné díly` najde podle geometrie
 * díly, které jsou totožné po otočení (zrcadlové hlásí zvlášť), `sestava stejné díly sjednotit` je převede na JEDEN díl – poloha
 * v sestavě zůstane přesně stejná, vazby se přečíslují, kusovník má jeden řádek a výkres jeden list. Díl stojící šikmo se přitom
 * otočí do místní orientace (rovnoběžně s osami), aby se kreslil rovně.
 */
import { ensureBuilt, partFaces, type AsmEnv } from "../asm-agent";
import { copyOrigin } from "../asm-refresh";
import { partOfSource, flattenAssembly, sourceKey, sourceName, type FlatComponent } from "../assembly";
import { compNumber, supplyOf } from "../bom-model";
import { massSig } from "../mass-model";
import { withFace } from "../mate-remap";
import { composePose, placementOf, poseOf, type Pose } from "../mates-kin";
import { tr } from "../i18n";
import type { AsmComponent, CadDoc, ComponentSource, MateRef, Vec3 } from "../types";
import { tailPose, turned } from "./turn-doc";
import { alignedShare, bodyOf, congruence, fixedXYZ, localFrame, type Body, type Motion } from "./congruent";

/** jeden zdroj dílu v sestavě (všechny komponenty se stejnou geometrií z téže historie) */
export type Item = { key: string; name: string; number?: string; material: string; comps: FlatComponent[]; body: Body; /** proč se nesmí převést na jiný zdroj */ keep?: string };
/** třída totožných dílů: `rep` = díl, který zůstane; `of` = poloha rep → díl */
export type SameGroup = { rep: Item; items: { it: Item; m: Motion | null }[]; qty: number; /** zrcadlový obraz této třídy */ mirrorOf?: SameGroup; /** shodný tvar, jiné číslo nebo materiál */ alsoAs?: { g: SameGroup; why: string } };
export type SameParts = { groups: SameGroup[]; compared: number; skipped: string[] };

const matOf = (c: AsmComponent) => (c.source.kind === "part" ? `${c.source.doc.material ?? "ocel"}/${c.source.doc.materialName?.trim() ?? ""}${massSig(c.source.doc)}` : `${c.material ?? ""}${massSig(c)}`);
/** závity a drsnosti jsou jen značka – do shody tvaru patří označení závitů */
const threadsOf = (s: ComponentSource): string =>
  s.kind !== "part" ? "" : (s.doc.features.flatMap((f) => [...(JSON.stringify(f).match(/"(?:designation|thread|spec)":"[^"]+"/g) ?? [])]) as string[]).sort().join();
const drawn = (c: AsmComponent) => (c.source.kind === "part" ? (c.source.doc.drawings?.length ?? 0) : 0);

/** odkaz vazby do dílu: na hranu / vrchol, se zapamatovanou polohou, nebo pružina – takový díl zůstane, jak je */
function keepReasons(asm: CadDoc): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (d: CadDoc, depth: number) => {
    const at = new Map(flattenAssembly(d).map((l) => [l.path.join("/"), l.key]));
    const mark = (r: MateRef | undefined, why: string | null) => {
      const k = r && at.get(r.leaf ?? r.compId);
      if (k && why) out.set(k, why);
    };
    for (const m of d.mates ?? []) for (const r of [m.a, m.b, m.c, m.d]) mark(r, r?.lost ? tr("vazba se ztracenou plochou") : r?.ent ? tr("vazba na hranu nebo vrchol") : m.rel || m.phase ? tr("vazba si pamatuje polohu") : null);
    for (const c of d.components ?? []) {
      if (c.spring) for (const r of [c.spring.a, c.spring.b]) mark(r, tr("dosedá na něj pružina"));
      if (c.source.kind === "asm" && depth < 16) walk(c.source.doc, depth + 1);
    }
  };
  walk(asm, 0);
  return out;
}
/** plochy válců ve vazbách: opačný směr osy by díl ve vazbě otočil */
function axisFlips(asm: CadDoc, key: string, a: Body, m: Motion, b: Body): boolean {
  const back = new Map([...m.map].map(([x, y]) => [y, x]));
  let bad = false;
  const walk = (d: CadDoc, depth: number) => {
    const at = new Map(flattenAssembly(d).map((l) => [l.path.join("/"), l.key]));
    for (const mt of d.mates ?? [])
      for (const r of [mt.a, mt.b, mt.c, mt.d]) {
        if (!r || r.face < 0 || at.get(r.leaf ?? r.compId) !== key) continue;
        const fb = b.faces.find((f) => f.face === r.face);
        const fa = a.faces.find((f) => f.face === back.get(r.face));
        if (!fa?.d || !fb?.d) bad ||= !fa || !!fb?.d;
        else if (fa.kind === "cylinder") bad ||= [0, 1, 2].reduce((s, i) => s + fb.d![i] * (m.R[i * 3] * fa.d![0] + m.R[i * 3 + 1] * fa.d![1] + m.R[i * 3 + 2] * fa.d![2]), 0) < 0;
      }
    for (const c of d.components ?? []) if (c.source.kind === "asm" && depth < 16) walk(c.source.doc, depth + 1);
  };
  walk(asm, 0);
  return bad;
}

/** porovná vyráběné díly sestavy (i v podsestavách) podle geometrie */
export async function findSameParts(asm: CadDoc, env: AsmEnv): Promise<SameParts> {
  const by = new Map<string, FlatComponent[]>();
  for (const l of flattenAssembly(asm)) {
    if (l.comp.spring || supplyOf(l.comp).kind === "standard" || supplyOf(l.comp).kind === "buy") continue;
    (by.get(l.key) ?? by.set(l.key, []).get(l.key)!).push(l);
  }
  const built = await ensureBuilt(env, [...by.values()].map((l) => l[0]));
  const keep = keepReasons(asm);
  const skipped: string[] = [];
  const items: Item[] = [];
  for (const [key, comps] of by) {
    const c = comps[0].comp;
    const r = built.get(key);
    const name = sourceName(c.source) || c.name;
    if (!r?.mesh || !r.metrics || !(r.metrics.volume > 0)) {
      skipped.push(tr("„{0}“ nemá těleso", name));
      continue;
    }
    const pf = await partFaces(env, key, r);
    const number = compNumber(c);
    items.push({ key, name, ...(number ? { number } : {}), material: matOf(c), comps, body: bodyOf(r.mesh, r.metrics, pf.faces), ...(keep.has(key) ? { keep: keep.get(key) } : pf.truncated ? { keep: tr("příliš mnoho ploch") } : {}) });
  }
  const groups: SameGroup[] = [];
  const twin: { g: SameGroup; m: Motion }[] = [];
  for (const it of items) {
    let home: SameGroup | null = null;
    twin.length = 0;
    for (const g of groups) {
      if (threadsOf(g.rep.comps[0].comp.source) !== threadsOf(it.comps[0].comp.source)) continue;
      const m = congruence(g.rep.body, it.body);
      if (!m) continue;
      twin.push({ g, m });
      if (m.mirrored) continue;
      const why = whyApart(g, it);
      if (why) continue;
      home = g;
      g.items.push({ it, m });
      g.qty += it.comps.length;
      break;
    }
    if (home) continue;
    const g: SameGroup = { rep: it, items: [{ it, m: null }], qty: it.comps.length };
    const same = twin.find((x) => !x.m.mirrored);
    const mir = twin.find((x) => x.m.mirrored);
    if (same) g.alsoAs = { g: same.g, why: whyApart(same.g, it)! };
    else if (mir) g.mirrorOf = mir.g;
    groups.push(g);
  }
  return { groups, compared: items.length, skipped };
}
/** stejný tvar, ale jiná položka kusovníku (číslo výkresu, materiál) – chybějící údaj nevadí */
function whyApart(g: SameGroup, it: Item): string | null {
  const nums = new Set([...g.items.map((x) => x.it.number), it.number].filter(Boolean));
  if (nums.size > 1) return tr("jiné číslo výkresu");
  const [a, b] = [g.rep.material.split("/"), it.material.split("/")];
  if (a[0] !== b[0] || (a[1] && b[1] && a[1] !== b[1])) return tr("jiný materiál");
  return null;
}

export type UnifyDone = { name: string; qty: number; sources: number; turned: boolean };
export type UnifyResult = { doc: CadDoc; done: UnifyDone[]; kept: string[]; notes: string[]; refs: number };
/** převede každou třídu na jeden díl; kde poloha nebo vazba nedovolí, díl zůstane a řekne se proč */
export function unifySameParts(asm: CadDoc, found: SameParts): UnifyResult {
  type Swap = { source: ComponentSource; origin?: AsmComponent["origin"]; number?: string; T: Pose; map: Map<number, number> | null };
  const swap = new Map<string, Swap>();
  const done: UnifyDone[] = [];
  const kept: string[] = [];
  const notes: string[] = [];
  for (const g of found.groups) {
    if (g.qty < 2) continue;
    // zůstane díl s výkresem, jinak ten, na který vedou nepřenosné vazby, jinak rovný, jinak nejčastější
    const rank = (x: Item) => [drawn(x.comps[0].comp) ? 1 : 0, x.keep ? 1 : 0, alignedShare(x.body) > 0.5 ? 1 : 0, x.number ? 1 : 0, x.comps.length];
    const rep = g.items.map((x) => x.it).reduce((p, q) => ((d) => (d.find((v) => v !== 0) ?? 0) > 0 ? q : p)(rank(q).map((v, i) => v - rank(p)[i])));
    const c = rep.comps[0].comp;
    // místní orientace: díl posunutý / otočený na místo se vrátí do vlastních souřadnic, šikmo vzniklý se otočí
    const free = !drawn(c) && !rep.keep;
    const tail = free && c.source.kind === "part" ? tailPose(c.source.doc) : null;
    const L = free && !tail && alignedShare(rep.body) <= 0.5 ? localFrame(rep.body) : null;
    const turn = tail ? ("strip" as const) : L ? (fixedXYZ(L).map((x) => Math.round(x * 1e9) / 1e9) as Vec3) : undefined;
    // místní souřadnice → souřadnice dílu `rep`
    const own: Pose = tail ? { R: tail.R, p: tail.p } : L ? { R: [L[0], L[3], L[6], L[1], L[4], L[7], L[2], L[5], L[8]], p: [0, 0, 0] } : { R: [1, 0, 0, 0, 1, 0, 0, 0, 1], p: [0, 0, 0] };
    const number = rep.number ?? g.items.find((x) => x.it.number)?.it.number;
    const source: ComponentSource = turn ? { kind: "part", doc: turned(partOfSource(c.source as Exclude<ComponentSource, { kind: "asm" }>), turn) } : c.source;
    const origin = c.source.kind === "part" ? { ...(c.origin ?? copyOrigin(c.source.doc)), ...(turn ? { turn } : {}) } : undefined;
    let n = 0;
    let qty = 0;
    for (const { it } of g.items) {
      const m = it === rep ? null : congruence(rep.body, it.body);
      const why = it === rep ? null : it.keep ?? (!m || m.mirrored ? tr("poloha nejde určit jednoznačně") : axisFlips(asm, it.key, rep.body, m, it.body) ? tr("vazba na osu by díl otočila") : null);
      if (why) {
        kept.push(tr("„{0}“: {1}", it.name, why));
        continue;
      }
      n++;
      qty += it.comps.length;
      if (it !== rep && drawn(it.comps[0].comp)) notes.push(tr("výkres dílu „{0}“ se nepoužije – platí výkres dílu „{1}“ (list v záložce dílu zůstává)", it.name, rep.name));
      if (it === rep && !turn) continue;
      const T = m ? composePose({ R: m.R, p: m.t }, own) : own;
      swap.set(it.key, { source, ...(origin ? { origin } : {}), ...(number ? { number } : {}), T, map: m && new Map([...m.map].map(([a, b]) => [b, a])) });
    }
    if (n > 1 || turn) done.push({ name: rep.name, qty, sources: n, turned: !!turn });
  }
  let refs = 0;
  const walk = (d: CadDoc, depth: number): CadDoc => {
    const at = new Map(flattenAssembly(d).map((l) => [l.path.join("/"), l.key]));
    const re = (r: MateRef): MateRef => {
      const s = swap.get(at.get(r.leaf ?? r.compId) ?? "");
      const to = s?.map?.get(r.face);
      if (to === undefined) return r;
      refs++;
      return withFace(r, to);
    };
    const components = (d.components ?? []).map((c): AsmComponent => {
      if (c.source.kind === "asm") return depth < 16 ? ((x) => (x === (c.source as { doc: CadDoc }).doc ? c : { ...c, source: { kind: "asm" as const, doc: x } }))(walk(c.source.doc, depth + 1)) : c;
      const s = c.spring ? undefined : swap.get(sourceKey(c.source));
      if (!s) return c;
      const { origin: _o, ...rest } = c;
      void _o;
      return { ...rest, ...(rest.number && s.number ? { number: s.number } : {}), source: JSON.parse(JSON.stringify(s.source)) as ComponentSource, placement: placementOf(composePose(poseOf(c.placement), s.T)), ...(s.origin ? { origin: s.origin } : {}) };
    });
    const mates = d.mates?.map((m) => ({ ...m, a: re(m.a), b: re(m.b), ...(m.c ? { c: re(m.c) } : {}), ...(m.d ? { d: re(m.d) } : {}) }));
    return components.some((c, i) => c !== d.components![i]) ? { ...d, components, ...(mates ? { mates } : {}) } : d;
  };
  const doc = swap.size ? walk(asm, 0) : asm;
  return { doc, done, kept, notes, refs };
}

const list = (l: string[], n = 6) => l.slice(0, n).join(", ") + (l.length > n ? tr(" a dalších {0}", l.length - n) : "");
const compNames = (g: SameGroup) => list([...new Set(g.items.flatMap((x) => x.it.comps.map((c) => c.comp.alias ?? c.comp.name)))]);
/** řádky protokolu `sestava stejné díly` */
export function samePartsLines(r: SameParts, unified = false): string[] {
  const L: string[] = [];
  const many = r.groups.filter((g) => g.items.length > 1);
  for (const g of many) L.push(tr("✓ stejný díl ve více polohách (kusů {0}, samostatných dílů {1}): {2}", g.qty, g.items.length, compNames(g)));
  for (const g of r.groups.filter((x) => x.items.length === 1 && x.qty > 1)) L.push(tr("· „{0}“ {1}× – už je to jeden díl a jeden list", g.rep.name, g.qty));
  for (const g of r.groups) {
    if (g.mirrorOf) L.push(tr("· zrcadlový díl: „{0}“ ({1} ks) je zrcadlový obraz dílu „{2}“ – je to jiný díl s vlastním výkresem", g.rep.name, g.qty, g.mirrorOf.rep.name));
    if (g.alsoAs) L.push(tr("· „{0}“ má stejný tvar jako „{1}“, ale {2} – zůstává zvlášť", g.rep.name, g.alsoAs.g.rep.name, g.alsoAs.why));
  }
  for (const s of r.skipped) L.push(tr("· neporovnáno: {0}", s));
  if (!L.length) L.push(tr("✓ porovnáno {0} dílů – žádný není ve více polohách ani zrcadlový", r.compared));
  if (many.length && !unified) L.push(tr("· jeden díl a jeden výkres pro všechny polohy: sestava stejné díly sjednotit"));
  return L;
}
export function unifyLines(u: UnifyResult): string[] {
  return [
    ...u.done.map((d) => tr("✓ „{0}“: všechny polohy ({1} ks) jsou z jednoho dílu – jeden řádek kusovníku a jeden výkres{2}", d.name, d.qty, d.turned ? tr("; díl je v místní orientaci, v sestavě stojí beze změny") : "")),
    ...(u.refs ? [tr("· vazby převedené na společný díl: {0} ploch", u.refs)] : []),
    ...u.notes.map((k) => `· ${k}`),
    ...u.kept.map((k) => tr("· zůstává zvlášť – {0}", k)),
  ];
}
