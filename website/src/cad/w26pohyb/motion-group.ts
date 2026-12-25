/**
 * Vlna 26 N22-04: kontrola kolizí pohybu jen ve skupině dílů. Agent si velkou sestavu dělil na skupiny ručně a ztratil vazby
 * působící „opačným směrem“ (valení, ozubení) – díl pak stál a kontrola byla neplatná.
 *
 *  - skupina = vybrané díly + všechno, co s nimi vazby nebo pružiny spojují, OBOUSMĚRNĚ a bez ohledu na druh vazby; ukotvený díl
 *    do skupiny patří (doraz, rám), ale dál přes něj se nejde;
 *  - polohy vždy řeší CELÁ sestava, skupina omezuje jen kontrolu kolizí – dráhy dílů jsou tak shodné s celou sestavou;
 *  - díly mimo skupinu se nekontrolují a výsledek to řekne.
 */
import { springSeatMates } from "../asm-spring";
import { tr } from "../i18n";
import type { CadDoc, Mate, MotionStudy } from "../types";

const touches = (m: Mate): string[] => [m.a, m.b, m.c, m.d].filter((r): r is NonNullable<typeof r> => !!r).map((r) => r.compId);

/** uzávěr výběru přes vazby (obě strany) a dosedací plochy pružin */
export function motionClosure(doc: Pick<CadDoc, "components" | "mates">, seeds: readonly string[]): Set<string> {
  const comps = new Map((doc.components ?? []).map((c) => [c.id, c]));
  const active = (doc.mates ?? []).filter((m) => !m.suppressed);
  const ground = new Set([...comps.values()].filter((c) => c.fixed).map((c) => c.id));
  for (const m of active) if (m.type === "fixed") ground.add(m.a.compId);
  const link = new Map<string, Set<string>>();
  for (const m of [...active.filter((x) => x.type !== "fixed"), ...springSeatMates(doc as CadDoc)])
    for (const a of touches(m)) for (const b of touches(m)) if (a !== b) (link.get(a) ?? link.set(a, new Set()).get(a)!).add(b);
  const out = new Set<string>();
  const todo = seeds.filter((s) => comps.has(s));
  while (todo.length) {
    const id = todo.pop()!;
    if (out.has(id)) continue;
    out.add(id);
    if (ground.has(id) && !seeds.includes(id)) continue;
    for (const n of link.get(id) ?? []) if (comps.has(n) && !out.has(n)) todo.push(n);
  }
  return out;
}

/** díly, mezi kterými studie kontroluje kolize; null = všechny */
export function groupOf(doc: Pick<CadDoc, "components" | "mates">, study: Pick<MotionStudy, "group"> | undefined): Set<string> | null {
  return study?.group?.length ? motionClosure(doc, study.group) : null;
}
/** dokument jen s díly skupiny (pro kontrolu kolizí – polohy už jsou vyřešené z celé sestavy) */
export const onlyGroup = (doc: CadDoc, g: Set<string> | null): CadDoc => (g ? { ...doc, components: (doc.components ?? []).filter((c) => g.has(c.id)) } : doc);

/** řádky popisu skupiny: vybrané, doplněné vazbami, mimo kontrolu */
export function groupLines(doc: CadDoc, study: Pick<MotionStudy, "group"> | undefined): string[] {
  const g = groupOf(doc, study);
  if (!g) return [];
  const name = (id: string) => `„${doc.components?.find((c) => c.id === id)?.name ?? id}“`;
  const list = (ids: string[]) => (ids.length > 12 ? `${ids.slice(0, 12).map(name).join(", ")} … (${ids.length})` : ids.map(name).join(", "));
  const picked = study!.group!.filter((id) => g.has(id));
  const added = [...g].filter((id) => !picked.includes(id));
  const out = (doc.components ?? []).filter((c) => !c.hidden && !g.has(c.id)).length;
  return [
    tr("Kolize jen ve skupině: {0} dílů – vybrané {1}{2}", g.size, list(picked), added.length ? tr("; doplněno podle vazeb: {0}", list(added)) : ""),
    ...(out ? [tr("  mimo skupinu {0} dílů: kolize s nimi NEKONTROLOVÁNY (dráhy počítá celá sestava) – celá kontrola: pohyb skupina vše", out)] : []),
  ];
}
