/**
 * Textové příkazy výkresu (čistý parser – bez jádra, testovatelný v Node):
 * - `výkres [A4|A3|A2|A1|A0] [na šířku|na výšku] [měřítko 1:2|auto] [pohledy přední,horní,iso] [řez XZ [odsazení N]|ne]
 *   [skryté ano|ne] [skryté v řezech ano|ne] [osy ano|ne] [tabulka děr ano|ne] [tabulka ozubení ano|ne] [promítání E|A]` – volby listu (tabulka VOLBY, další volba = řádek);
 * - `kótovat [chytře|celkově|nic] [řetězově|od základny]` – (pře)generuje Chytré kóty;
 * - `výkres tolerance <kóta> <tolerance>`, `výkres poznámka "…"`, `výkres nepředepsané ISO 2768-mK`, `výkres hrany …`,
 *   `výkres drsnost Ra 3,2`, `výkres stav [list N|vše]`;
 * - listy (`výkres list 2|"Detail"|nový|přejmenovat|smazat`), razítko (`výkres razítko číslo="…"`), revize, značky
 *   (`výkres značka drsnost Ra 1,6 na Ø40`), ruční kóty (`výkres kóta vodorovně pohled přední …`), úpravy a mazání
 *   (`výkres upravit a3 odsazení=8`, `výkres smazat a3`), detaily (`výkres detail přední v 10 5 poloměr 4`) a další modely.
 * Česky, anglicky (drawing, dimension) i německy (zeichnung, bemaßen). Provedení: cad/drawing-agent.ts (+ drawing-marks.ts).
 */
import { splitWhy } from "./w26vykres/tol-why";
import { isConfirmWord } from "./w26vykres/proposals";
import { tr } from "./i18n";
import type { DrawingOptions, ViewKey, ViewRotation } from "./drawing";
import { isPlaceTop, parseDrawingViews, type ViewsCmd } from "./agent-drawing-views";
import { parseDrawingQr, type QrCmd } from "./agent-drawing-qr";
import type { FitShow } from "./drawing-fits";
import { SECTION_AXIS, sectionAt, sectionText } from "./drawing-section";
import type { GdtRow, GdtSymbol, PlaneName, Vec2 } from "./types";
import { symbolText, type SymbolData } from "./ext/weld-symbol";
import { ringText, type RoughSym } from "./w27znacky/kresba";
import { parseFeedback, type FeedbackCmd } from "./w27vykres/feedback-cmd";
import { parseExtra, type ExtraCmd } from "./w27vykres/extra-cmd";
import { edgeOf, layOf, matOf, roughWordsOf, weldOfWords } from "./w27znacky/slova";
import { parseViewSet } from "./w27vykres/view-cmd-parse";
import { titleFieldOf, titleUsage, type TitleCmdField } from "./agent-title";

/** Pohled jako cíl značky / kóty: pohled modelu (front…), „section“ (řez), „iso“, „detail:A“ (detail), „model:<název>“ (další model). */
export type ViewRef = string;
/** Odkaz na list: číslo (od 1) nebo název. */
export type SheetRef = number | string;
/** formáty `výkres export …` (shodné s DrawingExportFormat v drawing-export.ts) */
export type DrawingFileFormat = "pdf" | "dxf" | "dwg" | "svg" | "csv" | "png";
/** Značka výkresu (nástroje Poznámka, Drsnost, Geom. tolerance, Základna, Text). */
export type MarkSpec =
  | { type: "note"; text: string; weld?: SymbolData; edge?: string }
  | ({ type: "roughness" } & RoughSym)
  | { type: "gdt"; symbol: GdtSymbol; value: string; datum?: string; rows?: GdtRow[] }
  | { type: "datum"; label?: string }
  | { type: "text"; text: string; size: number };
/** Kam značka ukazuje: na kótu / popis (popisek nebo id a1…), do bodu pohledu (mm modelu v rovině pohledu, y nahoru), nebo na list (mm listu od levého dolního rohu). */
export type MarkTarget = { on: string } | { view: ViewRef; at: Vec2 } | { sheet: Vec2 };
/** Ruční kóta (nástroj Kóta): body v mm modelu v rovině pohledu (y nahoru); odsazení v mm listu. */
export type ManualDim =
  | { kind: "horizontal" | "vertical" | "aligned"; view: ViewRef; p1: Vec2; p2: Vec2 }
  | { kind: "diameter" | "radius"; view: ViewRef; c: Vec2; r?: number; ang?: number; /** zalomený poloměr */ bend?: true }
  | { kind: "angle"; view: ViewRef; l1: [Vec2, Vec2]; l2: [Vec2, Vec2] };
/** Pole razítka. */
export type TitleField = "name" | "number" | "author" | "revision" | "date" | "material" | "tolerance" | "edges" | "note";
/** Úprava kóty / značky (výkres upravit). */
export type AnnPatch = { offset?: number; /** hodnota kóty podél kótovací čáry [mm listu, kladně vpravo / nahoru], null = najde si volné místo */ slide?: number | null; text?: string; suffix?: string; value?: string; datum?: string; height?: number; /** posun značky [mm listu, y nahoru] */ shift?: Vec2; /** kóta pomocná v závorce „(…)“ (ISO 129-1, vlna 24 R18) – ano / ne */ aux?: boolean; /** druh rozměru (vlna 27): běžný, teoretický, kontrolní, pomocný */ role?: "none" | "basic" | "check" | "aux"; /** desetinná místa hodnoty, null = automaticky */ places?: number | null; prefix?: string; /** drsnost: úběr, směr stop, způsob, dokola */ mat?: "remove" | "none" | null; lay?: "" | RoughSym["lay"]; proc?: string; around?: boolean; /** geometrická tolerance: charakteristika */ symbol?: GdtSymbol; /** další řádky rámečku ([] = jen jeden řádek) */ rows?: GdtRow[]; /** zalomený poloměr */ bend?: boolean; weld?: SymbolData };

export type DrawingCmd =
  | ExtraCmd
  /** volby listu (výkres A3 …) */
  | { k: "set"; opts: Partial<DrawingOptions>; summary: string[] }
  /**
   * kótovat chytře / celkově / nic / základní (Auto + Ø), řetězově / od základny; `functional` = funkční rozměry (nikdy
   * pomocné „(…)“; prázdné = zrušit), `holes` = polohy děr (auto / souřadnicově / tabulkou / od hran řetězově)
   */
  | { k: "dim"; mode: "smart" | "overall" | "none" | "auto"; style?: "chain" | "baseline"; functional?: number[]; holes?: "auto" | "ordinate" | "table" | "chain" }
  /**
   * tolerance ke kótě podle ČÍSELNÉ hodnoty modelu (74,175), druhu (Ø40, M8) nebo id (a12); `view` = jen kóty pohledu;
   * `fit` = výkres uložení (pole ISO 286, kontrola), `show` = zobrazení úchylek u kóty
   */
  | { k: "tol"; target: string; tol: string; /** doložená výjimka z R10 (N22-06) */ why?: string; fit?: boolean; show?: FitShow; view?: ViewRef }
  /** kontrola tolerancí: funkční rozměry (a tolerované rozměry předlohy) bez tolerance na listu */
  | { k: "tolcheck" }
  /** kontrola kót pro výrobní úplnost: velikosti, polohy, funkční prvky, tolerance (vlna 22, bod 18 – cad/dim-complete.ts) */
  | { k: "dimcheck"; /** `výkres kontrola úplnosti` (K1-6): jen n/n a seznam chybějících */ brief?: true }
  /**
   * doplnit chybějící kóty podle kontroly kót (GUI „Doplnit“): polohy / velikosti / vše, nebo položky číslem z `výkres kontrola kót`;
   * `full` = `výkres dokótovat` (K1-6): opakovat, dokud přibývá, a u každé nedoplněné položky důvod
   */
  | { k: "dimfill"; what: "all" | "size" | "pos"; only?: number[]; full?: true }
  /** pomocné pohledy, řezy lomenou čarou, částečné řezy, přerušení, uložení, značky revizí, zóny (cad/agent-drawing-views.ts) */
  | { k: "views"; cmd: ViewsCmd }
  /** nativní QR kód odkazu na listu (vlna 25 a15b – cad/agent-drawing-qr.ts, cad/drawing-qr.ts) */
  | QrCmd
  /** údaje u razítka: poznámka, nepředepsané tolerance, hrany, drsnost */
  /** `výkres drsnost potvrdit` – navržené značky drsnosti (V26-05) platí, otazník zmizí */
  | { k: "confirm" }
  /** BD28-15: tolerance a značky z modelu na list (nové, změněné, zrušené) */
  | { k: "mbd"; all?: true; /** jen vybrané údaje (`aktualizovat výstupy 3`) – klíče w28provazani/sheet-tols.ts */ take?: readonly string[]; /** id listu (jinak aktivní) */ at?: string }
  /** `výkres hodnocení` – strojařskost listu 0–100 změřená ze zpětně čteného PDF (V26-09) */
  | { k: "score" }
  | { k: "meta"; field: "note" | "tolerance" | "edges" | "roughness"; value: string }
  /** stav výkresu: aktivní list, zadaný list nebo všechny */
  | { k: "status"; sheet?: SheetRef | "all" }
  /** listy: přehled, přepnout (další příkazy pracují s ním), nový, přejmenovat, smazat; `then` = volby na stejném řádku */
  | { k: "sheet"; op: "list" }
  | { k: "sheet"; op: "select"; ref: SheetRef; then?: DrawingCmd }
  | { k: "sheet"; op: "new"; name?: string; then?: DrawingCmd }
  | { k: "sheet"; op: "rename"; ref?: SheetRef; name: string }
  | { k: "sheet"; op: "delete"; ref: SheetRef }
  /** výkresy dílu (více výkresů – cad/drawing-sets.ts): přehled, nový, přepnout, přejmenovat, smazat */
  | { k: "drawings"; op: "list" }
  | { k: "drawings"; op: "new"; name?: string }
  | { k: "drawings"; op: "select"; ref: SheetRef }
  | { k: "drawings"; op: "rename"; ref?: SheetRef; name: string }
  | { k: "drawings"; op: "delete"; ref: SheetRef }
  /** export do souboru: aktivní list, list N nebo všechny listy aktivního výkresu (PDF vícestránkové, jinak ZIP) */
  | { k: "export"; format: DrawingFileFormat; sheet?: SheetRef | "all"; dwgVersion?: string }
  /** VY-010 (kolo 4): zavřít výkresové prostředí (tlačítko „Zavřít výkres“) – výkres zůstává v dokumentu */
  | { k: "close" }
  /** vlna 26 (V26-09, V26-10): `výkres auto [A4…A0]` – celý strojařský list jedním příkazem (cad/w26vykres/auto.ts) */
  /** vlna 26 (N22-08): `výkres připojit díly` – platné listy dílů ze záložek ke kopiím v sestavě (w26vykres/attach.ts) */
  | { k: "attach" }
  | { k: "auto"; sheet?: Exclude<DrawingOptions["sheet"], "auto">; /** `výkres auto lomený řez` – řez lomenou čarou přes všechny druhy děr místo rovného */ step?: true; /** `výkres auto přehled` – přehledový list sestavy (MG27-12) */ overview?: true }
  /** razítko (prázdné = vypsat); pole včetně šablony a loga – cad/agent-title.ts */
  | { k: "title"; fields: Partial<Record<TitleCmdField, string>> }
  /** tabulka revizí */
  | { k: "rev"; op: "set"; rev: string; note: string; date?: string; author?: string }
  | { k: "rev"; op: "delete"; rev: string }
  /**
   * vydání listu (vlna 22, bod 20 – cad/doc-outputs.ts): `výkres vydat [B] ["popis"] [vše]` zapíše písmeno revize, revizi modelu
   * a datum; po změně modelu je vydaný list zastaralý (⚠ drawing.stale); `výkres vydat zrušit` vydání zruší
   */
  | { k: "issue"; op: "issue" | "withdraw"; rev?: string; note?: string; date?: string; all?: boolean }
  /** značka s odkazem (poznámka, drsnost, GD&T, základna, text); `shift` = posun popisku [mm listu, y nahoru] */
  | { k: "mark"; mark: MarkSpec; target: MarkTarget; shift?: Vec2 }
  /** ruční kóta; `offset` [mm listu], `text` = vlastní text místo hodnoty */
  | { k: "mdim"; dim: ManualDim; offset?: number; text?: string; /** `místo aN` (R15b): nová kóta nahradí osiřelou kótu aN – id, tolerance, text, revize zůstanou */ replace?: string }
  /** značka středu oblouku pohledu (R16 – cad/drawing-centers.ts): střed `c` v mm modelu v rovině pohledu, `r` = poloměr, je-li jich ve středu víc */
  | { k: "cmark"; view: ViewRef; c: Vec2; r?: number }
  /** přepočet výkresu po změně modelu (vlna 24, R15 – cad/drawing-recompute.ts): aktivní list, `all` = všechny listy dokumentu */
  | { k: "recompute"; all?: boolean }
  | FeedbackCmd
  /** úprava kóty / značky podle id (a1…) nebo popisku */
  | { k: "edit"; target: string; patch: AnnPatch }
  /** smazání kót / značek: id nebo popisky, „vlastní“ = všechny vlastní, „vše“ = všechny */
  | { k: "del"; targets: string[] | "custom" | "all" | "proposals" }
  /** detailní pohled: nový (střed v mm modelu v rovině pohledu, poloměr, měřítko, umístění středu na listu), úprava, smazání */
  /** `placeTop` = umístění od levého horního rohu listu (`umístit x y odshora` – agent-drawing-views.ts) */
  | { k: "detail"; op: "add"; view: ViewRef; at: Vec2; r: number; /** detail oknem: poloviční rozměry */ win?: Vec2; scale?: number; place?: Vec2; placeTop?: boolean }
  | { k: "detail"; op: "edit"; label: string; scale?: number; place?: Vec2; placeTop?: boolean }
  | { k: "detail"; op: "delete"; label: string }
  /** další model na listu (komponenta sestavy / otevřená záložka) */
  | { k: "model"; op: "add"; name: string; view?: ViewKey | "iso"; scale?: number | "auto" }
  | { k: "model"; op: "delete"; name: string };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const YES = new Set(["ano", "yes", "ja", "on", "true", "zapnout", "zap"]);
