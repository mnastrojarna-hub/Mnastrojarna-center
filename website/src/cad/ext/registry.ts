/**
 * Registr prvků rozšíření (plochy, plech, pokročilé modelování…).
 *
 * Každý modul (soubor v `cad/ext/`) zavolá `registerExt({...})` pro každý svůj prvek a je importován z `cad/ext/index.ts`.
 * Prvek v dokumentu má tvar `{ type: "ext", ext: "<id>", data: {...} }`. Jádro (`build.ts`) při stavbě zavolá `build(data, ctx)`,
 * UI vykreslí formulář automaticky z `params` (nebo vlastní `Form` registrovaný v `components/cad/ext/registry.tsx`)
 * a tlačítko na pás karet podle `tab`/`group`. Vše musí běžet v Node (testy) i ve web workeru – žádné DOM API.
 *
 * Konvence: chyby házet jako `new Error("česky, lidsky")`; `build` vrací nové těleso (null = bez geometrie, např. referenční prvek);
 * booleovskou operaci s `ctx.body` si modul dělá sám (`mode` v datech: "new" | "add" | "cut" | "intersect").
 * Pro Pole/Zrcadlení lze zaregistrovat nástrojové těleso: `ctx.tools.set(featureId, { tool, mode })`.
 */
import { tr } from "../i18n";
import type * as r from "replicad";
import type { AxisDef, Direction, PlaneDef, Ref } from "../refs";
import type { BoolMode, CadDoc, Feature, Vec3 } from "../types";

export type Shape = r.Shape3D;
export type SketchF = Extract<Feature, { type: "sketch" }>;

export type ExtBuildCtx = {
  /** aktuální těleso (null = zatím žádné) */
  body: Shape | null;
  /** skici dostupné před tímto prvkem (id → skica) */
  sketches: Map<string, SketchF>;
  /** celý (vyřešený) dokument */
  doc: CadDoc;
  /** index prvku v historii */
  index: number;
  /** id prvku */
  featureId: string;
  /** nástrojová tělesa dřívějších prvků (pro pole/zrcadlení) */
  tools: Map<string, { tool: Shape; mode: BoolMode }>;
  /** všechna tělesa dílu (název → těleso) – více těles; `body` je aktivní/cílové */
  bodies?: Map<string, Shape>;
  /** název aktivního (cílového) tělesa */
  activeBody?: string | null;
  /** vyřeší rovinu zadanou odkazem nad tělesem před prvkem (parametr druhu „plane“) */
  resolvePlane?: (def: PlaneDef) => { origin: Vec3; normal: Vec3; xDir: Vec3 };
  /** vyřeší bod zadaný odkazem nad tělesem před prvkem (parametr druhu „point“) */
  resolvePoint?: (ref: Ref) => Vec3;
  /** vyřeší směr (hrana, normála plochy, dva body…) na jednotkový vektor (parametr druhu „direction“); `base` = normála pro druh „normal“ */
  resolveDirection?: (d: Direction, base?: { normal: Vec3; xDir?: Vec3 }) => Vec3;
  /** vyřeší osu (hrana, válcová plocha, dva body, osy skici…) na počátek a jednotkový směr (parametr druhu „axis“) */
  resolveAxis?: (def: AxisDef, sketchId?: string) => { origin: Vec3; dir: Vec3 };
  /** nahradí jiné (neaktivní) těleso dílu, nebo založí nové s tímto názvem (svarový kov) – aktivní těleso vrací `build` */
  putBody?: (name: string, shape: Shape) => void;
  /** odstraní jiné (neaktivní) těleso dílu (Smazat těleso, TV27-05) */
  dropBody?: (name: string) => void;
};

