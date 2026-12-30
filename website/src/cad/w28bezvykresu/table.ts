/**
 * Barevná tabulka firmy (BD28-02): řádek „význam → barva“. Pravda je údaj u plochy (H7, Ra 0,8, M8 …), barva z něj jen plyne –
 * proto řádek nese podmínku (`when`, nezávislou na jazyce) a první vyhovující řádek vyhrává. Předloha programu není norma.
 */
import { tr } from "../i18n";
import type { GdtSymbol, FunctionalMark } from "../types";

export type ColorRow = {
  id: string;
  /** #rrggbb */
  color: string;
  /** podmínka: fit:H7 · fit:hole · fit:shaft · tol · tol:±0,02 · thread · thread:M8 · ra · ra:0.8 (≤) · gtol · gtol:flat · datum · seat · treat · treat:heat · general */
  when: string;
  /** vlastní popis do legendy (jinak podle podmínky) */
  text?: string;
};
export type ColorTable = { name: string; /** z předlohy programu (popisek „není to norma“) */ base?: TemplateId; rows: ColorRow[] };

/** nastavení barev podle tolerancí v dokumentu */
export type MbdDoc = {
  table?: ColorTable;
  /** barvy podle tolerancí zapnuté */
  on?: boolean;
  /** obarvení: číslo plochy → řádek; platí jen pro model s otiskem `sig` a údaje `spec` */
  paint?: { sig: string; rev: string; spec: string; faces: Record<number, string>; n: number };
  /** BD28-08: obecná tolerance a drsnost ploch bez údaje („ISO 2768-mK“, „Ra 3,2“) – jde i do STEP */
  general?: { tol?: string; ra?: string };
  /** BD28-10: naměřené hodnoty (measured.ts) */
  measured?: import("./measured").MeasDoc;
  /** BD28-11/12: jiný pohled ve 3D okně – náročnost výroby nebo změny proti revizi (measured.ts); do souborů nejde */
  look?: import("./measured").Look;
  /** BD28-13: sestava ukazuje barvy tolerancí místo barev dílů – obarvení jednotlivých dílů podle `tolKey` */
  asm?: Record<string, Record<number, string>>;
  /** BD28-12: údaje, které má dílna z posledního předání */
  sent?: import("./measured").Sent;
  /** odmítnuté návrhy (w28bezvykresu/propose.ts) */
  dismissed?: string[];
};

/** údaje jedné plochy po sloučení značek a prvků modelu */
export type Facts = {
  tol: { text: string; side: "hole" | "shaft" | "other"; fit?: string }[];
  thread?: string;
  ra?: string;
  gtol: { symbol: GdtSymbol; value: string; datum?: string }[];
  datum: string[];
  seat?: true;
  treat: { what: "heat" | "surface"; text: string }[];
  note: string[];
  marks: FunctionalMark[];
};

export type TemplateId = "toolshop" | "machining" | "empty";
export const TEMPLATE_IDS: TemplateId[] = ["toolshop", "machining", "empty"];
export const templateName = (t: TemplateId): string => (t === "toolshop" ? tr("nástrojárna") : t === "machining" ? tr("obecné obrábění") : tr("prázdná"));

const rows = (l: [string, string][]): ColorRow[] => l.map(([when, color], i) => ({ id: `r${i + 1}`, when, color }));
export function template(t: TemplateId): ColorTable {
  const general: [string, string] = ["general", "#c3c9d0"];
  const l: [string, string][] =
    t === "toolshop"
      ? [["thread", "#2e9e4f"], ["fit:H7", "#d92b2b"], ["fit:hole", "#f08a24"], ["fit:shaft", "#1f6fd1"], ["tol", "#8e44ad"], ["seat", "#f2c200"], ["datum", "#b58900"], ["ra:0.8", "#12a5a5"], ["gtol", "#e65aa5"], ["treat", "#8a5a2b"], ["ra", "#7ad3d3"], general]
      : t === "machining"
        ? [["thread", "#2e9e4f"], ["fit:hole", "#d92b2b"], ["fit:shaft", "#1f6fd1"], ["tol", "#f08a24"], ["seat", "#f2c200"], ["datum", "#b58900"], ["ra:1.6", "#12a5a5"], ["gtol", "#e65aa5"], ["ra", "#7ad3d3"], general]
        : [general];
  return { name: templateName(t), base: t, rows: rows(l) };
}