const NO = new Set(["ne", "no", "nein", "off", "false", "vypnout", "vyp", "zadny", "zadne", "none", "keine", "kein", "aus"]);

/** umístění kusovníku (cs / en / de) */
const BOM_ABOVE = ["nad", "nadrazitkem", "above", "oben", "uber", "ueber"];
const BOM_COLS = ["sloupce", "sloupcich", "vesloupcich", "columns", "cols", "spalten"];
/** úroveň kusovníku a pozic (V26-11) */
const BOM_SUBS = ["podsestavy", "popodsestavach", "subassemblies", "subs", "baugruppen", "unterbaugruppen"];
const BOM_PARTS = ["dily", "podilech", "parts", "teile", "einzelteile"];
const BOM_AUTO = ["auto", "automaticky", "automatic", "automatisch"];

const VIEW_WORDS: Record<string, ViewKey | "iso"> = {
  predni: "front", predniho: "front", front: "front", vorne: "front", vorderansicht: "front", hlavni: "front",
  zadni: "back", zadniho: "back", back: "back", hinten: "back", rueckansicht: "back", ruckansicht: "back",
  horni: "top", horniho: "top", top: "top", shora: "top", oben: "top", draufsicht: "top",
  spodni: "bottom", spodniho: "bottom", bottom: "bottom", zdola: "bottom", unten: "bottom", untersicht: "bottom",
  levy: "left", leveho: "left", left: "left", zleva: "left", links: "left",
  pravy: "right", praveho: "right", right: "right", zprava: "right", rechts: "right",
  iso: "iso", izometrie: "iso", isometrie: "iso", isometric: "iso", isometrisch: "iso", izo: "iso",
};
export const VIEW_CS: Record<ViewKey | "iso", string> = { front: "přední", back: "zadní", top: "horní", bottom: "spodní", left: "levý", right: "pravý", iso: "izometrie" };

/** Řádek tabulky voleb: slova (cs/en/de, bez diakritiky), nápověda a čtení hodnoty (vrátí počet spotřebovaných tokenů). */
type OptRow = {
  words: string[];
  help: () => string;
  read: (t: string[], i: number, o: Partial<DrawingOptions>, sum: string[]) => number;
  /** slovo začíná volbu jen s platnou hodnotou za ním – jinak je to slovo názvu (list „Pružina“: `výkres list nový Pružina`) */
  needs?: (next: string | undefined) => boolean;
};

const bool = (w: string | undefined, what: string): boolean => {
  const f = fold(w ?? "");
  if (YES.has(f)) return true;
  if (NO.has(f)) return false;
  throw new Error(tr("{0}: čekám ano / ne", what));
};
/** MG27-12: přehledový list sestavy */
const OVERVIEW_W = ["prehled", "prehledovy", "overview", "ubersicht", "uebersicht"];
const HALF = ["polovicni", "polovina", "half", "halb", "halbschnitt"];
const FULL = ["cely", "full", "voll", "vollschnitt"];
const SPRING_SIMPLE = ["zjednodusene", "zjednodusena", "zjednodusit", "simplified", "simple", "vereinfacht", "iso"];
const SPRING_FULL = ["plne", "plny", "plna", "full", "skutecne", "sroubovice", "voll", "vollstandig", "vollstaendig", "helix", "real"];
const ORIENT = ["na", "sirku", "sirka", "landscape", "quer", "querformat", "vysku", "vyska", "portrait", "hoch", "hochformat"];
/** slovo, kterým začíná další volba (konec výčtu pohledů) */
const isOptWord = (w: string, next?: string) => VOLBY.some((r) => r.words.includes(fold(w)) && (!r.needs || r.needs(next))) || ORIENT.includes(fold(w)) || /^a[0-4]$/i.test(w);

/** slova tabulky ozubení za „tabulka“ / samostatně */
const GEAR_WORDS = ["ozubeni", "gear", "gears", "gearing", "verzahnung", "geartable", "verzahnungstabelle"];
/** `ozubení [ano|ne]` / `gear [table] yes|no` od pozice slova ozubení `i` → počet přečtených slov */
function gearTableOpt(t: string[], i: number, o: Partial<DrawingOptions>, sum: string[]): number {
  const table = ["table", "tabelle", "tabulka"].includes(fold(t[i + 1] ?? "")) ? 1 : 0;
  o.gearTable = bool(t[i + 1 + table], tr("tabulka ozubení"));
  sum.push(o.gearTable ? tr("tabulka ozubení") : tr("bez tabulky ozubení"));
  return 2 + table;
}

/** `tabulka trubky ano|ne` (TR28-08) */
function tubeTableOpt(t: string[], i: number, o: Partial<DrawingOptions>, sum: string[]): number {
  o.tubeTable = bool(t[i + 1], tr("tabulka trubky"));
  sum.push(o.tubeTable ? tr("tabulka trubky") : tr("bez tabulky trubky"));
  return 2;
}

