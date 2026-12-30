import { cadLocale, tr } from "./i18n";
import { vaultGet, vaultRemove, vaultSet } from "./vault";
import { emptyDoc, type CadDoc } from "./types";
/** Uživatelské nastavení CAD – uložené v prohlížeči (localStorage), s exportem/importem JSON. */
import type { DisplayMode, MouseScheme } from "@/components/cad/viewport";
import { noteBug } from "./w28hlaseni/quiet";

export type Settings = {
  /** revize výchozích hodnot (migrace uložených nastavení) */
  rev?: number;
  // zobrazení
  /** motiv aplikace (vlna 25 kolo 16, GUI16-05): podle systému (výchozí) / světlý / tmavý – w25gui216/dark-theme.ts */
  theme?: import("./w25gui216/dark-theme").CadTheme;
  display: DisplayMode;
  bg: string;
  ortho: boolean;
  showGrid: boolean;
  /** při ukládání a exportu se zeptat na místo a název (vypnuto = přímé stažení pod výchozím názvem – automatizace, AI agenti) */
  askWhereToSave: boolean;
  showViewCube: boolean;
  showTriad: boolean;
  showChips: boolean;
  meshQuality: "draft" | "normal" | "fine";
  edgeWidth: 1 | 2;
  // ovládání
  mouse: MouseScheme;
  /** levé tlačítko táhne ve 3D: výběr oknem (výchozí) | otáčení (okno pak jen z prázdného místa) – box-pick-3d.ts */
  leftDrag: "window" | "orbit";
  invertZoom: boolean;
  zoomToCursor: boolean;
  confirmDelete: boolean;
  /** mikronávody u ikon pásu karet (bublina: co příkaz dělá, kdy ho použít, co vybrat, postup) */
  microTips: boolean;
  /** velikost ikon pásu a nabídek (UI26-02): 48 px (výchozí) / 60 / 76 px */
  iconSize?: "normal" | "large" | "huge";
  // jednotky
  units: "mm" | "inch";
  decimals: 1 | 2 | 3 | 4;
  angleDecimals: 0 | 1 | 2;
  // skica
  snapGrid: boolean;
  gridStep: number; // 0 = automaticky
  autoConstraints: boolean;
  showConstraints: boolean;
  autoExtrude: boolean; // po dokončení skici nabídnout vysunutí
  // soubory
  autosave: boolean;
  startScreen: boolean;
  defaultMaterial: string;
  recentLimit: number;
  // výkres
  author: string;
  sheet: "auto" | "A4" | "A3" | "A2" | "A1" | "A0";
  projection: "E" | "A";
  tolerance: string;
  /** obecná drsnost nových listů (R9a, vlna 24) – razítko „Ra 3,2 (√)“; prázdné = nedoplňuje se */
  roughness?: string;
  /** stav hran nových listů (R9a, ISO 13715); prázdné = nedoplňuje se */
  edges?: string;
  /** šablona razítka nových listů výkresu (cad/title-block.ts): iso7200 (výchozí), compact, toolmaker */
  titleTemplate?: "iso7200" | "compact" | "toolmaker";
  /** pojmenované šablony hlavičky s logem (vlna 22, bod 22j – cad/title-templates.ts) a výchozí pro nové listy (název) */
  titleTemplates?: import("./title-templates").TitleTemplateRec[];
  titleTemplateDefault?: string;
  /** uložené styly kót (w27vykres/dim-look.ts) a výchozí pro nové listy (název) */
  dimLooks?: import("./w27vykres/dim-look").DimLookRec[];
  dimLookDefault?: string;
  /** firemní barevná tabulka tolerancí (w28bezvykresu/table.ts) – díl bez vlastní tabulky ji převezme */
  colorTable?: import("./w28bezvykresu/table").ColorTable;
  /** BD28-07: barevné tabulky zákazníků (jméno = zákazník), podle kterých se čtou barvy v jejich souborech */
  customerTables?: import("./w28bezvykresu/table").ColorTable[];
  /** výkres se po změně modelu přepočítá sám (vlna 24, R15); vypnuto = nad listem výrazný pruh „Přepočítat výkres“ */
  autoRecompute?: boolean;
  /** R26: zastaralé soubory (STEP, PDF, DXF) se po uložení nebo po chvíli klidu přepíšou samy (nezadáno = vypnuto, program to jen nabídne – BD28-16) */
  familyAuto?: boolean;
  /** R26-05: změna dílu v jeho kartě se do sestavy převezme sama, jakmile se na ni přejde (nezadáno = vypnuto, jen nabídne) */
  familyParts?: boolean;
  /** vlna 26 (AU26-11): kontrola vyrobitelnosti – zvolená technologie a vlastní meze (jen odlišné od výchozích) */
  dfm?: { tech?: import("./w26vyroba/dfm-types").DfmTech | "auto"; limits?: Partial<import("./w26vyroba/dfm-types").DfmLimits> };
  // zkratky (příkaz → klávesa)
  shortcuts: Record<string, string>;
};

