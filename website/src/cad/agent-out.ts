/**
 * Výstupy z textové konzole – agent, který umí jen psát do konzole (nebo `window.mcad.run`), dokončí celou práci
 * v CADu bez systémových oken:
 *  - `uložit [název]` (EN save, DE speichern) – projekt .mcad,
 *  - `export step|stl|brep|obj|glb|3mf|wrl|mcad [název] [bez kontroly]` (EN export, DE exportieren) – 3D model,
 *  - `výkres export pdf|dxf|dwg|svg|csv|png [list N|vše] [název]` – výkres (list),
 *  - `skica export dxf [skica] [jako název]` – skica jako DXF,
 *  - `sdílet [model|výkres] [jen …] [dní N|bez omezení] [heslo X] [od "Jméno"]` (EN share, DE freigeben – „teilen“ je rozdělit
 *    tělesa) – sdílený odkaz,
 *  - `odkaz` (EN/DE link) – znovu vypíše poslední odkaz,
 *  - `export skript [cs|en|de] [název]` (EN export script, DE export skript) – dokument jako textové příkazy
 *    `<název>.mcad.txt` (cad/doc-script.ts).
 * Soubory se z konzole vždy stahují přímo (žádný dialog „Uložit jako“) a protokol napíše název, velikost a formát;
 * u STEP / BREP i kontrolu: soubor se znovu načte jádrem a porovná s modelem (tělesa, objem, obálka).
 *
 * Čisté funkce (rozbor řádku, názvy souborů, vyhodnocení kontroly) – testy v Node; provedení
 * `components/cad/agent-out-host.ts`.
 */
import { isOnly, isWhole, parseProjectCmd, takePick } from "./w28projekt/cmd";
import { cadLocale, tr } from "./i18n";
import { badIdsText } from "./check-ids";
import { EXACT_AUTO_FACES, EXPORT_VALID_FACES } from "./validity";
import type { Vec3 } from "./types";
import { parseOutputsLine, type OutputsCmd } from "./agent-outputs";
import { partsText, solidVerdict, type SolidParts, type SolidStats } from "./solid-export";
import { isRightsWord, parseLinkRights, takeShareLimit } from "./w28omezeni/parse";
import type { Right } from "./w28omezeni/rights";

export type Export3dFormat = "step" | "stl" | "brep" | "obj" | "glb" | "3mf" | "wrl" | "mcad";
export type OutDrawingFormat = "pdf" | "dxf" | "dwg" | "svg" | "csv" | "png";

/**
 * Doručení souboru (balík B3): bez volby se soubor stáhne / zapíše hostitelem (prohlížeč: Stažené, CLI: `--out`);
 * „base64“ = soubor se nezapíše, jeho obsah jde do protokolu (řádek `BASE64 …` konzole, `= … file` s `detail` v plném
 * protokolu a JSON); „link“ (`… odkaz`) = soubor se zašifruje a nahraje do úložiště odkazů, protokol vypíše odkaz na
 * stránku, která ho dešifruje a nabídne ke stažení (share-file.ts) – obojí pro agenta v prohlížeči v cloudu, který ke
 * staženým souborům nedosáhne.
 */
export type OutDelivery = "base64" | "link";
export type OutCmd =
  /** celý projekt nebo výběr jako ZIP (vlna 28 – w28projekt/cmd.ts) */
  | import("./w28projekt/cmd").ProjectCmd
  /** projekt .mcad */
  | { kind: "save"; name?: string; deliver?: OutDelivery }
  /** 3D model (mcad = projekt jako u „uložit“); check false = bez kontroly znovunačtením (STEP / BREP) */
  | { kind: "export"; format: Export3dFormat; name?: string; check?: false; deliver?: OutDelivery; /** jen tato komponenta sestavy (vlna 26, B5) */ part?: string }
  /**
   * výkres: list číslem / názvem, „all“ = všechny listy aktivního výkresu jedním souborem, „doc“ = všechny listy všech
   * výkresů dokumentu a u sestavy i výkresy dílů uložené v komponentách (každý zdrojový díl jednou); bez listu aktivní list
   */
  | { kind: "drawing"; format: OutDrawingFormat; sheet?: number | string | "all" | "doc"; name?: string; deliver?: OutDelivery }
  /** vlna 26 (N22-08): `výkres náhled kontrolní` – PDF sestavy „jen pro kontrolu“ se seznamem dílů bez výkresu (w26vykres/check-preview.ts) */
  | { kind: "checkPreview"; name?: string; deliver?: OutDelivery }
  /** skica jako DXF (bez názvu otevřená, jinak poslední skica) */
  | { kind: "sketch"; sketch?: string; name?: string; deliver?: OutDelivery }
  /**
   * sdílený odkaz; days null = bez omezení; mode „store“ = jen krátký odkaz přes úložiště (nedostupné úložiště = ✗),
   * `orLink` = při selhání úložiště dlouhý odkaz s ⚠ (`sdílet úložiště nebo odkaz`)
   */
  | { kind: "share"; view?: "model" | "drawing"; days?: number | null; password?: string; from?: string; mode?: "link" | "store"; orLink?: true; /** jen vybrané položky projektu (vlna 28, PR28-03) */ pick?: import("./w28projekt/cmd").ProjectPick; /** co příjemce smí (SO28); bez hodnoty vše */ rights?: Right[]; /** celá hierarchie včetně výkresů ze záložek, odkaz se hned otevře a přepočítá (KT28-19) */ whole?: true; /** odeslat, i když texty vybraného zmiňují nevybranou položku */ agreed?: true }
  /**
   * znovu vypsat poslední odkaz; `verify` (vlna 22, bod 16: `odkaz ověřit [<odkaz|kód>] [heslo X]`) = odkaz otevřít jako
   * příjemce a vypsat režim, platnost a obsah, nebo důvod, proč se neotevře (useknutý / poškozený / heslo / platnost…)
   */
  | { kind: "link"; /** `odkaz práva …` (SO28): bez `rights` seznam odeslaných odkazů */ perm?: { target?: string; rights?: Right[] }; verify?: { url?: string; password?: string }; /** vlna 24, kolo 4 (2DSH-*): tlačítka dialogu Sdílet nad posledním odkazem */ act?: LinkAct }
  /**
   * kontrola hotového výstupu výkresu (vlna 24, R19 – drawing-outcheck.ts): `file` = soubor exportu (z tohoto běhu nebo
   * přiložený) se přečte ZPĚT a porovná s listem; bez souboru se list vyexportuje do paměti a ověří stejnou branou jako
   * `výkres export` (bez zápisu). Vypíše počty kót, šipek, značek, textů a tabulek a stav výstupu (hotovo / pracovní).
   */
  | { kind: "outcheck"; format?: OutDrawingFormat; sheet?: number | string | "all" | "doc"; file?: string }
  /** dokument jako textový skript `.mcad.txt` (cad/doc-script.ts); lang = jazyk klíčových slov (bez hodnoty jazyk rozhraní) */
  | { kind: "script"; name?: string; lang?: "cs" | "en" | "de"; deliver?: OutDelivery }
  /** výstupy dokumentu: záznamy exportů, zastaralé výstupy, přepočítat vše (vlna 22, bod 20 – agent-outputs.ts) */
  | OutputsCmd;
export type OutOp = { k: "out"; cmd: OutCmd; line: number };
/**
 * `odkaz kopírovat|zpráva|whatsapp|e-mail|zneplatnit` – tlačítka dialogu Sdílet odkazem (Kopírovat odkaz, Kopírovat zprávu
 * s odkazem, WhatsApp, E-mail, Zneplatnit odkaz) nad posledním sdíleným odkazem (vlna 24, kolo 4, 2DSH-011 až 2DSH-018)
 */
export type LinkAct = "copy" | "message" | "whatsapp" | "email" | "revoke" | "qr";

