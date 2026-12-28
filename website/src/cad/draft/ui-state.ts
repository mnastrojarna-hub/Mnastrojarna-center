/**
 * Stav okna 2D výkresu, který není v dokumentu (vlna 24, kolo 4, stopa b – 2DP-*): přepínače stavového řádku
 * (MŘÍŽKA F7, KROK F9, ORTHO F8, POLÁRNÍ F10, UCHOP F3, tmavé / světlé pozadí) a požadavky textových příkazů na okno
 * (otevřít panel, rozbalit historii příkazového řádku F2).
 *
 * Jedno místo pro tlačítka, klávesy F i textové příkazy (`2d režimy …`, `2d panel …`, `2d historie`) – ve všech
 * cestách agenta (konzole, CLI, HTTP, window.mncad.draft). Pracovní plocha (draft-workspace.tsx) se připojí
 * (`attachDraftView`) a stav čte odsud; bez připojeného okna (CLI) příkazy jen vypíšou stav a ohlásí ℹ, nic tiše nemění.
 */
import type { SnapKind } from "./kinds";
import { DEFAULT_SNAPS, SNAP_KINDS } from "./snap";
import { noteBug } from "../w28hlaseni/quiet";

export type DraftPrefs = {
  dark: boolean;
  grid: boolean;
  gridSnap: boolean;
  ortho: boolean;
  polar: boolean;
  polarInc: number;
  osnap: boolean;
  osmodes: SnapKind[];
};

export const DEFAULT_DRAFT_PREFS: DraftPrefs = { dark: true, grid: false, gridSnap: false, ortho: false, polar: true, polarInc: 45, osnap: true, osmodes: DEFAULT_SNAPS };
/** polární přírůstky z nabídky stavového řádku */
export const POLAR_INCS = [5, 10, 15, 22.5, 30, 45, 90] as const;
export { SNAP_KINDS };

const KEY = "mn-cad-draft-prefs-v1";
let cur: DraftPrefs | null = null;
const subs = new Set<() => void>();

function load(): DraftPrefs {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    return raw ? { ...DEFAULT_DRAFT_PREFS, ...(JSON.parse(raw) as Partial<DraftPrefs>) } : DEFAULT_DRAFT_PREFS;
  } catch {
    return DEFAULT_DRAFT_PREFS;
  }
}

/** aktuální přepínače okna 2D výkresu (v prohlížeči z localStorage) */
export function draftPrefs(): DraftPrefs {
  if (!cur) cur = load();
  return cur;
}

/**
 * Změna přepínačů (tlačítko, klávesa F, text). ORTHO a POLÁRNÍ se vylučují jako v AutoCADu: zapnutí jednoho vypne druhý.
 */
export function setDraftPrefs(p: Partial<DraftPrefs>): DraftPrefs {
  const n = { ...draftPrefs(), ...p };
  if (p.ortho === true && p.polar === undefined) n.polar = false;
  if (p.polar === true && p.ortho === undefined) n.ortho = false;
  cur = n;
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(KEY, JSON.stringify(n));
  } catch (bug0) {
    noteBug(bug0, "ui-state.setDraftPrefs");
    /* soukromý režim – platí jen pro tuto relaci */
  }
  for (const f of subs) f();
  return n;
}

export function subscribeDraftPrefs(f: () => void): () => void {
  subs.add(f);
  return () => void subs.delete(f);
}

/** znovu načíst z úložiště (testy, jiné okno) */
export function resetDraftPrefs(p?: DraftPrefs) {
  cur = p ?? null;
  for (const f of subs) f();
}

/* ───────────────────────── okno (pracovní plocha) a požadavky na ně ───────────────────────── */

export type DraftViewRequest = { panel: string | null } | { history: boolean };
const views = new Set<(r: DraftViewRequest) => void>();

/** pracovní plocha 2D výkresu se připojí (obsluha požadavků panelu a historie); vrací odpojení */
export function attachDraftView(onRequest: (r: DraftViewRequest) => void): () => void {
  views.add(onRequest);
  return () => void views.delete(onRequest);
}

/** je otevřené okno 2D výkresu (pracovní plocha v aplikaci)? V CLI / HTTP ne. */
export const draftViewOpen = () => views.size > 0;

/** požadavek na okno; false = žádné okno není otevřené (CLI) */
export function requestDraftView(r: DraftViewRequest): boolean {
  if (!views.size) return false;
  for (const f of views) f(r);
  return true;
}

/** panely pracovní plochy (id → názvy cs / en / de); balíky fáze B mají své panely v ui-*.tsx se stejnými id */
export const DRAFT_PANELS: { id: string; cs: string[]; en: string[]; de: string[] }[] = [
  { id: "properties", cs: ["vlastnosti"], en: ["properties"], de: ["eigenschaften"] },
  { id: "layers", cs: ["hladiny", "hladina"], en: ["layers", "layer"], de: ["layer", "ebenen"] },
  { id: "annot-styles", cs: ["styly", "styly-poznámek", "kótovací-styly"], en: ["styles", "annotation-styles", "dimstyles"], de: ["stile", "bemaßungsstile"] },
  { id: "io", cs: ["dwg", "dxf", "dwg-dxf"], en: ["dwg", "dxf", "dwg-dxf"], de: ["dwg", "dxf", "dwg-dxf"] },
  { id: "blocks", cs: ["bloky"], en: ["blocks"], de: ["blöcke", "bloecke"] },
  { id: "pagesetup", cs: ["stránka", "vzhled-stránky"], en: ["page", "pagesetup"], de: ["seite", "seiteneinrichtung"] },
  { id: "plot", cs: ["tisk"], en: ["plot", "print"], de: ["plotten", "drucken"] },
];
