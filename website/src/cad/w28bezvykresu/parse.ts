/**
 * Textové příkazy bezvýkresové dokumentace (BD28-04), čistý rozbor:
 *  - `tolerance plocha F7, F9 | "Díra 1" | horní  H7 | ±0,02 | Ra 0,8 | rovinnost 0,02 A | M8-6H | dosedací | základna A` (i víc údajů naráz);
 *  - `tolerance plocha [seznam]` · `tolerance plocha zrušit F7|vše`;
 *  - `barvy podle tolerancí [vyp]` · `barvy` (legenda) · `barvy navrhnout` · `barvy potvrdit 1 3|vše` · `barvy odmítnout 2|vše`;
 *  - `barevná tabulka [nástrojárna|obrábění|prázdná]` · `řádek H7 #d92b2b ["popis"]` · `smazat H7` · `uložit|načíst firma|"soubor.json"`;
 *  - `výkres aktualizovat tolerance` rozebírá agent-drawing.ts (příkaz výkresu).
 * EN `tolerance face …`, `colors by tolerance`, `color table …`; DE `toleranz fläche …`, `farben nach toleranzen`, `farbtabelle …`.
 */
import { GDT_WORDS, gdtRowOf } from "../agent-drawing";
import { parseZone } from "../drawing-fits";
import { tr } from "../i18n";
import type { GdtSymbol } from "../types";
import type { TemplateId } from "./table";

export type FactInput = { tol?: string; ra?: string; gtol?: { symbol: GdtSymbol; value: string; datum?: string }[]; thread?: string; seat?: true; datum?: string };
/** cíl: číslo plochy (od 0), název prvku, strana dílu */
/** jedna plocha nebo prvek; `dia` (Ø40) se napřed rozloží na plochy */
export type OneTarget = { face: number } | { feature: string } | { side: string };
export type MbdTarget = OneTarget | { dia: number };
export type MbdCmd = { kind: "mbd" } & (
  | { op: "set"; targets: MbdTarget[]; facts: FactInput }
  | { op: "list" }
  | { op: "clear"; targets: MbdTarget[] | "all" }
  | { op: "paint"; on: boolean }
  | { op: "legend" }
  /** BD28-08: obecná tolerance a drsnost dílu; null = zrušit */
  | { op: "general"; tol?: string; ra?: string; clear?: true }
  /** BD28-08: kontrola úplnosti; `step` = po ní i soubor pro dílnu */
  /** BD28-09: `pack` = STEP s legendou uvnitř, bez papíru; `link` = odkaz k otevření v mobilu, `leaf` = legenda i v PDF (s QR kódem) */
  | { op: "check"; step?: true; pack?: true; link?: true; leaf?: true }
  /** BD28-11: postup výroby z tolerancí a jeho barvy ve 3D */
  | { op: "tech"; show?: boolean }
  /** BD28-12: co se změnilo od údajů, které má dílna */
  | { op: "changes"; show?: boolean; save?: true }
  /** BD28-10: měřicí protokol – seznam znaků, soubor, barvy výsledku ve 3D, smazání; `add` = naměřené hodnoty (null = smazat) */
  | { op: "measure"; act: "list" | "pdf" | "csv" | "clear" }
  | { op: "measure"; act: "show"; on: boolean }
  | { op: "measure"; act: "add"; piece: number; vals: { no: string; v: number | boolean | null }[] }
  /** BD28-07: barvy ze souboru zákazníka – výpis, význam barvy (číslo z výpisu nebo #rrggbb), tabulka zákazníka, převzetí do údajů */
  | { op: "file"; act: "show" | "take" }
  | { op: "file"; act: "mean"; color: string; when: string }
  | { op: "file"; act: "load" | "save"; customer: string }
  /** BD28-07: tolerance uložené v souboru STEP AP242 – výpis, převzetí na plochy */
  | { op: "pmi"; take?: true }
  | { op: "propose" }
  | { op: "confirm" | "dismiss"; which: string[] | "all" }
  | { op: "table"; act: "show" }
  | { op: "table"; act: "template"; id: TemplateId }
  | { op: "table"; act: "row"; when: string; color: string; text?: string }
  | { op: "table"; act: "drop"; when: string }
  | { op: "table"; act: "save" | "load"; file: string | null }
);