/** Zkratky ve 3D (díl, sestava). Zkratky nástrojů skici jsou zvlášť v DEFAULT_SKETCH_SHORTCUTS. */
export const DEFAULT_SHORTCUTS: Record<string, string> = {
  "view.iso": "0",
  "view.front": "1",
  "view.top": "2",
  "view.right": "3",
  "view.back": "4",
  "view.bottom": "5",
  "view.left": "6",
  "view.fit": "F",
  "view.ortho": "P",
  "tool.measure": "M",
  "tool.section": "X",
  "feature.extrude": "E",
  "feature.hole": "H",
  "feature.fillet": "B",
  "feature.chamfer": "N",
  "sketch.new": "S",
  "palette": "Ctrl+K",
  "file.save": "Ctrl+S",
  "file.open": "Ctrl+O",
  "edit.undo": "Ctrl+Z",
  "edit.redo": "Ctrl+Y",
};

/**
 * Zkratky ve skice (příkaz → klávesa). Platí jen při otevřené skice – je to jiný kontext než 3D, takže stejná
 * klávesa smí být použita jednou ve 3D (DEFAULT_SHORTCUTS) a jednou ve skice. Pořadí = pořadí v Nastavení a zároveň
 * priorita: mají-li dva příkazy skici stejnou zkratku, provede se ten dřívější (viz sketchShortcutAction).
 */
export const DEFAULT_SKETCH_SHORTCUTS: Record<string, string> = {
  "sketch.select": "V",
  "sketch.line": "L",
  "sketch.polyline": "K",
  "sketch.centerline": "X",
  "sketch.rect": "R",
  "sketch.circle": "C",
  "sketch.arc": "A",
  "sketch.ellipse": "E",
  "sketch.spline": "N",
  "sketch.point": "B",
  "sketch.polygon": "P",
  "sketch.slot": "S",
  "sketch.trim": "T",
  "sketch.offset": "O",
  "sketch.dimension": "D",
  "sketch.measure": "M",
  "sketch.horizontal": "H",
  "sketch.fit": "F",
  "sketch.grid": "G",
};

/** Popisky příkazů zkratek (Nastavení → Klávesové zkratky, `nastavení zkratky`) – český text = klíč překladu (tr). */
export const SHORTCUT_LABELS: Record<string, string> = {
  "view.iso": "Pohled: izometrie",
  "view.front": "Pohled: přední",
  "view.top": "Pohled: horní",
  "view.right": "Pohled: pravý",
  "view.back": "Pohled: zadní",
  "view.bottom": "Pohled: spodní",
  "view.left": "Pohled: levý",
  "view.fit": "Přizpůsobit model oknu",
  "view.ortho": "Perspektiva / pravoúhlá",
  "tool.measure": "Měření",
  "tool.section": "Řez modelem",
  "feature.extrude": "Vysunutí",
  "feature.hole": "Díra",
  "feature.fillet": "Zaoblení",
  "feature.chamfer": "Sražení",
  "sketch.new": "Nová skica",
  palette: "Paleta příkazů",
  "file.save": "Uložit projekt",
  "file.open": "Otevřít / import",
  "edit.undo": "Zpět",
  "edit.redo": "Znovu",
  // skica (skupina „Skica“ – platí jen při otevřené skice)
  "sketch.select": "Výběr",
  "sketch.line": "Úsečka",
  "sketch.polyline": "Lomená čára",
  "sketch.centerline": "Osa",
  "sketch.rect": "Obdélník",
  "sketch.circle": "Kružnice",
  "sketch.arc": "Oblouk 3 body",
  "sketch.ellipse": "Elipsa",
  "sketch.spline": "Spline",
  "sketch.point": "Bod",
  "sketch.polygon": "Mnohoúhelník",
  "sketch.slot": "Drážka",
  "sketch.trim": "Oříznout",
  "sketch.offset": "Odsadit",
  "sketch.dimension": "Kóta",
  "sketch.measure": "Měřit",
  "sketch.horizontal": "Vazba vodorovně (vybrané entity)",
  "sketch.fit": "Zobrazit vše",
  "sketch.grid": "Přichytit k mřížce",
};

