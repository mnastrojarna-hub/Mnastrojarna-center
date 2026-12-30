/**
 * Textový příkaz `nastavení` (vlna 24 r4, stopa n – řádky SET*, KSET, SETA rejstříku TEXT/GUI): každá volba okna Nastavení
 * má textovou cestu se stejným účinkem jako klik v okně. Jeden obecný příkaz pro celou rodinu:
 *
 *   nastavení [výpis]                          všechny klíče, hodnoty a možnosti
 *   nastavení <klíč>                           jeden klíč s možnostmi
 *   nastavení <klíč> <hodnota>                 změna (klíče jako window.mcad.setSettings nebo česky / anglicky / německy)
 *   nastavení <klíč> výchozí · nastavení výchozí    jeden klíč / vše na výchozí (Obnovit výchozí)
 *   nastavení export ["název.json"]            soubor nastavení jako tlačítko Export
 *   nastavení import "soubor.json"             načte přiložený soubor jako tlačítko Import
 *   nastavení zkratky                          klávesové zkratky (3D a skica)
 *   nastavení zkratka <příkaz> <klávesa> [přeřadit]   vlastní zkratka (Ctrl+Shift+B); výchozí | žádná
 *
 * Kontrola hodnot je jedna pro text i window.mcad.setSettings (agent-api.ts `applySettingsPatch`); neplatná hodnota = chyba
 * s možnostmi, nikdy tichá oprava. Rozbor je čistý (testovatelný), provedení v engine/ops/settings.ts.
 */
import { tr } from "./i18n";
import { MATERIALS } from "@/lib/mesh-metrics";
import { AGENT_SETTINGS_KEYS, applySettingsPatch, isBoolSetting, isTextSetting, settingsOptions, type AgentSettingsKey } from "./agent-api";
import { DEFAULT_SETTINGS, SHORTCUT_GROUPS, SHORTCUT_LABELS, defaultShortcut, exportSettings, importSettings, reservedShortcut, shortcutConflict, shortcutOf, withDefaultShortcuts, type Settings } from "./settings";

export type SettingsCmd =
  | { kind: "settings"; op: "list"; key?: AgentSettingsKey }
  | { kind: "settings"; op: "set"; key: AgentSettingsKey; value: unknown }
  | { kind: "settings"; op: "reset"; key?: AgentSettingsKey }
  | { kind: "settings"; op: "export"; name?: string }
  | { kind: "settings"; op: "import"; file: string }
  | { kind: "settings"; op: "shortcuts" }
  /** `combo` null = výchozí klávesa, "" = bez klávesy */
  | { kind: "settings"; op: "shortcut"; id: string; combo: string | null; reassign: boolean };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/[^a-z0-9.]/g, "");
const W = (...w: string[]) => new Set(w.map(fold));

const HEADS = W("nastavení", "nastaveni", "settings", "setting", "preferences", "prefs", "einstellungen", "einstellung", "optionen");
const LIST = W("výpis", "vypis", "seznam", "stav", "list", "show", "status", "liste", "anzeigen", "zeige");
const RESET = W("výchozí", "vychozi", "obnovit", "reset", "default", "defaults", "standard", "zurücksetzen", "zurucksetzen", "zuruecksetzen");
const EXPORT = W("export", "exportovat", "exportieren");
const IMPORT = W("import", "importovat", "importieren", "načíst", "nacist", "load", "laden");
const SHORTCUTS = W("zkratky", "klávesy", "klavesy", "shortcuts", "keys", "tastenkürzel", "tastenkurzel", "tastenkuerzel", "kürzel");
const SHORTCUT = W("zkratka", "klávesa", "klavesa", "shortcut", "key", "tastenkürzel", "kürzel", "kurzel", "taste");
const NONE = W("žádná", "zadna", "žádný", "zadny", "bez", "nic", "none", "nothing", "keine", "kein", "leer");
const REASSIGN = W("přeřadit", "preradit", "reassign", "zuweisen", "umbelegen", "neuzuweisen");
const YES = W("ano", "zap", "zapnout", "zapnuto", "on", "true", "1", "yes", "ja", "ein", "an", "aktiv");
const NO = W("ne", "vyp", "vypnout", "vypnuto", "off", "false", "0", "no", "nein", "aus", "inaktiv");

