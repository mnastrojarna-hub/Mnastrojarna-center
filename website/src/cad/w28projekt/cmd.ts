/**
 * `export celý projekt [seznam] [jen výkresy|díly|sestavy|"Název"|#3|#5-#9 …] [formáty step,stl,mcad,pdf,dxf,dwg,csv] ["soubor"]`
 * (vlna 28, PR28-04) – EN `export whole project [list] [only …] [formats …]`, DE `exportieren ganzes projekt [liste] [nur …] [formate …]`.
 * Čísla `#n` jsou pořadí v soupisu (`… seznam`). Čistý rozbor bez jádra; týž příkaz spouští i okno Exportovat celý projekt.
 */
import { tr } from "../i18n";
import { branchKeys, DEFAULT_FORMATS, type ItemType, type ProjectFormats, type ProjectItem } from "./base";

export type ProjectPick = { types: ItemType[]; names: string[]; ranges: [number, number][] };
export type ProjectCmd = { kind: "project"; act: "list" | "export"; pick?: ProjectPick; formats?: string[]; name?: string };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/ß/g, "ss");
const set = (...w: string[]) => new Set(w);
const WHOLE = set("cely", "celeho", "whole", "entire", "ganzes", "gesamtes");
const PROJECT = set("projekt", "projektu", "project");
const LIST = set("seznam", "soupis", "list", "liste");
const ONLY = set("jen", "pouze", "only", "nur");
const FORMATS = set("formaty", "format", "formatu", "formats", "formate");
const AS = set("jako", "nazev", "as", "name", "als");
const TYPES: [Set<string>, ItemType[]][] = [
  [set("vykresy", "vykres", "drawings", "drawing", "zeichnungen", "zeichnung"), ["drawing", "draft"]],
  [set("dily", "dil", "parts", "part", "teile", "teil"), ["part"]],
  [set("sestavy", "sestava", "assemblies", "assembly", "baugruppen", "baugruppe"), ["assembly"]],
];
const KNOWN = ["step", "stl", "mcad", "pdf", "dxf", "dwg", "csv"];

export const PROJECT_USAGE = () => tr('export celý projekt [seznam] [jen výkresy|díly|sestavy|"Název"|#3|#5-#9 …] [formáty step,stl,mcad,pdf,dxf,dwg,csv] ["soubor"]');

/** `celý projekt` od pozice `i` (export i sdílení) */
export const isWhole = (w: readonly string[], q: readonly boolean[], i: number): boolean => !q[i] && !q[i + 1] && WHOLE.has(fold(w[i] ?? "")) && PROJECT.has(fold(w[i + 1] ?? ""));
export const isOnly = (w: string): boolean => ONLY.has(fold(w));
/** výběr za slovem `jen` od pozice `i` – druhy, názvy v uvozovkách, #čísla; null = nic vybraného (stejně export i sdílení) */
export function takePick(w: readonly string[], q: readonly boolean[], i: number): { pick: ProjectPick; next: number } | null {
  const pick: ProjectPick = { types: [], names: [], ranges: [] };
  const from = i;
  for (; i < w.length; i++) {
    const t = fold(w[i]);
    const type = q[i] ? undefined : TYPES.find(([s]) => s.has(t));
    const r = q[i] ? null : /^#(\d+)(?:-#?(\d+))?,?$/.exec(t);
    if (type) pick.types.push(...type[1]);
    else if (r) pick.ranges.push([Number(r[1]), Number(r[2] ?? r[1])]);
    else if (q[i]) pick.names.push(w[i]);
    else break;
  }
  return i > from ? { pick, next: i } : null;
}

/** slova za `export`; null = jiný export */
export function parseProjectCmd(w: readonly string[], q: readonly boolean[]): ProjectCmd | null {
  if (!isWhole(w, q, 0)) return null;
  let i = 2;
  const kw = (s: Set<string>) => i < w.length && !q[i] && s.has(fold(w[i]));
  if (kw(LIST)) {
    if (w.length > 3) throw new Error(tr("export celý projekt: nečekané slovo „{0}“ – {1}", w[3], PROJECT_USAGE()));
    return { kind: "project", act: "list" };
  }
  const cmd: ProjectCmd = { kind: "project", act: "export" };
  while (i < w.length) {
    if (kw(ONLY)) {
      const r = takePick(w, q, i + 1);
      if (!r) throw new Error(tr("export celý projekt: za „jen“ chybí, co vybrat – {0}", PROJECT_USAGE()));
      i = r.next;
      cmd.pick = r.pick;
    } else if (kw(FORMATS)) {
      const list: string[] = [];
      for (i++; i < w.length && !q[i] && !AS.has(fold(w[i])) && !ONLY.has(fold(w[i])); i++) list.push(...fold(w[i]).split(",").filter(Boolean));
      const bad = list.find((f) => !KNOWN.includes(f));
      if (bad || !list.length) throw new Error(tr("export celý projekt: neznámý formát „{0}“ – {1}", bad ?? "", KNOWN.join(", ")));
      cmd.formats = [...new Set(list)];
    } else {
      if (kw(AS)) i++;
      if (i !== w.length - 1) throw new Error(tr("export celý projekt: nečekané slovo „{0}“ – {1}", w[i] ?? "", PROJECT_USAGE()));
      cmd.name = w[i++];
    }
  }
  return cmd;
}

/** formáty příkazu podle druhu položky; bez zadání výchozí (STEP, PDF, 2D DXF a kusovník) */
export function formatsOf(list: readonly string[] | undefined): ProjectFormats {
  if (!list?.length) return DEFAULT_FORMATS;
  const pick = <T extends string>(...of: T[]): T[] => of.filter((f) => list.includes(f));
  return { model: pick("step", "stl", "mcad"), drawing: pick("pdf", "dxf", "dwg"), draft: pick("dxf", "dwg", "mcad"), bom: list.includes("csv") };
}

/** klíče vybraných položek; název sestavy vybere celou větev, druh zúží výběr názvem (`jen "Rám" výkresy`) */
export function pickKeys(items: readonly ProjectItem[], p: ProjectPick | undefined): Set<string> {
  if (!p) return new Set(items.map((x) => x.key));
  const keys = new Set<string>();
  for (const name of p.names) {
    const n = fold(name);
    const hits = items.filter((x) => x.type !== "drawing" && (fold(x.name) === n || fold(x.number ?? "") === n));
    if (!hits.length) throw new Error(tr("„{0}“ v projektu není – vypište ho: export celý projekt seznam", name));
    for (const h of hits) for (const k of branchKeys(items, h.path)) keys.add(k);
  }
  for (const [a, b] of p.ranges) {
    if (a < 1 || b < a || b > items.length) throw new Error(tr("Položka #{0} v soupisu projektu není (položek {1})", a < 1 || a > items.length ? a : b, items.length));
    for (const x of items.slice(a - 1, b)) keys.add(x.key);
  }
  if (!p.types.length) return keys;
  const byType = items.filter((x) => p.types.includes(x.type)).map((x) => x.key);
  return new Set(p.names.length || p.ranges.length ? byType.filter((k) => keys.has(k)) : byType);
}

/** zápis výběru z okna: `#1-#4 #7` */
export function pickText(items: readonly ProjectItem[], picked: ReadonlySet<string>): string {
  const out: string[] = [];
  for (let i = 0; i < items.length; i++) {
    if (!picked.has(items[i].key)) continue;
    const a = i;
    while (i + 1 < items.length && picked.has(items[i + 1].key)) i++;
    out.push(a === i ? `#${a + 1}` : `#${a + 1}-#${i + 1}`);
  }
  return out.join(" ");
}