const comma = (s: string) => s.replace(".", ",");
export const GDT_NAME: Record<GdtSymbol, () => string> = {
  straight: () => tr("přímost"), flat: () => tr("rovinnost"), circ: () => tr("kruhovitost"), cyl: () => tr("válcovitost"), prof: () => tr("profil plochy"), line: () => tr("profil čáry"),
  par: () => tr("rovnoběžnost"), perp: () => tr("kolmost"), angle: () => tr("sklon"), pos: () => tr("poloha"), conc: () => tr("souosost"), sym: () => tr("souměrnost"), runout: () => tr("házení"), truns: () => tr("celkové házení"),
};

/** význam řádku slovy */
export function rowLabel(r: Pick<ColorRow, "when" | "text">): string {
  if (r.text) return r.text;
  const [k, v] = split(r.when);
  switch (k) {
    case "fit":
      return v === "hole" ? tr("díra s uložením") : v === "shaft" ? tr("čep s uložením") : v;
    case "tol":
      return v || tr("rozměr s tolerancí");
    case "thread":
      return v ? tr("závit {0}", v) : tr("závit");
    case "ra":
      return v ? tr("Ra {0} a jemnější", comma(v)) : tr("předepsaná drsnost");
    case "gtol":
      return v ? (GDT_NAME[v as GdtSymbol]?.() ?? v) : tr("geometrická tolerance");
    case "datum":
      return tr("základna");
    case "seat":
      return tr("dosedací plocha");
    case "treat":
      return v === "heat" ? tr("tepelná úprava") : v === "surface" ? tr("povrchová úprava") : tr("úprava plochy");
    case "general":
      return tr("obecná tolerance");
    default:
      return r.when;
  }
}
const split = (w: string): [string, string] => {
  const i = w.indexOf(":");
  return i < 0 ? [w, ""] : [w.slice(0, i), w.slice(i + 1)];
};

export const raNum = (s: string | undefined): number => Number(/([\d.,]+)/.exec(s ?? "")?.[1]?.replace(",", ".") ?? NaN);

/** vyhovuje plocha podmínce řádku? */
export function rowHits(when: string, f: Facts): boolean {
  const [k, v] = split(when);
  switch (k) {
    case "fit":
      return f.tol.some((t) => t.fit && (v === "hole" || v === "shaft" ? t.side === v : t.fit === v));
    case "tol":
      return v ? f.tol.some((t) => t.text === v) : f.tol.length > 0;
    case "thread":
      return !!f.thread && (!v || f.thread === v || f.thread.split("-")[0] === v);
    case "ra":
      return !!f.ra && (!v || raNum(f.ra) <= Number(v) + 1e-9);
    case "gtol":
      return v ? f.gtol.some((g) => g.symbol === v) : f.gtol.length > 0;
    case "datum":
      return f.datum.length > 0;
    case "seat":
      return !!f.seat;
    case "treat":
      return f.treat.some((t) => !v || t.what === v);
    default:
      return false;
  }
}

export const hasFacts = (f: Facts): boolean => !!(f.tol.length || f.thread || f.ra || f.gtol.length || f.datum.length || f.seat || f.treat.length || f.note.length);

/** řádek plochy: první vyhovující; bez údajů = obecná tolerance; údaj bez řádku = null („mimo tabulku“) */
export function rowOf(t: ColorTable, f: Facts | undefined): ColorRow | null {
  if (!f || !hasFacts(f) || (!f.tol.length && !f.thread && !f.ra && !f.gtol.length && !f.datum.length && !f.seat && !f.treat.length)) return t.rows.find((r) => r.when === "general") ?? null;
  return t.rows.find((r) => rowHits(r.when, f)) ?? null;
}