/** Skupiny zkratek pro Nastavení → Klávesové zkratky (každá skupina = jeden kontext kláves). */
export const SHORTCUT_GROUPS: { id: "model" | "sketch"; defaults: Record<string, string> }[] = [
  { id: "model", defaults: DEFAULT_SHORTCUTS },
  { id: "sketch", defaults: DEFAULT_SKETCH_SHORTCUTS },
];

/** Výchozí klávesa příkazu (3D i skica); neznámý příkaz = prázdný text. */
export const defaultShortcut = (id: string): string => DEFAULT_SHORTCUTS[id] ?? DEFAULT_SKETCH_SHORTCUTS[id] ?? "";

/** Platná zkratka příkazu: uložená, jinak výchozí (nastavení uložená před přidáním příkazu ho neznají). */
export const shortcutOf = (shortcuts: Record<string, string> | null | undefined, id: string): string => shortcuts?.[id] ?? defaultShortcut(id);

/** Uložené zkratky doplněné o výchozí hodnoty všech příkazů (3D i skica). */
export const withDefaultShortcuts = (shortcuts?: Record<string, string> | null): Record<string, string> => ({ ...DEFAULT_SHORTCUTS, ...DEFAULT_SKETCH_SHORTCUTS, ...(shortcuts ?? {}) });

/**
 * Příkaz skici (např. „sketch.line“) pro stisknutou kombinaci kláves ve tvaru z `keyCombo`, nebo null. Na velikosti
 * písmen nezáleží. Hledá se jen mezi příkazy skici – zkratky 3D se ve skice nepoužívají, takže stejná klávesa ve 3D
 * nevadí. Při shodě více příkazů skici vyhrává ten dřív v DEFAULT_SKETCH_SHORTCUTS (duplicity se v Nastavení
 * nezakazují, stejně jako u 3D).
 */
/**
 * Odpovídá stisknutá kombinace (`keyCombo`) uložené zkratce? Na velikosti písmen nezáleží. Samotný Shift+písmeno
 * bez Ctrl/Alt platí i pro zkratku bez Shiftu (Shift / Caps Lock při psaní písmene nepřekáží), pokud pro něj není
 * vlastní zkratka – to rozhodne volající přesnou shodou přednostně.
 */
export function shortcutMatch(stored: string | undefined, combo: string, loose = true): boolean {
  const s = (stored ?? "").trim().toUpperCase();
  const c = combo.trim().toUpperCase();
  if (!s || !c) return false;
  if (s === c) return true;
  const sh = `${tr("Shift").toUpperCase()}+`;
  return loose && c.startsWith(sh) && c.length > sh.length && !c.includes("+", sh.length) && s === c.slice(sh.length);
}

export function sketchShortcutAction(shortcuts: Record<string, string> | null | undefined, combo: string): string | null {
  const c = combo.trim().toUpperCase();
  if (!c) return null;
  const ids = Object.keys(DEFAULT_SKETCH_SHORTCUTS);
  for (const id of ids) if (shortcutMatch(shortcutOf(shortcuts, id), c, false)) return id;
  for (const id of ids) if (shortcutMatch(shortcutOf(shortcuts, id), c)) return id;
  return null;
}