/** Parametr pro automatický formulář. */
export type ExtParam =
  | { key: string; label: string; kind: "number"; unit?: string; min?: number; max?: number; step?: number; hint?: string }
  | { key: string; label: string; kind: "bool"; hint?: string }
  | { key: string; label: string; kind: "enum"; options: { v: string; l: string }[]; hint?: string }
  | { key: string; label: string; kind: "text"; hint?: string }
  | { key: string; label: string; kind: "vec3"; hint?: string }
  /** výběr skici z historie (uloží id) */
  | { key: string; label: string; kind: "sketch"; hint?: string; /** prvek jde postavit i bez skici */ optional?: true }
  /** výběr více skic (uloží id[]) */
  | { key: string; label: string; kind: "sketches"; hint?: string }
  /** výběr dřívějšího prvku (uloží id) – např. pro pole */
  | { key: string; label: string; kind: "feature"; hint?: string; /** jen prvky rozšíření tohoto id (např. „surf.helix“) */ ext?: string }
  /** výběr více dřívějších prvků (uloží id[]; text i JSON smí prvek zadat názvem nebo `$last` – převede se na id) */
  | { key: string; label: string; kind: "features"; hint?: string }
  /** plochy/hrany vybrané v modelu (uloží number[]); UI přepne výběr */
  | { key: string; label: string; kind: "faces" | "edges"; hint?: string }
  /**
   * operace Přidat / Odebrat / Průnik. `newLabel` = vlastní význam uložené hodnoty „new“ u starších dokumentů (např. „Nahradit
   * tělesa“): formulář ji pak ukáže jako čtvrtou volbu, aby odpovídal stavbě; bez `newLabel` se „new“ zobrazí jako Přidat.
   */
  | { key: string; label: string; kind: "mode"; newLabel?: string }
  /** rovina zadaná odkazem (plocha, tři body, pomocná rovina…): ukládá `PlaneDef`; prázdné = základní rovina a odsazení prvku */
  | { key: string; label: string; kind: "plane"; hint?: string }
  /** bod zadaný odkazem (vrchol, střed hrany, bod skici…): ukládá `Ref`; prázdné = souřadnice prvku */
  | { key: string; label: string; kind: "point"; hint?: string }
  /**
   * směr (osa X / Y / Z, vektor čísly, podél hrany / osy válce, normála plochy, dva body…): ukládá `Direction`.
   * Starší dokumenty mají na stejném klíči „X“ / „Y“ / „Z“ nebo vektor [x, y, z] – stavba i formulář je převedou (`toDirection`).
   * `allowNormal` = nabídnout „kolmo na rovinu skici“ (prázdná hodnota); jinak je výchozí `fallback`.
   */
  | { key: string; label: string; kind: "direction"; allowNormal?: boolean; normalLabel?: string; hint?: string }
  /**
   * osa (počátek + směr: hrana, válcová plocha, dva body, globální osa, pomocná osa, osy skici `sketchKey`…): ukládá `AxisDef`.
   * Starší hodnoty „x“ / „y“ (osa skici) a „X“ / „Y“ / „Z“ (globální osa) se převedou (`toAxisDef`).
   */
  | { key: string; label: string; kind: "axis"; sketchKey?: string; hint?: string };

export type ExtTab = "create" | "surface" | "sheet" | "weld" | "tools" | "asm" | "drawing" | "body";