/** slova klíčů (cs / en / de, bez diakritiky a mezer; víceslovný klíč se čte spojený: „desetinná místa úhlu“) */
const KEY_WORDS: Record<AgentSettingsKey, string[]> = {
  units: ["jednotky", "delkovejednotky", "jednotka", "unit", "einheiten", "einheit", "lengthunits"],
  decimals: ["desetinnamista", "desetinnamistadelky", "desetiny", "presnost", "precision", "dezimalstellen", "nachkommastellen"],
  angleDecimals: ["desetinnamistauhlu", "desetinnamistauhly", "desetinyuhlu", "angleprecision", "winkeldezimalstellen", "winkelnachkommastellen"],
  confirmDelete: ["potvrzovatmazani", "potvrzenimazani", "potvrzovani", "confirm", "loschenbestatigen", "loeschenbestaetigen"],
  microTips: ["mikronavody", "navody", "tips", "tooltips", "mikrohilfen", "hilfen"],
  autoExtrude: ["nabidnoutvysunuti", "vysunutiposkice", "autovysunuti", "autoextrusion", "extrusionanbieten"],
  startScreen: ["uvodniobrazovka", "uvod", "start", "startbildschirm"],
  defaultMaterial: ["material", "vychozimaterial", "werkstoff", "standardwerkstoff"],
  display: ["styl", "zobrazeni", "vychozistyl", "style", "displaystyle", "darstellung"],
  bg: ["pozadi", "background", "hintergrund"],
  meshQuality: ["kvalitasite", "sit", "kvalita", "mesh", "quality", "netzqualitat", "netzqualitaet", "netz"],
  edgeWidth: ["tloustkahran", "tloustka", "edgewidth", "kantenstarke", "kantenstaerke"],
  ortho: ["pravouhle", "pravouhlepromitani", "orthographic", "orthografisch"],
  showGrid: ["mrizka", "mrizkaaosy", "grid", "raster", "gitter"],
  showViewCube: ["krychle", "navigacnikrychle", "viewcube", "navigationswurfel", "navigationswuerfel"],
  showTriad: ["osovykriz", "kriz", "triad", "achsenkreuz"],
  showChips: ["stitky", "informacnistitky", "chips", "infochips", "infoschilder"],
  mouse: ["mys", "schemamysi", "maus", "mausschema"],
  leftDrag: ["levetazeni", "levetlacitko", "linksziehen", "linkemaustaste"],
  zoomToCursor: ["priblizenikekurzoru", "kekurzoru", "zoomzumcursor", "zoomzummauszeiger"],
  invertZoom: ["obratitkolecko", "obracenekolecko", "obratitsmerkolecka", "kolecko", "invertwheel", "mausradumkehren"],
  snapGrid: ["prichytavat", "prichytavatkmrizce", "prichyceni", "snap", "rasterfang", "fangen"],
  gridStep: ["krokmrizky", "krok", "step", "rasterweite", "rasterschritt"],
  autoConstraints: ["autovazby", "automatickevazby", "autobedingungen", "automatischebedingungen"],
  showConstraints: ["znackyvazeb", "vazby", "constraints", "bedingungen", "bedingungssymbole"],
  author: ["autor", "kreslil", "zeichner", "verfasser"],
  sheet: ["format", "formatlistu", "list", "blatt", "blattformat"],
  projection: ["promitani", "projektion"],
  autoRecompute: ["prepocitavat", "prepocet", "automatickyprepocet", "recompute", "neuberechnen", "automatischneuberechnen"],
  tolerance: ["tolerance", "nepredepsanetolerance", "nepredepsane", "toleranz", "toleranzen", "allgemeintoleranzen"],
  roughness: ["drsnost", "obecnadrsnost", "rauheit", "oberflache", "oberflaeche"],
  edges: ["hrany", "stavhran", "kanten", "werkstuckkanten", "werkstueckkanten"],
  titleTemplate: ["razitko", "sablonarazitka", "druhrazitka", "titleblock", "schriftfeld", "schriftfeldvorlage"],
  titleTemplateDefault: ["hlavicka", "sablonahlavicky", "vychozihlavicka", "titletemplateheader", "kopfvorlage"],
  familyAuto: ["prepisovatsoubory", "automatikasouboru", "automatikarodiny", "autofiles", "updatefiles", "dateienautomatisch"],
  familyParts: ["prevzitzmenydilu", "automatikadilu", "autoparts", "teileautomatisch"],
  askWhereToSave: ["ptatse", "ptatseukladani", "dotaznaulozeni", "askonsave", "speicherortfragen", "nachfragen"],
  recentLimit: ["nedavne", "pocetnedavnych", "recent", "zuletzt", "zuletztgeoffnet"],
  theme: ["motiv", "motivaplikace", "barevnymotiv", "tmavyrezim", "theme", "colortheme", "colorscheme", "darkmode", "thema", "farbschema", "dunkelmodus"],
};