/* ───────────────────────── slova (CS / EN / DE) ───────────────────────── */
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const W = (...w: string[]) => new Set(w.map(fold));
const SAVE = W("uložit", "ulož", "uložení", "save", "speichern", "sichern");
const EXPORT = W("export", "exportovat", "exportuj", "exportieren", "exportiere");
// DE „teilen“ NE: je to rozdělit tělesa (splitbodies, agent.ts) – sdílení je „freigeben“
const SHARE = W("sdílet", "sdílej", "sdílení", "share", "freigeben");
const LINK = W("odkaz", "link");
/** podpříkazy `odkaz …` = tlačítka dialogu Sdílet (vlna 24, kolo 4) */
const LINK_ACTS: [LinkAct, Set<string>][] = [
  ["copy", W("kopírovat", "zkopírovat", "kopie", "schránka", "copy", "clipboard", "kopieren", "zwischenablage")],
  ["message", W("zpráva", "zprávu", "zprava", "message", "text", "nachricht")],
  ["whatsapp", W("whatsapp", "wa")],
  ["email", W("e-mail", "email", "mail", "pošta", "posta", "e-mailem")],
  ["revoke", W("zneplatnit", "zrušit", "smazat", "revoke", "invalidate", "delete", "widerrufen", "ungültig", "ungueltig", "löschen", "loeschen")],
  // vlna 25 A09: nativní QR kód posledního odkazu (sdílet i soubor `… odkaz`) jako SVG
  ["qr", W("qr", "qr-kód", "qrkód", "qrcode", "qr-code", "qr-kod")],
];
/** `odkaz ověřit` (EN `link verify`, DE `link prüfen`) */
const VERIFY = W("ověřit", "ověř", "zkontrolovat", "verify", "check", "prüfen", "pruefen", "überprüfen", "ueberpruefen");
/** `výkres ověřit výstup` (EN `drawing verify output`, DE `zeichnung prüfen ausgabe`) */
const OUTPUT = W("výstup", "výstupu", "výstupy", "output", "outputs", "ausgabe");
const SCRIPT = W("skript", "skriptu", "script", "textový-skript");
const DRAWING = W("výkres", "drawing", "zeichnung");
const SKETCH = W("skica", "skicu", "náčrt", "sketch", "skizze");
/** slovo před vlastním názvem souboru (lze vynechat) */
const NAME_KW = W("jako", "název", "soubor", "as", "name", "file", "als", "datei");
const SHEET_KW = W("list", "sheet", "blatt");
const ALL = W("vše", "všechny", "všechno", "all", "alle");
const MODEL = W("model", "díl", "part", "modell", "teil");
const DAYS = W("dní", "dny", "den", "dnů", "days", "day", "tage", "tag", "tagen", "platnost", "validity", "gültigkeit");
const UNLIMITED = W("neomezeně", "neomezene", "navždy", "unlimited", "forever", "unbegrenzt", "dauerhaft");
const NO = W("bez", "without", "no", "ohne", "kein");
const LIMIT = W("omezení", "limitu", "limit", "expiry", "ablauf", "begrenzung");
const PASSWORD = W("heslo", "heslem", "password", "passwort", "kennwort");
const FROM = W("od", "odesílatel", "from", "sender", "von", "absender");
const STORE = W("úložiště", "úložišti", "store", "storage", "speicher");
const LINK_MODE = W("odkazem", "inline");
/** `sdílet jen … souhlasím` – názvy nevybraných položek v textech výkresu smí odejít */
const AGREED = W("souhlasím", "souhlas", "agreed", "confirm", "bestätigt", "einverstanden");
/** „sdílet úložiště nebo odkaz“ */
const OR = W("nebo", "or", "oder");
/** `výkres export pdf dokument` – všechny listy dokumentu i výkresy dílů z komponent sestavy */
const DOC_SCOPE = W("dokument", "document");
const BASE64 = W("base64", "b64");
/** `výkres náhled kontrolní` */
const PREVIEW = W("náhled", "preview", "vorschau");
const CONTROL = W("kontrolní", "kontrola", "check", "prüfung", "pruefung", "kontrolle");
/** „bez kontroly“ u exportu STEP / BREP (dvě slova: NO + CHECK, nebo jedno NOCHECK) */
const CHECK = W("kontroly", "kontrola", "ověření", "check", "verification", "prüfung", "pruefung", "kontrolle");
/** `export step podsestava "X"` – jen jedna komponenta otevřené sestavy (vlna 26, B5) */
const PART_KW = W("podsestava", "podsestavu", "komponenta", "komponentu", "subassembly", "component", "unterbaugruppe", "komponente");
const NOCHECK = W("nocheck", "bezkontroly", "ohneprüfung");

const FORMAT_ALIAS: Record<string, Export3dFormat | OutDrawingFormat> = {
  step: "step", stp: "step", stl: "stl", brep: "brep", brp: "brep", obj: "obj", glb: "glb", gltf: "glb", "3mf": "3mf", wrl: "wrl", vrml: "wrl", mcad: "mcad", mncad: "mcad", projekt: "mcad", project: "mcad",
  pdf: "pdf", dxf: "dxf", dwg: "dwg", svg: "svg", csv: "csv", png: "png",
};
export const EXPORT_3D: Export3dFormat[] = ["step", "stl", "brep", "obj", "glb", "3mf", "wrl", "mcad"];
export const OUT_DRAWING: OutDrawingFormat[] = ["pdf", "dxf", "dwg", "svg", "csv", "png"];
/** přípony souboru, které formát přijme v zadaném názvu (jinak se přípona doplní) */
export const FORMAT_EXT: Record<Export3dFormat | OutDrawingFormat, string[]> = {
  step: ["step", "stp"], stl: ["stl"], brep: ["brep", "brp"], obj: ["obj"], glb: ["glb"], "3mf": ["3mf"], wrl: ["wrl"], mcad: ["mcad", "mncad"],
  pdf: ["pdf"], dxf: ["dxf"], dwg: ["dwg"], svg: ["svg"], csv: ["csv"], png: ["png"],
};

/* ───────────────────────── zápisy pro chybové hlášky ───────────────────────── */
export const outUsage = {
  save: () => tr("uložit [název] – projekt .mcad se stáhne bez dialogu"),
  export: () => tr("export step|stl|brep|obj|glb|3mf|wrl|mcad [název] [bez kontroly]"),
  drawing: () => tr("výkres export pdf|dxf|dwg|svg|csv|png [list N|vše] [název]"),
  sketch: () => tr("skica export dxf [\"Skica 1\"] [jako název]"),
  share: () => tr("sdílet [celý projekt] [model|výkres] [jen výkresy|díly|sestavy|\"Název\"|#3|#5-#9] [jen prohlížení|smí uložit, export, tisk, sdílet, upravovat] [dní N|bez omezení] [heslo X] [od \"Jméno\"]"),
  outcheck: () => tr("výkres ověřit výstup [pdf|dxf|dwg|svg] [list N|vše|dokument] [\"soubor\"]"),
};

const isNum = (t: string) => /^[+-]?(\d+[.,]?\d*|[.,]\d+)$/.test(t);
const toNum = (t: string) => parseFloat(t.replace(",", "."));

/** číslo listu: celé číslo od 1 (1,5 se nezaokrouhlí – agent by nevěděl, který list dostal) */
function sheetNo(v: string): number {
  const n = toNum(v);
  if (!Number.isInteger(n) || n < 1) throw new Error(tr("výkres export: listy se číslují celými čísly od 1 – „{0}“", v));
  return n;
}

/**
 * Slova řádku (stejně jako `tokenize` v agent.ts: "…", „…“, '…' nebo bez mezer) a příznak, které byly v uvozovkách –
 * slovo v uvozovkách je vždy název (soubor „base64“, „odkaz“), nikdy klíčové slovo.
 */
export function outTokens(line: string): [string[], boolean[]] {
  const tokens: string[] = [];
  const quoted: boolean[] = [];
  const re = /"([^"]*)"|„([^“]*)“|'([^']*)'|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    tokens.push(m[1] ?? m[2] ?? m[3] ?? m[4]);
    quoted.push(m[4] === undefined);
  }
  return [tokens, quoted];
}

/** zbytek řádku a příznaky uvozovek jeho slov (stejná délka, mění se spolu) */
type Rest = { w: string[]; q: boolean[] };
const restOf = (t: string[], tq: boolean[], from: number): Rest => ({ w: t.slice(from), q: tq.slice(from) });
const cut = (r: Rest, start: number, n: number) => {
  r.w.splice(start, n);
  r.q.splice(start, n);
};

/** „bez kontroly“ na začátku nebo na konci zbytku řádku (ne uprostřed názvu souboru, ne v uvozovkách) → odebere a vrátí true */
function takeNoCheck(r: Rest): boolean {
  let hit = false;
  const at = (i: number) => (r.q[i] ? "" : fold(r.w[i] ?? ""));
  for (;;) {
    const n = r.w.length;
    if (NOCHECK.has(at(0))) cut(r, 0, 1);
    else if (NO.has(at(0)) && CHECK.has(at(1))) cut(r, 0, 2);
    else if (NOCHECK.has(at(n - 1))) cut(r, n - 1, 1);
    else if (n >= 2 && NO.has(at(n - 2)) && CHECK.has(at(n - 1))) cut(r, n - 2, 2);
    else return hit;
    hit = true;
  }
}

/**
 * „base64“ / „odkaz“ (EN, DE „link“) bez uvozovek na konci zbytku řádku → odebere a vrátí doručení; před ním nesmí stát
 * „jako“ (`jako base64`, `jako odkaz` = název souboru) a v uvozovkách je to vždy název (`uložit "base64"`)
 */