export const DEFAULT_SETTINGS: Settings = {
  rev: 7,
  display: "shadedEdges",
  bg: "auto",
  ortho: false,
  showGrid: false,
  askWhereToSave: true,
  showViewCube: true,
  showTriad: true,
  showChips: true,
  meshQuality: "normal",
  edgeWidth: 1,
  mouse: "zw3d",
  leftDrag: "window",
  invertZoom: false,
  zoomToCursor: true,
  confirmDelete: false,
  microTips: true,
  units: "mm",
  decimals: 2,
  angleDecimals: 1,
  snapGrid: true,
  gridStep: 0,
  autoConstraints: true,
  showConstraints: true,
  autoExtrude: false,
  autosave: true,
  startScreen: true,
  defaultMaterial: "ocel",
  recentLimit: 12,
  author: "",
  sheet: "auto",
  projection: "E",
  // R9a (vlna 24, zadání majitele): hlavička výkresu dílu má vždy obecné tolerance délek a úhlů + geometrie (ISO 2768-mK),
  // obecnou drsnost a hrany ISO 13715 – výchozí hodnoty firmy, nový list (člověk i agent) je dostane sám; změna v Nastavení
  tolerance: "ISO 2768-mK",
  roughness: "Ra 3,2",
  edges: "ISO 13715 -0,3",
  titleTemplate: "iso7200",
  shortcuts: withDefaultShortcuts(),
};

const KEY = "mn-cad-settings-v2";
const LEGACY = "mn-cad-prefs-v1";

/**
 * Nastavení platné v této kartě: poprvé načtené z prohlížeče, pak vždy to naposledy uložené (saveSettings). Čtou ho
 * i části aplikace, které nastavení nedostávají přes vlastnosti – skicář a pás skici (zkratky nástrojů skici) – vždy
 * až v okamžiku použití, takže změna v Nastavení platí hned, bez znovunačtení. Drží se i tehdy, když prohlížeč zápis
 * do úložiště nedovolí.
 */
let current: Settings | null = null;

/** Nastavení uložené v prohlížeči, nebo null (nic uloženo, úložiště nedostupné, poškozená data). */
function readStored(): Settings | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as Partial<Settings>;
      // rev 3: 3D mřížka je nově ve výchozím stavu vypnutá – dříve uložená nastavení ji měly zapnutou implicitně
      if (!s.rev || s.rev < 3) {
        s.showGrid = false;
        s.rev = 3;
      }
      // rev 4: nepředepsané tolerance se z Nastavení skutečně přenáší do nového listu (B55) – dřívější implicitní
      // výchozí „ISO 2768-mK“ uložené spolu s ostatním nastavením nebylo volbou uživatele, proto se vyprázdní
      if (s.rev < 4) {
        if (s.tolerance === "ISO 2768-mK") s.tolerance = "";
        s.rev = 4;
      }
      // rev 5 (vlna 24, R9a): obecné tolerance, drsnost a hrany jsou v hlavičce povinné – prázdná pole z dřívějška = výchozí firmy
      if (s.rev < 5) {
        if (!s.tolerance?.trim()) s.tolerance = DEFAULT_SETTINGS.tolerance;
        if (!s.roughness?.trim()) s.roughness = DEFAULT_SETTINGS.roughness;
        if (!s.edges?.trim()) s.edges = DEFAULT_SETTINGS.edges;
        s.rev = 5;
      }
      // rev 6 (vlna 26, UI26-04): výchozí pozadí 3D okna se řídí motivem; modrošedá uložená jen jako dřívější výchozí se převede
      if (s.rev < 6) {
        if (s.bg === "blue") s.bg = "auto";
        s.rev = 6;
      }
      // rev 7 (OP28): náčrt se sám nevysouvá – dřív zapnuté bez volby uživatele
      if (s.rev < 7) {
        s.autoExtrude = false;
        s.rev = 7;
      }
      return { ...DEFAULT_SETTINGS, ...s, gridStep: cleanGridStep(s.gridStep), shortcuts: withDefaultShortcuts(s.shortcuts) };
    }
    const legacy = localStorage.getItem(LEGACY);
    if (legacy) {
      const s = JSON.parse(legacy) as Partial<Settings>;
      return { ...DEFAULT_SETTINGS, ...s, shortcuts: withDefaultShortcuts(s.shortcuts) };
    }
  } catch (bug0) {
    noteBug(bug0, "settings.readStored");
    /* poškozená data */
  }
  return null;
}