export const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const W = (...w: string[]) => new Set(w.map(fold));
const TOL_H = W("tolerance", "toleranz");
const FACE_H = W("plocha", "plochy", "ploše", "face", "faces", "surface", "fläche", "flächen", "flaeche");
const LIST = W("seznam", "výpis", "list", "liste", "stav", "status", "legenda", "legend", "legende");
const CLEAR = W("zrušit", "smazat", "odstranit", "clear", "remove", "delete", "entfernen", "löschen", "loeschen");
const ALL = W("vše", "všechny", "všechno", "all", "alle", "alles");
const GENERAL = W("obecná", "obecná:", "general", "allgemein", "allgemeine");
const WITHOUT = W("bez", "without", "ohne");
const DRAWING = W("výkresu", "drawing", "zeichnung");
const PACK = W("balíček", "balicek", "package", "paket");
const LINK = W("odkaz", "link");
const LEAF = W("legenda", "legend", "legende", "pdf");
const TECH = W("postup", "technologie", "náročnost", "process", "machining", "cost", "ablauf", "fertigung", "aufwand");
const CHANGES = W("změny", "změna", "revize", "changes", "änderungen", "aenderungen");
const SHOW = W("barvy", "barva", "colors", "colours", "farben");
const CHECK = W("kontrola", "check", "prüfen", "pruefen", "prüfung");
const COLORS_H = W("barvy", "colors", "colours", "farben");
const BY = W("podle", "by", "nach");
const TOLS = W("tolerancí", "tolerance", "tolerances", "toleranzen", "toleranz");
const OFF = W("vyp", "vypnout", "off", "aus", "ne", "no", "nein");
const FILE = W("soubor", "souboru", "file", "datei");
const TAKE = W("převzít", "použít", "take", "apply", "übernehmen", "uebernehmen");
const CUSTOMER = W("zákazník", "zákazníka", "customer", "kunde");
const PROPOSE = W("navrhnout", "návrh", "návrhy", "propose", "suggest", "vorschlagen", "vorschlag");
const CONFIRM = W("potvrdit", "confirm", "accept", "bestätigen", "bestaetigen");
const DISMISS = W("odmítnout", "zamítnout", "dismiss", "reject", "ablehnen");
const TEMPLATES: Record<string, TemplateId> = { nastrojarna: "toolshop", toolshop: "toolshop", werkzeugbau: "toolshop", obrabeni: "machining", machining: "machining", zerspanung: "machining", prazdna: "empty", empty: "empty", leer: "empty" };
const ROW = W("řádek", "row", "zeile");
const SAVE = W("uložit", "save", "speichern");
const LOAD = W("načíst", "load", "laden");
const FIRM = W("firma", "firemní", "company", "firm");
const FIT = W("uložení", "fit", "passung");
const SEAT = W("dosedací", "dosedaci", "seat", "seating", "auflage", "auflagefläche");
const DATUM = W("základna", "datum", "bezug");
const SIDE = W("horní", "spodní", "dolní", "přední", "zadní", "levá", "pravá", "top", "bottom", "front", "back", "left", "right", "oben", "unten", "vorne", "hinten", "links", "rechts", "obere", "untere");

export const mbdUsage = (): string => tr("tolerance plocha F7 H7 · F2 Ra 0,8 · F3 rovinnost 0,02 A · \"Díra 1\" M8-6H · F1 dosedací · tolerance plocha [seznam] · tolerance plocha zrušit F7|vše");
export const colorsUsage = (): string => tr("barvy podle tolerancí [vyp] · barvy (legenda) · barvy navrhnout · barvy potvrdit 1 3|vše · barvy odmítnout 2|vše");
export const tableUsage = (): string => tr("barevná tabulka [nástrojárna|obrábění|prázdná] · řádek H7 #d92b2b \"popis\" · smazat H7 · uložit|načíst firma · uložit|načíst \"tabulka.json\"");

export const fileUsage = (): string => tr("barvy soubor · barvy soubor 1 H7 (význam barvy) · barvy soubor zákazník \"Firma\" · barvy soubor uložit \"Firma\" · barvy soubor převzít · tolerance soubor [převzít]");
export const withoutUsage = (): string => tr("bez výkresu kontrola · bez výkresu step (kontrola a soubor pro dílnu) · bez výkresu balíček [odkaz] [legenda] (STEP s barvami a legendou uvnitř, odkaz do mobilu, legenda i v PDF) · bez výkresu postup [barvy [vyp]] (čím plochy obrobit a co díl zdražuje) · bez výkresu změny [barvy [vyp]|uložit] (co se změnilo od předání dílně)");

