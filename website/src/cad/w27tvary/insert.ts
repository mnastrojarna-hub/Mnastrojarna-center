/**
 * TV27-02 „Vložit díl jako těleso“: jiný díl (otevřená karta, soubor .mncad / STEP, normálie) se vloží do dílu jako další
 * těleso – jeden prvek historie. Prvek drží snímek zdroje, takže soubor je samostatný; když se otevřený zdroj změní, formulář
 * i text to řeknou a nabídnou „Aktualizovat“. Nikdy se nemění potichu. Bez jádra a DOM – sdílí aplikace, konzole i testy.
 */
import { sourceKey } from "../assembly";
import { bodiesAt, nextBodyName } from "../bodies";
import { tr } from "../i18n";
import { uid, type CadDoc, type Feature, type Placement } from "../types";

export const INSERT = "body.insert";
export type InsertFrom = "tab" | "file" | "library";
export type InsertData = { title: string; from: InsertFrom; doc: CadDoc; sig: string; place: Placement; mode: "new" };
type ExtF = Extract<Feature, { type: "ext" }>;

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
export const isInsert = (f: Feature): f is ExtF => f.type === "ext" && f.ext === INSERT;
export const insertOf = (f: ExtF): InsertData => f.data as unknown as InsertData;

/** snímek zdroje: jen to, z čeho se staví těleso (bez výkresů, výstupů a podkladů) */
export function insertSnapshot(d: CadDoc): CadDoc {
  const { features, variables, bindings, configs, activeConfig, color } = d;
  return clone({ app: "mnastrojarna-cad", version: 2, name: d.name, material: d.material, kind: "part", features, ...(variables ? { variables } : {}), ...(bindings ? { bindings } : {}), ...(configs ? { configs } : {}), ...(activeConfig ? { activeConfig } : {}), ...(color ? { color } : {}) } as CadDoc);
}
export const insertSig = (d: CadDoc): string => sourceKey({ kind: "part", doc: insertSnapshot(d) });

/** proč díl vložit nejde; null = jde */
export function insertWhy(target: CadDoc, src: CadDoc): string | null {
  if (src.kind === "assembly") return tr("„{0}“ je sestava – jako těleso se vkládá jeden díl. Ze sestavy nejdřív udělejte díl (Sestava › Odvozený díl).", src.name);
  if (!src.features?.length) return tr("Díl „{0}“ je prázdný – nemá těleso.", src.name);
  if (JSON.stringify(src.features).includes(`"${INSERT}"`) && nested(src) > 8) return tr("Díl „{0}“ má v sobě příliš mnoho dílů vložených do sebe.", src.name);
  void target;
  return null;
}
const nested = (d: CadDoc): number => Math.max(0, ...(d.features ?? []).filter(isInsert).map((f) => 1 + nested(insertOf(f).doc ?? ({ features: [] } as unknown as CadDoc))));

/** volný název tělesa podle vloženého dílu („Čep“, „Čep 2“) */
export function bodyNameFor(target: CadDoc, title: string): string {
  const bs = bodiesAt(target);
  const base = title.trim() || nextBodyName(bs.names);
  const used = new Set(bs.names);
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) if (!used.has(`${base} ${n}`)) return `${base} ${n}`;
}

/** Nový prvek „Vložený díl“. */
export function insertFeature(target: CadDoc, src: CadDoc, from: InsertFrom, o: { body?: string; place?: Partial<Placement> } = {}): ExtF {
  const why = insertWhy(target, src);
  if (why) throw new Error(why);
  const doc = insertSnapshot(src);
  const body = o.body?.trim() || bodyNameFor(target, src.name);
  if (o.body && bodiesAt(target).names.includes(body) && bodiesAt(target).started) throw new Error(tr("Těleso „{0}“ už v dílu je – zvolte jiný název.", body));
  const data: InsertData = { title: src.name, from, doc, sig: insertSig(src), place: { position: o.place?.position ?? [0, 0, 0], rotation: o.place?.rotation ?? [0, 0, 0] }, mode: "new" };
  return { id: uid(), name: tr("Vložený díl „{0}“", src.name), type: "ext", ext: INSERT, body, data: data as unknown as Record<string, unknown> };
}

export type InsertState = "current" | "stale" | "closed" | "own";
/** vztah ke zdroji: stejný / změněný / zavřený / vlastní kopie (soubor, normálie) */
export function insertState(f: ExtF, partOf: (name: string) => CadDoc | null): InsertState {
  const d = insertOf(f);
  if (d.from !== "tab") return "own";
  const src = partOf(d.title);
  return !src ? "closed" : insertSig(src) === d.sig ? "current" : "stale";
}
export function insertStateText(f: ExtF, s: InsertState): string {
  const t = insertOf(f).title;
  if (s === "own") return tr("Vlastní kopie dílu „{0}“ – se zdrojem už nesouvisí.", t);
  if (s === "current") return tr("Odpovídá otevřenému dílu „{0}“.", t);
  if (s === "closed") return tr("Díl „{0}“ není otevřený – drží se stav z vložení. Po otevření dílu půjde aktualizovat.", t);
  return tr("Díl „{0}“ se od vložení změnil. Těleso zůstává beze změny, dokud ho sami neaktualizujete.", t);
}
/** převezme nový stav otevřeného zdroje (poloha a název tělesa zůstanou) */
export function refreshInsert(f: ExtF, src: CadDoc): ExtF {
  return { ...f, data: { ...f.data, doc: insertSnapshot(src), sig: insertSig(src) } as Record<string, unknown> };
}
/** obnova všech vložených dílů dílu (text `těleso aktualizovat`) */
export function refreshInserts(doc: CadDoc, partOf: (name: string) => CadDoc | null): { doc: CadDoc; done: string[]; current: string[]; closed: string[] } {
  const r = { done: [] as string[], current: [] as string[], closed: [] as string[] };
  const features = doc.features.map((f) => {
    if (!isInsert(f)) return f;
    const s = insertState(f, partOf);
    const t = insertOf(f).title;
    if (s === "stale") return r.done.push(t), refreshInsert(f, partOf(t)!);
    if (s !== "own") r[s].push(t);
    return f;
  });
  return { doc: r.done.length ? { ...doc, features } : doc, ...r };
}