/** Volby příkazu „výkres“ – nová volba (např. natočení pohledu, poloviční řez) = nový řádek. */
export const VOLBY: OptRow[] = [
  {
    words: ["format", "list", "sheet", "blatt"],
    help: () => tr("formát A4|A3|A2|A1|A0|auto"),
    read: (t, i, o, sum) => {
      const v = (t[i + 1] ?? "").toUpperCase();
      if (v !== "AUTO" && !/^A[0-4]$/.test(v)) throw new Error(tr("formát listu: A4, A3, A2, A1, A0 nebo auto"));
      o.sheet = v === "AUTO" ? "auto" : (v as DrawingOptions["sheet"]);
      sum.push(o.sheet === "auto" ? tr("formát automaticky") : o.sheet);
      return 2;
    },
  },
  {
    words: ["meritko", "scale", "massstab"],
    help: () => tr("měřítko 1:2|2:1|1:1|auto"),
    read: (t, i, o, sum) => {
      const v = fold(t[i + 1] ?? "");
      if (v === "auto") o.scale = "auto";
      else {
        const m = /^(\d+(?:[.,]\d+)?)(?::(\d+(?:[.,]\d+)?))?$/.exec(v);
        const a = m ? parseFloat(m[1].replace(",", ".")) : NaN;
        const b = m?.[2] ? parseFloat(m[2].replace(",", ".")) : 1;
        if (!(a > 0 && b > 0)) throw new Error(tr("měřítko: 1:2, 2:1, 1:1 nebo auto"));
        o.scale = a / b;
      }
      sum.push(tr("měřítko {0}", t[i + 1]));
      return 2;
    },
  },
  {
    words: ["pohledy", "views", "ansichten", "pohled", "view"],
    help: () => tr("pohledy přední,horní,levý,pravý,zadní,spodní,iso"),
    read: (t, i, o, sum) => {
      const list: string[] = [];
      let j = i + 1;
      while (j < t.length && !isOptWord(t[j], t[j + 1])) list.push(...t[j++].split(/[,;]/).filter(Boolean));
      const views = { front: false, top: false, left: false, right: false, back: false, bottom: false, iso: false };
      for (const w of list) {
        const k = VIEW_WORDS[fold(w)];
        if (!k) throw new Error(tr("neznámý pohled „{0}“ – přední, horní, levý, pravý, zadní, spodní, iso", w));
        views[k] = true;
      }
      if (!list.length) throw new Error(tr("pohledy: vyjmenujte je čárkou, např. pohledy přední,horní,iso"));
      o.views = views;
      sum.push(tr("pohledy {0}", list.join(", ")));
      return j - i;
    },
  },
  {
    words: ["rez", "section", "schnitt"],
    help: () => tr("řez XZ|YZ|XY [odsazení N | Y=N] | řez ano | řez ne"),
    read: (t, i, o, sum) => {
      const v = fold(t[i + 1] ?? "");
      if (NO.has(v)) {
        o.section = null;
        o.sectionIn = undefined;
        sum.push(tr("bez řezu"));
        return 2;
      }
      // Q26-14a: `řez ano` = řez osou rotačního prvku, jinak středem dílu – rovinu dosadí výpočet listu (drawing-agent.ts)
      const auto = YES.has(v);
      const plane = (auto ? "XZ" : v.toUpperCase()) as PlaneName;
      if (!["XZ", "YZ", "XY"].includes(plane)) throw new Error(tr("řez: rovina XZ, YZ nebo XY (řez XZ odsazení 0), „řez ano“ (osou nebo středem dílu), nebo „řez ne“"));
      let n = 2;
      let offset = 0;
      let kind: "full" | "half" | undefined;
      let exact = false;
      let inView: ViewKey | undefined;
      for (;;) {
        const raw = t[i + n] ?? "";
        const w = fold(raw);
        // Q26-14b: souřadnice roviny na ose kolmé k rovině (`řez XZ Y=-7`) – jednoznačný zápis bez znaménkové konvence skici
        const co = /^([xyz])=(.*)$/i.exec(raw);
        if (!auto && ["odsazeni", "offset", "versatz", "posun"].includes(w)) {
          offset = parseFloat((t[i + n + 1] ?? "").replace(",", "."));
          if (!Number.isFinite(offset)) throw new Error(tr("řez: odsazení musí být číslo"));
          n += 2;
        } else if (!auto && co) {
          const ax = (["X", "Y", "Z"] as const)[SECTION_AXIS[plane]];
          const c = /^[+-]?\d+(?:[.,]\d+)?$/.test(co[2]) ? parseFloat(co[2].replace(",", ".")) : NaN;
          if (co[1].toUpperCase() !== ax || !Number.isFinite(c)) throw new Error(tr("řez {0}: souřadnice roviny se zadává na ose {1} – pište: řez {0} {1}=10 (nebo řez {0} odsazení N jako u skici)", plane, ax));
          offset = sectionAt(plane, c).offset;
          exact = true;
          n++;
        } else if (HALF.includes(w) || FULL.includes(w)) {
          kind = HALF.includes(w) ? "half" : "full";
          n++;
        } else if (["misto", "instead", "statt"].includes(w)) {
          // vlna 26 (V26-04): řez na místě pohledu (hlavní pohled v řezu), zarovnaný v průmětu
          const k = VIEW_WORDS[fold(t[i + n + 1] ?? "")];
          if (!k || k === "iso") throw new Error(tr("řez … místo <pohled>: přední, horní, levý, pravý, zadní nebo spodní, např. výkres řez XZ odsazení 0 místo přední"));
          inView = k as ViewKey;
          n += 2;
        } else break;
      }
      // odsazení podél normály roviny jako u skici (skica XZ odsazení 57 = rovina Y = −57) – cad/drawing-section.ts
      const sec = { plane, offset, normal: true, ...(kind ? { kind } : {}) };
      o.section = { ...sec, ...(auto ? { auto: true } : {}), ...(exact ? { exact: true } : {}) };
      o.sectionIn = inView; // bez zadání řez vedle; `řez … místo předního` ho kreslí na místě pohledu (vlna 26)
      const kindText = kind === "half" ? tr(" (poloviční)") : kind === "full" ? tr(" (celý)") : "";
      sum.push(auto ? tr("řez osou nebo středem dílu") + kindText : tr("řez {0}", sectionText(sec)) + kindText);
      return n;
    },
  },
  {
    words: ["skryte", "hidden", "verdeckt", "verdeckte"],
    help: () => tr("skryté ano|ne · skryté v řezech ano|ne"),
    read: (t, i, o, sum) => {
      // C3 (vlna 24 kolo 3): v pohledu s částečným / lomeným řezem se skryté hrany nekreslí – `skryté v řezech ano` je vrátí
      if (["v", "in"].includes(fold(t[i + 1] ?? "")) && ["rezech", "rezy", "sections", "schnitten", "schnitte"].includes(fold(t[i + 2] ?? ""))) {
        o.hiddenInSections = bool(t[i + 3], tr("skryté hrany v řezech"));
        sum.push(o.hiddenInSections ? tr("skryté hrany i v pohledech s řezem") : tr("bez skrytých hran v pohledech s řezem"));
        return 4;
      }
      o.hidden = bool(t[i + 1], tr("skryté hrany"));
      sum.push(o.hidden ? tr("skryté hrany") : tr("bez skrytých hran"));
      return 2;
    },
  },
  {
    words: ["osy", "axes", "centerlines", "achsen", "mittellinien"],
    help: () => tr("osy ano|ne"),
    read: (t, i, o, sum) => {
      o.centerLines = bool(t[i + 1], tr("osy"));
      sum.push(o.centerLines ? tr("osy") : tr("bez os"));
      return 2;
    },
  },
  {
    words: ["tabulka", "holetable", "bohrungstabelle"],
    help: () => tr("tabulka děr ano|ne · tabulka ozubení ano|ne"),
    read: (t, i, o, sum) => {
      // tabulka údajů pružiny (EN ISO 2162-2): `tabulka pružiny ano|ne` (drawing-springtable.ts)
      if (["pruziny", "pruzin", "pruzina", "springs", "spring", "federn", "feder"].includes(fold(t[i + 1] ?? ""))) {
        o.springTable = bool(t[i + 2], tr("tabulka pružiny"));
        sum.push(o.springTable ? tr("tabulka pružiny") : tr("bez tabulky pružiny"));
        return 3;
      }
      // tabulka ohýbané trubky (w28trubky/table.ts): „tabulka trubky ne“
      if (["trubky", "trubka", "trubek", "tube", "tubes", "rohr", "rohre"].includes(fold(t[i + 1] ?? ""))) return tubeTableOpt(t, i + 1, o, sum) + 1;
      // tabulka ozubení (kola a ozubení, drawing-geartable.ts): „tabulka ozubení ano“
      if (GEAR_WORDS.includes(fold(t[i + 1] ?? ""))) return gearTableOpt(t, i + 1, o, sum) + 1;
      const two = ["der", "holes"].includes(fold(t[i + 1] ?? ""));
      o.holeTable = bool(t[i + (two ? 2 : 1)], tr("tabulka děr"));
      sum.push(o.holeTable ? tr("tabulka děr") : tr("bez tabulky děr"));
      return two ? 3 : 2;
    },
  },
  {
    // technické podmínky z modelu (vlna 26, N19-19a); „podmínky list“ = samostatný list (agent-drawing-pos.ts)
    words: ["podminky", "conditions", "vorschriften"],
    help: () => tr("podmínky ano|ne"),
    read: (t, i, o, sum) => {
      o.techTable = bool(t[i + 1], tr("tabulka technických podmínek"));
      o.techPlace = undefined;
      sum.push(o.techTable ? tr("tabulka technických podmínek") : tr("bez tabulky technických podmínek"));
      return 2;
    },
  },
  {
    words: ["tubetable", "rohrtabelle"],
    help: () => tr("tabulka trubky ano|ne"),
    read: (t, i, o, sum) => tubeTableOpt(t, i, o, sum),
  },
  {
    words: ["springtable", "federtabelle"],
    help: () => tr("tabulka pružiny ano|ne"),
    read: (t, i, o, sum) => {
      o.springTable = bool(t[i + 1], tr("tabulka pružiny"));
      sum.push(o.springTable ? tr("tabulka pružiny") : tr("bez tabulky pružiny"));
      return 2;
    },
  },
  {
    // EN „gear table yes“, DE „verzahnungstabelle ja“, jedno slovo „geartable“
    words: ["geartable", "verzahnungstabelle", "gear", "gears", "gearing", "verzahnung"],
    help: () => tr("tabulka ozubení ano|ne"),
    read: (t, i, o, sum) => gearTableOpt(t, i, o, sum),
    needs: (next) => YES.has(fold(next ?? "")) || NO.has(fold(next ?? "")) || ["table", "tabelle", "tabulka"].includes(fold(next ?? "")),
  },
  {
    words: ["otoceni", "rotation", "drehung", "natoceni", "rotate"],
    help: () => tr("otočení 0|90|180|270|bokem"),
    read: (t, i, o, sum) => {
      // vlna 26 (AU26-12): hlavní pohled ze strany −X – délka podél osy Y leží na listu vodorovně
      if (["bokem", "sideways", "seitlich"].includes(fold(t[i + 1] ?? ""))) {
        o.rotation = 1000;
        sum.push(tr("hlavní pohled z boku (osa Y vodorovně)"));
        return 2;
      }
      const v = Number((t[i + 1] ?? "").replace(/°$/, ""));
      if (![0, 90, 180, 270].includes(v)) throw new Error(tr("otočení hlavního pohledu: 0, 90, 180 nebo 270 (°)"));
      o.rotation = v as ViewRotation;
      sum.push(tr("otočení {0}°", v));
      return 2;
    },
  },
  {
    words: ["kusovnik", "bom", "stuckliste", "partslist"],
    help: () => tr("kusovník ano|ne|nad|sloupce|auto|list|podsestavy|díly"),
    read: (t, i, o, sum) => {
      // umístění kusovníku (vlna 22, bod 17): nad razítkem, ve sloupcích vlevo od razítka, automaticky (list = samostatný list – agent-drawing-pos.ts)
      const v = fold(t[i + 1] ?? "");
      if (BOM_ABOVE.includes(v) || BOM_COLS.includes(v) || BOM_AUTO.includes(v)) {
        o.bomTable = true;
        o.bomPlace = BOM_ABOVE.includes(v) ? "above" : BOM_COLS.includes(v) ? "columns" : "auto";
        sum.push(o.bomPlace === "above" ? tr("kusovník nad razítkem") : o.bomPlace === "columns" ? tr("kusovník ve sloupcích vlevo od razítka") : tr("kusovník automaticky (nad razítkem, dlouhý ve sloupcích)"));
        return 2;
      }
      if (BOM_SUBS.includes(v) || BOM_PARTS.includes(v)) {
        o.bomLevel = BOM_SUBS.includes(v) ? "subs" : "parts";
        sum.push(o.bomLevel === "subs" ? tr("kusovník a pozice po podsestavách") : tr("kusovník a pozice po dílech"));
        return 2;
      }
      o.bomTable = bool(t[i + 1], tr("kusovník"));
      sum.push(o.bomTable ? tr("kusovník nad razítkem") : tr("bez kusovníku"));
      return 2;
    },
  },
  {
    // MG27-12: přehledový list sestavy (dispozice) – bez požadavku na výkresy dílů
    words: OVERVIEW_W,
    help: () => tr("přehled ano|ne"),
    read: (t, i, o, sum) => {
      const v = fold(t[i + 1] ?? "");
      const given = YES.has(v) || NO.has(v);
      o.overview = !NO.has(v);
      sum.push(o.overview ? tr("přehledový list sestavy (nenahrazuje výkresy dílů)") : tr("výrobní list sestavy"));
      return given ? 2 : 1;
    },
  },
  {
    words: ["balonky", "balloons", "positionsnummern", "pozice", "positionen"],
    help: () => tr("balónky ano|ne"),
    read: (t, i, o, sum) => {
      o.balloons = bool(t[i + 1], tr("balónky"));
      sum.push(o.balloons ? tr("pozice komponent (balónky)") : tr("bez balónků"));
      return 2;
    },
  },
  {
    // pružiny na výkrese: zjednodušeně podle ISO 2162-1 (obrys vinutí + osy; výchozí) nebo plným tvarem šroubovice (pomalé)
    words: ["pruziny", "pruzina", "springs", "spring", "federn", "feder"],
    help: () => tr("pružiny zjednodušeně|plně"),
    needs: (v) => SPRING_SIMPLE.includes(fold(v ?? "")) || SPRING_FULL.includes(fold(v ?? "")),
    read: (t, i, o, sum) => {
      const v = fold(t[i + 1] ?? "");
      if (SPRING_SIMPLE.includes(v)) o.springs = "simple";
      else if (SPRING_FULL.includes(v)) o.springs = "full";
      else throw new Error(tr("pružiny: zjednodušeně (ISO 2162-1, rychlé) nebo plně (skutečná šroubovice, pomalé)"));
      sum.push(o.springs === "full" ? tr("pružiny plně (šroubovice)") : tr("pružiny zjednodušeně (ISO 2162-1)"));
      return 2;
    },
  },
  {
    // vlna 26 (V26-03): menší 3D náhled s popisem měřítka – `náhled auto` (místo i měřítko samy) nebo `náhled 1:2 v x y`
    words: ["nahled", "preview", "vorschau"],
    help: () => tr("náhled auto|ne|1:2 v x y (3D náhled v menším měřítku, mm od levého horního rohu listu)"),
    needs: (v) => /^(auto|ne|no|nein|\d+:\d+)$/.test(fold(v ?? "")),
    read: (t, i, o, sum) => {
      const v = fold(t[i + 1] ?? "");
      if (v === "auto" || NO.has(v)) {
        o.isoNote = v === "auto";
        o.isoAt = undefined;
        sum.push(o.isoNote ? tr("3D náhled v menším měřítku s popisem") : tr("izometrie bez popisu měřítka"));
        return 2;
      }
      const m = /^(\d+):(\d+)$/.exec(v);
      const at = ["v", "at", "bei"].includes(fold(t[i + 2] ?? "")) ? [t[i + 3], t[i + 4]].map((x) => parseFloat((x ?? "").replace(",", "."))) : [];
      if (!m || !(+m[1] > 0 && +m[2] > 0) || at.length !== 2 || !at.every(Number.isFinite)) throw new Error(tr("náhled: měřítko a místo levého horního rohu, např. výkres náhled 1:2 v 250 20, nebo náhled auto"));
      o.isoNote = true;
      o.isoAt = { x: at[0], y: at[1], scale: +m[1] / +m[2] };
      sum.push(tr("3D náhled {0}", v));
      return 5;
    },
  },
  {
    // vlna 26 (V26-01): posun celé skupiny pohledů na listu (kóty u rámu) – počítá ho `výkres auto`
    words: ["skupina", "group", "gruppe"],
    help: () => tr("skupina dx dy (posun všech pohledů, mm listu, y dolů)"),
    needs: (v) => /^-?\d+([.,]\d+)?$/.test(v ?? ""),
    read: (t, i, o, sum) => {
      const [x, y] = [t[i + 1], t[i + 2]].map((v) => parseFloat((v ?? "").replace(",", ".")));
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(tr("skupina: posun dx dy v mm, např. výkres skupina 10 0"));
      o.viewShift = x || y ? [x, y] : undefined;
      sum.push(tr("posun pohledů {0} {1} mm", x, y));
      return 3;
    },
  },
  {
    // vlna 27 (VM27-11): vyvážené rozmístění pohledů po ploše listu (nové listy) nebo přisazení vlevo nahoru
    words: ["rozmisteni", "placement", "anordnung"],
    help: () => tr("rozmístění vyvážené|nahoře (pohledy po celé ploše listu, nebo vlevo nahoře)"),
    needs: (v) => /^(vyvaz|balanc|ausgewog|nahor|top|oben)/.test(fold(v ?? "")),
    read: (t, i, o, sum) => {
      const v = fold(t[i + 1] ?? "");
      if (/^(vyvaz|balanc|ausgewog)/.test(v)) o.balance = true;
      else if (/^(nahor|top|oben)/.test(v)) o.balance = undefined;
      else throw new Error(tr("rozmístění: vyvážené (po celé ploše listu) nebo nahoře (vlevo nahoře)"));
      sum.push(o.balance ? tr("pohledy vyváženě po ploše listu") : tr("pohledy vlevo nahoře"));
      return 2;
    },
  },
  {
    words: ["promitani", "projection", "projektion"],
    help: () => tr("promítání E|A"),
    read: (t, i, o, sum) => {
      const v = (t[i + 1] ?? "").toUpperCase();
      if (v !== "E" && v !== "A") throw new Error(tr("promítání: E (evropské) nebo A (americké)"));
      o.projection = v;
      sum.push(tr("promítání ISO {0}", v));
      return 2;
    },
  },
];

const SUB: Record<string, DrawingCmd["k"] | "note" | "tolerance" | "edges" | "roughness"> = {
  tolerance: "tol", tol: "tol", toleranz: "tol", licovani: "tol", toleranci: "tol", tolerances: "tol", toleranzen: "tol",
  poznamka: "note", note: "note", notiz: "note", hinweis: "note",
  nepredepsane: "tolerance", general: "tolerance", allgemein: "tolerance", allgemeintoleranz: "tolerance", allgemeintoleranzen: "tolerance",
  hrany: "edges", edges: "edges", kanten: "edges", werkstuckkanten: "edges",
  drsnost: "roughness", roughness: "roughness", rauheit: "roughness", rauigkeit: "roughness", oberflache: "roughness",
  stav: "status", status: "status", zustand: "status", info: "status", report: "status", bericht: "status",
};

/**
 * Příkaz „výkres …“ (tokeny za slovem výkres) → povel; prázdné = jen otevřít výkres (null).
 * `raw` = text řádku za slovem výkres (zachová uvozovky a zápis klíč="hodnota s mezerami"); bez něj se složí z tokenů.
 */