export type ExtDef = {
  /** jedinečné id, např. "surf.extrude" */
  ext: string;
  /**
   * popisek (pás karet, historie, formulář) – při čtení přeložený do AKTUÁLNÍHO jazyka (`registerExt` z něj udělá getter):
   * `label: tr("…")` se vyhodnotí při načtení modulu, v CLI / HTTP ještě před `--lang` – bez getteru by výchozí název
   * prvku zůstal česky (vlna 22, bod 22d, kolo 6)
   */
  label: string;
  /** popisek, jak ho modul zapsal (bez překladu – CLI: český zdroj); hledání prvku podle popisku přijme i ten */
  readonly labelSrc?: string;
  /** ikona: název z cad-icons nebo ikona zaregistrovaná přes registerIcon() v UI modulu */
  icon?: string;
  tone?: "sketch" | "create" | "feature" | "cut" | "pattern" | "ref" | "view" | "tool" | "file";
  /** karta pásu */
  tab: ExtTab;
  /** skupina na pásu (popisek pod tlačítky) */
  group: string;
  /** velké tlačítko */
  big?: boolean;
  hint?: string;
  kbd?: string;
  /** pořadí ve skupině */
  order?: number;
  /** výchozí data prvku; `extra` = např. { faces: [...] } z aktuálního výběru */
  make: (doc: CadDoc, extra?: Record<string, unknown>) => Record<string, unknown>;
  /** parametry pro automatický formulář (volitelné – modul může mít vlastní Form v UI registru) */
  params?: ExtParam[];
  /** co se má v modelu vybírat při úpravě prvku (klíč v datech, kam se ukládají indexy) */
  pick?: { kind: "faces" | "edges"; key: string };
  /** zobrazit model před tímto prvkem při úpravě (výběr ploch/hran na původním tělese) */
  rollback?: boolean;
  /** stavba geometrie: vrací nové aktuální těleso; null = prvek bez geometrie (těleso zůstává beze změny) */
  build?: (data: Record<string, unknown>, ctx: ExtBuildCtx) => Promise<Shape | null> | Shape | null;
  /** místo prvku spustí akci v UI (registrovanou v UI registru pod stejným id) – např. export rozvinu */
  action?: boolean;
  /**
   * Akce s čistým textovým výstupem (bez UI): engine ji provede sám nad aktivním dokumentem – stejný výpis v aplikaci i v CLI
   * (`kolo tabulka`). `arg` = argument z textového příkazu; chyba = ✗ řádku.
   */
  report?: (doc: CadDoc, arg?: string) => string[];
  /** jen pro sestavy / jen pro díly (výchozí: díly) */
  scope?: "part" | "assembly" | "both";
  /**
   * Starší prvek, který jen opakuje vestavěný prvek s chudším zadáním: na pásu karet, v paletě příkazů ani mezi zkratkami
   * se nenabízí, ale zůstává zaregistrovaný (staré dokumenty a obecný příkaz `prvek <id> …` dál fungují). Text = jednořádková
   * nápověda ve formuláři, kde najít vestavěnou náhradu.
   */
  legacy?: string;
  /**
   * Prvek je zaregistrovaný (staví se, má formulář, funguje obecný příkaz `prvek <id> …`), ale na pásu karet, v paletě příkazů
   * ani mezi zkratkami se nenabízí – nabízí ho jiný vstupní bod (průvodce Pružina s tabulkou pro `spring.*`, kola a ozubení:
   * jedno tlačítko průvodce pro všech 14 druhů).
   */
  hidden?: boolean;
  /**
   * Prvek ukládá své nástrojové těleso (`ctx.tools.set(featureId, …)`): lze ho vybrat v Zrcadlit prvky, Znovu použít nástroj
   * a v poli prvků. Formuláře nabízejí jen prvky rozšíření s tímto příznakem. Funkce = podle dat prvku (profil jako samostatná
   * tělesa nástroj neukládá) – ptejte se přes `hasExtTool(f)`.
   */
  toolBody?: boolean | ((data: Record<string, unknown>) => boolean);
  /**
   * Číselné parametry odvozené z jiných polí (vlna 22, bod 22d: Tažení po šroubovici s „Závit z katalogu“ = poloměr, stoupání
   * a hloubka z katalogu podle strany). Stavba používá tytéž hodnoty; formulář je ukáže živě jako „z katalogu“ místo
   * uložených čísel, která se nepoužijí. null = nic se neodvozuje (uložená čísla platí).
   */
  derive?: (data: Record<string, unknown>) => { values: Record<string, number>; source: string } | null;
};

const defs = new Map<string, ExtDef>();

export function registerExt(def: ExtDef) {
  if (defs.has(def.ext)) throw new Error(tr("Prvek rozšíření {0} je už zaregistrovaný.", def.ext));
  // popisek se přeloží až při čtení: jazyk běhu (CLI --lang, HTTP `lang`) se nastaví až po načtení modulů; v prohlížeči
  // (jazyk nastavený před načtením aplikace) je zdroj už přeložený a tr() ho vrátí beze změny
  const src = def.labelSrc ?? def.label;
  Object.defineProperty(def, "labelSrc", { value: src, enumerable: false, configurable: true });
  Object.defineProperty(def, "label", { get: () => tr(src), set: () => undefined, enumerable: true, configurable: true });
  defs.set(def.ext, def);
  return def;
}
export const getExt = (ext: string) => defs.get(ext);
export const allExt = () => [...defs.values()];
/** prvky nabízené v UI (pás karet, paleta, zkratky, nápověda) – bez starších duplicit (`legacy`) a skrytých prvků (`hidden`) */
export const visibleExt = () => allExt().filter((d) => !d.legacy && !d.hidden);
export const extByTab = (tab: ExtTab) => visibleExt().filter((d) => d.tab === tab).sort((a, b) => (a.order ?? 100) - (b.order ?? 100));

/** Uloží prvek nástrojové těleso (`toolBody`), které jde zrcadlit, opakovat v poli nebo znovu použít? Jen prvky rozšíření. */
export function hasExtTool(f: Feature): boolean {
  if (f.type !== "ext") return false;
  const tb = defs.get(f.ext)?.toolBody;
  return typeof tb === "function" ? tb(f.data ?? {}) : !!tb;
}

/** Zaregistruje nástrojové těleso prvku (pro Zrcadlit prvky / Pole / Znovu použít nástroj) a vrátí ho beze změny. */
export function setExtTool(ctx: ExtBuildCtx, tool: Shape, mode: BoolMode): Shape {
  ctx.tools.set(ctx.featureId, { tool: tool.clone() as Shape, mode });
  return tool;
}

/** Prvek rozšíření v dokumentu. */
export type ExtFeature = Extract<Feature, { type: "ext" }>;
export const isExt = (f: Feature): f is ExtFeature => f.type === "ext";
