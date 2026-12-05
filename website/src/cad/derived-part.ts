/**
 * GUI-B09 (vlna 24, kolo 4): svařenec / odvozený díl ze sestavy.
 *
 * Díl s jedním prvkem rozšíření `asm.derived`: snímek komponent sestavy (díly na svých místech) a otisk sestavy v okamžiku
 * převzetí. Jádro (ext/derived.ts) z něj postaví těleso – sloučené do jednoho (svařenec) nebo jako více objemů. Vazba na zdroj:
 * prvek si pamatuje název sestavy; když se sestava v záložce změní (např. po `sestava obnovit` z upraveného dílu), díl hlásí
 * „zastaralý“ a „Obnovit ze sestavy“ (tlačítko ve formuláři prvku, text `sestava obnovit` v odvozeném dílu) převezme nový stav.
 * Bez jádra a bez DOM – sdílí aplikace, CLI, HTTP i testy.
 */
import { tr } from "./i18n";
import { sourceKey } from "./assembly";
import { uid, type AsmComponent, type CadDoc, type Feature } from "./types";

export const DERIVED_EXT = "asm.derived";
/** `fuse` = sloučit do jednoho tělesa (svařenec), `keep` = jedno těleso dílu z více objemů (komponenty se nespojí) */
export type DerivedJoin = "fuse" | "keep";
export type DerivedData = { source: string; asm: CadDoc; sig: string; join: DerivedJoin; count: number };
type ExtF = Extract<Feature, { type: "ext" }>;

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Snímek sestavy pro odvozený díl: jen komponenty (polohy už vyřešené vazbami), bez vazeb, studií a výkresů. */
export function derivedSnapshot(asm: CadDoc): CadDoc {
  const components: AsmComponent[] = clone(asm.components ?? []);
  return { app: "mnastrojarna-cad", version: 2, name: asm.name, material: asm.material, kind: "assembly", features: [], components };
}

/** Otisk geometrie sestavy (díly, polohy, viditelnost) – stejný klíč jako kusovník a mezipaměť dílů. */
export const derivedSig = (asm: CadDoc): string => sourceKey({ kind: "asm", doc: derivedSnapshot(asm) });

const visible = (asm: CadDoc) => (asm.components ?? []).filter((c) => !c.hidden).length;

/** Data prvku z aktuální sestavy. */
export function derivedData(asm: CadDoc, join: DerivedJoin = "fuse"): DerivedData {
  if (asm.kind !== "assembly") throw new Error(tr("Odvozený díl vzniká ze sestavy – aktivní dokument není sestava."));
  const n = visible(asm);
  if (!n) throw new Error(tr("Sestava „{0}“ nemá žádnou viditelnou komponentu – odvozený díl by byl prázdný.", asm.name));
  return { source: asm.name, asm: derivedSnapshot(asm), sig: derivedSig(asm), join, count: n };
}

/** Nový díl „Název – svařenec“ s prvkem Odvozený díl (materiál podle sestavy). */
export function derivedPartDoc(asm: CadDoc, o: { name?: string; join?: DerivedJoin } = {}): CadDoc {
  const data = derivedData(asm, o.join ?? "fuse");
  const name = o.name?.trim() || (data.join === "fuse" ? tr("{0} – svařenec", asm.name) : tr("{0} – odvozený díl", asm.name));
  const f: ExtF = { id: uid(), name: tr("Odvozený díl ze sestavy „{0}“", asm.name), type: "ext", ext: DERIVED_EXT, data: data as unknown as Record<string, unknown> };
  return { app: "mnastrojarna-cad", version: 2, name, material: asm.material || "ocel", kind: "part", features: [f] };
}

export const isDerived = (f: Feature): f is ExtF => f.type === "ext" && f.ext === DERIVED_EXT;
export const derivedOf = (f: ExtF): DerivedData => f.data as unknown as DerivedData;

export type DerivedState = { id: string; source: string; state: "current" | "stale" | "missing"; count: number };

/** Stav vazby na zdroj každého odvozeného prvku: sestava v záložce stejná / změněná / neotevřená. */
export function derivedStates(doc: CadDoc, asmOf: (name: string) => CadDoc | null): DerivedState[] {
  return doc.features.filter(isDerived).map((f) => {
    const d = derivedOf(f);
    const a = asmOf(d.source);
    return { id: f.id, source: d.source, count: d.count, state: !a ? "missing" : derivedSig(a) === d.sig ? "current" : "stale" };
  });
}

/** Text stavu pro formulář, protokol a `stav`. `gui` = radí tlačítko místo textového příkazu (B10d). */
export function derivedStateText(s: DerivedState, gui = false): string {
  if (s.state === "current") return tr("✓ odpovídá sestavě „{0}“ ({1} komponent)", s.source, s.count);
  if (s.state === "missing") return tr("ℹ sestava „{0}“ není otevřená – díl drží stav z převzetí ({1} komponent); obnova po otevření sestavy", s.source, s.count);
  return gui ? tr("⚠ sestava „{0}“ se od převzetí změnila – tlačítko „Obnovit ze sestavy“", s.source) : tr("⚠ sestava „{0}“ se od převzetí změnila – obnovit: sestava odvozený obnovit", s.source);
}

/** Obnova ze sestavy: převezme aktuální komponenty zdroje do všech zastaralých odvozených prvků. */
export function refreshDerived(doc: CadDoc, asmOf: (name: string) => CadDoc | null): { doc: CadDoc; refreshed: string[]; current: string[]; missing: string[] } {
  const refreshed: string[] = [];
  const current: string[] = [];
  const missing: string[] = [];
  const features = doc.features.map((f) => {
    if (!isDerived(f)) return f;
    const d = derivedOf(f);
    const a = asmOf(d.source);
    if (!a) {
      missing.push(d.source);
      return f;
    }
    if (derivedSig(a) === d.sig) {
      current.push(d.source);
      return f;
    }
    refreshed.push(d.source);
    return { ...f, data: derivedData(a, d.join) as unknown as Record<string, unknown> };
  });
  return { doc: refreshed.length ? { ...doc, features } : doc, refreshed, current, missing };
}

const foldName = (s: string) => s.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** Sestava daného názvu mezi dokumenty (záložkami) – poslední otevřená vyhrává. */
export function asmDocOf(docs: CadDoc[], name: string): CadDoc | null {
  const k = foldName(name);
  return [...docs].reverse().find((d) => d.kind === "assembly" && foldName(d.name) === k) ?? null;
}