/** popisek klíče = text volby v okně Nastavení (už přeložený) */
const KEY_LABEL: Record<AgentSettingsKey, string> = {
  familyAuto: "Přepisovat zastaralé soubory (STEP, PDF, DXF) samo",
  familyParts: "Převzít změny dílů do sestavy samo",
  askWhereToSave: "Při ukládání a exportu se zeptat na místo a název souboru",
  meshQuality: "Kvalita sítě (přesnost zobrazení)",
  units: "Délkové jednotky",
  decimals: "Desetinná místa (délky)",
  angleDecimals: "Desetinná místa (úhly)",
  defaultMaterial: "Výchozí materiál nového dílu",
  author: "Kreslil (do razítka)",
  sheet: "Výchozí formát listu",
  projection: "Promítání",
  tolerance: "Nepředepsané tolerance",
  confirmDelete: "Potvrzovat mazání prvků a komponent",
  autoExtrude: "Po dokončení skici rovnou nabídnout vysunutí",
  autoConstraints: "Automatické vazby při kreslení",
  snapGrid: "Přichytávat k mřížce",
  gridStep: "Krok mřížky [mm]",
  display: "Výchozí styl zobrazení",
  ortho: "Pravoúhlé promítání jako výchozí",
  showGrid: "Mřížka a osy",
  bg: "Pozadí pracovní plochy",
  mouse: "Schéma myši",
  leftDrag: "Levé tlačítko táhne",
  microTips: "Mikronávody u ikon",
  startScreen: "Úvodní obrazovka při spuštění",
  showViewCube: "Navigační krychle (ViewCube)",
  showTriad: "Osový kříž vlevo dole",
  showChips: "Informační štítky (rozměry, hmotnost)",
  edgeWidth: "Tloušťka hran",
  zoomToCursor: "Přiblížení ke kurzoru",
  invertZoom: "Obrátit směr kolečka",
  showConstraints: "Zobrazovat značky vazeb",
  recentLimit: "Počet nedávných souborů",
  roughness: "Obecná drsnost",
  edges: "Hrany",
  titleTemplate: "Šablona razítka nových listů",
  titleTemplateDefault: "Výchozí šablona hlavičky nových listů",
  autoRecompute: "Přepočítávat výkres automaticky po změně modelu",
  theme: "Motiv aplikace",
};

/** volby, které mají účinek i bez aplikace (CLI): nový díl, nový list výkresu; ostatní řídí okno a myš */
export const SETTINGS_IN_ENGINE = new Set<AgentSettingsKey>(["defaultMaterial", "author", "sheet", "projection", "tolerance", "roughness", "edges", "titleTemplate", "titleTemplateDefault"]);

/** slova hodnot výčtů (cs / en / de) → hodnota nastavení */
const VALUE_WORDS: Partial<Record<AgentSettingsKey, Record<string, string | number>>> = {
  theme: { system: "system", podlesystemu: "system", systemovy: "system", auto: "system", automaticky: "system", os: "system", light: "light", svetly: "light", svetle: "light", hell: "light", dark: "dark", tmavy: "dark", tmave: "dark", dunkel: "dark" },
  units: { mm: "mm", milimetry: "mm", millimeter: "mm", millimetre: "mm", metric: "mm", metricky: "mm", inch: "inch", in: "inch", palce: "inch", palec: "inch", inches: "inch", zoll: "inch", imperial: "inch" },
  meshQuality: { draft: "draft", hruba: "draft", hrube: "draft", coarse: "draft", grob: "draft", normal: "normal", normalni: "normal", stredni: "normal", fine: "fine", jemna: "fine", jemne: "fine", fein: "fine" },
  display: { shadededges: "shadedEdges", hrany: "shadedEdges", shrany: "shadedEdges", stinovanyshranami: "shadedEdges", edges: "shadedEdges", kanten: "shadedEdges", shaded: "shaded", stinovany: "shaded", schattiert: "shaded", wireframe: "wireframe", dratovy: "wireframe", drahtmodell: "wireframe", hiddenline: "hiddenLine", skryte: "hiddenLine", skrytehrany: "hiddenLine", hidden: "hiddenLine", verdeckt: "hiddenLine", xray: "xray", pruhledny: "xray", rentgen: "xray", transparent: "xray", rontgen: "xray" },
  bg: { auto: "auto", podlemotivu: "auto", motiv: "auto", theme: "auto", motiv3d: "auto", blue: "blue", modry: "blue", modre: "blue", modrosedy: "blue", blau: "blue", light: "light", svetly: "light", svetle: "light", hell: "light", dark: "dark", tmavy: "dark", grafit: "dark", dunkel: "dark", white: "white", bily: "white", bile: "white", tisk: "white", weiss: "white", weis: "white" },
  edgeWidth: { "1": 1, tenke: 1, thin: 1, dunn: 1, duenn: 1, "2": 2, silne: 2, thick: 2, dick: 2 },
  mouse: { zw3d: "zw3d", solidworks: "solidworks", sw: "solidworks", inventor: "solidworks", simple: "simple", jednoduche: "simple", touchpad: "simple", einfach: "simple" },
  leftDrag: { window: "window", okno: "window", vyber: "window", vyberoknem: "window", fenster: "window", auswahl: "window", orbit: "orbit", otaceni: "orbit", otacet: "orbit", drehen: "orbit", rotate: "orbit" },
  sheet: { auto: "auto", automaticky: "auto", automatisch: "auto", a4: "A4", a3: "A3", a2: "A2", a1: "A1", a0: "A0" },
  projection: { e: "E", isoe: "E", evropske: "E", evropa: "E", european: "E", europe: "E", europaisch: "E", europaeisch: "E", a: "A", isoa: "A", americke: "A", usa: "A", american: "A", amerikanisch: "A" },
  titleTemplate: { iso7200: "iso7200", iso: "iso7200", standard: "iso7200", compact: "compact", kompaktni: "compact", kompakt: "compact", toolmaker: "toolmaker", nastrojarska: "toolmaker", nastrojarna: "toolmaker", werkzeugbau: "toolmaker" },
};
const MATERIAL_WORDS: Record<string, string> = { steel: "ocel", stahl: "ocel", stainless: "nerez", edelstahl: "nerez", inox: "nerez", aluminium: "hlinik", aluminum: "hlinik", alu: "hlinik", brass: "mosaz", messing: "mosaz", copper: "med", kupfer: "med", titanium: "titan", plast: "pom", plastic: "pom", kunststoff: "pom" };