type Tok = { s: string; q: boolean };
function toks(line: string): Tok[] {
  const out: Tok[] = [];
  const re = /"([^"]*)"|„([^“”]*)[“”]|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) out.push(m[3] !== undefined ? { s: m[3], q: false } : { s: m[1] ?? m[2], q: true });
  return out;
}
const isTolText = (s: string) => /^(?:±\s*\d|[+\-−]\d)/.test(s);
const THREAD = /^M\d+(?:[.,]\d+)?(?:[x×]\d+(?:[.,]\d+)?)?(?:-[3-9][A-Za-z](?:[3-9][A-Za-z])?)?$/i;
const DIA = /^[Øø⌀]\d+(?:[.,]\d+)?,?$/;
const isFace = (t: Tok) => !t.q && /^F\d+,?$/i.test(t.s);

/** cíle na začátku slov; vrací i počet přečtených slov */
function targetsOf(l: Tok[], set = false): { targets: MbdTarget[]; n: number } {
  const targets: MbdTarget[] = [];
  let i = 0;
  for (; i < l.length; i++) {
    const t = l[i];
    if (t.s === ",") continue;
    // „Ø40 F8“, „"Díra 1" F8“: za průměrem a prvkem je F8 uložení, ne číslo plochy
    const last = targets[targets.length - 1];
    if (set && last && !("face" in last) && !l[i - 1].s.endsWith(",") && isFace(t) && parseZone(t.s)) break;
    if (isFace(t)) targets.push({ face: Number(t.s.replace(/\D/g, "")) - 1 });
    else if (t.q) targets.push({ feature: t.s });
    else if (DIA.test(t.s)) targets.push({ dia: Number(t.s.replace(/[Øø⌀,]+$|^[Øø⌀]/g, "").replace(",", ".")) });
    else if (SIDE.has(fold(t.s.replace(/,$/, "")))) targets.push({ side: t.s.replace(/,$/, "") });
    else break;
  }
  return { targets, n: i };
}

/** údaje za cílem: „H7 Ra 0,8 rovinnost 0,02 A dosedací“ */
export function parseFacts(l: Tok[]): FactInput {
  const out: FactInput = {};
  const once = (k: "tol" | "ra" | "thread" | "datum", v: string) => {
    if (out[k] !== undefined) throw new Error(tr("tolerance plocha: údaj je zadaný dvakrát – „{0}“ a „{1}“", out[k]!, v));
    out[k] = v;
  };
  const starts = (t: Tok | undefined, next?: Tok) => !t || fold(t.s) in GDT_WORDS || (GDT_FIRST.has(fold(t.s)) && !!next) || /^R[az]/i.test(t.s) || isTolText(t.s) || !!parseZone(t.s) || (THREAD.test(t.s) && /\d/.test(t.s)) || SEAT.has(fold(t.s)) || DATUM.has(fold(t.s)) || FIT.has(fold(t.s));
  for (let i = 0; i < l.length; i++) {
    const s = l[i].s.replace(/,$/, "");
    const f = fold(s);
    if (!s) continue;
    if (SEAT.has(f)) {
      out.seat = true;
      if (FACE_H.has(fold(l[i + 1]?.s ?? ""))) i++;
    } else if (DATUM.has(f)) {
      const d = l[++i]?.s ?? "";
      if (!/^[A-Za-z]$/.test(d)) throw new Error(tr("tolerance plocha: základna je písmeno, např. základna A"));
      once("datum", d.toUpperCase());
    } else if (/^R[az]$/i.test(s) || /^R[az]\d/i.test(s)) {
      const v = s.length > 2 ? s.slice(2) : (l[++i]?.s ?? "");
      if (!/^\d+(?:[.,]\d+)?,?$/.test(v) || !(Number(v.replace(/,$/, "").replace(",", ".")) > 0)) throw new Error(tr("tolerance plocha: za {0} patří hodnota, např. Ra 0,8", s.slice(0, 2)));
      once("ra", `R${s[1].toLowerCase()} ${v.replace(/,$/, "").replace(".", ",")}`);
    } else if (f in GDT_WORDS || GDT_FIRST.has(f)) {
      const words = [l[i].s];
      while (l[i + 1] && !starts(l[i + 1], l[i + 2])) words.push(l[++i].s);
      const g = gdtRowOf(words, true);
      if ((out.gtol ??= []).some((x) => x.symbol === g.symbol)) throw new Error(tr("tolerance plocha: údaj je zadaný dvakrát – „{0}“ a „{1}“", words[0], words.join(" ")));
      out.gtol.push({ symbol: g.symbol!, value: g.value, ...(g.datum ? { datum: g.datum } : {}) });
    } else if (FIT.has(f)) {
      const v = l[++i]?.s ?? "";
      if (!parseZone(v)) throw new Error(tr("tolerance plocha: „{0}“ není uložení ISO 286 – např. H7, g6", v));
      once("tol", v);
    } else if (parseZone(s)) once("tol", s);
    else if (THREAD.test(s)) once("thread", s.replace(/x/i, "×").replace(".", ",").replace(/^m/, "M"));
    else if (isTolText(s)) {
      const parts = [s];
      if (/^[+\-−]/.test(s) && !s.includes("/") && /^[+\-−/]?\d/.test(l[i + 1]?.s ?? "")) parts.push(l[++i].s);
      once("tol", parts.join("/").replace(/\.(?=\d)/g, ","));
    } else throw new Error(tr("tolerance plocha: „{0}“ není údaj plochy – {1}", l[i].s, mbdUsage()));
  }
  return out;
}
/** první slovo dvouslovné charakteristiky („profil čáry“, „celkové házení“) */
const GDT_FIRST = W("profil", "carovy", "tvar", "line", "surface", "profile", "plosny", "celkove", "total", "kruhove", "circular");