const HEX = /^#[0-9a-f]{6}$/;
const WHEN = /^(?:fit:(?:hole|shaft|[A-Za-z]{1,2}\d{1,2})|tol(?::.+)?|thread(?::M\d.*)?|ra(?::\d+(?:\.\d+)?)?|gtol(?::[a-z]+)?|datum|seat|treat(?::(?:heat|surface))?|general)$/;
/** kontrola tabulky ze souboru nebo úpravy: tvar, barva, dvě stejné barvy a dva stejné významy */
export function checkTable(x: unknown): ColorTable {
  const t = x as Partial<ColorTable> | null;
  if (!t || typeof t !== "object" || !Array.isArray(t.rows)) throw new Error(tr("barevná tabulka: soubor nemá řádky „význam – barva“"));
  const colors = new Map<string, string>();
  const whens = new Set<string>();
  const out = t.rows.map((r0, i): ColorRow => {
    const r = r0 as Partial<ColorRow>;
    const color = String(r?.color ?? "").toLowerCase();
    const when = String(r?.when ?? "");
    if (!HEX.test(color)) throw new Error(tr("barevná tabulka: řádek {0} – barva „{1}“ není ve tvaru #d92b2b", i + 1, String(r?.color ?? "")));
    if (!WHEN.test(when) || (when.startsWith("gtol:") && !(when.slice(5) in GDT_NAME))) throw new Error(tr("barevná tabulka: řádek {0} – neznámý význam „{1}“", i + 1, when));
    const row: ColorRow = { id: `r${i + 1}`, color, when, ...(typeof r.text === "string" && r.text.trim() ? { text: r.text.trim().slice(0, 60) } : {}) };
    const dup = colors.get(color);
    if (dup !== undefined) throw new Error(tr("barevná tabulka: barvu {0} už má „{1}“ – dva významy jednou barvou by se nedaly rozeznat", color, dup));
    if (whens.has(when)) throw new Error(tr("barevná tabulka: význam „{0}“ je v tabulce dvakrát", rowLabel(row)));
    colors.set(color, rowLabel(row));
    whens.add(when);
    return row;
  });
  return { name: String(t.name ?? "").trim().slice(0, 60) || tr("vlastní"), ...(TEMPLATE_IDS.includes(t.base as TemplateId) ? { base: t.base as TemplateId } : {}), rows: out };
}

/** přidá / přebarví řádek; konkrétnější význam se řadí před obecnější (H7 před „díra s uložením“), obecná tolerance zůstává poslední */
export function setRow(t: ColorTable, r: Omit<ColorRow, "id">): ColorTable {
  const at = t.rows.findIndex((x) => x.when === r.when);
  const list = [...t.rows];
  if (at >= 0) list[at] = { ...list[at], color: r.color, ...(r.text !== undefined ? { text: r.text } : {}) };
  else if (r.when === "general") list.push({ id: "", ...r });
  else {
    const [k, v] = split(r.when);
    const kin = (x: ColorRow) => {
      const [k2, v2] = split(x.when);
      if (k === "ra" && k2 === "ra") return !v2 || (!!v && Number(v2) > Number(v));
      if (!v || (k === "fit" && (v === "hole" || v === "shaft"))) return false;
      return (k2 === k && (!v2 || v2 === "hole" || v2 === "shaft")) || (k === "fit" && x.when === "tol");
    };
    let i = list.findIndex(kin);
    if (i < 0) i = list.findIndex((x) => x.when === "general");
    list.splice(i < 0 ? list.length : i, 0, { id: "", ...r });
  }
  return checkTable({ name: t.name, rows: list });
}
export function dropRow(t: ColorTable, when: string): ColorTable {
  if (!t.rows.some((r) => r.when === when)) throw new Error(tr("barevná tabulka: řádek „{0}“ v tabulce není – {1}", rowLabel({ when }), t.rows.map(rowLabel).join(", ") || "—"));
  return checkTable({ name: t.name, rows: t.rows.filter((r) => r.when !== when) });
}

/** tabulka jako soubor */
export const tableFile = (t: ColorTable): string => JSON.stringify({ kind: "mcad-color-table", version: 1, name: t.name, rows: t.rows.map(({ color, when, text }) => ({ when, color, ...(text ? { text } : {}) })) }, null, 2);
export function readTable(text: string, file: string): ColorTable {
  let x: unknown;
  try {
    x = JSON.parse(text);
  } catch {
    throw new Error(tr("barevná tabulka „{0}“: soubor není platný JSON", file));
  }
  if ((x as { kind?: string } | null)?.kind !== "mcad-color-table") throw new Error(tr("„{0}“ není barevná tabulka MCAD", file));
  return checkTable(x);
}
