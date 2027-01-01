/**
 * MO28-95: pole komponent v sestavě jako celek. Kopie si nesou odkaz na pole (`AsmComponent.pattern.id`) a jedna z nich i jeho
 * zadání, takže pole jde ve stromu sbalit, skrýt, upravit (počet, úhel, rozteč) i odstranit najednou. Dřív po „Vytvořit pole“
 * zůstalo 58 samostatných komponent a změna počtu znamenala všechny smazat a začít znovu.
 */
import { patternComponent, patternIssue, patternPlacement, removeComponents, type CompPattern } from "../assembly";
import { tr } from "../i18n";
import type { AsmComponent, CadDoc } from "../types";

export type PatternInfo = { id: string; /** zadání; null = pole bez zadání (jen skupina) */ def: CompPattern | null; /** vzor, ze kterého se počítají polohy */ base: AsmComponent; /** kusy pole v pořadí sestavy (včetně vzoru) */ members: AsmComponent[] };

/** Pole, do kterého komponenta patří (null = žádné). */
export function patternOf(doc: CadDoc, compId: string): PatternInfo | null {
  const id = doc.components?.find((c) => c.id === compId)?.pattern?.id;
  return id ? patternInfo(doc, id) : null;
}

export function patternInfo(doc: CadDoc, id: string): PatternInfo | null {
  const members = (doc.components ?? []).filter((c) => c.pattern?.id === id);
  if (!members.length) return null;
  const carrier = members.find((c) => c.pattern?.def);
  return { id, def: carrier?.pattern?.def ?? null, base: carrier ?? members[0], members };
}

/** Souhrn zadání do řádku stromu: „58× · 360°“ / „5× · rozteč 40 mm“. */
export function patternText(info: Pick<PatternInfo, "def" | "members">): string {
  const n = `${info.members.length}×`;
  const f = (v: number) => String(Math.round(v * 1000) / 1000).replace(".", ",");
  if (!info.def) return n;
  return info.def.kind === "circular" ? `${n} · ${f(info.def.angle)}°` : `${n} · ${tr("rozteč {0} mm", f(info.def.spacing))}`;
}

/**
 * Úprava pole: stávající kusy se přestaví (id, název, barva a vazby jim zůstanou), chybějící se doplní, přebytečné od konce se
 * odeberou i s vazbami. Polohy se počítají od nynější polohy vzoru – totéž zadání tedy pole srovná po posunutí vzoru.
 */
export function editPattern(doc: CadDoc, id: string, p: CompPattern): CadDoc {
  const info = patternInfo(doc, id);
  if (!info) throw new Error(tr("Pole komponent už v sestavě není."));
  const issue = patternIssue(p);
  if (issue) throw new Error(issue);
  const rest = info.members.filter((c) => c.id !== info.base.id);
  const keep = new Map(rest.slice(0, p.count - 1).map((c, i) => [c.id, patternPlacement(info.base.placement, p, i + 1)]));
  const base: AsmComponent = { ...info.base, pattern: { id, def: p } };
  const next: CadDoc = {
    ...doc,
    components: (doc.components ?? []).map((c) => (c.id === base.id ? base : keep.has(c.id) ? { ...c, placement: keep.get(c.id)!, pattern: { id } } : c)),
  };
  const extra = rest.slice(p.count - 1).map((c) => c.id);
  if (extra.length) return removeComponents(next, extra).doc;
  const missing = p.count - 1 - rest.length;
  if (missing <= 0) return next;
  // nové kusy za poslední stávající; polohy bere od vzoru společná funkce pole
  return patternComponent(next, base.id, p, { id, from: rest.length + 1, after: rest.length ? rest[rest.length - 1].id : base.id });
}

/** Odstraní všechny kusy pole včetně vzoru (i s jejich vazbami). */
export const removePattern = (doc: CadDoc, id: string): CadDoc => removeComponents(doc, (doc.components ?? []).filter((c) => c.pattern?.id === id).map((c) => c.id)).doc;

/** Zruší jen svázání: kusy zůstanou jako samostatné komponenty. */
export const releasePattern = (doc: CadDoc, id: string): CadDoc => ({
  ...doc,
  components: (doc.components ?? []).map((c) => {
    if (c.pattern?.id !== id) return c;
    const { pattern: _p, ...own } = c;
    void _p;
    return own;
  }),
});

/** Skryje nebo zobrazí celé pole. */
export const hidePattern = (doc: CadDoc, id: string, hidden: boolean): CadDoc => ({ ...doc, components: (doc.components ?? []).map((c) => (c.pattern?.id === id ? { ...c, hidden } : c)) });

export type TreeRow = { key: string; comp: AsmComponent; /** kus pole (odsazený) */ inside?: boolean; pattern?: undefined } | { key: string; pattern: PatternInfo; comp?: undefined };

/** Řádky stromu: kusy téhož pole pod jedním řádkem (`open` = rozbalená pole); pole o jediném kusu je obyčejný řádek. */
export function treeRows(list: readonly AsmComponent[], open: (id: string) => boolean): TreeRow[] {
  const by = new Map<string, AsmComponent[]>();
  for (const c of list) {
    const had = c.pattern && by.get(c.pattern.id);
    if (had) had.push(c);
    else if (c.pattern) by.set(c.pattern.id, [c]);
  }
  const out: TreeRow[] = [];
  const done = new Set<string>();
  for (const c of list) {
    const id = c.pattern?.id;
    const members = id ? by.get(id)! : [];
    if (!id || members.length < 2) {
      out.push({ key: c.id, comp: c });
      continue;
    }
    if (done.has(id)) continue;
    done.add(id);
    const carrier = members.find((m) => m.pattern?.def);
    out.push({ key: `pole:${id}`, pattern: { id, def: carrier?.pattern?.def ?? null, base: carrier ?? members[0], members } });
    if (open(id)) for (const m of members) out.push({ key: m.id, comp: m, inside: true });
  }
  return out;
}