export function parseDrawing(tokens: string[], raw?: string): DrawingCmd | null {
  if (!tokens.length) return null;
  const auto = parseAuto(tokens); // vlna 26 (V26-10): výkres auto [A4…A0]
  if (auto) return auto;
  if (tokens.length === 2 && ATTACH_W.includes(fold(tokens[0])) && ["dily", "vykresy", "parts", "teile"].includes(fold(tokens[1]))) return { k: "attach" };
  if (tokens.length === 1 && SCORE_W.includes(fold(tokens[0]))) return { k: "score" };
  if ((tokens.length === 2 || tokens.length === 3) && MBD_UPD.has(fold(tokens[0])) && MBD_TOL.has(fold(tokens[1])) && (tokens.length === 2 || ALL_W.has(fold(tokens[2])))) return { k: "mbd", ...(tokens.length === 3 ? { all: true as const } : {}) };
  const dck = parseDimCheck(tokens);
  if (dck) return dck;
  const rt = rawTokens(raw ?? tokens.map((t) => (/\s/.test(t) ? `"${t}"` : t)).join(" "));
  const vs = parseViewSet(rt); // vlna 27: měřítko, posun, výřez, natočení a styl jednoho pohledu
  if (vs) return { k: "views", cmd: vs };
  const ex = parseExtra(rt); // vlna 27: výkres kóty zarovnat / rozestoupit, výkres obláček
  if (ex) return ex;
  const fb = parseFeedback(rt); // vlna 27: výkres změny / ukázat / najít
  if (fb) return fb;
  const vw = parseDrawingViews(rt);
  if (vw) return vw.op === "fit-set" ? { k: "tol", target: vw.target, tol: vw.code, fit: true, ...(vw.show ? { show: vw.show } : {}) } : { k: "views", cmd: vw };
  const qr = parseDrawingQr(rt); // vlna 25 a15b: nativní QR kód odkazu na listu (cad/agent-drawing-qr.ts)
  if (qr) return qr;
  const more = parseDrawingMore(rt);
  if (more) return more;
  const sub = SUB[fold(tokens[0])];
  const rest = tokens.slice(1).join(" ").trim();
  if (sub === "status") return parseStatus(rt.slice(1));
  if (sub === "tol") {
    const usage = tr("výkres tolerance <kóta> <tolerance> [pohled <p>] – kóta hodnotou (74,175), druhem (Ø40, M8) nebo id (a12), např. výkres tolerance Ø40 h6 · výkres tolerance 25 ±0,1 pohled horní · výkres tolerance a12 -0,005");
    const { rest, why } = splitWhy(tokens.slice(2));
    // výkres kontrola tolerancí / drawing check tolerances (i „výkres tolerance kontrola“)
    if (rest.length === 0 && CHECK_W.has(fold(tokens[1] ?? ""))) return { k: "tolcheck" };
    let view: ViewRef | undefined;
    const vi = rest.findIndex((w) => VIEW_W.has(fold(w)));
    if (vi >= 0) {
      const [v, n] = viewRef(rawTokens(rest.slice(vi + 1).join(" ")), 0);
      view = v;
      rest.splice(vi, 1 + n);
    }
    if (tokens.length < 3 || !rest.length) throw new Error(usage);
    return { k: "tol", target: tokens[1], tol: rest.join(" "), ...(why ? { why } : {}), ...(view ? { view } : {}) };
  }
  if (CHECK_W.has(fold(tokens[0])) && tokens.length === 2 && SUB[fold(tokens[1])] === "tol") return { k: "tolcheck" };
  if (sub === "note" || sub === "tolerance" || sub === "edges" || sub === "roughness") {
    if (sub === "roughness" && isConfirmWord(rest)) return { k: "confirm" };
    if (!rest && sub !== "note") throw new Error(tr("výkres {0} potřebuje text, např. {1}", tokens[0], sub === "tolerance" ? "ISO 2768-mK" : sub === "edges" ? "ISO 13715 -0,3" : "Ra 3,2"));
    return { k: "meta", field: sub, value: rest };
  }
  return parseSet(tokens);
}

const SCORE_W = ["hodnoceni", "skore", "score", "rating", "bewertung"];
const AUTO_W = ["auto", "automaticky", "automatic", "automatically", "automatisch"];
/** `výkres auto` = celý list; `výkres auto A3` = totéž na daném formátu; `… lomený řez` = řez přes všechny druhy děr. S dalšími volbami (`výkres auto pohledy …`) dál formát automaticky. */
/** `výkres připojit díly` (EN drawing attach parts, DE zeichnung anhängen teile) */
const ATTACH_W = ["pripojit", "attach", "anhangen", "anhaengen"];
function parseAuto(tokens: string[]): DrawingCmd | null {
  if (!AUTO_W.includes(fold(tokens[0])) || tokens.length > 5) return null;
  let overview = false;
  let sheet: "A4" | null = null;
  let step = false;
  for (const t of tokens.slice(1)) {
    if (/^a[0-4]$/i.test(t) && !sheet) sheet = t.toUpperCase() as "A4";
    else if (/^(lomen|zalomen|stepped|abgesetzt)/.test(fold(t)) && !step) step = true;
    else if (OVERVIEW_W.includes(fold(t)) && !overview) overview = true;
    else if (!(["rez", "section", "schnitt"].includes(fold(t)) && tokens.some((q) => /^(lomen|zalomen|stepped|abgesetzt)/.test(fold(q))))) return null;
  }
  return { k: "auto", ...(sheet ? { sheet } : {}), ...(step ? { step: true as const } : {}), ...(overview ? { overview: true as const } : {}) };
}

/** Volby listu (A3, na šířku, měřítko …) → povel „set“. */
function parseSet(tokens: string[]): DrawingCmd {
  const o: Partial<DrawingOptions> = {};
  const sum: string[] = [];
  for (let i = 0; i < tokens.length; ) {
    const w = fold(tokens[i]);
    if (/^a[0-4]$/.test(w) || w === "auto") {
      o.sheet = w === "auto" ? "auto" : (w.toUpperCase() as DrawingOptions["sheet"]);
      sum.push(o.sheet === "auto" ? tr("formát automaticky") : o.sheet);
      i++;
      continue;
    }
    // orientace: „na šířku“ / „na výšku“ (i jedním slovem), landscape / portrait, quer / hoch
    const ori = (x: string) => (["sirku", "sirka", "landscape", "quer", "querformat"].includes(x) ? "landscape" : ["vysku", "vyska", "portrait", "hoch", "hochformat"].includes(x) ? "portrait" : null);
    const o1 = w === "na" ? ori(fold(tokens[i + 1] ?? "")) : ori(w);
    if (o1) {
      o.orientation = o1;
      sum.push(o1 === "landscape" ? tr("na šířku") : tr("na výšku"));
      i += w === "na" ? 2 : 1;
      continue;
    }
    const row = VOLBY.find((r) => r.words.includes(w));
    if (!row) throw new Error(tr("neznámá volba výkresu „{0}“ – volby: A4…A0, na šířku / na výšku, {1}; podpříkazy: tolerance, poznámka, nepředepsané, hrany, drsnost, list, razítko, revize, značka, kóta, upravit, smazat, detail, model, stav", tokens[i], VOLBY.map((r) => r.help()).join(", ")));
    i += row.read(tokens, i, o, sum);
  }
  return { k: "set", opts: o, summary: sum };
}

const FUNCTIONAL_W = ["funkcni", "funkcne", "functional", "function", "funktional", "funktionsmass", "funktionsmasse", "funktion"];
const HOLES_W = ["diry", "otvory", "holes", "hole", "bohrungen", "locher", "loecher"];
const HOLE_MODE: Record<string, "auto" | "ordinate" | "table" | "chain"> = {
  auto: "auto", automaticky: "auto", automatisch: "auto",
  tabulka: "table", tabulkou: "table", table: "table", tabelle: "table", bohrungstabelle: "table",
  souradnicove: "ordinate", souradnice: "ordinate", souradnicovy: "ordinate", ordinate: "ordinate", ordinates: "ordinate", koordinaten: "ordinate", koordinatenbemassung: "ordinate", ordinaten: "ordinate",
  retezove: "chain", chain: "chain", kette: "chain", ketten: "chain", hrany: "chain", edges: "chain", kanten: "chain",
};
/** číslo, nebo čísla oddělená středníkem jako v poli formuláře („50; 30“, „50;30“, „50;“) */
const isNumWord = (w: string | undefined) => !!w && /^;*[+]?(\d+([.,]\d*)?|[.,]\d+)(;+[+]?(\d+([.,]\d*)?|[.,]\d+))*;*$/.test(w);

/** Příkaz „kótovat …“ → povel (výchozí chytře, řetězově); `funkční 26,5 74,175`, `díry tabulka|souřadnicově|řetězově`. */
export function parseDimension(tokens: string[]): DrawingCmd {
  let mode: "smart" | "overall" | "none" | "auto" = "smart";
  let style: "chain" | "baseline" | undefined;
  let functional: number[] | undefined;
  let holes: "auto" | "ordinate" | "table" | "chain" | undefined;
  for (let i = 0; i < tokens.length; i++) {
    const w = fold(tokens[i]);
    if (FUNCTIONAL_W.includes(w)) {
      // funkční rozměry (mm modelu): čísla až do dalšího slova; „funkční ne“ = zrušit
      const vals: number[] = [];
      while (isNumWord(tokens[i + 1])) vals.push(...tokens[++i].split(";").filter(Boolean).map((x) => Number(x.replace(",", "."))));
      if (!vals.length) {
        if (!NO.has(fold(tokens[i + 1] ?? ""))) throw new Error(tr("kótovat funkční <rozměr> [<rozměr> …] – funkční rozměry nikdy nebudou pomocnou kótou v závorce, např. kótovat chytře funkční 26,5 74,175 (zrušit: kótovat funkční ne)"));
        i++;
      }
      functional = vals;
      continue;
    }
    if (HOLES_W.includes(w)) {
      const m = HOLE_MODE[fold(tokens[i + 1] ?? "")];
      if (!m) throw new Error(tr("kótovat díry tabulka|souřadnicově|řetězově|auto – polohy děr tabulkou děr, souřadnicovými kótami od základny, nebo od hran"));
      holes = m;
      i++;
      continue;
    }
    if (["chytre", "smart", "intelligent", "auto", "automaticky"].includes(w)) mode = "smart";
    else if (["zakladni", "basic", "einfach", "jednoduse", "jednoduche"].includes(w)) mode = "auto";
    else if (["celkove", "overall", "gesamt", "gesamtmasse", "aussenmasse"].includes(w)) mode = "overall";
    else if (NO.has(w) || w === "nic") mode = "none";
    else if (["retezove", "chain", "kette", "kettenmass", "ketten"].includes(w)) style = "chain";
    else if (["baseline", "basis", "bezug", "bezugsmass", "zakladny", "zakladna"].includes(w)) style = "baseline";
    else if (w === "od" && ["zakladny", "zakladna"].includes(fold(tokens[i + 1] ?? ""))) {
      style = "baseline";
      i++;
    } else throw new Error(tr("kótovat [chytře|celkově|základní|nic] [řetězově|od základny] [funkční 26,5 74,175] [díry tabulka|souřadnicově|řetězově] – neznámé slovo „{0}“", tokens[i]));
  }
  return { k: "dim", mode, ...(style ? { style } : {}), ...(functional ? { functional } : {}), ...(holes ? { holes } : {}) };
}

// ---------------------------------------------------------------- listy, razítko, revize, značky, kóty, detaily, modely