function takeDelivery(r: Rest): OutDelivery | undefined {
  const n = r.w.length;
  if (!n || r.q[n - 1]) return undefined;
  const last = fold(r.w[n - 1]);
  const before = r.q[n - 2] ? "" : fold(r.w[n - 2] ?? "");
  if (NAME_KW.has(before)) return undefined;
  const d: OutDelivery | undefined = BASE64.has(last) ? "base64" : LINK.has(last) ? "link" : undefined;
  if (d) cut(r, n - 1, 1);
  return d;
}

/** zbytek řádku jako název souboru (bez úvodního „jako“ / „název“ mimo uvozovky) */
function nameOf(rest: Rest): string | undefined {
  const r = rest.w.length && !rest.q[0] && NAME_KW.has(fold(rest.w[0])) ? rest.w.slice(1) : rest.w;
  const s = r.join(" ").trim();
  return s || undefined;
}

/**
 * Rozbor řádku (všechna slova včetně prvního; uvozovky už odstraněné, `quoted[i]` = slovo i bylo v uvozovkách –
 * `outTokens`). Vrací null, když řádek není výstupním příkazem; chybný zápis výstupního příkazu vyhodí chybu se
 * správným zápisem.
 */
export function parseOutLine(tokens: string[], quoted: readonly boolean[] = []): OutCmd | null {
  const keep = tokens.map((_, i) => i).filter((i) => tokens[i] !== "");
  const t = keep.map((i) => tokens[i]);
  const tq = keep.map((i) => !!quoted[i]);
  if (!t.length) return null;
  const h = fold(t[0]);
  const second = fold(t[1] ?? "");
  // exporty · výstupy [zastaralé] · přepočítat vše (vlna 22, bod 20)
  const oc = parseOutputsLine(t, tq);
  if (oc) return oc;

  if (SAVE.has(h)) {
    const rest = restOf(t, tq, 1);
    const deliver = takeDelivery(rest);
    const name = nameOf(rest);
    return { kind: "save", ...(name ? { name } : {}), ...(deliver ? { deliver } : {}) };
  }

  if (EXPORT.has(h)) {
    const raw = t[1];
    if (!raw) throw new Error(tr("export potřebuje formát: {0}", outUsage.export()));
    const project = parseProjectCmd(t.slice(1), tq.slice(1));
    if (project) return project;
    if (SCRIPT.has(fold(raw))) {
      // export skript [cs|en|de] [název] [base64|odkaz] – dokument jako textové příkazy (cad/doc-script.ts)
      const rest = restOf(t, tq, 2);
      const lang = rest.w.length && !rest.q[0] && /^(cs|en|de)$/i.test(rest.w[0]) ? (rest.w[0].toLowerCase() as "cs" | "en" | "de") : undefined;
      if (lang) cut(rest, 0, 1);
      const deliver = takeDelivery(rest);
      const name = nameOf(rest);
      return { kind: "script", ...(name ? { name } : {}), ...(lang ? { lang } : {}), ...(deliver ? { deliver } : {}) };
    }
    const f = FORMAT_ALIAS[fold(raw).replace(/^\./, "")];
    if (f === "dxf") throw new Error(tr("export dxf: výkres → „výkres export dxf“, skica → „skica export dxf“"));
    if (f && (OUT_DRAWING as string[]).includes(f)) throw new Error(tr("export {0}: výkres se exportuje příkazem „výkres export {0}“ (nejdřív „výkres A3 …“)", f));
    if (!f) throw new Error(tr("export: neznámý formát „{0}“ – {1}", raw, outUsage.export()));
    const rest = restOf(t, tq, 2);
    let deliver = takeDelivery(rest);
    const noCheck = takeNoCheck(rest);
    deliver ??= takeDelivery(rest);
    // jen s názvem v uvozovkách nebo s #pořadím – `export step podsestava` zůstává název souboru
    const part = rest.w.length > 1 && !rest.q[0] && PART_KW.has(fold(rest.w[0])) && (rest.q[1] || /^#\d+$/.test(rest.w[1])) ? rest.w[1] : undefined;
    if (part !== undefined) cut(rest, 0, 2);
    const name = nameOf(rest);
    return { kind: "export", format: f as Export3dFormat, ...(name ? { name } : {}), ...(noCheck ? { check: false as const } : {}), ...(deliver ? { deliver } : {}), ...(part !== undefined ? { part } : {}) };
  }

  // výkres náhled kontrolní ["název"] (vlna 26, N22-08)
  if (DRAWING.has(h) && PREVIEW.has(second) && !tq[2] && CONTROL.has(fold(t[2] ?? ""))) {
    const rest = restOf(t, tq, 3);
    const deliver = takeDelivery(rest);
    const name = nameOf(rest);
    return { kind: "checkPreview", ...(name ? { name } : {}), ...(deliver ? { deliver } : {}) };
  }

  if (DRAWING.has(h) && EXPORT.has(second)) {
    const raw = t[2];
    if (!raw) throw new Error(tr("výkres export potřebuje formát: {0}", outUsage.drawing()));
    const f = FORMAT_ALIAS[fold(raw).replace(/^\./, "")];
    if (!f || !(OUT_DRAWING as string[]).includes(f)) throw new Error(tr("výkres export: neznámý formát „{0}“ – {1}", raw, outUsage.drawing()));
    let sheet: number | string | "all" | "doc" | undefined;
    const rest: Rest = { w: [], q: [] };
    for (let i = 3; i < t.length; i++) {
      const w = tq[i] ? "" : fold(t[i]); // v uvozovkách = název, ne klíčové slovo
      if (SHEET_KW.has(w)) {
        const v = t[i + 1];
        if (!v) throw new Error(tr("výkres export: za „{0}“ chybí číslo nebo název listu – {1}", t[i], outUsage.drawing()));
        sheet = ALL.has(fold(v)) ? "all" : isNum(v) ? sheetNo(v) : v;
        i++;
      } else if (ALL.has(w)) sheet = "all";
      else if (DOC_SCOPE.has(w)) sheet = "doc";
      // holé číslo před názvem = číslo listu („výkres export pdf 2“); číselný název souboru: „jako 2“
      else if (sheet === undefined && !tq[i] && isNum(t[i])) sheet = sheetNo(t[i]);
      else {
        rest.w.push(...t.slice(i));
        rest.q.push(...tq.slice(i));
        break;
      }
    }
    const deliver = takeDelivery(rest);
    const name = nameOf(rest);
    return { kind: "drawing", format: f as OutDrawingFormat, ...(sheet !== undefined ? { sheet } : {}), ...(name ? { name } : {}), ...(deliver ? { deliver } : {}) };
  }

  // výkres ověřit výstup [pdf|dxf|dwg|svg] [list N|vše|dokument] ["soubor"] (vlna 24, R19)
  if (DRAWING.has(h) && (VERIFY.has(second) || second === "kontrola") && OUTPUT.has(fold(t[2] ?? ""))) {
    const cmd: Extract<OutCmd, { kind: "outcheck" }> = { kind: "outcheck" };
    for (let i = 3; i < t.length; i++) {
      const w = tq[i] ? "" : fold(t[i]);
      const f = w ? FORMAT_ALIAS[w.replace(/^\./, "")] : undefined;
      if (f && !cmd.format && (OUT_DRAWING as string[]).includes(f)) cmd.format = f as OutDrawingFormat;
      else if (SHEET_KW.has(w)) {
        const v = t[i + 1];
        if (!v) throw new Error(tr("výkres ověřit výstup: za „{0}“ chybí číslo nebo název listu – {1}", t[i], outUsage.outcheck()));
        cmd.sheet = ALL.has(fold(v)) ? "all" : isNum(v) ? sheetNo(v) : v;
        i++;
      } else if (ALL.has(w)) cmd.sheet = "all";
      else if (DOC_SCOPE.has(w)) cmd.sheet = "doc";
      else if (cmd.sheet === undefined && !tq[i] && isNum(t[i])) cmd.sheet = sheetNo(t[i]);
      else {
        const k = NAME_KW.has(w) && t[i + 1] ? i + 1 : i;
        cmd.file = t.slice(k).join(" ");
        break;
      }
    }
    if (cmd.file && !cmd.format) {
      const ext = fold(cmd.file).match(/\.([a-z0-9]{2,5})$/)?.[1] ?? "";
      const f = FORMAT_ALIAS[ext];
      if (f && (OUT_DRAWING as string[]).includes(f)) cmd.format = f as OutDrawingFormat;
      else if (ext !== "zip") throw new Error(tr("výkres ověřit výstup: neznámý formát souboru „{0}“ – {1}", cmd.file, outUsage.outcheck()));
    }
    return cmd;
  }

  if (SKETCH.has(h) && EXPORT.has(second)) {
    const raw = t[2];
    if (!raw || fold(raw).replace(/^\./, "") !== "dxf") throw new Error(tr("skica se exportuje jen do DXF: {0}", outUsage.sketch()));
    const rest = restOf(t, tq, 3);
    const deliver = takeDelivery(rest);
    const k = rest.w.findIndex((x, i) => !rest.q[i] && NAME_KW.has(fold(x)));
    const sk = (k >= 0 ? rest.w.slice(0, k) : rest.w).join(" ").trim();
    const name = k >= 0 ? nameOf({ w: rest.w.slice(k), q: rest.q.slice(k) }) : undefined;
    return { kind: "sketch", ...(sk ? { sketch: sk } : {}), ...(name ? { name } : {}), ...(deliver ? { deliver } : {}) };
  }

  if (SHARE.has(h)) {
    const cmd: Extract<OutCmd, { kind: "share" }> = { kind: "share" };
    let lim: ReturnType<typeof takeShareLimit>;
    for (let i = 1; i < t.length; i++) {
      const w = fold(t[i]);
      const next = t[i + 1];
      if (isWhole(t, tq, i)) {
        cmd.whole = true;
        i++;
      } else if (!tq[i] && (lim = takeShareLimit(t, i))) {
        cmd.rights = lim.rights;
        i = lim.next - 1;
      } else if (!tq[i] && isOnly(t[i])) {
        const r = takePick(t, tq, i + 1);
        if (!r) throw new Error(tr("sdílet: za „{0}“ chybí, co sdílet (výkresy, díly, sestavy, \"Název\", #číslo) – {1}", t[i], outUsage.share()));
        cmd.pick = r.pick;
        i = r.next - 1;
      } else if (AGREED.has(w)) cmd.agreed = true;
      else if (MODEL.has(w)) cmd.view = "model";
      else if (DRAWING.has(w)) cmd.view = "drawing";
      else if (UNLIMITED.has(w)) cmd.days = null;
      else if (NO.has(w) && next && LIMIT.has(fold(next))) {
        cmd.days = null;
        i++;
      } else if (DAYS.has(w) && next && isNum(next)) {
        cmd.days = toNum(next);
        i++;
      } else if (isNum(t[i])) {
        cmd.days = toNum(t[i]);
        if (next && DAYS.has(fold(next))) i++;
      } else if (PASSWORD.has(w)) {
        if (!next) throw new Error(tr("sdílet: za „{0}“ chybí heslo – {1}", t[i], outUsage.share()));
        cmd.password = next;
        i++;
      } else if (FROM.has(w)) {
        if (!next) throw new Error(tr("sdílet: za „{0}“ chybí jméno odesílatele – {1}", t[i], outUsage.share()));
        cmd.from = next;
        i++;
      } else if (STORE.has(w)) cmd.mode = "store";
      else if (OR.has(w) && next && (LINK.has(fold(next)) || LINK_MODE.has(fold(next)))) {
        cmd.orLink = true; // úložiště, a když selže, dlouhý odkaz s ⚠
        i++;
      } else if (LINK_MODE.has(w)) cmd.mode = "link";
      else throw new Error(tr("sdílet: neznámé slovo „{0}“ – {1}", t[i], outUsage.share()));
    }
    if (cmd.orLink && cmd.mode === "link") delete cmd.orLink; // „odkazem nebo odkaz“ – už je to odkaz
    if (typeof cmd.days === "number" && !(cmd.days > 0 && cmd.days <= 3650)) throw new Error(tr("sdílet: platnost je 1 až 3650 dní, nebo „bez omezení“ – {0}", outUsage.share()));
    return cmd;
  }

  if (LINK.has(h)) {
    if (t.length > 1 && !tq[1] && isRightsWord(t[1])) return { kind: "link", perm: parseLinkRights(t.slice(2)) };
    if (t.length > 1 && VERIFY.has(fold(t[1]))) {
      const v: { url?: string; password?: string } = {};
      for (let i = 2; i < t.length; i++) {
        if (!tq[i] && PASSWORD.has(fold(t[i]))) {
          if (!t[i + 1]) throw new Error(tr("odkaz ověřit: za „{0}“ chybí heslo", t[i]));
          v.password = t[++i];
        } else if (v.url === undefined) v.url = t[i];
        else v.url += ` ${t[i]}`; // kód po skupinách „Ab3k Z9xQ 2m“
      }
      return { kind: "link", verify: v };
    }
    const act = t.length > 1 && !tq[1] ? LINK_ACTS.find(([, ws]) => ws.has(fold(t[1])))?.[0] : undefined;
    if (act) {
      if (t.length > 2) throw new Error(tr("odkaz {0}: bez dalších voleb – pracuje s posledním sdíleným odkazem (nový vytvoří „sdílet“)", t[1]));
      return { kind: "link", act };
    }
    if (t.length > 1) throw new Error(tr("odkaz nemá další volby – vypíše poslední sdílený odkaz („odkaz ověřit [odkaz] [heslo X]“ ho ověří; „odkaz práva“ ukáže a změní, co příjemce smí; kopírovat, zpráva, whatsapp, e-mail, zneplatnit = tlačítka dialogu Sdílet); nový vytvoří „sdílet“"));
    return { kind: "link" };
  }
  return null;
}

/* ───────────────────────── názvy souborů a velikosti ───────────────────────── */
/**
 * Název staženého souboru: zadaný název (bez znaků, které souborové systémy nepřijmou) nebo výchozí; přípona formátu
 * se doplní, když chybí (`exts[0]`), zadaná povolená přípona (např. .stp u STEP) zůstane.
 */
export function outFileName(given: string | undefined, fallback: string, exts: string[]): string {
  const clean = (given ?? "")
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_")
    .replace(/^[.\s]+|[.\s]+$/g, "")
    .slice(0, 120);
  const base = clean || fallback;
  const m = /\.([a-z0-9]+)$/i.exec(base);
  return m && exts.includes(m[1].toLowerCase()) ? base : `${base}.${exts[0]}`;
}

const num = (v: number, d: number) => v.toLocaleString(cadLocale(), { minimumFractionDigits: d, maximumFractionDigits: d });
/** malá délka [mm] do hlášky: od 0,001 mm na 4 místa, menší ve tvaru 6,1e-5 (desetinný oddělovač podle jazyka) */
const tiny = (v: number) => (v >= 0.001 ? num(v, 4) : v.toExponential(1).replace(".", num(1.5, 1).charAt(1)));
/** velikost souboru pro protokol: 812 B, 12,3 kB, 1,4 MB */
export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${num(n / 1024, n < 10 * 1024 ? 1 : 0)} kB`;
  return `${num(n / 1048576, 1)} MB`;
}

/** popis formátu do protokolu */
export function formatLabel(f: Export3dFormat | OutDrawingFormat | "sketch-dxf"): string {
  switch (f) {
    case "step":
      return "STEP AP214";
    case "brep":
      return "OpenCascade BREP";
    case "stl":
      return tr("STL (síť)");
    case "3mf":
      return tr("3MF (síť)");
    case "obj":
      return tr("Wavefront OBJ (síť)");
    case "glb":
      return tr("glTF binární (síť)");
    case "wrl":
      return tr("VRML (síť)");
    case "mcad":
      return tr("projekt Mnástrojárna CAD (.mcad)");
    case "pdf":
      return tr("výkres PDF");
    case "dxf":
      return tr("výkres DXF");
    case "dwg":
      return tr("výkres DWG");
    case "svg":
      return tr("výkres SVG");
    case "csv":
      return tr("kusovník CSV");
    case "png":
      return tr("náhled listu PNG");
    case "sketch-dxf":
      return tr("skica DXF");
  }
}

/** řádek protokolu o staženém souboru */
export function fileLogLine(what: string, name: string, bytes: number, format: string): string {
  return tr("✓ {0}: {1} · {2} · {3} – staženo (bez dialogu)", what, name, fmtBytes(bytes), format);
}

/* ───────────────────────── kontrola exportu (STEP / BREP) ───────────────────────── */
/**
 * Míry modelu / znovu načteného souboru. `volume` = objem jen objemových těles (22c – skořepiny a plochy objem nemají);
 * `free` = plochy mimo tělesa, `freeShells` / `freeFaces` / `shells` / `closedShells` = složení (export-verify.ts),
 * `valid` = BRepCheck tvaru (rychlá metoda; null / chybí = nezkontrolováno), `validExact` = BRepCheck přesnou metodou (null /
 * chybí = přesná neproběhla), `badFaces` = vadných ploch podle přesné kontroly, `faces` = počet ploch.
 */
export type ShapeStats = { solids?: number; volume: number; bbox: [Vec3, Vec3]; free?: number; freeShells?: number; closedFree?: number; freeFaces?: number; shells?: number; closedShells?: number; valid?: boolean | null; faces?: number; validExact?: boolean | null; badFaces?: number; maxTol?: number; retolValid?: boolean; retolBadFaces?: number; retolMaxTol?: number; devMax?: number; devOver?: number; devSamples?: number; badFaceIds?: number[]; badEdgeIds?: number[]; exactSkipped?: number; exactChecked?: number; refinedEdges?: number; refinedPcurves?: number; refinedDevBefore?: number; refinedDevAfter?: number; refinedCurves3d?: number; declaredPrecision?: number; byParts?: number; where?: string };
/**
 * vlna 24 kolo 4 (x2): doplněk řádku kontroly STEP – p-křivky zpřesněné při zápisu (formats/step-pcurves.ts: hran, odchylka
 * 3D křivek od ploch přes p-křivky před → po) a přesnost uvedená v souboru (UNCERTAINTY). Prázdný, když se nic nezpřesňovalo.
 */
export const refineText = (file: ShapeStats): string =>
  file.refinedEdges
    ? ` · ${tr("p-křivky zpřesněny při zápisu: hran {0} (odchylka 3D křivek od ploch {1} → {2} mm){3}", file.refinedEdges, tiny(file.refinedDevBefore ?? 0), tiny(file.refinedDevAfter ?? 0), (file.refinedCurves3d ? tr(", z toho {0} hran s novou 3D křivkou průsečnice", file.refinedCurves3d) : "") + (file.declaredPrecision !== undefined ? tr(", přesnost uvedená v souboru {0} mm", tiny(file.declaredPrecision)) : ""))}`
    : "";
/**
 * Mez tolerance po přepočtu (22a, kolo 4), do které smí kontrola exportu říct „geometrie souboru odpovídá“: největší tolerance
 * hran a vrcholů modelu (`maxTol`), nejméně 1e-6 mm a nejvýš `RETOL_TOL_MAX`; bez míry modelu `RETOL_TOL_MAX`. Přepočet
 * tolerance jen zvětší – soubor s křivkami 0,01–0,5 mm od ploch by po něm prošel také, proto bez meze žádná shoda geometrie.
 */
export const RETOL_TOL_MAX = 1e-3;
export const retolLimit = (modelMaxTol?: number) => (modelMaxTol === undefined || !(modelMaxTol >= 0) ? RETOL_TOL_MAX : Math.min(RETOL_TOL_MAX, Math.max(1e-6, modelMaxTol)));
/**
 * Výsledek kontroly: `ok` = věrná kopie objemového modelu; `level` / `code` = jak ji hlásit (✗ out.no-solid – soubor bez
 * tělesa, ⚠ out.free-surfaces – volné plochy vedle tělesa, ⚠ / ✗ out.check-failed – soubor se od modelu liší / nenačetl se).
 */
export type ExportCheck = {
  ok: boolean;
  line: string;
  volumeDiffPct: number;
  bboxDiff: number;
  solidsOk: boolean;
  /** "note" = soubor odpovídá modelu, ale jeho platnost se nekontrolovala vůbec (ploch nad mez) – ℹ, ne ✓ (22c kolo 7) */
  level?: "ok" | "note" | "warn" | "error";
  code?: "out.no-solid" | "out.free-surfaces" | "out.check-failed" | "out.reload-invalid" | "geom.exact-invalid" | "out.pmi-missing";
  /** která kontrola platnosti souboru proběhla (22a): přesná / jen rychlá / žádná */
  validCheck?: "exact" | "fast" | "none";
  /** Soubor je neplatný nebo ho kontrola nedokázala znovu načíst. */
  unusable?: true;
};

/** povolená relativní odchylka objemu (B-rep se přenáší přesně, rozdíl je jen numerický) */
export const CHECK_VOLUME_REL = 1e-3;

/**
 * Porovná model se souborem znovu načteným jádrem: počet objemových těles, plochy mimo tělesa, platnost, objem těles a
 * obálku. Jedna věta do protokolu, aby agent bez prohlížeče souboru věděl, co soubor obsahuje:
 *  - soubor bez objemového tělesa → ✗ `out.no-solid` (nikdy „věrná kopie“, ani když model je stejně jen plochy – 22c);
 *  - soubor se od modelu liší (tělesa, plochy mimo tělesa, platnost, objem, obálka) → ⚠ `out.check-failed`;
 *  - soubor odpovídá modelu, ale vedle těles nese volné skořepiny / plochy → ⚠ `out.free-surfaces` s počty;
 *  - soubor odpovídá modelu, ale po načtení neprojde úplnou přesnou kontrolou platnosti → ✗ `out.reload-invalid` (vlna 24
 *    kolo 4, TG2-PRESNA-KONTROLA: rozhoduje soubor, jak ho načte příjemce – bez přepočtu tolerancí; příčina jen doložená rozborem);
 *  - jinak ✓ „… → věrná kopie modelu“ – jen když soubor prošel i přesnou kontrolou platnosti; bez ní (ploch nad mez, míry
 *    bez přesné kontroly) ✓ „… → odpovídá modelu; platnost souboru jen rychlou kontrolou …“ – nikdy „věrná kopie“ (22a).
 * `parts` = komponenty sestavy bez tělesa / s volnými plochami (jména do hlášky).
 */
export function exportCheck(model: ShapeStats, file: ShapeStats, label = "STEP", parts?: SolidParts): ExportCheck {
  const size = (b: [Vec3, Vec3]) => [0, 1, 2].map((i) => b[1][i] - b[0][i]);
  const diag = Math.hypot(...size(model.bbox));
  const bboxDiff = Math.max(...[0, 1].flatMap((k) => [0, 1, 2].map((i) => Math.abs(model.bbox[k][i] - file.bbox[k][i]))));
  const bboxTol = Math.max(0.01, diag * 1e-5);
  const volumeDiffPct = model.volume > 0 ? (Math.abs(file.volume - model.volume) / model.volume) * 100 : file.volume > 0 ? 100 : 0;
  const solidsOk = model.solids === undefined || file.solids === undefined || model.solids === file.solids;
  const vol = (v: number) => `${num(v, v >= 1000 ? 0 : 2)} mm³`;
  const dims = size(file.bbox).map((v) => num(v, 2)).join(" × ");
  const unusable = file.validExact === false || (file.validExact !== true && file.valid === false);
  const base = { volumeDiffPct, bboxDiff, solidsOk, ...(unusable ? { unusable: true as const } : {}) };
  // 22c: soubor bez objemového tělesa není objemový export – bez ohledu na to, že odpovídá modelu z ploch
  if (file.solids === 0) {
    const v = solidVerdict(statsOf(file), label, "file", parts)!;
    // vlna 24 kolo 4 (TG2-PRESNA-KONTROLA): i plochy bez tělesa, které po zpětném načtení přesnou kontrolou neprojdou, řádek řekne
    const inv = file.validExact === false ? tr("; plochy souboru po zpětném načtení navíc NEPROJDOU úplnou přesnou kontrolou platnosti: vadných ploch {0}", file.faces !== undefined ? tr("{0} z {1}", file.badFaces ?? 1, file.faces) : String(file.badFaces ?? 1)) + (badIdsText(file) ? ` [${tr("v souboru: {0}", badIdsText(file))}]` : "") : "";
    return { ...base, ok: false, level: "error", code: "out.no-solid", ...(file.validExact === false ? { validCheck: "exact" as const } : {}), line: `✗ ${tr("kontrola {0}: {1}", label, v.body)}${inv}` };
  }
  const freeM = model.free ?? (model.freeShells !== undefined || model.freeFaces !== undefined ? (model.freeShells ?? 0) + (model.freeFaces ?? 0) : undefined);
  const freeF = file.free ?? (file.freeShells !== undefined || file.freeFaces !== undefined ? (file.freeShells ?? 0) + (file.freeFaces ?? 0) : undefined);
  const freeOk = freeM === undefined || freeF === undefined || freeM === freeF;
  if (file.valid === false && file.validExact == null) {
    const invalid = model.valid === true ? tr("po načtení neplatné (BRepCheck), model platný") : tr("rychlá kontrola: NEPLATNÉ");
    return { ...base, ok: false, level: "error", code: "out.check-failed", validCheck: "fast", line: `✗ ${tr("kontrola {0}: {1}", label, invalid)}${partsText(parts)}` };
  }
  const volOk = volumeDiffPct <= CHECK_VOLUME_REL * 100;
  const boxOk = bboxDiff <= bboxTol;
  const solids = file.solids === undefined ? "" : tr("těles: {0}, ", file.solids);
  if (!(solidsOk && freeOk && volOk && boxOk)) {
    const why: string[] = [];
    if (!solidsOk) why.push(tr("těles {0} (model {1})", file.solids ?? 0, model.solids ?? 0));
    if (!freeOk) why.push(tr("ploch mimo tělesa {0} (model {1})", freeF ?? 0, freeM ?? 0));
    if (!volOk) why.push(tr("objem {0} (model {1}, rozdíl {2} %)", vol(file.volume), vol(model.volume), num(volumeDiffPct, 3)));
    if (!boxOk) why.push(tr("obálka {0} mm (model {1} mm, odchylka {2} mm)", dims, size(model.bbox).map((v) => num(v, 2)).join(" × "), num(bboxDiff, 3)));
    return { ...base, ok: false, level: "warn", code: "out.check-failed", line: tr("⚠ kontrola {0}: soubor se od modelu liší – {1}; zkontrolujte prvky s ⚠ / ✗ (stav) a export zopakujte", label, why.join(", ")) + partsText(parts) };
  }
  // počet těles souboru nezjištěn (míry bez složení): neznámý počet není „0 těles“. Objem > 0 je jen z těles, takže těleso
  // v souboru je (✓ bez počtu); objem 0 nebo plochy mimo tělesa objemový model nepotvrzují → ⚠, nikdy „věrná kopie“
  if (file.solids === undefined) {
    const why = !(file.volume > 0) ? tr("objem 0 mm³") : freeF ? tr("ploch mimo tělesa {0}", freeF) : "";
    if (why) return { ...base, ok: false, level: "warn", code: "out.check-failed", line: `⚠ ${tr("kontrola {0}: počet těles v souboru nezjištěn a {1} – objemový model nepotvrzen; export zkontrolujte (stav)", label, why)}` + partsText(parts) };
  }
  // odpovídá modelu, ale volné skořepiny / plochy vedle těles nejsou objemový model → ⚠ s počty (a jmény komponent); vlna 24
  // kolo 4 (TG2-PRESNA-KONTROLA): až PO přesné kontrole souboru – soubor s volnými plochami, který po načtení přesnou kontrolou
  // neprojde, je ✗ out.reload-invalid (dřív jen ⚠ out.free-surfaces a vadná plocha výplně / CV zůstala nezmíněná)
  const fv = file.solids === undefined ? null : solidVerdict(statsOf(file), label, "file", parts);
  const same = tr("soubor znovu načten jádrem – {0}objem {1} (rozdíl {2} %), obálka {3} mm (odchylka {4} mm)", solids, vol(file.volume), num(volumeDiffPct, 4), dims, num(bboxDiff, 4));
  // 22a (fáze 2): soubor po zpětném načtení neprojde přesnou kontrolou (model ano → vadu přinesl soubor: čtečka STEP mění
  // tolerance hran); nezávislá kontrola souboru ho odmítne, proto ✗ (vlna 24 kolo 4) a nikdy „věrná kopie“
  // model přesně neplatný už sám (⚠ geom.exact-invalid před exportem): soubor ho kopíruje i s vadou – také ✗, ne ✓
  if (file.validExact === false) {
    const of = file.faces !== undefined ? tr("{0} z {1}", file.badFaces ?? 1, file.faces) : String(file.badFaces ?? 1);
    const fast = file.valid === true ? tr("rychlá kontrola: platné") : file.valid === false ? tr("rychlá kontrola: NEPLATNÉ") : tr("rychlá kontrola neproběhla");
    const m = model.validExact === true ? tr("model přesně platný") : model.validExact === false ? tr("model je přesnou kontrolou neplatný také") : "";
    // příčina jen doložená (kolo 4, export-verify.ts retolExact / edgeDeviation) – bez rozboru se příčina nepíše:
    //  – po přepočtu tolerancí hran a vrcholů načteného souboru přesná kontrola projde a tolerance po přepočtu jsou do meze
    //    (největší tolerance modelu, číslo v řádku) → vadné byly jen tolerance ze čtečky, geometrie souboru odpovídá;
    //  – projde, ale tolerance po přepočtu nad mezí (nebo neznámé) → shoda geometrie nepotvrzena (přepočet tolerance jen zvětší,
    //    takže „projde po přepočtu“ samo nic neříká – soubor s křivkami 0,1 mm od ploch by prošel také);
    //  – neprojde ani po přepočtu: naměřená odchylka křivek hran od ploch souboru × modelu (týž počet vzorků) – není větší
    //    a na vadných plochách přesahuje toleranci hran → tolerance podhodnocené i přepočtem vzorkováním, zápis odchylku
    //    nezvětšil; větší → vadu přinesl zápis nebo čtení souboru; jinak příčina nezjištěna
    const limit = retolLimit(model.maxTol);
    const limitText = model.maxTol !== undefined ? tr("{0} mm = největší tolerance modelu", tiny(limit)) : tr("{0} mm", tiny(limit));
    // vlna 24 kolo 4 (TG2-PRESNA-KONTROLA, REG-3-2): rozhoduje soubor TAK, JAK HO NAČTE PŘÍJEMCE – úplná přesná kontrola
    // (BRepCheck všemi testy, přesná metoda) po zpětném načtení, bez přepočtu tolerancí. Kolo 3 dávalo ✓ „věrná kopie“, když
    // soubor prošel až po přepočtu tolerancí – nezávislá kontrola (a otevření téhož souboru v MCAD) ho přitom odmítla:
    // týž soubor měl dva opačné verdikty. Přepočet tolerancí teď jen dokládá PŘÍČINU v řádku ✗, nikdy ✓.
    const devSame = file.devMax !== undefined && model.devMax !== undefined && file.devMax <= model.devMax * 1.01 + 1e-9;
    const devText = file.devMax !== undefined && model.devMax !== undefined ? tr("odchylka křivek hran od ploch v souboru nejvýše {0} mm, v modelu {1} mm (vzorkováno {2} bodů na hranu)", tiny(file.devMax), tiny(model.devMax), file.devSamples ?? model.devSamples ?? 0) : "";
    const why =
      file.retolValid === true
        ? file.retolMaxTol !== undefined && file.retolMaxTol <= limit
          ? tr("; příčina: {0} nenese tolerance hran – čtečka je odhadne z 23 bodů na hranu a odchylka křivek od ploch mezi body je větší; po přepočtu tolerancí hran a vrcholů by soubor prošel s tolerancí nejvýše {1} mm (mez {2}), soubor sám, jak ho načte příjemce, ale neprojde", label, tiny(file.retolMaxTol), limitText)
          : tr("; po přepočtu tolerancí hran a vrcholů soubor přesnou kontrolou projde, ale s tolerancí {0} (mez {1}) – shoda geometrie souboru s modelem nepotvrzena", file.retolMaxTol !== undefined ? tr("{0} mm", tiny(file.retolMaxTol)) : tr("nezjištěnou"), limitText)
        : file.retolValid === false
          ? devSame && (file.devOver ?? 0) > 0 && file.devMax! <= RETOL_TOL_MAX
            ? tr("; ani po přepočtu tolerancí hran a vrcholů soubor přesnou kontrolou neprojde (vadných ploch {0}): {1}; na vadných plochách přesahuje odchylka toleranci hrany i po přepočtu (hran: {2}; přepočet vzorkuje) – zápis odchylku nezvětšil, čtečka {3} a přepočet tolerance hran podhodnotí", file.retolBadFaces ?? 1, devText, file.devOver ?? 0, label)
            : devText && !devSame
              ? tr("; ani po přepočtu tolerancí hran a vrcholů soubor přesnou kontrolou neprojde (vadných ploch {0}): {1} – v souboru větší než v modelu, vadu přinesl zápis nebo čtení souboru", file.retolBadFaces ?? 1, devText)
              : tr("; ani po přepočtu tolerancí hran a vrcholů soubor přesnou kontrolou neprojde (vadných ploch {0}) – příčina nezjištěna{1}", file.retolBadFaces ?? 1, devText ? ` (${devText})` : "")
          : "";
    return {
      ...base,
      ok: false,
      level: "error",
      code: "out.reload-invalid",
      validCheck: "exact",
      line: `✗ ${tr("kontrola {0}: {1} – shoda s modelem, ale soubor po zpětném načtení NEPROJDE úplnou přesnou kontrolou platnosti (BRepCheck všemi testy, přesná metoda – stejně jako nezávislá kontrola příjemce): vadných ploch {2} ({3}){4} – soubor nepotvrzen, NENÍ výrobně způsobilý výstup", label, same, of, [fast, m].filter(Boolean).join("; "), why)}` + (badIdsText(file) ? ` [${tr("v souboru: {0}", badIdsText(file))}]` : "") + (fv ? ` · ${fv.body}` : partsText(parts)),
    };
  }
  if (fv) return { ...base, ok: false, level: "warn", code: "out.free-surfaces", line: `⚠ ${tr("kontrola {0}: {1}", label, fv.body)}` };
  // přesná kontrola souboru prošla: „věrná kopie“ (ta od 22a zahrnuje i přesnou platnost souboru – návod, kódy)
  // Zásada rychle × přesně (kolo 2): soubor přesně platný, ale model přesnou kontrolou NEPLATNÝ (čtečka vadu zakryla) –
  // výstraha o modelu nesmí zmizet: ⚠, ne „věrná kopie“
  if (file.validExact === true && model.validExact === false)
    return {
      ...base,
      ok: false,
      level: "warn",
      code: "geom.exact-invalid",
      validCheck: "exact",
      line: `⚠ ${tr("kontrola {0}: soubor znovu načten jádrem – {1}objem {2} (rozdíl {3} %), soubor přesnou kontrolou projde, ale MODEL je přesnou kontrolou neplatný (vadných ploch {4}{5}) – soubor nepotvrzen jako věrná kopie; opravte model (Nástroje › Kontrola geometrie)", label, solids, vol(file.volume), num(volumeDiffPct, 4), model.badFaces ?? 1, model.badFaceIds?.length ? `: ${model.badFaceIds.map((i) => `F${i}`).join(", ")}` : "")}`,
    };
  if (file.validExact === true)
    return {
      ...base,
      ok: true,
      level: "ok",
      validCheck: "exact",
      line: tr("✓ kontrola {0}: soubor znovu načten jádrem – {1}objem {2} (rozdíl {3} %), obálka {4} mm (odchylka {5} mm) → věrná kopie modelu", label, solids, vol(file.volume), num(volumeDiffPct, 4), dims, num(bboxDiff, 4)) + refineText(file),
    };
  // přesná kontrola souboru neproběhla: shoda v mírách ano, „věrná kopie“ ne – řádek řekne, co chybí (slabší tvrzení)
  // platnost souboru nezkontrolovaná vůbec (ani rychle – ploch nad `EXPORT_VALID_FACES`): shoda v mírách platí, ale řádek je
  // ℹ, ne ✓ (22c kolo 7 – dřív ✓ s chybnou větou „jen rychlou kontrolou“, ač neproběhla ani rychlá)
  if (file.valid !== true) {
    const why = file.faces !== undefined && file.faces > EXPORT_VALID_FACES ? tr("platnost souboru nezkontrolována ({0} ploch > {1}; přísný režim ji zkontroluje)", file.faces, EXPORT_VALID_FACES) : tr("platnost souboru nezkontrolována");
    return { ...base, ok: true, level: "note", validCheck: "none", line: `ℹ ${tr("kontrola {0}: {1} → odpovídá modelu; {2}", label, same, why)}` };
  }
  // Q-B06: přesná kontrola souboru neproběhla (celá ani po tělesech) = „přesně neověřeno“ – ℹ, ne ✓ (shoda objemu není platnost)
  const why =
    file.exactSkipped
      ? tr("PŘESNĚ NEOVĚŘENO – rychlá kontrola platné, přesná po tělesech: zkontrolováno {0} těles bez vady, přeskočeno {1} (nad {2} ploch na těleso)", file.exactChecked ?? 0, file.exactSkipped, EXACT_AUTO_FACES)
      : file.validExact === null && file.faces !== undefined && file.faces > EXACT_AUTO_FACES
        ? tr("PŘESNĚ NEOVĚŘENO – platnost souboru jen rychlou kontrolou – přesná neproběhla ({0} ploch > {1})", file.faces, EXACT_AUTO_FACES)
        : tr("PŘESNĚ NEOVĚŘENO – platnost souboru jen rychlou kontrolou – přesná neproběhla");
  return { ...base, ok: true, level: "note", validCheck: "fast", line: `ℹ ${tr("kontrola {0}: {1} → odpovídá modelu; {2}", label, same, why)}` };
}

/** složení souboru / modelu pro `solidVerdict` */
const statsOf = (s: ShapeStats): SolidStats => ({ solids: s.solids ?? 0, ...(s.free !== undefined ? { free: s.free } : {}), ...(s.freeShells !== undefined ? { freeShells: s.freeShells } : {}), ...(s.freeFaces !== undefined ? { freeFaces: s.freeFaces } : {}), ...(s.shells !== undefined ? { shells: s.shells } : {}), ...(s.closedShells !== undefined ? { closedShells: s.closedShells } : {}), ...(s.closedFree !== undefined ? { closedFree: s.closedFree } : {}) });

/** kontrola, kterou nešlo provést (soubor se nenačetl) */
export function checkFailed(label: string, why: string): ExportCheck {
  return { ok: false, volumeDiffPct: NaN, bboxDiff: NaN, solidsOk: false, level: "error", code: "out.check-failed", unusable: true, line: tr("✗ kontrola {0}: soubor se nepodařilo znovu načíst – {1}", label, why) };
}

/* ───────────────────────── window.mcad ───────────────────────── */
/** stažený soubor: název, MIME, velikost, formát, řádky protokolu (jako v konzoli), kontrola STEP / BREP */
export type OutFileInfo = { name: string; mime: string; bytes: number; format: string; log: string[]; check?: ExportCheck; warning?: string; /** revize modelu souboru (vlna 22, bod 12) */ modelRev?: string };
export type McadOutApi = {
  /** uloží projekt .mcad přímo do Stažených (bez dialogu, jako příkaz „uložit [název]“); vrátí název, velikost a protokol */
  save: (name?: string) => Promise<OutFileInfo>;
  /**
   * otevřený dokument jako textový skript (stejné příkazy jako konzole – cad/doc-script.ts): díly, sestava s polohami a vazbami,
   * pohybová studie, výkresy; `lang` = jazyk klíčových slov a rozhraní, pro které je skript určen (výchozí jazyk rozhraní),
   * `names: "all"` = název u každého prvku. Čísla vybraných hran a ploch před zápisem ověří jádro podle otisků (proto Promise);
   * `sigs: "keep"` = bez ověření, prvky s otisky výběru zapsat i s nimi (obecný příkaz / JSON)
   */
  script: (opts?: { lang?: "cs" | "en" | "de"; names?: "auto" | "all"; sigs?: "drop" | "keep"; comments?: boolean }) => Promise<string>;
};

/* ───────────────────────── nápověda příkazů ───────────────────────── */
/** Řádky nápovědy příkazů (AGENT_COMMANDS). */
export const OUT_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  {
    cmd: "uložit [název]",
    en: "save",
    de: "speichern",
    desc: tr("projekt .mcad se stáhne rovnou (bez dialogu „Uložit jako“); protokol napíše název souboru, velikost a počet prvků; také window.mcad.save(název)"),
  },
  {
    cmd: "export step|stl|brep|obj|glb|3mf|wrl|mcad [název] [bez kontroly]",
    en: "export",
    de: "exportieren",
    desc: tr("3D model se stáhne bez dialogu; u STEP a BREP kontrola: soubor se znovu načte jádrem a porovná s modelem (tělesa, plochy mimo tělesa, platnost, objem, obálka) → „věrná kopie modelu“ jen s objemovým tělesem a po přesné kontrole platnosti souboru (soubor, jak ho načte příjemce, úplnou přesnou kontrolou neprojde = ✗ out.reload-invalid; totéž bez zápisu kontrola přesně step); bez tělesa ✗ out.no-solid, volné plochy vedle tělesa ⚠ out.free-surfaces (i u STL / 3MF a „bez kontroly“ podle modelu); „bez kontroly“ vynechá zpětné čtení"),
  },
  {
    cmd: "export step podsestava \"Název\" [soubor]",
    en: "export step component",
    de: "exportieren step komponente",
    desc: tr("jen jedna komponenta otevřené sestavy (podsestava i díl; název v uvozovkách nebo #pořadí) do samostatného souboru, se stejnou kontrolou zpětným načtením; sestava se nemění a její ostatní díly se nenačítají; stejně brep, stl, obj, glb, 3mf, wrl, mcad"),
  },
  {
    cmd: "export celý projekt [seznam] [jen …] [formáty …] [soubor]",
    en: "export whole project",
    de: "exportieren ganzes projekt",
    desc: tr("sestava, podsestavy, díly a jejich výkresy v jednom ZIPu se složkami podle podsestav a se soupisem (výchozí STEP, PDF, kusovník CSV); „seznam“ vypíše projekt s čísly; výběr: jen výkresy | díly | sestavy | \"Název\" (i s větví) | #3 | #5-#9; formáty step, stl, mcad, pdf, dxf, dwg, csv; položka, která se nepovede, ostatní nezastaví; přerušený export pokračuje týmž příkazem"),
  },
  {
    cmd: "export skript [cs|en|de] [název]",
    en: "export script",
    de: "export skript",
    desc: tr("dokument jako textový skript <název>.mcad.txt (díly, sestava s polohami a vazbami, pohyb, výkresy) – stejné příkazy jako konzole, k úpravě a novému spuštění; protokol napíše počet řádků, velikost a pokrytí (vlastní příkaz / prvek / JSON); také window.mcad.script()"),
  },
  {
    cmd: "výkres export pdf|dxf|dwg|svg|csv|png [list N|N|vše] [název]",
    en: "drawing export pdf",
    de: "zeichnung export pdf",
    desc: tr("list výkresu jako soubor bez dialogu (bez listu aktivní, „vše“ = každý list zvlášť); výkres nejdřív „výkres A3 …“ a „kótovat“"),
  },
  {
    cmd: "skica export dxf [\"Skica 1\"] [jako název]",
    en: "sketch export dxf",
    de: "skizze export dxf",
    desc: tr("skica jako DXF bez dialogu (bez názvu otevřená, jinak poslední skica)"),
  },
  {
    cmd: "sdílet [model|výkres] [jen výkresy|díly|sestavy|\"Název\"|#3|#5-#9] [dní N|bez omezení] [heslo X] [od \"Jméno\"] · odkaz",
    en: "share, link",
    de: "freigeben, link",
    desc: tr("sdílený odkaz (jako tlačítko Sdílet odkazem): ADRESA SE VYPÍŠE DO PROTOKOLU (a zkopíruje do schránky, když to prohlížeč dovolí); výchozí platnost 10 dní; „odkaz“ vypíše poslední odkaz znovu"),
  },
  {
    cmd: "sdílet jen prohlížení · sdílet smí uložit, export, tisk, sdílet, upravovat · odkaz práva [kód] [uložit, export, tisk, sdílet | vše | nic]",
    en: "share view only, share allow save, link rights",
    de: "freigeben nur ansehen, freigeben erlaubt speichern, link rechte",
    desc: tr("omezí příjemce krátkého odkazu: bez práv model jen prohlíží a zkouší, neuloží, neexportuje, nevytiskne ani nesdílí; „odkaz práva“ vypíše odeslané odkazy a práva změní i po odeslání (příjemce je převezme do minuty)"),
  },
  {
    cmd: "odkaz ověřit · odkaz ověřit https://mnastrojarna.cz/s#Ab3kZ9xQ2m · odkaz ověřit <odkaz> heslo X",
    en: "link verify",
    de: "link prüfen",
    desc: tr("otevře sdílený odkaz jako příjemce a nic nezmění: ✓ s režimem, platností a obsahem (komponenty, díly, listy, přílohy), nebo ✗ s důvodem – useknutý, změněný, heslo, platnost, nenalezen; bez odkazu ověří poslední odkaz běhu"),
  },
  {
    cmd: "odkaz kopírovat | zpráva | whatsapp | e-mail | zneplatnit",
    en: "link copy, link message, link whatsapp, link email, link revoke",
    de: "link kopieren, link nachricht, link whatsapp, link email, link widerrufen",
    desc: tr("tlačítka dialogu Sdílet nad posledním odkazem běhu (díl, sestava, 2D výkres): kopírovat = adresa + schránka, zpráva = text zprávy s odkazem + schránka, whatsapp / e-mail = adresa wa.me / mailto s touž zprávou, zneplatnit = smaže krátký odkaz vlastního úložiště; bez aplikace schránka ℹ ui.no-view (adresa i zpráva v protokolu)"),
  },
  {
    cmd: "odkaz qr",
    en: "link qr",
    de: "link qr",
    desc: tr("QR kód posledního odkazu běhu (sdílet i soubor výkres export pdf odkaz) vlastním kodérem jako soubor SVG; výkres export pdf odkaz vypíše i přímý odkaz PDF: … (otevře PDF rovnou), odkaz ověřit ho otevře anonymně jako příjemce"),
  },
  {
    cmd: "výkres ověřit výstup [pdf|dxf|dwg|svg] [list N|vše|dokument] [\"soubor\"]",
    en: "drawing verify output",
    de: "zeichnung prüfen ausgabe",
    desc: tr("kontrola hotového výstupu (běží sama po každém výkres export): soubor se přečte ZPĚT a porovná s listem – počty kót, šipek, značek (drsnost, svar, zahloubení, hloubka, Ø, GD&T, základny, pozice), textů a tabulek, oříznutí mimo list, překryvy textů kót; rozdíl = ✗ drawing.output-mismatch s výpisem; se souborem ověří soubor z tohoto běhu nebo přiložený, bez souboru list vyexportuje do paměti; stav výstupu HOTOVO pro výrobu jen bez ✗ a bez otevřených bodů, jinak PRACOVNÍ se seznamem bodů (a razítkem na listu)"),
  },
  {
    cmd: "výkres export pdf dokument · export step base64 · export step odkaz · sdílet úložiště nebo odkaz",
    en: "drawing export pdf document · export step base64 · export step link · share store or link",
    de: "zeichnung export pdf dokument · exportieren step base64 · exportieren step link · freigeben speicher oder link",
    desc: tr("„dokument“ = všechny listy všech výkresů a u sestavy i výkresy dílů z komponent (každý díl jednou) v jednom PDF, stejné jako --formats auto v CLI; „base64“ za uložit / export / výkres export / skica export = soubor se nestáhne, obsah jde do protokolu (řádek BASE64, nejvýš 2 MB); „odkaz“ = soubor zašifrovaný v úložišti odkazů, protokol vypíše odkaz na stránku ke stažení; „sdílet úložiště“ = jen krátký odkaz (nedostupné úložiště = ✗), „nebo odkaz“ = jinak dlouhý odkaz s ⚠"),
  },
  {
    cmd: "rodina · rodina přejít model|step|výkres|pdf|dxf|nahoru|\"Díl\" · rodina aktualizovat · rodina automatika zapnout|vypnout",
    en: "family · family go model|step|drawing|pdf|dxf|up|\"Part\" · family update · family auto on|off",
    de: "familie · familie gehe modell|step|zeichnung|pdf|dxf|hoch|\"Teil\" · familie aktualisieren · familie automatik ein|aus",
    desc: tr("soubory jednoho dílu nebo sestavy pohromadě (jako pruh pod kartami): model → STEP → výkres → PDF → DXF a u každého stav (aktuální, zastaralé, není, nová revize); přejít = otevře, a co není, založí; aktualizovat = přepíše zastaralé soubory pod stejným názvem (CLI ve výstupní složce), vydaný výkres nikdy; automatika = přepisovat samo po uložení"),
  },
  {
    cmd: "aktualizovat výstupy [vše | 1 3 | 4=model | 4=výkres]",
    en: "update outputs [all | 1 3 | 4=model | 4=drawing]",
    de: "ausgaben aktualisieren [alle | 1 3 | 4=modell | 4=zeichnung]",
    desc: tr("po změně modelu, tolerance nebo výkresu: bez parametru jen očíslovaný výpis, co neodpovídá (údaje u ploch, výkres, tolerance, STEP, PDF, DXF), se starou a novou hodnotou; vše = provede všechno kromě rozporů a vydaných výkresů; čísla = jen vybrané; rozpor (jiná hodnota v modelu i na výkresu) rozhodne 4=model nebo 4=výkres; vydaný výkres dostane novou revizi, cizí DXF a DWG se jen porovná"),
  },
  {
    cmd: "exporty [vymazat] · výstupy [zastaralé] · přepočítat vše · výkresy dílů [A4|A3|A2|A1|A0|plán]",
    en: "exports [clear] · outputs [stale] · recompute all · part drawings [A4|A3|A2|A1|A0|plan]",
    de: "exporte [löschen] · ausgaben [veraltet] · alles neu berechnen · teilezeichnungen [A4|A3|A2|A1|A0|plan]",
    desc: tr("záznamy exportů v dokumentu (formát, soubor, revize modelu r·…, čas; po změně modelu ⚠ zastaralé s příkazem, který export zopakuje); seznam zastaralých výstupů (vydané listy, exporty, analýzy, kopie dílů v sestavě); přepočítat vše = obnoví kopie dílů, stav vazeb, kolize, pohyb a listy a vypíše, co musí udělat člověk (nová revize listu, nový export); v sestavě založí list výkresu (Chytré kóty, výchozí A4) každému vyráběnému dílu, který výkres nemá – díl mimo záložku otevře z kopie v sestavě; předem vypíše plán (zpracované a vynechané; „plán“ = jen seznam); díly s výkresem nemění, normálie a nakupované díly vynechá, díl bez modelu (import) jen vypíše s ⚠ – kopie v sestavě pak obnoví sestava obnovit vše; GUI: Kusovník → Výrobní dokumentace (nejdřív seznam, pak Založit výkresy)"),
  },
];