/** význam řádku tabulky ze slov: „H7“, „závit“, „M8“, „Ra 0,8“, „rovinnost“, „čep“, „obecná“ → podmínka */
export function parseWhen(words: string[]): string {
  const s = words.join(" ").trim();
  const f = fold(s);
  const is = (...w: string[]) => w.map(fold).includes(f);
  if (/^(?:(?:fit|tol|thread|ra|gtol|treat):.+|tol|thread|ra|gtol|treat|datum|seat|general)$/.test(s)) return s;
  if (parseZone(s)) return `fit:${s}`;
  if (is("díra", "díry", "hole", "holes", "bohrung", "bohrungen")) return "fit:hole";
  if (is("čep", "hřídel", "shaft", "pin", "welle", "zapfen")) return "fit:shaft";
  if (is("závit", "závity", "thread", "threads", "gewinde")) return "thread";
  if (THREAD.test(s)) return `thread:${s.replace(/^m/, "M").replace(/x/i, "×").replace(".", ",")}`;
  if (is("drsnost", "roughness", "rauheit", "ra")) return "ra";
  const ra = /^ra\s*(\d+(?:[.,]\d+)?)$/.exec(f);
  if (ra) return `ra:${Number(ra[1].replace(",", "."))}`;
  if (is("geometrická", "geometrická tolerance", "geometric", "geometrisch")) return "gtol";
  if (GDT_WORDS[f]) return `gtol:${GDT_WORDS[f]}`;
  if (is("základna", "základny", "datum", "bezug")) return "datum";
  if (SEAT.has(fold(words[0] ?? "")) && words.length <= 2) return "seat";
  if (is("tepelná", "tepelná úprava", "heat", "wärme")) return "treat:heat";
  if (is("povrchová", "povrchová úprava", "coating", "oberfläche")) return "treat:surface";
  if (is("úprava", "treatment", "behandlung")) return "treat";
  if (is("obecná", "obecná tolerance", "ostatní", "general", "other", "allgemein", "allgemeintoleranz")) return "general";
  if (is("tolerance", "rozměr", "size", "maß", "toleranz")) return "tol";
  if (isTolText(s)) return `tol:${s.replace(".", ",")}`;
  throw new Error(tr("barevná tabulka: význam „{0}“ neznám – H7, díra, čep, tolerance, závit, M8, Ra 0,8, rovinnost, základna, dosedací, úprava, obecná", s));
}