/** Token řádku: text, zda byl v uvozovkách, a klíč u zápisu klíč=hodnota. */
export type RawTok = { s: string; q: boolean; key?: string };
const RAW_RE = /([^\s="„“']+)=(?:"([^"]*)"|„([^“]*)“|'([^']*)'|(\S*))|"([^"]*)"|„([^“]*)“|'([^']*)'|(\S+)/g;
/** Rozdělí text na tokeny se zachováním uvozovek a zápisu klíč="hodnota s mezerami". */
export function rawTokens(line: string): RawTok[] {
  const out: RawTok[] = [];
  for (const m of line.matchAll(RAW_RE)) {
    if (m[1] !== undefined) {
      const quoted = m[2] ?? m[3] ?? m[4];
      out.push({ key: m[1], s: quoted ?? m[5] ?? "", q: quoted !== undefined });
    } else {
      const quoted = m[6] ?? m[7] ?? m[8];
      out.push({ s: quoted ?? m[9], q: quoted !== undefined });
    }
  }
  return out;
}

const W = (...w: string[]) => new Set(w);
/** kontrola (výkres kontrola tolerancí · drawing check tolerances · zeichnung prüfen toleranzen) */
const CHECK_W = W("kontrola", "kontrolovat", "zkontrolovat", "check", "pruefen", "prufen", "prufung", "pruefung", "kontrolle");
// kontrola kót / doplnění chybějících kót (vlna 22, bod 18)
const DIMS_W = W("kot", "koty", "kotu", "dims", "dimensions", "masse", "mase", "bemassung", "bemassungen");
const FILL_W = W("doplnit", "dopln", "doplnte", "complete", "fill", "erganzen", "ergaenzen", "vervollstandigen");
const MISSING_W = W("chybejici", "missing", "fehlende");
/** `výkres aktualizovat tolerance [vše]` · EN drawing update tolerances · DE zeichnung aktualisieren toleranzen */
const MBD_UPD = W("aktualizovat", "aktualizuj", "update", "aktualisieren");
const MBD_TOL = W("tolerance", "tolerances", "toleranzen");
const COMPL_W = W("uplnosti", "uplnost", "completeness", "vollstandigkeit", "vollstaendigkeit");
const DOKOT_W = W("dokotovat", "dokotuj", "dokotovani", "autodimension", "autodim", "vollbemassen", "vollbemasen");
const FULLY_W = W("fully", "completely", "vollstandig", "vollstaendig", "uplne", "zcela");
const DIM_VERB_W = W("dimension", "kotovat", "bemassen", "bemasen");
const POS_W = W("polohy", "poloha", "position", "positions", "lage", "lagen", "positionen");
const SIZE_W = W("velikosti", "velikost", "rozmery", "size", "sizes", "grossen", "groessen", "grosse");
/** `výkres kontrola kót` · `výkres doplnit kóty [polohy|velikosti|vše|1 3 …]` (EN drawing check dims · drawing complete dims / add missing dims, DE zeichnung prüfen maße · zeichnung maße ergänzen) */
function parseDimCheck(tokens: string[]): DrawingCmd | null {
  const w = tokens.map(fold);
  if (w.length === 2 && CHECK_W.has(w[0]) && DIMS_W.has(w[1])) return { k: "dimcheck" };
  // K1-6 (vlna 24): výkres kontrola úplnosti · drawing check completeness · zeichnung prüfen vollständigkeit
  if (w.length === 2 && ((CHECK_W.has(w[0]) && COMPL_W.has(w[1])) || (COMPL_W.has(w[0]) && CHECK_W.has(w[1])))) return { k: "dimcheck", brief: true };
  // výkres dokótovat · drawing autodimension / dimension fully · zeichnung vollbemaßen / vollständig bemaßen
  if ((w.length === 1 && DOKOT_W.has(w[0])) || (w.length === 2 && ((FULLY_W.has(w[0]) && DIM_VERB_W.has(w[1])) || (DIM_VERB_W.has(w[0]) && FULLY_W.has(w[1]))))) return { k: "dimfill", what: "all", full: true };
  let rest: string[];
  if ((w[0] === "add" || w[0] === "pridat") && MISSING_W.has(w[1] ?? "") && DIMS_W.has(w[2] ?? "")) rest = w.slice(3);
  else if (FILL_W.has(w[0]) && DIMS_W.has(w[1] ?? "")) rest = w.slice(2);
  else if (DIMS_W.has(w[0]) && FILL_W.has(w[1] ?? "")) rest = w.slice(2);
  else return null;
  const usage = tr("výkres doplnit kóty [polohy | velikosti | vše | čísla položek z výkres kontrola kót]");
  if (!rest.length || (rest.length === 1 && ALL_W.has(rest[0]))) return { k: "dimfill", what: "all" };
  if (rest.length === 1 && POS_W.has(rest[0])) return { k: "dimfill", what: "pos" };
  if (rest.length === 1 && SIZE_W.has(rest[0])) return { k: "dimfill", what: "size" };
  if (rest.every((x) => /^\d+$/.test(x))) return { k: "dimfill", what: "all", only: rest.map(Number) };
  throw new Error(usage);
}
const SHEET_W = W("list", "sheet", "blatt");
const SHEETS_W = W("listy", "sheets", "blatter", "blaetter");
const NEW_W = W("novy", "nova", "nove", "new", "neu", "neues", "pridat", "add");
const RENAME_W = W("prejmenovat", "rename", "umbenennen", "nazev");
const DEL_W = W("smazat", "odstranit", "delete", "remove", "loschen", "loeschen", "entfernen");
const ALL_W = W("vse", "vsechny", "all", "alle");
/** `výkres kóta … místo a4` – nová kóta nahradí (osiřelou) kótu a4 (R15b) */
const REPLACE_W = W("misto", "namisto", "instead", "replace", "statt", "anstelle", "ersetzen");
const DRAWINGS_W = W("vykresy", "drawings", "zeichnungen");
const NEW_DRAWING_W = W("novy", "new", "neu", "neue");
const EXPORT_W = W("export", "exportovat", "exportieren");
const CLOSE_W = W("zavrit", "zavri", "close", "schliessen", "schließen");
const FORMAT_W = W("pdf", "dxf", "dwg", "svg", "csv", "png");
/** `výkres smazat návrhy`: značky drsnosti, které navrhl MCAD (vlna 28) */
const PROPOSAL_W = W("navrhy", "proposals", "vorschlage", "vorschlaege");
const CUSTOM_W = W("vlastni", "custom", "eigene", "benutzer");
const ON_W = W("na", "on", "an", "auf");
const VIEW_W = W("pohled", "view", "ansicht");
const AT_W = W("v", "at", "bei", "u", "in");
const SHIFT_W = W("posun", "shift", "move", "versatz", "verschiebung", "verschieben");
const HEIGHT_W = W("vyska", "height", "hohe", "hoehe", "size", "velikost");
const OFFSET_W = W("odsazeni", "offset", "versatz", "abstand");
const TEXT_W = W("text");
const CENTER_W = W("stred", "center", "centre", "mitte", "mittelpunkt");
const WINDOW_W = W("okno", "oknem", "window", "fenster");
const RADIUS_W = W("r", "polomer", "radius");
/** značka středu oblouku (výkres značka středu pohled horní střed 40 −216,78 [r 250]) */
const CMARK_W = W("stredu", "stred", "center", "centre", "centermark", "mittelpunkt", "zentrum", "mitte");
const ANGLE_W = W("uhel", "angle", "winkel", "smer");
const SCALE_W = W("meritko", "scale", "massstab");
const PLACE_W = W("umistit", "umisteni", "place", "platzieren", "position");
const SECTION_W = W("rez", "section", "schnitt", "rez-a-a");
const DETAIL_W = W("detail", "einzelheit");
const FILLER_W = W("od", "do", "z", "from", "to", "von", "bis", "a", "and", "und", "body", "points", "punkte");

const MARK_W: Record<string, MarkSpec["type"]> = {
  poznamka: "note", note: "note", hinweis: "note", notiz: "note", odkaz: "note",
  drsnost: "roughness", roughness: "roughness", rauheit: "roughness", rauigkeit: "roughness", oberflache: "roughness",
  tolerance: "gdt", gdt: "gdt", form: "gdt", lage: "gdt", toleranz: "gdt", formtoleranz: "gdt", geometricka: "gdt",
  zakladna: "datum", datum: "datum", bezug: "datum",
  text: "text",
  svar: "note", weld: "note", schweissnaht: "note", naht: "note", hrana: "note", edge: "note", kante: "note",
};
const WELD_MARK_W = W("svar", "weld", "schweissnaht", "naht");
const EDGE_MARK_W = W("hrana", "edge", "kante");
/** Charakteristiky geometrické tolerance ISO 1101 (cs, en, de). */
export const GDT_WORDS: Record<string, GdtSymbol> = {
  primost: "straight", straightness: "straight", geradheit: "straight",
  rovinnost: "flat", flatness: "flat", ebenheit: "flat",
  kruhovitost: "circ", circularity: "circ", roundness: "circ", rundheit: "circ",
  valcovitost: "cyl", cylindricity: "cyl", zylindrizitat: "cyl", zylinderform: "cyl",
  profil: "prof", profile: "prof", tvar: "prof",
  rovnobeznost: "par", parallelism: "par", parallelitat: "par",
  kolmost: "perp", perpendicularity: "perp", rechtwinkligkeit: "perp",
  sklon: "angle", angularity: "angle", neigung: "angle",
  poloha: "pos", position: "pos",
  souosost: "conc", soustrednost: "conc", concentricity: "conc", coaxiality: "conc", koaxialitat: "conc", konzentrizitat: "conc",
  soumernost: "sym", symmetry: "sym", symmetrie: "sym",
  hazeni: "runout", runout: "runout", lauf: "runout", rundlauf: "runout",
  carovy: "line", lineprofile: "line", linienprofil: "line",
  celkovehazeni: "truns", totalrunout: "truns", gesamtlauf: "truns",
};
/** Dvouslovné názvy charakteristik (ISO 1101) → slovo v GDT_WORDS. */
const GDT_TWO: Record<string, string> = {
  "profil cary": "carovy", "carovy profil": "carovy", "tvar cary": "carovy", "line profile": "carovy", "profile line": "carovy",
  "profil plochy": "profil", "plosny profil": "profil", "tvar plochy": "profil", "surface profile": "profil", "profile surface": "profil",
  "celkove hazeni": "celkovehazeni", "total runout": "celkovehazeni", "kruhove hazeni": "hazeni", "circular runout": "hazeni",
};
const GDT_CS = () => Object.keys(GDT_WORDS).filter((k, i, l) => l.findIndex((x) => GDT_WORDS[x] === GDT_WORDS[k]) === i).join(", ");
const ARC_W = W("oblouk", "delka-oblouku", "obloukova", "arc", "arclength", "arc-length", "bogen", "bogenlange", "bogenlaenge");
const BEND_W = W("zalomeny", "zalomena", "zalomene", "jogged", "bent", "geknickt", "abgeknickt");
const DIM_W: Record<string, ManualDim["kind"]> = {
  vodorovne: "horizontal", vodorovna: "horizontal", horizontal: "horizontal", waagerecht: "horizontal", waagrecht: "horizontal",
  svisle: "vertical", svisla: "vertical", vertical: "vertical", senkrecht: "vertical", vertikal: "vertical", lotrecht: "vertical", // DE protokol píše „vertikal“
  sikmo: "aligned", sikma: "aligned", aligned: "aligned", schrag: "aligned", parallel: "aligned",
  prumer: "diameter", diameter: "diameter", durchmesser: "diameter",
  polomer: "radius", radius: "radius",
  uhel: "angle", angle: "angle", winkel: "angle",
};
const TITLE_W: Record<string, TitleField> = {
  nazev: "name", name: "name", benennung: "name", titel: "name", bezeichnung: "name",
  cislo: "number", number: "number", nummer: "number", zeichnungsnummer: "number", no: "number",
  kreslil: "author", author: "author", autor: "author", ersteller: "author", gezeichnet: "author", drawn: "author",
  revize: "revision", revision: "revision", index: "revision", rev: "revision",
  datum: "date", date: "date",
  material: "material", werkstoff: "material",
  nepredepsane: "tolerance", tolerance: "tolerance", general: "tolerance", allgemeintoleranz: "tolerance", toleranz: "tolerance",
  hrany: "edges", edges: "edges", kanten: "edges",
  poznamka: "note", note: "note", hinweis: "note", notiz: "note",
};
const PATCH_W: Record<string, keyof AnnPatch> = {
  odsazeni: "offset", offset: "offset", versatz: "offset", abstand: "offset",
  "posun-textu": "slide", posuntextu: "slide", "text-shift": "slide", textshift: "slide", textversatz: "slide", "text-versatz": "slide",
  text: "text",
  pripona: "suffix", suffix: "suffix", zusatz: "suffix",
  hodnota: "value", value: "value", wert: "value",
  zakladna: "datum", datum: "datum", bezug: "datum",
  vyska: "height", height: "height", hohe: "height", hoehe: "height",
  posun: "shift", shift: "shift", move: "shift", verschiebung: "shift", verschieben: "shift",
  pomocna: "aux", aux: "aux", auxiliary: "aux", reference: "aux", hilfsmass: "aux", hilfsmasz: "aux",
  druh: "role", kind: "role", art: "role", mista: "places", places: "places", decimals: "places", stellen: "places", dezimalstellen: "places",
  predpona: "prefix", prefix: "prefix", prafix: "prefix", praefix: "prefix",
  uber: "mat", removal: "mat", abtrag: "mat", smer: "lay", lay: "lay", rillenrichtung: "lay", zpusob: "proc", process: "proc", verfahren: "proc", dokola: "around", around: "around", umlaufend: "around",
  radky: "rows", radek: "rows", rows: "rows", row: "rows", zeilen: "rows", zeile: "rows", zalomeni: "bend", zalomeny: "bend", jog: "bend", knick: "bend",
  znacka: "symbol", symbol: "symbol", zeichen: "symbol", svar: "weld", weld: "weld", naht: "weld",
};
const SUBS_MORE: Record<string, "sheet" | "sheets" | "title" | "rev" | "mark" | "mdim" | "edit" | "del" | "detail" | "model" | "issue" | "recompute"> = {
  ...Object.fromEntries([...SHEET_W].map((w) => [w, "sheet" as const])),
  ...Object.fromEntries([...SHEETS_W].map((w) => [w, "sheets" as const])),
  razitko: "title", titleblock: "title", title: "title", schriftfeld: "title",
  revize: "rev", revision: "rev", revisions: "rev", anderung: "rev", aenderung: "rev", anderungen: "rev", revisionen: "rev",
  vydat: "issue", vydej: "issue", vydani: "issue", issue: "issue", release: "issue", freigeben: "issue", freigabe: "issue",
  znacka: "mark", znacky: "mark", mark: "mark", symbol: "mark", zeichen: "mark",
  kota: "mdim", dim: "mdim", dimension: "mdim", mass: "mdim", bemassung: "mdim",
  upravit: "edit", edit: "edit", bearbeiten: "edit", andern: "edit", aendern: "edit",
  smazat: "del", odstranit: "del", delete: "del", remove: "del", loschen: "del", loeschen: "del", entfernen: "del",
  detail: "detail", einzelheit: "detail",
  model: "model", modell: "model",
  prepocitat: "recompute", prepocti: "recompute", prepocet: "recompute", recompute: "recompute", regenerate: "recompute", rebuild: "recompute", aktualisieren: "recompute", neuberechnen: "recompute", regenerieren: "recompute",
};

const isFormat = (t?: RawTok) => !!t && !t.q && /^(a[0-4]|auto)$/i.test(t.s);
const isNumTok = (t?: RawTok) => !!t && !t.q && /^[+\-−]?(\d+([.,]\d*)?|[.,]\d+)$/.test(t.s);
const toNum = (s: string) => Number(s.replace("−", "-").replace(",", "."));
const isKw = (t: RawTok | undefined, set: Set<string>) => !!t && !t.q && !t.key && set.has(fold(t.s));
/** dvě čísla za indexem i (souřadnice); chybí-li, chyba s nápovědou */
function two(rt: RawTok[], i: number, what: string): Vec2 {
  if (!isNumTok(rt[i]) || !isNumTok(rt[i + 1])) throw new Error(tr("{0}: čekám dvě čísla (x y), např. {0} 10 5", what));
  return [toNum(rt[i].s), toNum(rt[i + 1].s)];
}
/** měřítko 2:1, 1:2, 2, auto */
export function parseScale(v: string): number | "auto" {
  const f = fold(v);
  if (f === "auto") return "auto";
  const m = /^(\d+(?:[.,]\d+)?)(?::(\d+(?:[.,]\d+)?))?$/.exec(f);
  const a = m ? parseFloat(m[1].replace(",", ".")) : NaN;
  const b = m?.[2] ? parseFloat(m[2].replace(",", ".")) : 1;
  if (!(a > 0 && b > 0)) throw new Error(tr("měřítko: 1:2, 2:1, 1:1 nebo auto"));
  return a / b;
}
/** odkaz na list: číslo (od 1) nebo název */
const sheetRef = (t: RawTok): SheetRef => (!t.q && /^\d+$/.test(t.s) ? Number(t.s) : t.s);

/** Nové podpříkazy výkresu (listy, razítko, revize, značky, kóty, úpravy, detaily, modely) – null = jiný podpříkaz. */
function parseDrawingMore(rt: RawTok[]): DrawingCmd | null {
  const head = rt[0];
  if (!head || head.q || head.key) return null;
  const sub = SUBS_MORE[fold(head.s)];
  const rest = rt.slice(1);
  // kolo 13 (int13): DE „zeichnung neu berechnen [alle]“ (tak ho radí hlášky) = přepočet, ne nový výkres „berechnen“
  if (fold(head.s) === "neu" && rest[0] && !rest[0].q && fold(rest[0].s) === "berechnen" && (rest.length === 1 || (rest.length === 2 && isKw(rest[1], ALL_W)))) return { k: "recompute", ...(rest.length === 2 ? { all: true } : {}) };
  // více výkresů dílu a export (w13): výkres nový ["název"] · výkres výkresy … · výkres export pdf [vše|list N]
  if (isKw(head, NEW_DRAWING_W)) return { k: "drawings", op: "new", ...(rest[0] ? { name: rest.map((t) => t.s).join(" ") } : {}) };
  if (isKw(head, DRAWINGS_W)) return parseDrawings(rest);
  if (isKw(head, EXPORT_W)) return parseExport(rest);
  if (isKw(head, CLOSE_W) && !rest.length) return { k: "close" }; // VY-010: výkres zavřít
  switch (sub) {
    case "sheets":
      return { k: "sheet", op: "list" };
    case "sheet":
      if (isFormat(rest[0])) return null; // „výkres list A3“ = formát listu
      return parseSheet(rest);
    case "title":
      return parseTitle(rest);
    case "rev":
      return parseRev(rest);
    case "issue":
      return parseIssue(rest);
    case "mark":
      return parseMark(rest);
    case "mdim":
      if (isKw(rest[0], ARC_W)) {
        const m = parseManualDim([{ s: "radius", q: false }, ...rest.slice(1)]) as Extract<DrawingCmd, { k: "mdim" }>;
        if (m.dim.kind !== "radius" || m.replace) throw new Error(tr("výkres kóta oblouk pohled přední střed x y [r R] [úhel 45] [odsazení 8] – délka oblouku; střed v mm modelu v rovině pohledu"));
        return { k: "extra", op: "arclen", view: m.dim.view, c: m.dim.c, ...(m.dim.r !== undefined ? { r: m.dim.r } : {}), ...(m.dim.ang !== undefined ? { ang: m.dim.ang } : {}), ...(m.offset !== undefined ? { offset: m.offset } : {}), ...(m.text !== undefined ? { text: m.text } : {}) };
      }
      return parseManualDim(rest);
    case "edit":
      return parseEdit(rest);
    case "del":
      return parseDel(rest);
    case "detail":
      return parseDetail(rest);
    case "model":
      return parseModel(rest);
    case "recompute":
      if (!rest.length) return { k: "recompute" };
      if (rest.length === 1 && isKw(rest[0], ALL_W)) return { k: "recompute", all: true };
      throw new Error(tr("výkres přepočítat [vše] – přepočet výkresu po změně modelu: aktivní list, „vše“ = všechny listy dokumentu"));
    default:
      return null;
  }
}

/** volby listu na konci řádku listu (`výkres list 2 A3 měřítko 1:2`) */
const thenSet = (rt: RawTok[]): DrawingCmd | undefined => (rt.length ? parseSet(rt.map((t) => (t.key ? `${t.key}=${t.s}` : t.s))) : undefined);

function parseSheet(rt: RawTok[]): DrawingCmd {
  const usage = tr("výkres list <číslo|\"název\"> · výkres list nový [\"název\"] · výkres list přejmenovat [<číslo>] \"název\" · výkres list smazat <číslo|\"název\">");
  if (!rt.length) return { k: "sheet", op: "list" };
  const t0 = rt[0];
  if (isKw(t0, NEW_W)) {
    const n = rt[1];
    // název: v uvozovkách, nebo slovo, které nezačíná volbu listu
    const named = !!n && (n.q || (!isFormat(n) && !isOptWord(n.s, rt[2]?.s) && !n.key));
    const then = thenSet(rt.slice(named ? 2 : 1));
    return { k: "sheet", op: "new", ...(named ? { name: n.s } : {}), ...(then ? { then } : {}) };
  }
  if (isKw(t0, RENAME_W)) {
    const args = rt.slice(1);
    if (!args.length) throw new Error(usage);
    if (args.length === 1) return { k: "sheet", op: "rename", name: args[0].s };
    return { k: "sheet", op: "rename", ref: sheetRef(args[0]), name: args.slice(1).map((t) => t.s).join(" ") };
  }
  if (isKw(t0, DEL_W)) {
    if (!rt[1]) throw new Error(usage);
    return { k: "sheet", op: "delete", ref: sheetRef(rt[1]) };
  }
  if (t0.key) throw new Error(usage);
  const then = thenSet(rt.slice(1));
  return { k: "sheet", op: "select", ref: sheetRef(t0), ...(then ? { then } : {}) };
}

function parseDrawings(rt: RawTok[]): DrawingCmd {
  const usage = tr("výkres výkresy · výkres nový [\"název\"] · výkres výkresy <číslo|\"název\"> · výkres výkresy přejmenovat [<číslo>] \"název\" · výkres výkresy smazat <číslo|\"název\">");
  if (!rt.length) return { k: "drawings", op: "list" };
  const t0 = rt[0];
  if (isKw(t0, NEW_W)) return { k: "drawings", op: "new", ...(rt[1] ? { name: rt.slice(1).map((t) => t.s).join(" ") } : {}) };
  if (isKw(t0, RENAME_W)) {
    const args = rt.slice(1);
    if (!args.length) throw new Error(usage);
    if (args.length === 1) return { k: "drawings", op: "rename", name: args[0].s };
    return { k: "drawings", op: "rename", ref: sheetRef(args[0]), name: args.slice(1).map((t) => t.s).join(" ") };
  }
  if (isKw(t0, DEL_W)) {
    if (!rt[1]) throw new Error(usage);
    return { k: "drawings", op: "delete", ref: sheetRef(rt[1]) };
  }
  if (t0.key || rt.length > 1) throw new Error(usage);
  return { k: "drawings", op: "select", ref: sheetRef(t0) };
}

/** `výkres export pdf|dxf|dwg|svg|csv|png [vše|list <číslo|"název">|<číslo>] [R2018]` */
function parseExport(rt: RawTok[]): DrawingCmd {
  const usage = tr("výkres export pdf|dxf|dwg|svg|csv|png [vše|list <číslo|\"název\">] [verze DWG R2000…R2018]");
  const f = rt[0];
  if (!f || !isKw(f, FORMAT_W)) throw new Error(usage);
  const cmd: Extract<DrawingCmd, { k: "export" }> = { k: "export", format: fold(f.s) as DrawingFileFormat };
  for (let i = 1; i < rt.length; i++) {
    const t = rt[i];
    if (isKw(t, ALL_W)) cmd.sheet = "all";
    else if (isKw(t, SHEET_W) && rt[i + 1]) cmd.sheet = isKw(rt[i + 1], ALL_W) ? "all" : sheetRef(rt[++i]);
    else if (!t.q && /^r20\d\d$/i.test(t.s)) cmd.dwgVersion = t.s.toUpperCase();
    else if (!t.q && /^\d+$/.test(t.s)) cmd.sheet = Number(t.s);
    else throw new Error(usage + tr(" – neznámé „{0}“", t.s));
  }
  return cmd;
}

/** `výkres stav [list N|vše]` */
function parseStatus(rt: RawTok[]): DrawingCmd {
  if (!rt.length) return { k: "status" };
  if (isKw(rt[0], ALL_W)) return { k: "status", sheet: "all" };
  const t = isKw(rt[0], SHEET_W) ? rt[1] : rt[0];
  if (!t) throw new Error(tr("výkres stav [list <číslo|\"název\">|vše]"));
  if (isKw(t, ALL_W)) return { k: "status", sheet: "all" };
  return { k: "status", sheet: sheetRef(t) };
}

function parseTitle(rt: RawTok[]): DrawingCmd {
  const fields: Partial<Record<TitleCmdField, string>> = {};
  for (const t of rt) {
    // pole razítka česky / anglicky / německy (kontroloval=, checked=, geprüft= …) – cad/agent-title.ts
    const f = t.key ? titleFieldOf(t.key) : undefined;
    if (!f) throw new Error(tr("{0} – neznámé „{1}“", titleUsage(), t.key ? `${t.key}=` : t.s));
    fields[f] = t.s;
  }
  return { k: "title", fields };
}

function parseRev(rt: RawTok[]): DrawingCmd {
  const usage = tr("výkres revize <znak> \"popis změny\" [datum 13.11.2026] [kreslil \"…\"] · výkres revize smazat <znak>");
  if (!rt.length) throw new Error(usage);
  if (isKw(rt[0], DEL_W)) {
    if (!rt[1]) throw new Error(usage);
    return { k: "rev", op: "delete", rev: rt[1].s.toUpperCase() };
  }
  const rev = rt[0].s;
  if (!rev || rt[0].key || !/^[\p{L}\d]{1,4}$/u.test(rev)) throw new Error(usage);
  let date: string | undefined;
  let author: string | undefined;
  const note: string[] = [];
  for (let i = 1; i < rt.length; i++) {
    const t = rt[i];
    const k = fold(t.key ?? (t.q ? "" : t.s));
    const isDate = k === "datum" || k === "date";
    const isAuthor = TITLE_W[k] === "author";
    if (t.key && (isDate || isAuthor)) {
      if (isDate) date = t.s;
      else author = t.s;
    } else if (!t.key && (isDate || isAuthor) && rt[i + 1]) {
      if (isDate) date = rt[++i].s;
      else author = rt[++i].s;
    } else note.push(t.s);
  }
  return { k: "rev", op: "set", rev: rev.toUpperCase(), note: note.join(" "), ...(date ? { date } : {}), ...(author ? { author } : {}) };
}

const WITHDRAW_W = W("zrusit", "zruseni", "cancel", "withdraw", "revoke", "zuruckziehen", "zurueckziehen", "aufheben", "widerrufen");
/** písmeno / číslo revize (A, B, AB, A1, 01) – ne slovo popisu */
const REV_RE = /^(?:[A-Za-z]{1,2}\d{0,2}|\d{1,3})$/;

/** `výkres vydat [<revize>] ["popis"] [datum 20.11.2026] [vše] · výkres vydat zrušit [vše]` (EN drawing issue, DE zeichnung freigeben) */
function parseIssue(rt: RawTok[]): DrawingCmd {
  const cmd: Extract<DrawingCmd, { k: "issue" }> = { k: "issue", op: "issue" };
  const note: string[] = [];
  for (let i = 0; i < rt.length; i++) {
    const t = rt[i];
    const k = fold(t.key ?? (t.q ? "" : t.s));
    if (t.key && (k === "datum" || k === "date")) cmd.date = t.s;
    else if (!t.q && !t.key && (k === "datum" || k === "date") && rt[i + 1]) cmd.date = rt[++i].s;
    else if (isKw(t, WITHDRAW_W)) cmd.op = "withdraw";
    else if (isKw(t, ALL_W)) cmd.all = true;
    else if (!t.q && !t.key && cmd.rev === undefined && !note.length && REV_RE.test(t.s) && !isKw(t, SHEET_W)) cmd.rev = t.s.toUpperCase();
    else if (t.key) throw new Error(tr("výkres vydat [<revize>] [\"popis změny\"] [datum 20.11.2026] [vše] · výkres vydat zrušit [vše] – neznámé „{0}=“", t.key));
    else note.push(t.s);
  }
  if (note.length) cmd.note = note.join(" ");
  return cmd;
}

/** odkaz na pohled za slovem „pohled“: přední…, iso, řez, detail A, "název modelu"; vrátí pohled a počet tokenů */
export function viewRef(rt: RawTok[], i: number): [ViewRef, number] {
  const t = rt[i];
  if (!t) throw new Error(tr("chybí pohled – přední, horní, levý, pravý, zadní, spodní, iso, řez, detail A nebo \"název modelu\""));
  const f = fold(t.s);
  if (!t.q && VIEW_WORDS[f]) return [VIEW_WORDS[f], 1];
  // řez lomenou čarou „řez B“ / „řez B-B“ (A–A = řez rovinou), pomocný pohled „B“ / „pomocný B“
  const cutL = isKw(rt[i + 1], AT_W) ? null : /^([b-z])(?:[-–]?\1)?$/i.exec(rt[i + 1]?.s ?? "");
  if (!t.q && SECTION_W.has(f) && cutL) return [`cut:${cutL[1].toUpperCase()}`, 2];
  if (!t.q && ["pomocny", "aux", "auxiliary", "hilfsansicht"].includes(f) && /^[a-z]$/i.test(rt[i + 1]?.s ?? "")) return [`aux:${rt[i + 1].s.toUpperCase()}`, 2];
  if (!t.q && /^[b-z]$/i.test(t.s)) return [`aux:${t.s.toUpperCase()}`, 1];
  if (!t.q && SECTION_W.has(f)) return ["section", /^a(?:[-–]?a)?$/i.test(rt[i + 1]?.s ?? "") ? 2 : 1];
  if (!t.q && DETAIL_W.has(f)) {
    const l = rt[i + 1];
    if (!l || !/^[a-z]$/i.test(l.s)) throw new Error(tr("detail: zadejte písmeno detailu, např. pohled detail A v 2 3"));
    return [`detail:${l.s.toUpperCase()}`, 2];
  }
  return [`model:${t.s}`, 1];
}

/** „poloha Ø0,2 A B“ → řádek rámečku tolerance; další řádek smí být bez charakteristiky (složený rámeček se společnou značkou) */
export function gdtRowOf(words0: string[], first = false): GdtRow {
  // MO28: dvouslovné názvy podle normy – „profil čáry“, „profil plochy“, „celkové házení“, „profile of a line“, „total runout“
  const two = GDT_TWO[`${fold(words0[0] ?? "")} ${fold(words0[1] ?? "")}`];
  const words = two ? [two, ...words0.slice(2)] : words0;
  const sym = GDT_WORDS[fold(words[0] ?? "")];
  if (!sym && (first || !/^[Ø⌀]?[\d.,]+/.test(words[0] ?? ""))) throw new Error(tr("geometrická tolerance: charakteristika {0} – neznámé „{1}“", GDT_CS(), words[0] ?? ""));
  const rest = sym ? words.slice(1) : words;
  const value = rest[0];
  if (!value || !/^[Ø⌀]?[\d.,]+/.test(value)) throw new Error(tr("geometrická tolerance: za charakteristikou zadejte hodnotu, např. tolerance kolmost 0,02 A na Ø40"));
  // až tři základny („A B C“ i „A|B|C“), společná základna A-B, u každé Ⓜ / (M)
  // MO28: údaje tolerančního pole ISO 1101 za hodnotou – společná / samostatná zóna CZ / SZ, posunuté pole UZ 0,1 (i „UZ0,1“ a „UZ 0,1“)
  const zone: string[] = [];
  let zi = 1;
  for (; zi < rest.length; zi++) {
    const w = rest[zi].toUpperCase();
    if (/^(CZ|SZ|CZR)$/.test(w)) zone.push(w);
    else if (/^UZ[+\-−]?\d+(?:[.,]\d+)?$/.test(w)) zone.push(w);
    else if (w === "UZ" && /^[+\-−]?\d+(?:[.,]\d+)?$/.test(rest[zi + 1] ?? "")) zone.push(`UZ${rest[++zi]}`);
    else break;
  }
  const datum = rest.slice(zi).map((x) => ringText(x).toUpperCase()).filter(Boolean).join("|").replace(/\|+/g, "|").replace(/–/g, "-");
  if (datum && !/^[A-Z][ⓂⓁ]?(?:-[A-Z][ⓂⓁ]?)?(?:\|[A-Z][ⓂⓁ]?(?:-[A-Z][ⓂⓁ]?)?){0,2}$/.test(datum)) throw new Error(tr("geometrická tolerance: základna je písmeno (A, B, A-B) – „{0}“", rest.slice(zi).join(" ")));
  return { ...(sym ? { symbol: sym } : {}), value: [ringText(value.replace(/^⌀/, "Ø")), ...zone].join(" "), ...(datum ? { datum } : {}) };
}

function parseMark(rt0: RawTok[]): DrawingCmd {
  const usage = tr("výkres značka poznámka \"text\" | drsnost Ra 1,6 | tolerance kolmost 0,02 A | základna A | text \"…\" v x y [výška 5] – cíl: na <kóta> | pohled <přední…> v x y; [posun dx dy]");
  const t0 = rt0[0];
  if (isKw(t0, CMARK_W)) return parseCenterMark(rt0.slice(1));
  const type = t0 && !t0.q ? MARK_W[fold(t0.s)] : undefined;
  if (!type) throw new Error(usage);
  let rt = rt0.slice(1);
  // posun popisku a výška textu (kdekoli za obsahem)
  let shift: Vec2 | undefined;
  let size: number | undefined;
  for (let i = rt.length - 1; i >= 0; i--) {
    if (isKw(rt[i], SHIFT_W) && isNumTok(rt[i + 1]) && isNumTok(rt[i + 2])) {
      shift = two(rt, i + 1, tr("posun"));
      rt = [...rt.slice(0, i), ...rt.slice(i + 3)];
    } else if (type === "text" && isKw(rt[i], HEIGHT_W) && isNumTok(rt[i + 1])) {
      size = toNum(rt[i + 1].s);
      rt = [...rt.slice(0, i), ...rt.slice(i + 2)];
    }
  }
  // cíl: poslední „na …“ / „pohled …“ (text: i „v x y“ = mm listu)
  let ti = -1;
  for (let i = rt.length - 1; i >= 0; i--) {
    if (isKw(rt[i], ON_W) || isKw(rt[i], VIEW_W) || (type === "text" && isKw(rt[i], AT_W) && isNumTok(rt[i + 1]))) {
      ti = i;
      if (!isKw(rt[i], AT_W) || type === "text") break;
    }
  }
  if (ti < 0) throw new Error(tr("značka: chybí cíl – na <kóta> (např. na Ø40, na a3) nebo pohled přední v x y{0}", type === "text" ? tr(" (text: v x y v mm listu)") : ""));
  const content = rt.slice(0, ti);
  const tt = rt.slice(ti);
  let target: MarkTarget;
  if (isKw(tt[0], ON_W)) {
    const label = tt.slice(1).map((t) => t.s).join(" ").trim();
    if (!label) throw new Error(tr("značka: za „na“ zadejte kótu – popisek (Ø40, 25, M8) nebo id (a3) z výkres stav"));
    target = { on: label };
  } else if (isKw(tt[0], VIEW_W)) {
    const [view, n] = viewRef(tt, 1);
    const j = 1 + n;
    if (!isKw(tt[j], AT_W)) throw new Error(tr("značka: za pohledem zadejte bod – pohled přední v x y (mm modelu v rovině pohledu)"));
    target = { view, at: two(tt, j + 1, tr("bod")) };
    if (tt.length > j + 3) throw new Error(tr("značka: nečekané „{0}“ za bodem", tt[j + 3].s));
  } else {
    target = { sheet: two(tt, 1, tr("bod")) };
    if (tt.length > 3) throw new Error(tr("značka: nečekané „{0}“ za bodem", tt[3].s));
  }
  const words = content.map((t) => t.s);
  let mark: MarkSpec;
  switch (type) {
    case "note":
      if (isKw(t0, WELD_MARK_W)) {
        const weld = weldOfWords(content);
        mark = { type, text: symbolText(weld), weld };
        break;
      }
      if (isKw(t0, EDGE_MARK_W)) {
        const edge = edgeOf(words.join(" "));
        mark = { type, text: tr("hrana {0}", edge), edge };
        break;
      }
      if (!words.join("").trim()) throw new Error(tr("poznámka potřebuje krátký text: výkres značka poznámka \"Lapovat\" na Ø40 (popis plochy patří do modelu: poznámka F7 \"…\")"));
      mark = { type, text: words.join(" ") };
      break;
    case "roughness": {
      const rs = roughWordsOf(content);
      if (!rs.ra) throw new Error(tr("drsnost: zadejte hodnotu, např. výkres značka drsnost Ra 1,6 na Ø40"));
      mark = { type, ...rs };
      break;
    }
    case "gdt": {
      const parts = words.reduce<string[][]>((l, x) => (x === "/" ? [...l, []] : [...l.slice(0, -1), [...l[l.length - 1], x]]), [[]]);
      const { symbol, ...first } = gdtRowOf(parts[0], true);
      const rows = parts.slice(1).map((x) => gdtRowOf(x));
      if (rows.length > 2) throw new Error(tr("geometrická tolerance: rámeček má nejvýš tři řádky"));
      mark = { type, symbol: symbol!, ...first, ...(rows.length ? { rows } : {}) };
      break;
    }
    case "datum": {
      const l = words.join("").toUpperCase();
      if (l && !/^[A-Z]{1,2}$/.test(l)) throw new Error(tr("základna: písmeno A, B, C… – „{0}“", words.join(" ")));
      mark = { type, ...(l ? { label: l } : {}) };
      break;
    }
    case "text":
      if (!words.join("").trim()) throw new Error(tr("text: výkres značka text \"Odmastit\" v 20 30 [výška 5] (mm listu od levého dolního rohu; nejvýš 5 krátkých řádků nad razítkem, údaje do razítka)"));
      if (!("sheet" in target)) throw new Error(tr("text se umisťuje na list: výkres značka text \"…\" v x y (mm listu od levého dolního rohu)"));
      mark = { type, text: words.join(" "), size: size && size > 0 ? size : 3.5 };
      break;
  }
  return { k: "mark", mark, target, ...(shift ? { shift } : {}) };
}

/** výkres značka středu pohled <p> střed x y [r R] (R16) – střed oblouku v mm modelu v rovině pohledu (jako kóta poloměru) */
function parseCenterMark(rt: RawTok[]): DrawingCmd {
  const usage = tr("výkres značka středu pohled <přední…> střed x y [r R] – střed oblouku v mm modelu v rovině pohledu (jako výkres kóta poloměr)");
  let i = 0;
  if (isKw(rt[i], VIEW_W)) i++;
  if (!rt[i]) throw new Error(usage);
  const [view, n] = viewRef(rt, i);
  i += n;
  let c: Vec2 | undefined;
  let r: number | undefined;
  const nums: number[] = [];
  for (; i < rt.length; i++) {
    const t = rt[i];
    if (isKw(t, CENTER_W) || isKw(t, AT_W)) {
      c = two(rt, i + 1, tr("střed"));
      i += 2;
    } else if (isKw(t, RADIUS_W) && isNumTok(rt[i + 1])) r = toNum(rt[++i].s);
    else if (isNumTok(t)) nums.push(toNum(t.s));
    else throw new Error(tr("značka středu: nečekané „{0}“ – {1}", t.s, usage));
  }
  if (!c && nums.length >= 2) c = [nums[0], nums[1]];
  if (r === undefined && nums.length === 3) r = nums[2];
  if (!c) throw new Error(usage);
  if (r !== undefined && !(r > 0)) throw new Error(tr("značka středu: poloměr musí být kladné číslo"));
  return { k: "cmark", view, c, ...(r !== undefined ? { r } : {}) };
}

function parseManualDim(rt: RawTok[]): DrawingCmd {
  const usage = tr("výkres kóta vodorovně|svisle|šikmo pohled <p> x1 y1 x2 y2 · kóta průměr|poloměr pohled <p> střed x y [r R] [úhel 45] · kóta úhel pohled <p> x1 y1 x2 y2 x3 y3 x4 y4 – [odsazení 10] [text \"…\"]");
  const kind = rt[0] && !rt[0].q ? DIM_W[fold(rt[0].s)] : undefined;
  if (!kind) throw new Error(usage);
  let i = 1;
  if (isKw(rt[i], VIEW_W)) i++;
  if (!rt[i]) throw new Error(usage);
  const early = isKw(rt[i], BEND_W);
  if (early) i++;
  if (isKw(rt[i], VIEW_W)) i++;
  const [view, n] = viewRef(rt, i);
  i += n;
  let offset: number | undefined;
  let text: string | undefined;
  let c: Vec2 | undefined;
  let r: number | undefined;
  let ang: number | undefined;
  let replace: string | undefined;
  let bend = false;
  const nums: number[] = [];
  for (; i < rt.length; i++) {
    const t = rt[i];
    const kv = t.key ? fold(t.key) : null;
    if (kv && REPLACE_W.has(kv)) replace = t.s;
    else if (isKw(t, REPLACE_W) && rt[i + 1]) replace = rt[++i].s;
    else if (kv && OFFSET_W.has(kv)) offset = toNum(t.s);
    else if (kv && TEXT_W.has(kv)) text = t.s;
    else if (isKw(t, BEND_W)) bend = true;
    else if (isKw(t, OFFSET_W) && isNumTok(rt[i + 1])) offset = toNum(rt[++i].s);
    else if (isKw(t, TEXT_W) && rt[i + 1]) text = rt[++i].s;
    else if (isKw(t, CENTER_W)) {
      c = two(rt, i + 1, tr("střed"));
      i += 2;
    } else if (isKw(t, RADIUS_W) && isNumTok(rt[i + 1])) r = toNum(rt[++i].s);
    else if (isKw(t, ANGLE_W) && isNumTok(rt[i + 1])) ang = toNum(rt[++i].s);
    else if (isNumTok(t)) nums.push(toNum(t.s));
    else if (isKw(t, AT_W) || isKw(t, FILLER_W)) continue;
    else throw new Error(tr("kóta: nečekané „{0}“ – {1}", t.key ? `${t.key}=${t.s}` : t.s, usage));
  }
  if (offset !== undefined && !Number.isFinite(offset)) throw new Error(tr("kóta: odsazení musí být číslo"));
  let dim: ManualDim;
  if (kind === "diameter" || kind === "radius") {
    if (!c && nums.length >= 2) c = [nums[0], nums[1]];
    if (!c) throw new Error(tr("kóta {0}: zadejte střed kružnice – střed x y (mm modelu v rovině pohledu)", kind === "diameter" ? tr("průměr") : tr("poloměr")));
    if (r === undefined && nums.length === 3) r = nums[2];
    dim = { kind, view, c, ...(r !== undefined ? { r } : {}), ...(ang !== undefined ? { ang } : {}), ...(bend || early ? { bend: true as const } : {}) };
    if (dim.bend && kind !== "radius") throw new Error(tr("zalomit jde jen kóta poloměru"));
  } else if (kind === "angle") {
    if (nums.length !== 8) throw new Error(tr("kóta úhel: zadejte dvě hrany osmi čísly – x1 y1 x2 y2 x3 y3 x4 y4 (mm modelu v rovině pohledu)"));
    dim = { kind, view, l1: [[nums[0], nums[1]], [nums[2], nums[3]]], l2: [[nums[4], nums[5]], [nums[6], nums[7]]] };
  } else {
    if (nums.length !== 4) throw new Error(tr("kóta: zadejte dva body čtyřmi čísly – x1 y1 x2 y2 (mm modelu v rovině pohledu)"));
    dim = { kind, view, p1: [nums[0], nums[1]], p2: [nums[2], nums[3]] };
  }
  return { k: "mdim", dim, ...(offset !== undefined ? { offset } : {}), ...(text !== undefined ? { text } : {}), ...(replace !== undefined ? { replace } : {}) };
}

function parseEdit(rt: RawTok[]): DrawingCmd {
  const usage = tr("výkres upravit <id|popisek> odsazení=8 text=\"…\" přípona=\"…\" [hodnota=… základna=… výška=… posun=\"dx dy\" pomocná=ano|ne]");
  const target = rt.filter((t) => !t.key).map((t) => t.s).join(" ").trim();
  const patch: AnnPatch = {};
  for (const t of rt.filter((x) => x.key)) {
    const k = PATCH_W[fold(t.key!)];
    if (!k) throw new Error(tr("výkres upravit: neznámé „{0}=“ – {1}", t.key, usage));
    if (k === "offset" || k === "height") {
      const n = toNum(t.s);
      if (!Number.isFinite(n)) throw new Error(tr("výkres upravit: {0} musí být číslo", t.key));
      patch[k] = n;
    } else if (k === "slide") {
      // posun-textu=12 (mm listu podél kótovací čáry, kladně vpravo / nahoru), auto = najde si volné místo
      const n = fold(t.s) === "auto" ? null : toNum(t.s);
      if (n !== null && !(Number.isFinite(n) && Math.abs(n) <= 500)) throw new Error(tr("výkres upravit: posun-textu= je číslo v mm listu (kladně vpravo nebo nahoru), nebo auto"));
      patch.slide = n;
    } else if (k === "aux") {
      // pomocná=ano|ne (vlna 24, R18): kóta v závorce – jen pomocná odvozená, nikdy funkční / tolerovaná
      const f = fold(t.s);
      if (!["ano", "ne", "yes", "no", "ja", "nein", "1", "0", "true", "false"].includes(f)) throw new Error(tr("výkres upravit: pomocná=ano|ne (kóta v závorce – jen pomocná odvozená, ne funkční)"));
      patch.aux = ["ano", "yes", "ja", "1", "true"].includes(f);
    } else if (k === "shift") {
      const v = t.s.trim().split(/[\s;]+/).map(toNum);
      if (v.length !== 2 || !v.every(Number.isFinite)) throw new Error(tr("výkres upravit: posun=\"dx dy\" (mm listu, y nahoru), např. posun=\"5 -3\""));
      patch.shift = [v[0], v[1]];
    } else if (k === "role") {
      const f = fold(t.s);
      const r = ({ bezny: "none", normal: "none", zadny: "none", bezna: "none", ne: "none", no: "none", nein: "none", teoreticka: "basic", pomocna: "aux", teoreticky: "basic", basic: "basic", theoretical: "basic", theoretisch: "basic", kontrolni: "check", inspection: "check", pruf: "check", prufmass: "check", pomocny: "aux", reference: "aux", hilfs: "aux", hilfsmass: "aux" } as const)[f];
      if (!r) throw new Error(tr("výkres upravit: druh=běžný|teoretický|kontrolní|pomocný"));
      patch.role = r;
    } else if (k === "places") {
      const f = fold(t.s);
      const n = Number(f);
      if (f !== "auto" && !(Number.isInteger(n) && n >= 0 && n <= 4)) throw new Error(tr("výkres upravit: místa=0 až 4, nebo auto"));
      patch.places = f === "auto" ? null : n;
    } else if (k === "mat") {
      const m = matOf(t.s);
      if (m === undefined) throw new Error(tr("výkres upravit: úběr=ano|ne|libovolně (bez úběru materiálu = ne)"));
      patch.mat = m;
    } else if (k === "lay") {
      const l = t.s.trim() && !["ne", "no", "nein"].includes(fold(t.s)) ? layOf(t.s) : "";
      if (l === undefined) throw new Error(tr("drsnost: směr stop je =, ⊥, X, M, C, R nebo P"));
      patch.lay = l;
    } else if (k === "around") patch.around = ["ano", "yes", "ja", "1", "true"].includes(fold(t.s));
    else if (k === "symbol") {
      const g = GDT_WORDS[fold(t.s)];
      if (!g) throw new Error(tr("geometrická tolerance: charakteristika {0} – neznámé „{1}“", GDT_CS(), t.s));
      patch.symbol = g;
    } else if (k === "bend") {
      const f = fold(t.s);
      if (!["ano", "ne", "yes", "no", "ja", "nein", "1", "0", "true", "false"].includes(f)) throw new Error(tr("výkres upravit: zalomení=ano|ne (kóta poloměru)"));
      patch.bend = ["ano", "yes", "ja", "1", "true"].includes(f);
    } else if (k === "rows") {
      // řádky="Ø0,05 A / rovnoběžnost 0,02 B" – další řádky rámečku pod prvním; ne = jen jeden řádek
      const v = t.s.trim();
      patch.rows = !v || ["ne", "no", "nein"].includes(fold(v)) ? [] : v.split("/").map((x) => gdtRowOf(x.trim().split(/\s+/)));
      if (patch.rows.length > 2) throw new Error(tr("geometrická tolerance: rámeček má nejvýš tři řádky"));
    } else if (k === "weld") patch.weld = weldOfWords(t.s.trim().split(/\s+/).map((s) => ({ s })));
    else patch[k] = t.s;
  }
  if (!target || !Object.keys(patch).length) throw new Error(usage);
  return { k: "edit", target, patch };
}

function parseDel(rt: RawTok[]): DrawingCmd {
  if (!rt.length) throw new Error(tr("výkres smazat <id|popisek> [další id…] · výkres smazat vlastní · výkres smazat vše"));
  if (rt.length === 1 && isKw(rt[0], ALL_W)) return { k: "del", targets: "all" };
  if (rt.length === 1 && isKw(rt[0], PROPOSAL_W)) return { k: "del", targets: "proposals" };
  if (rt.length === 1 && isKw(rt[0], CUSTOM_W)) return { k: "del", targets: "custom" };
  const ids = rt.every((t) => !t.q && /^a\d+$/i.test(t.s));
  return { k: "del", targets: ids ? rt.map((t) => t.s.toLowerCase()) : [rt.map((t) => t.s).join(" ")] };
}

function parseDetail(rt: RawTok[]): DrawingCmd {
  const usage = tr("výkres detail <pohled> v x y poloměr r [měřítko 2:1] [umístit x y] · výkres detail <písmeno> měřítko 4:1 | umístit x y · výkres detail smazat <písmeno>");
  if (!rt.length) throw new Error(usage);
  if (isKw(rt[0], DEL_W)) {
    if (!rt[1] || !/^[a-z]$/i.test(rt[1].s)) throw new Error(usage);
    return { k: "detail", op: "delete", label: rt[1].s.toUpperCase() };
  }
  let scale: number | undefined;
  let place: Vec2 | undefined;
  let placeTop = false;
  let at: Vec2 | undefined;
  let r: number | undefined;
  let win: Vec2 | undefined; // vlna 27: detail oknem – okno šířka výška [mm modelu]
  const opts = (from: number) => {
    for (let i = from; i < rt.length; i++) {
      const t = rt[i];
      if (isKw(t, SCALE_W) && rt[i + 1]) {
        const s = parseScale(rt[++i].s);
        if (s === "auto") throw new Error(tr("detail: měřítko je číslo, např. 2:1"));
        scale = s;
      } else if (isKw(t, PLACE_W)) {
        place = two(rt, i + 1, tr("umístit"));
        i += 2;
        if (isPlaceTop(rt[i + 1])) {
          placeTop = true;
          i++;
        }
      } else if (isKw(t, AT_W)) {
        at = two(rt, i + 1, tr("střed detailu"));
        i += 2;
      } else if (isKw(t, WINDOW_W)) {
        const [a, b] = two(rt, i + 1, tr("okno"));
        if (!(a > 0 && b > 0)) throw new Error(tr("detail: okno = šířka a výška v mm modelu"));
        win = [a / 2, b / 2];
        r = Math.max(a, b) / 2;
        i += 2;
      } else if (isKw(t, RADIUS_W) && isNumTok(rt[i + 1])) r = toNum(rt[++i].s);
      else throw new Error(tr("detail: nečekané „{0}“ – {1}", t.s, usage));
    }
  };
  // úprava existujícího detailu: „detail A měřítko 4:1“ (písmeno, které není pohled)
  if (/^[a-z]$/i.test(rt[0].s) && !rt[0].q && !VIEW_WORDS[fold(rt[0].s)]) {
    opts(1);
    if (scale === undefined && !place) throw new Error(usage);
    return { k: "detail", op: "edit", label: rt[0].s.toUpperCase(), ...(scale !== undefined ? { scale } : {}), ...(place ? { place } : {}), ...(place && placeTop ? { placeTop } : {}) };
  }
  const [view, n] = viewRef(rt, 0);
  opts(n);
  if (!at) throw new Error(tr("detail: zadejte střed – v x y (mm modelu v rovině pohledu)"));
  if (!(r !== undefined && r > 0)) throw new Error(tr("detail: zadejte poloměr kruhu detailu – poloměr r (mm modelu)"));
  return { k: "detail", op: "add", view, at, r, ...(win ? { win } : {}), ...(scale !== undefined ? { scale } : {}), ...(place ? { place } : {}), ...(place && placeTop ? { placeTop } : {}) };
}

function parseModel(rt: RawTok[]): DrawingCmd {
  const usage = tr("výkres model \"<komponenta|záložka>\" [pohled horní] [měřítko 1:2|auto] · výkres model smazat \"<název>\"");
  if (!rt.length) throw new Error(usage);
  if (isKw(rt[0], DEL_W)) {
    const name = rt.slice(1).map((t) => t.s).join(" ").trim();
    if (!name) throw new Error(usage);
    return { k: "model", op: "delete", name };
  }
  const name: string[] = [];
  let view: ViewKey | "iso" | undefined;
  let scale: number | "auto" | undefined;
  for (let i = 0; i < rt.length; i++) {
    const t = rt[i];
    if (isKw(t, VIEW_W) && rt[i + 1]) {
      const v = VIEW_WORDS[fold(rt[++i].s)];
      if (!v) throw new Error(tr("neznámý pohled „{0}“ – přední, horní, levý, pravý, zadní, spodní, iso", rt[i].s));
      view = v;
    } else if (isKw(t, SCALE_W) && rt[i + 1]) scale = parseScale(rt[++i].s);
    else name.push(t.s);
  }
  if (!name.join("").trim()) throw new Error(usage);
  return { k: "model", op: "add", name: name.join(" ").trim(), ...(view ? { view } : {}), ...(scale !== undefined ? { scale } : {}) };
}