const KEYS = AGENT_SETTINGS_KEYS as readonly AgentSettingsKey[];
/** klíč z 1–4 slov (nejdelší shoda) → klíč a počet slov */
function readKey(toks: string[]): { key: AgentSettingsKey; used: number } | null {
  for (let n = Math.min(4, toks.length); n >= 1; n--) {
    // prázdná hodnota v uvozovkách ("") není část klíče – `nastavení kreslil ""` = vyprázdnit, ne výpis (vlna 24, kolo 6 – R4O2-9)
    if (toks.slice(0, n).some((t) => !t.trim())) continue;
    const f = fold(toks.slice(0, n).join(""));
    const key = KEYS.find((k) => fold(k) === f) ?? KEYS.find((k) => KEY_WORDS[k]?.includes(f));
    if (key) return { key, used: n };
  }
  return null;
}

/** výpis možností klíče („mm | inch“, „true | false“, „0–1000“, „text“) */
export function settingsChoices(k: AgentSettingsKey): string {
  const o = settingsOptions(k);
  if (o) return o.map(String).join(" | ");
  if (isBoolSetting(k)) return "true | false";
  if (k === "gridStep") return tr("0 (automaticky) až 1000 mm");
  if (k === "recentLimit") return "1–30";
  if (k === "titleTemplateDefault") return tr("název uložené šablony hlavičky | žádná");
  return tr("text v uvozovkách");
}

const USAGE = () => tr("nastavení [výpis] · nastavení <klíč> [<hodnota> | výchozí] · nastavení výchozí · nastavení export · nastavení import \"soubor.json\" · nastavení zkratky · nastavení zkratka <příkaz> <klávesa> | výchozí | žádná [přeřadit]");

/** číslo z textu (desetinná čárka, přípona mm) */
const numOf = (t: string): number => {
  const m = /^([+-]?\d+(?:[.,]\d+)?)(mm)?$/i.exec(t.trim());
  return m ? Number(m[1].replace(",", ".")) : NaN;
};