function parseTable(l: Tok[]): MbdCmd {
  if (!l.length || (l.length === 1 && LIST.has(fold(l[0].s)))) return { kind: "mbd", op: "table", act: "show" };
  const h = fold(l[0].s);
  if (l.length === 1 && h in TEMPLATES) return { kind: "mbd", op: "table", act: "template", id: TEMPLATES[h] };
  if (ROW.has(h)) {
    const c = l.findIndex((t) => !t.q && /^#[0-9a-f]{6}$/i.test(t.s));
    if (c < 2 || l.length > c + 2) throw new Error(tr("barevná tabulka: řádek = význam a barva, např. barevná tabulka řádek H7 #d92b2b \"kolíky\""));
    return { kind: "mbd", op: "table", act: "row", when: parseWhen(l.slice(1, c).map((t) => t.s)), color: l[c].s.toLowerCase(), ...(l[c + 1] ? { text: l[c + 1].s } : {}) };
  }
  if (CLEAR.has(h) && l.length > 1) return { kind: "mbd", op: "table", act: "drop", when: parseWhen(l.slice(1).map((t) => t.s)) };
  if ((SAVE.has(h) || LOAD.has(h)) && l.length === 2) return { kind: "mbd", op: "table", act: SAVE.has(h) ? "save" : "load", file: !l[1].q && FIRM.has(fold(l[1].s)) ? null : l[1].s };
  throw new Error(tr("barevná tabulka: „{0}“ neznám – {1}", l.map((t) => t.s).join(" "), tableUsage()));
}

/** barvy ze souboru zákazníka: „1 H7“, „#d92b2b díra“, „zákazník "Firma"“, „uložit "Firma"“, „převzít“ */
function parseFileColors(l: Tok[]): MbdCmd {
  if (!l.length || (l.length === 1 && !l[0].q && LIST.has(fold(l[0].s)))) return { kind: "mbd", op: "file", act: "show" };
  const h = l[0].q ? "" : fold(l[0].s);
  if (TAKE.has(h) && l.length === 1) return { kind: "mbd", op: "file", act: "take" };
  if ((CUSTOMER.has(h) || SAVE.has(h)) && l.length > 1) {
    const customer = l.slice(1).map((t) => t.s).join(" ").trim().slice(0, 60);
    if (customer) return { kind: "mbd", op: "file", act: SAVE.has(h) ? "save" : "load", customer };
  }
  if (/^(?:#[0-9a-f]{6}|\d{1,3})$/.test(h) && l.length > 1) return { kind: "mbd", op: "file", act: "mean", color: h, when: parseWhen(l.slice(1).map((t) => t.s)) };
  throw new Error(tr("barvy soubor: „{0}“ neznám – {1}", l.map((t) => t.s).join(" "), fileUsage()));
}

export const generalUsage = (): string => tr("tolerance obecná ISO 2768-mK [Ra 3,2] · tolerance obecná \"ISO 22081\" · tolerance obecná zrušit");
/** obecná tolerance: „ISO 2768-mK“ v jednom tvaru, jiný předpis v uvozovkách; k tomu drsnost */
function parseGeneral(l: Tok[]): MbdCmd {
  if (l.length === 1 && !l[0].q && CLEAR.has(fold(l[0].s))) return { kind: "mbd", op: "general", clear: true };
  let ra: string | undefined;
  const rest: Tok[] = [];
  for (let i = 0; i < l.length; i++) {
    const m = l[i].q ? null : /^(R[az])(\d+(?:[.,]\d+)?)?$/i.exec(l[i].s);
    if (!m) rest.push(l[i]);
    else {
      const v = m[2] ?? l[++i]?.s ?? "";
      if (!/^\d+(?:[.,]\d+)?$/.test(v)) throw new Error(tr("tolerance plocha: za {0} patří hodnota, např. Ra 0,8", m[1]));
      ra = `R${m[1][1].toLowerCase()} ${v.replace(".", ",")}`;
    }
  }
  const s = rest.map((t) => t.s).join(" ").trim();
  const iso = /^(?:ISO\s*)?2768\s*[-–]?\s*([fmcv])\s*([HKL])?$/i.exec(s);
  const tol = iso ? `ISO 2768-${iso[1].toLowerCase()}${(iso[2] ?? "").toUpperCase()}` : /^ISO\s*22081$/i.test(s) ? "ISO 22081" : rest.length === 1 && rest[0].q && s ? s.slice(0, 80) : undefined;
  if ((s && !tol) || (!tol && !ra)) throw new Error(s ? tr("obecná tolerance: „{0}“ neznám – {1}", s, generalUsage()) : generalUsage());
  return { kind: "mbd", op: "general", ...(tol ? { tol } : {}), ...(ra ? { ra } : {}) };
}

const MEAS_H = W("měřicí", "měřící", "inspection", "measurement");
const MEAS_H2 = W("protokol", "report", "protocol");
const MEASURED = W("naměřeno", "measured", "gemessen");
const PIECE = W("kus", "piece", "teil");
const PASS = W("ok", "vyhovuje", "prošel", "pass", "go", "passt", "gut");
const FAIL = W("nok", "nevyhovuje", "neprošel", "fail", "nogo", "schlecht", "ausschuss");
export const measureUsage = (): string => tr("měřicí protokol · měřicí protokol pdf|csv · měřicí protokol barvy [vyp] · měřicí protokol smazat vše · naměřeno 1 10,012 2 ok [kus 2] · naměřeno 1 smazat");
function parseReport(l: Tok[]): MbdCmd {
  const w = l.map((t) => fold(t.s));
  if (!w.length || (w.length === 1 && LIST.has(w[0]))) return { kind: "mbd", op: "measure", act: "list" };
  if (w.length === 1 && (w[0] === "pdf" || w[0] === "csv")) return { kind: "mbd", op: "measure", act: w[0] };
  if (SHOW.has(w[0]) && (w.length === 1 || (w.length === 2 && OFF.has(w[1])))) return { kind: "mbd", op: "measure", act: "show", on: w.length === 1 };
  if (CLEAR.has(w[0]) && w.length === 2 && ALL.has(w[1])) return { kind: "mbd", op: "measure", act: "clear" };
  throw new Error(tr("měřicí protokol: „{0}“ neznám – {1}", l.map((t) => t.s).join(" "), measureUsage()));
}
/** dvojice číslo znaku a hodnota; jednotka za hodnotou se přeskočí */
function parseMeasured(l0: Tok[]): MbdCmd {
  let l = l0;
  let piece = 1;
  const k = l.findIndex((t) => PIECE.has(fold(t.s)));
  if (k >= 0) {
    piece = Number(l[k + 1]?.s);
    if (k !== l.length - 2 || !Number.isInteger(piece) || piece < 1) throw new Error(tr("naměřeno: za „{0}“ patří pořadové číslo kusu – {1}", l[k].s, measureUsage()));
    l = l.slice(0, k);
  }
  l = l.filter((t) => !/^(?:mm|[µμu]m)$/i.test(t.s));
  const vals: { no: string; v: number | boolean | null }[] = [];
  for (let i = 0; i < l.length; i += 2) {
    const no = l[i].s.replace(/[:=]$/, "");
    const x = l[i + 1]?.s;
    if (!/^\d+(?:\.\d+)?$/.test(no) || x === undefined) throw new Error(tr("naměřeno: číslo znaku a hodnota, např. naměřeno 1 10,012 – {0}", measureUsage()));
    const f = fold(x);
    const n = /^[+\-−]?\d+(?:[.,]\d+)?$/.test(x) ? Number(x.replace(",", ".").replace("−", "-")) : null;
    if (n === null && !PASS.has(f) && !FAIL.has(f) && !CLEAR.has(f)) throw new Error(tr("naměřeno {0}: „{1}“ není hodnota – číslo (10,012), ok, nok nebo smazat", no, x));
    if (vals.some((v) => v.no === no)) throw new Error(tr("naměřeno: znak {0} je zadaný dvakrát", no));
    vals.push({ no, v: n ?? (CLEAR.has(f) ? null : PASS.has(f)) });
  }
  if (!vals.length) throw new Error(measureUsage());
  return { kind: "mbd", op: "measure", act: "add", piece, vals };
}

/** řádek bezvýkresové dokumentace, jinak null (jiný příkaz) */
export function parseMbdLine(line: string): MbdCmd | null {
  const m = /^\s*(\S+)(?:\s+(\S+))?/.exec(line);
  if (!m) return null;
  const [h, h2] = [fold(m[1]), fold(m[2] ?? "")];
  if (WITHOUT.has(h) && !h2) throw new Error(withoutUsage());
  if (WITHOUT.has(h) && DRAWING.has(h2)) {
    const l = toks(line).slice(2).map((t) => fold(t.s));
    if (!l.length || (l.length === 1 && (CHECK.has(l[0]) || LIST.has(l[0])))) return { kind: "mbd", op: "check" };
    if (l.length === 1 && /^ste?p$/.test(l[0])) return { kind: "mbd", op: "check", step: true };
    const extra = l.slice(1);
    if (PACK.has(l[0]) && extra.length <= 2 && new Set(extra.map((x) => LINK.has(x))).size === extra.length && extra.every((x) => LINK.has(x) || LEAF.has(x)))
      return { kind: "mbd", op: "check", step: true, pack: true, ...(extra.some((x) => LINK.has(x)) ? { link: true as const } : {}), ...(extra.some((x) => LEAF.has(x)) ? { leaf: true as const } : {}) };
    if (CHANGES.has(l[0]) && l.length === 1) return { kind: "mbd", op: "changes" };
    if (CHANGES.has(l[0]) && l.length === 2 && SAVE.has(l[1])) return { kind: "mbd", op: "changes", save: true };
    if (CHANGES.has(l[0]) && SHOW.has(l[1]) && (l.length === 2 || (l.length === 3 && OFF.has(l[2])))) return { kind: "mbd", op: "changes", show: l.length === 2 };
    if (TECH.has(l[0]) && l.length === 1) return { kind: "mbd", op: "tech" };
    if (TECH.has(l[0]) && SHOW.has(l[1]) && (l.length === 2 || (l.length === 3 && OFF.has(l[2])))) return { kind: "mbd", op: "tech", show: l.length === 2 };
    throw new Error(tr("bez výkresu: „{0}“ neznám – {1}", l.join(" "), withoutUsage()));
  }
  if ((MEAS_H.has(h) && MEAS_H2.has(h2)) || h === "messprotokoll") return parseReport(toks(line).slice(h === "messprotokoll" ? 1 : 2));
  if (!h2 && MEAS_H.has(h) && h !== "measurement") throw new Error(measureUsage());
  if (MEASURED.has(h)) return parseMeasured(toks(line).slice(1));
  if (TOL_H.has(h) && FILE.has(h2)) {
    const l = toks(line).slice(2).map((t) => fold(t.s));
    if (!l.length || (l.length === 1 && LIST.has(l[0]))) return { kind: "mbd", op: "pmi" };
    if (l.length === 1 && TAKE.has(l[0])) return { kind: "mbd", op: "pmi", take: true };
    throw new Error(tr("tolerance soubor: „{0}“ neznám – {1}", l.join(" "), fileUsage()));
  }
  if (TOL_H.has(h) && GENERAL.has(h2)) return parseGeneral(toks(line).slice(2));
  if (h === "farbtabelle") return parseTable(toks(line).slice(1));
  if ((h === "barevna" && h2 === "tabulka") || (/^colou?r$/.test(h) && h2 === "table")) return parseTable(toks(line).slice(2));
  if (h === "barevna" && !h2) throw new Error(tableUsage());
  if (COLORS_H.has(h)) {
    const l = toks(line).slice(1);
    if (!l.length || (l.length === 1 && LIST.has(h2))) return { kind: "mbd", op: "legend" };
    if (BY.has(h2) && TOLS.has(fold(l[1]?.s ?? "")) && (l.length === 2 || (l.length === 3 && OFF.has(fold(l[2].s))))) return { kind: "mbd", op: "paint", on: l.length === 2 };
    if (OFF.has(h2) && l.length === 1) return { kind: "mbd", op: "paint", on: false };
    if (FILE.has(h2)) return parseFileColors(l.slice(1));
    if (PROPOSE.has(h2) && l.length === 1) return { kind: "mbd", op: "propose" };
    if (CONFIRM.has(h2) || DISMISS.has(h2)) {
      const w = l.slice(1).flatMap((t) => t.s.split(",")).filter(Boolean);
      if (!w.length) throw new Error(tr("barvy {0}: číslo návrhu nebo vše – výpis návrhů: barvy navrhnout", m[2]));
      return { kind: "mbd", op: CONFIRM.has(h2) ? "confirm" : "dismiss", which: w.length === 1 && ALL.has(fold(w[0])) ? "all" : w };
    }
    throw new Error(tr("barvy: „{0}“ neznám – {1}", l.map((t) => t.s).join(" "), colorsUsage()));
  }
  if (TOL_H.has(h) && !h2) throw new Error(tr("tolerance plocha: nejdřív plocha (F7), prvek (\"Díra 1\") nebo strana (horní) – {0}", mbdUsage()));
  if (!TOL_H.has(h) || !FACE_H.has(h2)) return null;
  const l = toks(line.replace(/(\bF\d+|["“”])\s*,\s*(?=F\d|["„])/gi, "$1 ")).slice(2);
  if (!l.length || (l.length === 1 && !l[0].q && LIST.has(fold(l[0].s)))) return { kind: "mbd", op: "list" };
  if (!l[0].q && CLEAR.has(fold(l[0].s))) {
    if (l.length === 2 && ALL.has(fold(l[1].s))) return { kind: "mbd", op: "clear", targets: "all" };
    const t = targetsOf(l.slice(1));
    if (!t.targets.length || t.n !== l.length - 1) throw new Error(tr("tolerance plocha zrušit: plocha (F7), prvek (\"Díra 1\") nebo vše – {0}", mbdUsage()));
    return { kind: "mbd", op: "clear", targets: t.targets };
  }
  const t = targetsOf(l, true);
  if (!t.targets.length) throw new Error(tr("tolerance plocha: nejdřív plocha (F7), prvek (\"Díra 1\") nebo strana (horní) – {0}", mbdUsage()));
  const facts = parseFacts(l.slice(t.n));
  if (!Object.keys(facts).length) throw new Error(tr("tolerance plocha: chybí údaj – {0}", mbdUsage()));
  return { kind: "mbd", op: "set", targets: t.targets, facts };
}

/** řádky AGENT_COMMANDS (agent.ts) */
export const MBD_COMMANDS = [
  {
    cmd: "tolerance plocha F7 F9|\"Díra 1\"|horní H7 | ±0,02 | Ra 0,8 | rovinnost 0,02 A | M8-6H | dosedací · tolerance plocha [seznam] · tolerance plocha zrušit F7|vše",
    en: "tolerance face F7 H7 / tolerance face F2 Ra 0.8 flatness 0.02 A / tolerance face \"Hole 1\" M8-6H / tolerance face F1 seat / tolerance face list / tolerance face clear F7",
    de: "toleranz fläche F7 H7 / toleranz fläche F2 Ra 0,8 ebenheit 0,02 A / toleranz fläche \"Bohrung 1\" M8-6H / toleranz fläche F1 auflage / toleranz fläche liste / toleranz fläche entfernen F7",
  },
  {
    cmd: "barvy podle tolerancí [vyp] · barvy · barvy navrhnout · barvy potvrdit 1 3|vše · barvy odmítnout 2|vše · výkres aktualizovat tolerance",
    en: "colors by tolerance [off] / colors / colors propose / colors confirm 1 3 / colors dismiss 2 / drawing update tolerances",
    de: "farben nach toleranzen [aus] / farben / farben vorschlagen / farben bestätigen 1 3 / farben ablehnen 2 / zeichnung aktualisieren toleranzen",
  },
  {
    cmd: "bez výkresu kontrola · bez výkresu step · bez výkresu balíček [odkaz] [legenda] · bez výkresu postup [barvy [vyp]] · bez výkresu změny [barvy [vyp]|uložit] · tolerance obecná ISO 2768-mK [Ra 3,2] · tolerance obecná zrušit",
    en: "without drawing check / without drawing step / without drawing package link / without drawing process [colors [off]] / without drawing changes [colors [off]] / tolerance general ISO 2768-mK Ra 3.2 / tolerance general clear",
    de: "ohne zeichnung prüfen / ohne zeichnung step / ohne zeichnung paket link / ohne zeichnung ablauf [farben [aus]] / ohne zeichnung änderungen [farben [aus]] / toleranz allgemein ISO 2768-mK Ra 3,2 / toleranz allgemein entfernen",
  },
  {
    cmd: "barevná tabulka [nástrojárna|obrábění|prázdná] · barevná tabulka řádek H7 #d92b2b \"popis\" · barevná tabulka smazat H7 · barevná tabulka uložit|načíst firma|\"tabulka.json\"",
    en: "color table toolshop / color table row H7 #d92b2b \"dowels\" / color table delete H7 / color table save company / color table load \"table.json\"",
    de: "farbtabelle werkzeugbau / farbtabelle zeile H7 #d92b2b \"Stifte\" / farbtabelle löschen H7 / farbtabelle speichern firma / farbtabelle laden \"tabelle.json\"",
  },
  {
    cmd: "barvy soubor · barvy soubor 1|#d92b2b H7 · barvy soubor zákazník \"Firma\" · barvy soubor uložit \"Firma\" · barvy soubor převzít · tolerance soubor [převzít]",
    en: "colors file / colors file 1 H7 / colors file customer \"Company\" / colors file save \"Company\" / colors file take / tolerance file take",
    de: "farben datei / farben datei 1 H7 / farben datei kunde \"Firma\" / farben datei speichern \"Firma\" / farben datei übernehmen / toleranz datei übernehmen",
  },
  {
    cmd: "měřicí protokol [pdf|csv] · naměřeno 1 10,012 2 ok [kus 2] · naměřeno 1 smazat · měřicí protokol barvy [vyp] · měřicí protokol smazat vše",
    en: "inspection report [pdf|csv] / measured 1 10.012 2 ok piece 2 / measured 1 delete / inspection report colors [off] / inspection report delete all",
    de: "messprotokoll [pdf|csv] / gemessen 1 10,012 2 ok teil 2 / gemessen 1 löschen / messprotokoll farben [aus] / messprotokoll löschen alle",
  },
];