export function loadSettings(): Settings {
  if (current) return current;
  const s = readStored() ?? { ...DEFAULT_SETTINGS, shortcuts: withDefaultShortcuts() };
  // v prohlížeči si první načtení pamatujeme (jedna pravda pro celou kartu); na serveru a v testech bez úložiště ne
  if (typeof localStorage !== "undefined") current = s;
  return s;
}

/** Zkratky platné právě teď (uložené doplněné o výchozí) – čte se v okamžiku stisku klávesy / vykreslení pásu. */
export const currentShortcuts = (): Record<string, string> => loadSettings().shortcuts;

export function saveSettings(s: Settings) {
  current = s;
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch (bug0) {
    noteBug(bug0, "settings.saveSettings");
    /* soukromý režim */
  }
}

/** Platný krok mřížky skici z Nastavení: kladné číslo, jinak 0 = automaticky podle přiblížení (B50 – záporný se neuloží). */
export const cleanGridStep = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);

/** Krok přichytávání skici [mm]: pevný z Nastavení (> 0), jinak automatický podle přiblížení. */
export const sketchGridStep = (fixed: number | undefined, auto: number): number => cleanGridStep(fixed) || auto;

/** Krok kreslených čar mřížky: pevný krok se při oddálení zředí (×5, ×10 …), aby čáry nebyly hustší než ~6 px. */
export function gridDrawStep(step: number, scale: number): number {
  let d = step;
  for (let i = 0; i < 12 && d * scale < 6; i++) d *= i % 2 ? 2 : 5;
  return d;
}

/** Nový prázdný díl s výchozím materiálem z Nastavení → Obecné (B46). */
export const newPartDoc = (name?: string, s: Pick<Settings, "defaultMaterial"> = loadSettings()): CadDoc => ({ ...emptyDoc(name), material: s.defaultMaterial || "ocel" });

/** Smí se mazat? Se zapnutou volbou „Potvrzovat mazání“ rozhodne dotaz `ask` (B48 – platí pro všechny cesty mazání). */
export async function deleteAllowed(ask: (msg: string) => Promise<boolean>, msg: string, s: Pick<Settings, "confirmDelete"> = loadSettings()): Promise<boolean> {
  return !s.confirmDelete || (await ask(msg));
}

export const exportSettings = (s: Settings) => JSON.stringify({ app: "mnastrojarna-cad-settings", version: 2, settings: s }, null, 2);

export function importSettings(json: string): Settings {
  const o = JSON.parse(json) as { app?: string; settings?: Partial<Settings> };
  if (o.app !== "mnastrojarna-cad-settings" || !o.settings) throw new Error(tr("Soubor není nastavení Mnástrojárna CAD."));
  return { ...DEFAULT_SETTINGS, ...o.settings, gridStep: cleanGridStep(o.settings.gridStep ?? 0), shortcuts: withDefaultShortcuts(o.settings.shortcuts) };
}

// ---------------- jednotky ----------------

const INCH = 25.4;

/** Formát délky podle nastavení (interně vždy mm). */
export function fmtLen(mm: number, s: Pick<Settings, "units" | "decimals">): string {
  const v = s.units === "inch" ? mm / INCH : mm;
  return `${v.toLocaleString(cadLocale(), { minimumFractionDigits: 0, maximumFractionDigits: s.decimals })} ${s.units === "inch" ? "in" : "mm"}`;
}

/**
 * Text výsledku (měření …) podle Nastavení → Obecné (B45): hodnoty s jednotkou mm / mm² / mm³ v palcích, je-li zvoleno,
 * a s nastaveným počtem desetinných míst délky; úhly (°) s desetinnými místy úhlu. Čísla bez jednotky (souřadnice,
 * směry) zůstávají. Čísla jsou ve formátu jazyka rozhraní (tak je píše jádro).
 */