/** hodnota klíče z textu → hodnota nastavení (kontrolu rozsahu udělá applySettingsPatch) */
function readValue(k: AgentSettingsKey, toks: string[]): unknown {
  const raw = toks.join(" ");
  if (isTextSetting(k) || k === "titleTemplateDefault") return NONE.has(fold(raw)) && k === "titleTemplateDefault" ? "" : raw;
  if (toks.length !== 1) throw new Error(tr("nastavení {0}: jedna hodnota ({1}) – zadáno „{2}“", k, settingsChoices(k), raw));
  const f = fold(raw);
  if (isBoolSetting(k)) {
    if (YES.has(f)) return true;
    if (NO.has(f)) return false;
    throw new Error(tr("nastavení {0}: ano | ne (true | false, zap | vyp) – zadáno „{1}“", k, raw));
  }
  if (k === "defaultMaterial") {
    const hit = MATERIALS.find((m) => fold(m.id) === f || fold(m.label) === f || fold(m.label.split(/[\s(]/)[0]) === f);
    const id = hit?.id ?? MATERIAL_WORDS[f];
    if (!id) throw new Error(tr("Nastavení „defaultMaterial“ má hodnoty {0} – zadáno {1}", MATERIALS.map((m) => m.id).join(" | "), JSON.stringify(raw)));
    return id;
  }
  if (k === "gridStep") {
    if (["auto", "automaticky", "automatisch"].includes(f)) return 0;
    const v = numOf(raw);
    if (!Number.isFinite(v)) throw new Error(tr("Nastavení „gridStep“ je krok mřížky skici v mm (0 = automaticky) – zadáno {0}", JSON.stringify(raw)));
    return v;
  }
  if (k === "decimals" || k === "angleDecimals" || k === "recentLimit") {
    const v = numOf(raw);
    if (!Number.isFinite(v)) throw new Error(tr("nastavení {0}: číslo ({1}) – zadáno „{2}“", k, settingsChoices(k), raw));
    return v;
  }
  const words = VALUE_WORDS[k];
  const v = words?.[f] ?? settingsOptions(k)?.find((o) => fold(String(o)) === f);
  if (v === undefined) throw new Error(tr("Nastavení „{0}“ má hodnoty {1} – zadáno {2}", k, settingsChoices(k), JSON.stringify(raw)));
  return v;
}

/* ───────────────────────── klávesové zkratky ───────────────────────── */
const SHORTCUT_IDS = (): string[] => SHORTCUT_GROUPS.flatMap((g) => Object.keys(g.defaults));
const groupOf = (id: string) => SHORTCUT_GROUPS.find((g) => id in g.defaults)!.id;
const NAMED_KEYS: Record<string, string> = {
  space: "Space", mezera: "Space", mezernik: "Space", leertaste: "Space", delete: "Delete", del: "Delete", entf: "Delete", smazat: "Delete",
  enter: "Enter", return: "Enter", tab: "Tab", backspace: "Backspace", insert: "Insert", ins: "Insert", einfg: "Insert", home: "Home", pos1: "Home", end: "End", ende: "End",
  pageup: "PageUp", pgup: "PageUp", bildauf: "PageUp", pagedown: "PageDown", pgdn: "PageDown", bildab: "PageDown",
  arrowup: "ArrowUp", up: "ArrowUp", nahoru: "ArrowUp", arrowdown: "ArrowDown", down: "ArrowDown", dolu: "ArrowDown", arrowleft: "ArrowLeft", left: "ArrowLeft", vlevo: "ArrowLeft", arrowright: "ArrowRight", right: "ArrowRight", vpravo: "ArrowRight",
};
for (let i = 1; i <= 12; i++) NAMED_KEYS[`f${i}`] = `F${i}`;

/**
 * Kombinace kláves z textu („Ctrl+Shift+B“, „strg+umschalt+b“, „F5“) ve stejném tvaru, jaký zapíše stisk v Nastavení
 * (settings.ts `keyCombo`): Ctrl, Alt, Shift, klávesa; Shift jen u písmen a pojmenovaných kláves.
 */
export function parseCombo(text: string): string {
  const parts = text.split("+").map((x) => x.trim());
  if (parts.some((x) => !x)) throw new Error(tr("klávesa „{0}“: části se píší za sebou přes + (Ctrl+Shift+B, F5)", text));
  let ctrl = false;
  let alt = false;
  let shift = false;
  let key = "";
  for (const p of parts) {
    const f = fold(p);
    if (["ctrl", "control", "ctl", "strg", "cmd", "command", "meta"].includes(f)) ctrl = true;
    else if (["alt", "option", "opt", "altgr"].includes(f)) alt = true;
    else if (["shift", "umschalt", "umschalttaste", "sh"].includes(f) || p === "⇧") shift = true;
    else {
      if (key) throw new Error(tr("klávesa „{0}“: jen jedna klávesa s modifikátory Ctrl / Alt / Shift", text));
      if ([...p].length === 1) key = p.toUpperCase();
      else if (NAMED_KEYS[f]) key = NAMED_KEYS[f];
      else if (f === "esc" || f === "escape") throw new Error(tr("klávesa Esc ruší záznam zkratky – vyberte jinou"));
      else throw new Error(tr("klávesa „{0}“: neznámá klávesa „{1}“ – písmeno, číslice, znak nebo F1–F12, Space, Delete, Enter, Tab, Home, End, PageUp, PageDown, šipky", text, p));
    }
  }
  if (!key) throw new Error(tr("klávesa „{0}“: chybí klávesa (samotné Ctrl / Alt / Shift nestačí)", text));
  if (shift && key.length === 1 && !/^\p{L}$/u.test(key)) throw new Error(tr("klávesa „{0}“: Shift s číslicí nebo znakem se píše výsledným znakem (Shift+1 = !)", text));
  return [...(ctrl ? [tr("Ctrl")] : []), ...(alt ? [tr("Alt")] : []), ...(shift ? [tr("Shift")] : []), key].join("+");
}

/** příkaz zkratky podle id („feature.fillet“) nebo popisku („Zaoblení“, „Pohled: izometrie“) */
function shortcutId(words: string[]): string {
  const q = fold(words.join(""));
  const ids = SHORTCUT_IDS();
  const hit = ids.find((id) => fold(id) === q) ?? ids.find((id) => fold(tr(SHORTCUT_LABELS[id] ?? id)) === q) ?? ids.find((id) => fold(SHORTCUT_LABELS[id] ?? "") === q);
  if (!hit) throw new Error(tr("nastavení zkratka: neznámý příkaz „{0}“ – příkazy vypíše nastavení zkratky (např. feature.fillet, sketch.point)", words.join(" ")));
  return hit;
}

/* ───────────────────────── import souboru nastavení ───────────────────────── */
/**
 * Soubor nastavení (tlačítko Import v okně Nastavení, `nastavení import "x.json"`) – vlna 24, kolo 6 (R4O2-7): každá hodnota
 * ze souboru projde TOUTÉŽ kontrolou jako `nastavení <klíč> <hodnota>` a window.mcad.setSettings (`applySettingsPatch`), zkratky
 * stejnou kontrolou jako `nastavení zkratka` (pevně obsazené Ctrl+Z / S / O / K / L / Y / „,“, klávesa jiného příkazu téže
 * skupiny, neznámá klávesa). Neplatná hodnota = chyba s výčtem všech nálezů a nic se nezmění – dřív se záporný krok mřížky
 * tiše přepsal na 0 a vyhrazené / kolizní zkratky se přijaly. Výsledek je celé nastavení ze souboru (chybějící klíče = výchozí,
 * jako dřív); uložené šablony hlavičky zůstanou, nenese-li je soubor.
 */
export function importSettingsChecked(json: string, cur: Settings, file = ""): { next: Settings; changed: AgentSettingsKey[] } {
  let raw: Record<string, unknown>;
  let imp: Settings;
  try {
    imp = importSettings(json);
    raw = (JSON.parse(json) as { settings: Record<string, unknown> }).settings;
  } catch (e) {
    throw new Error(tr("nastavení import „{0}“: {1}", file, e instanceof SyntaxError ? tr("soubor není platný JSON") : (e as Error).message));
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error(tr("nastavení import „{0}“: {1}", file, tr("Soubor není nastavení Mnástrojárna CAD.")));
  const errs: string[] = [];
  let next = { ...imp, colorTable: imp.colorTable ?? cur.colorTable, customerTables: imp.customerTables ?? cur.customerTables, titleTemplates: imp.titleTemplates ?? cur.titleTemplates, dimLooks: imp.dimLooks ?? cur.dimLooks, dimLookDefault: imp.dimLooks ? imp.dimLookDefault : cur.dimLookDefault } as Settings;
  // hodnota ze souboru, ne ta, kterou importSettings už „opravil“ (gridStep −5 → 0)
  for (const k of KEYS) {
    if (!(k in raw) && !(k in imp)) continue;
    try {
      next = applySettingsPatch(next, { [k]: k in raw ? raw[k] : (imp as Record<string, unknown>)[k] });
    } catch (e) {
      errs.push((e as Error).message);
    }
  }
  const sc = raw.shortcuts;
  if (sc !== undefined && (sc === null || typeof sc !== "object" || Array.isArray(sc))) errs.push(tr("zkratky („shortcuts“) jsou objekt příkaz → klávesa, např. {0}", '{ "feature.fillet": "Ctrl+Shift+B" }'));
  else if (sc) {
    const map = withDefaultShortcuts(sc as Record<string, string>);
    const known = new Set(SHORTCUT_IDS());
    const seen = new Set<string>();
    for (const [id, combo] of Object.entries(sc as Record<string, unknown>)) {
      if (!known.has(id)) continue; // příkaz, který tato verze nemá – klávesa nic nespustí (export ho nevynechá)
      if (typeof combo !== "string") {
        errs.push(tr("zkratka {0}: klávesa je text („Ctrl+Shift+B“, prázdný = bez klávesy) – zadáno {1}", id, JSON.stringify(combo)));
        continue;
      }
      if (!combo.trim()) continue;
      try {
        parseCombo(combo);
      } catch (e) {
        errs.push(`${id}: ${(e as Error).message}`);
        continue;
      }
      const fixed = reservedShortcut(id, combo);
      if (fixed) {
        errs.push(tr("zkratka {0} = {1}: kombinace je v aplikaci pevně obsazená („{2}“)", id, combo, fixed));
        continue;
      }
      const other = shortcutConflict(map, groupOf(id), id, combo);
      const pair = [id, other].sort().join("|");
      if (other && !seen.has(pair)) {
        seen.add(pair);
        errs.push(tr("zkratka {0} = {1}: klávesa už patří příkazu {2} („{3}“)", id, combo, other, tr(SHORTCUT_LABELS[other] ?? other)));
      }
    }
    next.shortcuts = map;
  } else next.shortcuts = withDefaultShortcuts();
  if (imp.titleTemplates) next.titleTemplates = imp.titleTemplates;
  if (errs.length) throw new Error(tr("nastavení import „{0}“: {1} neplatných hodnot – nic se nezměnilo: {2}", file, errs.length, errs.join("; ")));
  const changed = KEYS.filter((k) => JSON.stringify((cur as Record<string, unknown>)[k]) !== JSON.stringify((next as Record<string, unknown>)[k]));
  return { next, changed };
}

/* ───────────────────────── rozbor ───────────────────────── */
/** Rozbor řádku `nastavení …` (všechna slova včetně prvního); null = jiný příkaz. */
export function parseSettingsCommand(tokens: string[]): SettingsCmd | null {
  if (!HEADS.has(fold(tokens[0] ?? ""))) return null;
  const rest = tokens.slice(1);
  const f1 = fold(rest[0] ?? "");
  if (!rest.length || (LIST.has(f1) && rest.length === 1)) return { kind: "settings", op: "list" };
  if (RESET.has(f1) && rest.length === 1) return { kind: "settings", op: "reset" };
  if (EXPORT.has(f1)) {
    if (rest.length > 2) throw new Error(tr("nastavení export: nejvýš název souboru – {0}", USAGE()));
    return { kind: "settings", op: "export", ...(rest[1] ? { name: rest[1] } : {}) };
  }
  if (IMPORT.has(f1)) {
    if (rest.length !== 2) throw new Error(tr("nastavení import potřebuje přiložený soubor: nastavení import \"nastaveni.json\" (konzole → Připojit soubor…, window.mcad.attach, CLI --files)"));
    return { kind: "settings", op: "import", file: rest[1] };
  }
  if (SHORTCUTS.has(f1) && rest.length === 1) return { kind: "settings", op: "shortcuts" };
  if (SHORTCUT.has(f1)) {
    let words = rest.slice(1);
    const reassign = words.length > 0 && REASSIGN.has(fold(words[words.length - 1]));
    if (reassign) words = words.slice(0, -1);
    if (words.length < 2) throw new Error(tr("nastavení zkratka <příkaz> <klávesa> | výchozí | žádná [přeřadit] – např. nastavení zkratka feature.fillet Ctrl+Shift+B"));
    const last = words[words.length - 1];
    const id = shortcutId(words.slice(0, -1));
    const fl = fold(last);
    const combo = RESET.has(fl) ? null : NONE.has(fl) ? "" : parseCombo(last);
    return { kind: "settings", op: "shortcut", id, combo, reassign };
  }
  const k = readKey(rest);
  if (!k) throw new Error(tr("nastavení: neznámý klíč „{0}“ – klíče: {1} · {2}", rest[0], KEYS.join(", "), USAGE()));
  const vals = rest.slice(k.used);
  if (!vals.length || (vals.length === 1 && LIST.has(fold(vals[0])))) return { kind: "settings", op: "list", key: k.key };
  // „výchozí“ = výchozí hodnota klíče; u šablony razítka je „výchozí“ zároveň ISO 7200 – stejný výsledek
  if (vals.length === 1 && RESET.has(fold(vals[0]))) return { kind: "settings", op: "reset", key: k.key };
  const value = readValue(k.key, vals);
  // kontrola rozsahu hned při rozboru (chyba na řádku příkazu, nic se neprovede); šablona hlavičky až při provedení
  if (k.key !== "titleTemplateDefault") applySettingsPatch(DEFAULT_SETTINGS, { [k.key]: value });
  return { kind: "settings", op: "set", key: k.key, value };
}

/* ───────────────────────── provedení (čisté) ───────────────────────── */
const shown = (v: unknown): string => (v === undefined || v === "" ? "—" : typeof v === "string" ? (/[\s"]/.test(v) ? JSON.stringify(v) : v) : String(v));
const keyLine = (s: Settings, k: AgentSettingsKey) => `  ${k} = ${shown((s as Record<string, unknown>)[k])} · ${tr(KEY_LABEL[k])} · ${settingsChoices(k)}`;

export type SettingsStep = {
  /** nové nastavení k uložení; null = jen výpis */
  next: Settings | null;
  log: string[];
  /** soubor exportu */
  file?: { name: string; text: string };
  /** změněné klíče (pro poznámku, že v CLI nemají účinek) */
  changed?: AgentSettingsKey[];
};

/** Provede příkaz nad nastavením `cur`; `importText` = obsah souboru u `nastavení import`. Chyba = výjimka s návodem. */
export function settingsStep(cmd: SettingsCmd, cur: Settings, importText?: string): SettingsStep {
  switch (cmd.op) {
    case "list": {
      if (cmd.key) return { next: null, log: [tr("= nastavení {0}", cmd.key), keyLine(cur, cmd.key)] };
      return { next: null, log: [tr("= Nastavení ({0} klíčů; změna: nastavení <klíč> <hodnota>, zkratky: nastavení zkratky)", KEYS.length), ...KEYS.map((k) => keyLine(cur, k))] };
    }
    case "set": {
      const next = applySettingsPatch(cur, { [cmd.key]: cmd.value });
      const v = (next as Record<string, unknown>)[cmd.key];
      const same = JSON.stringify((cur as Record<string, unknown>)[cmd.key]) === JSON.stringify(v);
      return { next, changed: [cmd.key], log: [same ? tr("✓ nastavení {0} = {1} (beze změny) · {2}", cmd.key, shown(v), tr(KEY_LABEL[cmd.key])) : tr("✓ nastavení {0} = {1} (bylo {2}) · {3}", cmd.key, shown(v), shown((cur as Record<string, unknown>)[cmd.key]), tr(KEY_LABEL[cmd.key]))] };
    }
    case "reset": {
      if (cmd.key) {
        const v = (DEFAULT_SETTINGS as Record<string, unknown>)[cmd.key];
        const next = { ...cur, [cmd.key]: v } as Settings;
        return { next, changed: [cmd.key], log: [tr("✓ nastavení {0} = {1} (výchozí) · {2}", cmd.key, shown(v), tr(KEY_LABEL[cmd.key]))] };
      }
      // jako Obnovit výchozí + OK; uložené šablony hlavičky (panel Razítko) zůstanou – nejsou volbou okna
      const next: Settings = { ...DEFAULT_SETTINGS, shortcuts: withDefaultShortcuts(), titleTemplates: cur.titleTemplates, titleTemplateDefault: undefined, colorTable: cur.colorTable, customerTables: cur.customerTables, dimLooks: cur.dimLooks, dimLookDefault: undefined };
      const changed = KEYS.filter((k) => JSON.stringify((cur as Record<string, unknown>)[k]) !== JSON.stringify((next as Record<string, unknown>)[k]));
      const keys = Object.keys(next.shortcuts).filter((id) => shortcutOf(cur.shortcuts, id) !== next.shortcuts[id]).length;
      return { next, changed, log: [tr("✓ nastavení obnoveno na výchozí: změněno {0} klíčů{1}, zkratek {2}; uložené šablony hlavičky zůstávají", changed.length, changed.length ? ` (${changed.join(", ")})` : "", keys)] };
    }
    case "export": {
      const name = (cmd.name?.trim() || "mnastrojarna-cad-nastaveni.json").replace(/(\.json)?$/i, ".json");
      return { next: null, file: { name, text: exportSettings(cur) }, log: [] };
    }
    case "import": {
      if (importText === undefined) throw new Error(tr("nastavení import: soubor „{0}“ nelze přečíst", cmd.file));
      // hodnoty ze souboru projdou stejnou kontrolou jako text a window.mcad.setSettings – neplatná = chyba, nic se nezmění
      const { next, changed } = importSettingsChecked(importText, cur, cmd.file);
      return { next, changed, log: [tr("✓ nastavení načteno ze souboru „{0}“: změněno {1} klíčů{2}", cmd.file, changed.length, changed.length ? ` (${changed.join(", ")})` : "")] };
    }
    case "shortcuts": {
      const lines = SHORTCUT_GROUPS.flatMap((g) => [g.id === "sketch" ? tr("  Skica (platí při otevřené skice):") : tr("  3D model:"), ...Object.keys(g.defaults).map((id) => `    ${id} = ${shortcutOf(cur.shortcuts, id) || tr("bez klávesy")} · ${tr(SHORTCUT_LABELS[id] ?? id)}${shortcutOf(cur.shortcuts, id) !== g.defaults[id] ? tr(" (výchozí {0})", g.defaults[id]) : ""}`)]);
      return { next: null, log: [tr("= Klávesové zkratky (změna: nastavení zkratka <příkaz> <klávesa> | výchozí | žádná)"), ...lines] };
    }
    case "shortcut": {
      const combo = cmd.combo === null ? defaultShortcut(cmd.id) : cmd.combo;
      const label = tr(SHORTCUT_LABELS[cmd.id] ?? cmd.id);
      const shortcuts = { ...withDefaultShortcuts(cur.shortcuts) };
      // QA3-U54: klávesa už patří jinému příkazu téže skupiny – výslovně přeřadit (slovo přeřadit), jinak chyba
      const other = combo ? shortcutConflict(shortcuts, groupOf(cmd.id), cmd.id, combo) : null;
      const fixed = combo ? reservedShortcut(cmd.id, combo) : null;
      if (fixed) throw new Error(tr("nastavení zkratka: kombinace {0} je v aplikaci pevně obsazená („{1}“) – stisk by provedl tu funkci, ne „{2}“; zvolte jinou (např. Ctrl+Shift+B, Alt+F)", combo, fixed, label));
      if (other && !cmd.reassign) throw new Error(tr("nastavení zkratka: klávesa {0} už patří příkazu {1} („{2}“) – přeřadit: nastavení zkratka {3} {0} přeřadit (příkaz {1} pak zůstane bez klávesy)", combo, other, tr(SHORTCUT_LABELS[other] ?? other), cmd.id));
      shortcuts[cmd.id] = combo;
      if (other) shortcuts[other] = "";
      const next = { ...cur, shortcuts };
      return { next, log: [combo ? tr("✓ zkratka {0} („{1}“) = {2}{3}", cmd.id, label, combo, other ? tr(" – příkaz {0} je teď bez klávesy", other) : "") : tr("✓ zkratka {0} („{1}“) – bez klávesy", cmd.id, label)] };
    }
  }
}