export function fmtResultText(text: string, s: { units: Settings["units"]; decimals: number; angleDecimals: number }): string {
  const loc = cadLocale();
  const parts = new Intl.NumberFormat(loc).formatToParts(12345.6);
  const dec = parts.find((p) => p.type === "decimal")?.value ?? ".";
  const grp = parts.find((p) => p.type === "group")?.value ?? ",";
  const esc = (c: string) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const g = String.raw`[${esc(grp)}\u00a0\u202f]`;
  const num = String.raw`-?\d{1,3}(?:${g}\d{3})+(?:${esc(dec)}\d+)?|-?\d+(?:${esc(dec)}\d+)?`;
  const numRe = new RegExp(num, "g");
  const re = new RegExp(String.raw`((?:(?:${num})\s?/\s?)*(?:${num}))(\s?)(mm³|mm²|mm|°)(?![\p{L}\d])`, "gu");
  const parse = (n: string) => Number(n.replace(new RegExp(g, "g"), "").replace(dec, "."));
  return text.replace(re, (m, nums: string, sp: string, u: string) => {
    const k = u === "mm³" ? 3 : u === "mm²" ? 2 : u === "mm" ? 1 : 0;
    const inch = k > 0 && s.units === "inch";
    const d = k ? s.decimals : s.angleDecimals;
    const out = nums.replace(numRe, (n) => {
      const v = parse(n);
      if (!Number.isFinite(v)) return n;
      return (inch ? v / INCH ** k : v).toLocaleString(loc, { minimumFractionDigits: 0, maximumFractionDigits: d });
    });
    const unit = inch ? (k === 3 ? "in³" : k === 2 ? "in²" : "in") : u;
    return `${out}${sp}${unit}`;
  });
}

/** Převod zadané hodnoty v uživatelských jednotkách na mm. */
export const toMm = (v: number, units: Settings["units"]) => (units === "inch" ? v * INCH : v);
export const fromMm = (mm: number, units: Settings["units"]) => (units === "inch" ? mm / INCH : mm);

// ---------------- nedávné soubory (jen v šifrovaném úložišti – viz vault.ts) ----------------

export type RecentDoc = { id: string; name: string; kind: "part" | "assembly" | "draft"; at: number; features: number; thumb?: string };
const RECENT = "mn-cad-recent-v1";

export async function loadRecent(): Promise<RecentDoc[]> {
  try {
    const t = await vaultGet(RECENT);
    return t ? (JSON.parse(t) as RecentDoc[]) : [];
  } catch (bug0) {
    noteBug(bug0, "settings.loadRecent");
    return [];
  }
}

/** platný počet nedávných souborů (Nastavení → Soubory): celé číslo 1…30, jinak výchozích 12 */
export const recentLimitOf = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 30 ? v : 12);

/**
 * Přidá / aktualizuje záznam; bez nového náhledu zůstane dosavadní. Záznamy nad limitem se odeberou i s uloženým dokumentem
 * (QA-3 SETF-004, vlna 24 r3: dřív v úložišti zůstal šifrovaný dokument bez záznamu).
 */
export async function pushRecent(r: RecentDoc, limit = 12) {
  try {
    const list = await loadRecent();
    const prev = list.find((x) => x.id === r.id);
    const next = list.filter((x) => x.id !== r.id);
    next.unshift({ ...r, thumb: r.thumb ?? prev?.thumb });
    await writeRecent(next, limit);
  } catch (bug0) {
    noteBug(bug0, "settings.pushRecent");
    /* ignore */
  }
}

async function writeRecent(list: RecentDoc[], limit: number) {
  const n = recentLimitOf(limit);
  await vaultSet(RECENT, JSON.stringify(list.slice(0, n)));
  for (const x of list.slice(n)) vaultRemove(`mn-cad-doc-${x.id}`);
}

/**
 * Nový počet nedávných souborů platí hned (QA-3 SETF-004): seznam se zkrátí po uložení Nastavení, ne až při dalším
 * automatickém uložení dokumentu. Vrací počet ponechaných záznamů (bez úložiště 0).
 */
export async function trimRecent(limit: number): Promise<number> {
  try {
    const list = await loadRecent();
    if (list.length > recentLimitOf(limit)) await writeRecent(list, limit);
    return Math.min(list.length, recentLimitOf(limit));
  } catch (bug0) {
    noteBug(bug0, "settings.trimRecent");
    return 0;
  }
}

export async function removeRecent(id: string) {
  try {
    await vaultSet(RECENT, JSON.stringify((await loadRecent()).filter((x) => x.id !== id)));
    vaultRemove(`mn-cad-doc-${id}`);
  } catch (bug0) {
    noteBug(bug0, "settings.removeRecent");
    /* ignore */
  }
}

/** Uložení dokumentu k nedávnému záznamu (šifrovaně; v režimu „neukládat“ se nic nezapíše). */
export async function storeRecentDoc(id: string, json: string) {
  await vaultSet(`mn-cad-doc-${id}`, json);
}
export async function readRecentDoc(id: string): Promise<string | null> {
  return vaultGet(`mn-cad-doc-${id}`);
}

/** Normalizace zkratky z KeyboardEvent na tvar „Ctrl+Shift+K“. */
export function keyCombo(e: KeyboardEvent): string {
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push(tr("Ctrl"));
  if (e.altKey) parts.push(tr("Alt"));
  // Shift se zaznamená i u písmen (B53: Shift+B / Ctrl+Shift+B se dřív uložily jako B / Ctrl+B); u znaků, které Shift
  // teprve vytvoří (?, !, …), se nepíše – znak sám už je výsledek
  if (e.shiftKey && (e.key.length > 1 || /^\p{L}$/u.test(e.key))) parts.push(tr("Shift"));
  let k = e.key;
  if (k === " ") k = "Space";
  if (k.length === 1) k = k.toUpperCase();
  parts.push(k);
  return parts.join("+");
}

/**
 * QA3-U54: příkaz ze stejné skupiny kláves (3D / skica), kterému už kombinace `combo` patří, nebo null. Stejná klávesa
 * ve 3D a ve skice konflikt není (každá skupina je jiný kontext).
 */
export function shortcutConflict(shortcuts: Record<string, string> | null | undefined, groupId: "model" | "sketch", id: string, combo: string): string | null {
  const g = SHORTCUT_GROUPS.find((x) => x.id === groupId);
  if (!g || !combo.trim()) return null;
  for (const other of Object.keys(g.defaults)) if (other !== id && shortcutMatch(shortcutOf(shortcuts, other), combo, false)) return other;
  return null;
}

/**
 * Kombinace s Ctrl, které aplikace obsluhuje pevně (Zpět / Znovu, Uložit, Otevřít, paleta a konzole, knihovna a štítky,
 * Nastavení) bez ohledu na Shift a Alt: vlastní zkratka jiného příkazu by se na nich nikdy nespustila (vlna 24 r4 –
 * Ctrl+Shift+Y se uložila, ale stisk provedl Znovu). Vrací název pevné funkce, nebo null. Příkazy, které tu funkci samy
 * jsou (edit.undo, file.save …), výjimkou nejsou potřeba – jejich výchozí klávesa je právě ta pevná.
 */
const FIXED_CTRL_KEYS = (): Record<string, string> => ({ Z: tr("Zpět / Znovu"), Y: tr("Znovu"), S: tr("Uložit"), O: tr("Otevřít"), K: tr("Paleta příkazů / AI konzole"), L: tr("Knihovna / Štítky"), ",": tr("Nastavení") });
const FIXED_SHORTCUT_IDS = new Set(["edit.undo", "edit.redo", "file.save", "file.open", "palette"]);
export function reservedShortcut(id: string, combo: string): string | null {
  if (FIXED_SHORTCUT_IDS.has(id)) return null;
  const parts = combo.split("+").map((x) => x.trim());
  const key = (parts.pop() ?? "").toUpperCase();
  const ctrl = parts.some((x) => /^(ctrl|strg|cmd|meta|control)$/i.test(x) || x.toUpperCase() === tr("Ctrl").toUpperCase());
  return (ctrl && FIXED_CTRL_KEYS()[key]) || null;
}

/** QA3-U55: nastavení doplněné o šablony hlavičky z úložiště (ukládají se mimo stav aplikace – panel Razítko). */
export function withStoredTemplates(s: Settings, stored: Settings = loadSettings()): Settings {
  return { ...s, colorTable: stored.colorTable ?? s.colorTable, customerTables: stored.customerTables ?? s.customerTables, titleTemplates: stored.titleTemplates ?? s.titleTemplates, titleTemplateDefault: stored.titleTemplates ? stored.titleTemplateDefault : s.titleTemplateDefault, dimLooks: stored.dimLooks ?? s.dimLooks, dimLookDefault: stored.dimLooks ? stored.dimLookDefault : s.dimLookDefault };
}
