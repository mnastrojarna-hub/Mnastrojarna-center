/**
 * Sestava textem – čistý parser a čisté pomocné funkce (bez jádra, testovatelné v Node):
 * - `sestava` (výpis komponent), `sestava plochy "<X>" [rovinné|válcové]`,
 *   `sestava vazba <druh> "<A>" <plocha> "<B>" <plocha> [hodnota N] [obráceně] [střed] [název "…"]`, `sestava vazba ukotvit "<A>"`,
 *   `sestava vazby`, `sestava vazba <č.|"název"> hodnota=N|obráceně|potlačit|zapnout|smazat`,
 *   `sestava komponenta "<X>" [v x y z] [otočení …] [posun …] [pootočit X 90] [ukotvit|uvolnit] [skrýt|zobrazit] [barva …] [název …] [číslo …] [skupina …] [materiál …]`,
 *   `sestava odebrat|duplikovat|izolovat|skrýt|zobrazit|ukotvit|uvolnit "<X>"`, `sestava zobrazit vše`,
 *   `sestava pole …`, `sestava zrcadlit …`, `sestava šroub …`, `sestava podsestava …`, `sestava rozpustit …`,
 *   `sestava upravit "<X>"` … `sestava hotovo`, `sestava otevřít "<X>"`;
 * - `kusovník [strukturovaně] [csv]`, `rám formy <šířka> <délka> …`, `záložky`, `záložka "<název>"|N`, `zavřít záložku ["<název>"]`.
 * Česky, anglicky (assembly, bom, moldbase, tabs) i německy (baugruppe, stückliste, formaufbau, registerkarten).
 * Plocha komponenty = `F12` (číslo z `sestava plochy`, u podsestavy `F3@Díl`) nebo pravidlo `+Z|-X|horní|spodní|největší|nejmenší|válcová|rovinná|Ø8|R4`.
 * Provedení (jádro, řešič vazeb, záložky): cad/asm-agent.ts.
 */
import { knownMaterialId } from "./material-designation";
import { massValue } from "./agent-mass";
import { getLang, tr } from "./i18n";
import { fmt } from "./w28start/num-text";
import { supplyKindOf, supplyWord, supplyWordsHelp, supplyOf, supplySection, kindsIn, bomNotes } from "./bom-model";
import { MATERIALS } from "@/lib/mesh-metrics";
import { defaultMoldBase, moldGuideIssue, type BomRow, type CompPattern, type MoldBaseParams } from "./assembly";
import { MATE_LABEL, axisLabel, dirLabel, lostSides, mateLost, sortFaceRows, type FaceRow, type KinMateType, type MateStatus } from "./mates";
import { isKinMate } from "./mates-kin";
import { springStatusLine, type SpringCheck } from "./asm-spring";
import { lostSpringComps, springFixCmd } from "./spring-lost";
import type { MotionCmd } from "./agent-motion";
import type { Wheels } from "./w28pohyb/gear-sense";
import { chainLines, CHAIN_WORDS, parseChain, type ChainCmd } from "./w28pohyb/chain-cmd";
import { chainLinks } from "./w28pohyb/chain-follow";
import type { AsmComponent, CadDoc, LostRef, Mate, MateRef, SupplyKind, Vec3 } from "./types";
import type { StaleHint } from "./asm-refresh";
import { parseAsmWeld, type AsmWeldCmd } from "./asm-weld";

/* ───────────────────────── typy ───────────────────────── */

/** Plocha komponenty: číslo (`F12` → index 11, u podsestavy `F3@Díl`; hrana `E5`, vrchol `V3` → `ent`) nebo pravidlo (slova a průměr). */
export type FaceSpec = { index?: number; leaf?: string; rule: string[]; diameter?: number; radius?: number; raw: string; ent?: "edge" | "vertex" };
/** Druh vazby v textu (`center` = Kontakt se ztotožněním středů, jako tlačítko Vystředit); pokročilé a mechanické vazby viz KinMateType. */
export type MateKind = "mate" | "flush" | "center" | "concentric" | "distance" | "angle" | "parallel" | "fixed" | KinMateType;
export type CompPatch = {
  at?: Vec3;
  move?: Vec3;
  rotation?: Vec3;
  turn?: { axis: 0 | 1 | 2; deg: number };
  fixed?: boolean;
  hidden?: boolean;
  /** podélný řez výkresu: řezat / neřezat / poznat samo (w26vykres/uncut.ts) */
  section?: "cut" | "whole" | "auto";
  color?: string;
  name?: string;
  number?: string;
  group?: string;
  material?: string;
  /** vlastní hustota [g/cm³] / hmotnost kusu [kg]; null = zrušit (MG27-04) */
  density?: number | null;
  massEach?: number | null;
  /** přezdívka instance („“ = zrušit) */
  alias?: string;
  /** druh položky kusovníku a údaje normálie / nákupu (bom-model.ts); `kind: null` = zpět na výchozí druh */
  supply?: { kind?: SupplyKind | null; catalog?: string; vendor?: string; size?: string; grade?: string; rev?: string; link?: string };
};
export type AsmCmd =
  | { k: "list" }
  | { k: "faces"; comp: string; kind?: "plane" | "cylinder" }
  | {
      k: "mate";
      kind: MateKind;
      a: string;
      faceA?: FaceSpec;
      b?: string;
      faceB?: FaceSpec;
      value?: number;
      flip: boolean;
      center: boolean;
      name?: string;
      /** druh soukolí (Ozubení, KT28-15) – orientaci vazby program dopočte */
      wheels?: Wheels;
      /** pokročilé vazby: druhá plocha A / B (Šířka, Závěs, Drážka), rovina souměrnosti (komponenta `c`, plocha `faceC`), meze */
      faceA2?: FaceSpec;
      faceB2?: FaceSpec;
      c?: string;
      faceC?: FaceSpec;
      min?: number;
      max?: number;
    }
  | { k: "mates"; resolve?: true }
  | { k: "freedom" }
  /** smysl otáčení soukolí (KT28-15) */
  | { k: "gearSense" }
  | ChainCmd
  | { k: "mateEdit"; ref: string; value?: number; flip?: boolean; suppress?: boolean; del?: boolean; name?: string; min?: number; max?: number; /** nový výběr plochy strany (ztracená reference – vlna 22, bod 20) */ face?: { side?: "a" | "b" | "c" | "d"; spec: FaceSpec }; /** preferovaná strana meze (vlna 22, bod 2): min | max | null = žádná */ prefer?: "min" | "max" | null; /** druh soukolí vazby Ozubení (KT28-15) */ wheels?: Wheels }
  | { k: "comp"; comp: string; patch: CompPatch }
  | { k: "remove"; comps: string[] }
  | { k: "duplicate"; comp: string; offset: Vec3 }
  | { k: "isolate"; comp: string }
  | { k: "showAll" }
  | { k: "pattern"; comp: string; pattern: CompPattern }
  | { k: "mirror"; comp: string; plane: "XY" | "XZ" | "YZ"; offset: number; /** Q-U07: zrcadlový díl (tvar) místo kopie se zrcadlenou polohou */ mode?: "position" | "geometry" }
  | { k: "bolt"; comp: string; face?: FaceSpec; washer: boolean; nut: boolean; flip: boolean }
  | { k: "sub"; comps: string[]; name?: string }
  | { k: "dissolve"; comp: string }
  | { k: "edit"; comp: string }
  | { k: "done" }
  | { k: "open"; comp: string }
  | { k: "bom"; structured: boolean; csv: boolean }
  /** obnova komponent z dílů záložek (asm-refresh.ts, bod 22g): `metaOnly` = jen číslo, materiál a druh */
  | { k: "refresh"; comps: string[] | "all"; metaOnly: boolean; /** volba „převzít změny samo“ této sestavy (CadDoc.autoRefresh) */ auto?: boolean }
  /** N22-09: stejný díl ve více polohách – najít, `unify` = převést na jeden díl (w26vykres/same-parts.ts) */
  | { k: "sameParts"; unify: boolean }
  /** GUI-B09: svařenec / odvozený díl ze sestavy (cad/derived-part.ts) – nový díl v záložce; `refresh` = v odvozeném dílu převzít stav sestavy */
  | { k: "derive"; name?: string; join: "fuse" | "keep"; refresh?: boolean }
  | { k: "moldbase"; params: MoldBaseParams; name?: string }
  | { k: "tabs" }
  | { k: "tab"; target: string | number }
  | { k: "closeTab"; target?: string | number }
  /** pohybová studie (`pohyb …`, cad/agent-motion.ts) */
  | { k: "motion"; cmd: MotionCmd }
  /** pružina mezi dvěma komponentami (cad/asm-spring-agent.ts): dosedací plochy A / B (bez plochy = nejbližší kolmá rovina), L0, Ln, c */
  | { k: "spring"; comp: string; a?: string; faceA?: FaceSpec; b?: string; faceB?: FaceSpec; free?: number; solid?: number; rate?: number; remove?: boolean; /** vedená dírou / kapsou nebo trnem (`vedená ano|ne` – vzpěr se pak nehlásí) */ guided?: boolean; /** nová pružina z tabulky (cad/asm-spring-between.ts) */ create?: { d?: number; De?: number; n?: number; at?: Vec3; name?: string; material?: string }; /** do všech děr vzoru (stejný Ø a osa) */ holes?: boolean; /** `sestava pružina nápověda` */ help?: boolean }
  | { k: "springs"; /** jen tato pružina (KT28-07) */ comp?: string }
  /** značka svaru ISO 2553 mezi dvěma komponentami (U12, cad/asm-weld.ts) */
  | AsmWeldCmd;

/* ───────────────────────── tokeny a slova ───────────────────────── */

/** malá písmena bez diakritiky; „−“ (minus z výpisu ploch, −Z) = „-“ */
export const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/−/g, "-");
type Tok = { t: string; q: boolean };
/** tokeny řádku; text v uvozovkách = jeden token (`q`); `klíč=hodnota` se rozdělí na dva tokeny */
export function asmTokens(s: string): Tok[] {
  const out: Tok[] = [];
  // vlna 27 (UK27): `+Z@"Základová deska"` = plocha dílu v podsestavě, jehož název má mezery
  s = s.replace(/([^\s="„']@)(?:"([^"]*)"|„([^“]*)“)/g, (_, a: string, b?: string, d?: string) => a + (b ?? d ?? "").replace(/\s/g, "\u0001"));
  const re = /([^\s="„']+)=(?:"([^"]*)"|„([^“]*)“|(\S*))|"([^"]*)"|„([^“]*)“|'([^']*)'|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m[1] !== undefined) {
      out.push({ t: m[1], q: false });
      const v = m[2] ?? m[3];
      if (v !== undefined) out.push({ t: v, q: true });
      else if (m[4]) out.push({ t: m[4], q: false });
    } else if (m[5] !== undefined || m[6] !== undefined || m[7] !== undefined) out.push({ t: m[5] ?? m[6] ?? m[7], q: true });
    else out.push({ t: m[8].replace(/\u0001/g, " "), q: false });
  }
  return out;
}
const W = (...a: string[]) => new Set(a.map(fold));
const isNum = (t: string) => /^[+-]?[øØ⌀]?(\d+[.,]?\d*|[.,]\d+)(mm|°)?$/i.test(t);
const num = (t: string): number => {
  const m = /^([+-]?)[øØ⌀]?(\d+[.,]?\d*|[.,]\d+)/.exec(t);
  return m ? (m[1] === "-" ? -1 : 1) * parseFloat(m[2].replace(",", ".")) : NaN;
};

const DEGREES = W("stupně", "stupeň", "degrees", "degree");
const OF = W("of");
const WHEEL_TURN = W("otáčení", "ozubení", "rotation", "gears");
const FREEDOM = W("volnosti", "volnost", "freedom", "dof", "freiheitsgrade", "freiheitsgrad");
/** podpříkazy `sestava …` (pořadí = pořadí v hlášce o neznámém podpříkazu) */
const SUB: [AsmSub, Set<string>][] = [
  ["faces", W("plochy", "plocha", "faces", "face", "flächen", "fläche", "flaechen", "flaeche")],
  ["mate", W("vazba", "mate", "constraint", "verknüpfung", "verknuepfung", "bedingung")],
  ["mates", W("vazby", "mates", "constraints", "verknüpfungen", "verknuepfungen", "bedingungen")],
  ["freedom", new Set([...DEGREES, ...FREEDOM])],
  ["chain", W(...CHAIN_WORDS)],
  ["gearSense", W("smysl", "smysly", "sense", "drehsinn")],
  ["comp", W("komponenta", "component", "komponente", "comp")],
  ["list", W("komponenty", "components", "komponenten", "seznam", "list", "liste")],
  ["remove", W("odebrat", "odstranit", "smazat", "remove", "delete", "entfernen", "löschen", "loeschen")],
  ["duplicate", W("duplikovat", "zdvojit", "duplicate", "duplizieren")],
  ["isolate", W("izolovat", "isolate", "isolieren")],
  ["hide", W("skrýt", "hide", "ausblenden", "verbergen")],
  ["show", W("zobrazit", "ukázat", "show", "einblenden", "anzeigen")],
  ["fix", W("ukotvit", "fix", "anchor", "fixieren")],
  ["release", W("uvolnit", "release", "unfix", "lösen", "loesen", "freigeben")],
  ["pattern", W("pole", "pattern", "array", "muster")],
  ["mirror", W("zrcadlit", "zrcadlení", "mirror", "spiegeln")],
  ["bolt", W("šroub", "šroubový", "bolt", "screw", "schraube")],
  ["sub", W("podsestava", "subassembly", "unterbaugruppe")],
  ["dissolve", W("rozpustit", "dissolve", "auflösen", "aufloesen")],
  ["edit", W("upravit", "edit", "bearbeiten")],
  ["done", W("hotovo", "zpět", "done", "finish", "back", "fertig", "zurück")],
  ["open", W("otevřít", "open", "öffnen", "oeffnen")],
  ["spring", W("pružina", "pružinu", "spring", "feder")],
  ["springs", W("pružiny", "springs", "federn")],
  ["refresh", W("obnovit", "aktualizovat", "refresh", "update", "aktualisieren")],
  ["same", W("stejné", "stejny", "stejný", "shodné", "same", "identical", "gleiche", "identische")],
  ["derive", W("odvozený", "odvozeny", "odvodit", "svařenec", "svarenec", "derived", "derive", "weldment", "abgeleitet", "ableiten", "schweißgruppe", "schweissgruppe")],
  ["weld", W("svar", "weld", "naht", "schweißnaht", "schweissnaht")],
  ["welds", W("svary", "welds", "nähte", "naehte", "schweißnähte", "schweissnaehte")],
];
type AsmSub = "chain" | "gearSense" | "freedom" | "faces" | "mate" | "mates" | "comp" | "list" | "remove" | "duplicate" | "isolate" | "hide" | "show" | "fix" | "release" | "pattern" | "mirror" | "bolt" | "sub" | "dissolve" | "edit" | "done" | "open" | "spring" | "springs" | "refresh" | "derive" | "same" | "weld" | "welds";
/** sestava odvozený díl [jako "Název"] [oddělené] | sestava odvozený obnovit (GUI-B09) */
const DERIVE = {
  part: W("díl", "dil", "part", "teil"),
  keep: W("oddělené", "oddělená", "oddelene", "tělesa", "separate", "bodies", "keep", "getrennt", "körper", "koerper"),
  fuse: W("sloučit", "sloučené", "jedno", "fuse", "merged", "single", "vereinigen", "verschmelzen"),
  refresh: W("obnovit", "aktualizovat", "refresh", "update", "aktualisieren"),
};
/** sestava stejné díly [sjednotit] (N22-09) */
const SAME = { parts: W("díly", "díl", "parts", "part", "teile", "teil"), unify: W("sjednotit", "spojit", "unify", "link", "vereinheitlichen", "verknüpfen") };
const AUTO = W("samo", "sama", "automaticky", "auto", "automatisch");
const ALL = W("vše", "všechny", "všechno", "all", "everything", "alle", "alles");
/** sestava vazby přepočítat (resolve / neu berechnen) */
const RESOLVE = W("přepočítat", "přepočti", "vyřešit", "resolve", "solve", "recompute", "neuberechnen", "berechnen", "aktualisieren");

const MATE_KIND: Record<string, MateKind> = Object.fromEntries(
  (
    [
      ["mate", "kontakt", "contact", "mate", "beruhrung", "beruehrung"],
      ["flush", "zarovnat", "zarovnání", "flush", "align", "bündig", "buendig", "fluchtend"],
      ["center", "vystředit", "vystředění", "center", "centre", "zentrieren", "zentriert"],
      ["concentric", "souosost", "souose", "concentric", "coaxial", "konzentrisch", "koaxial"],
      ["distance", "vzdálenost", "distance", "abstand"],
      ["angle", "úhel", "angle", "winkel"],
      ["parallel", "rovnoběžně", "rovnoběžnost", "parallel"],
      ["fixed", "ukotvit", "ukotvení", "fixed", "fix", "anchor", "fixiert", "fixieren", "fest"],
      ["perpendicular", "kolmo", "kolmost", "kolmý", "kolmá", "perpendicular", "perp", "senkrecht", "rechtwinklig"],
      ["tangent", "tečně", "tečnost", "tečná", "tangent", "tangential", "tangente"],
      ["coincident", "shodně", "shodnost", "shoda", "coincident", "coincidence", "koinzident", "deckungsgleich", "zusammenfallend"],
      ["symmetric", "symetricky", "symetrie", "souměrně", "souměrnost", "symmetric", "symmetry", "symmetrisch", "symmetrie"],
      ["width", "šířka", "šířkou", "width", "breite"],
      ["path", "dráha", "dráze", "path", "pfad", "bahn"],
      ["slot", "drážka", "drážce", "slot", "langloch"],
      ["hinge", "závěs", "pant", "hinge", "scharnier"],
      ["lock", "zámek", "zamknout", "lock", "locked", "sperren", "gesperrt", "starr"],
      ["limitDistance", "mez-vzdálenosti", "limit-distance", "limitdistance", "distance-limit", "abstandsgrenze", "grenzabstand"],
      ["limitAngle", "mez-úhlu", "limit-angle", "limitangle", "angle-limit", "winkelgrenze", "grenzwinkel"],
      ["gear", "ozubení", "ozubené", "soukolí", "převod", "gear", "gears", "zahnrad", "zahnräder", "getriebe"],
      ["rack", "hřeben", "pastorek", "rack", "pinion", "rack-pinion", "zahnstange", "ritzel"],
      ["screw", "šroub", "šroubový", "závit", "screw", "thread", "schraube", "gewinde"],
      ["cam", "vačka", "vačkou", "cam", "nocken", "kurvenscheibe"],
      ["universal", "kardan", "kardanový", "universal", "universal-joint", "ujoint", "kreuzgelenk", "kardangelenk"],
    ] as const
  ).flatMap(([k, ...w]) => w.map((x) => [fold(x), k as MateKind])),
);

const O = {
  value: W("hodnota", "value", "wert", "val"),
  flip: W("obráceně", "obrátit", "otočit", "flip", "reverse", "reversed", "umkehren", "umgekehrt"),
  center: W("střed", "center", "centre", "mitte"),
  name: W("název", "jméno", "name", "bezeichnung", "benennung"),
  as: W("jako", "as", "als"),
  at: W("v", "na", "poloha", "at", "position", "pos", "bei"),
  move: W("posun", "posunout", "move", "offset", "versatz", "verschieben", "verschiebung"),
  rotation: W("otočení", "natočení", "rotation", "rot", "drehung"),
  turn: W("pootočit", "turn", "rotate", "verdrehen", "drehen"),
  color: W("barva", "color", "colour", "farbe"),
  number: W("číslo", "norma", "number", "nr", "nummer", "norm"),
  group: W("skupina", "group", "gruppe"),
  material: W("materiál", "material", "werkstoff"),
  alias: W("přezdívka", "alias", "spitzname"),
  /** druh položky kusovníku a údaje normálie / nákupu (vlna 22, bod 19) */
  supply: W("druh", "kind", "supply", "art", "beschaffung"),
  density: W("hustota", "density", "rho", "dichte"),
  mass: W("hmotnost", "váha", "mass", "weight", "masse", "gewicht"),
  catalog: W("katalog", "katalogové", "catalog", "catalogue", "katalognummer", "bestellnummer"),
  vendor: W("výrobce", "dodavatel", "vendor", "manufacturer", "supplier", "hersteller", "lieferant"),
  size: W("rozměr", "size", "größe", "groesse", "abmessung"),
  grade: W("třída", "class", "grade", "klasse", "festigkeitsklasse"),
  // vlna 26 N22-12: revize modelu dodavatele a odkaz na něj
  supplyRev: W("revize", "revision"),
  supplyLink: W("odkaz", "link", "url", "verweis"),
  /** `sestava obnovit … údaje` – jen vlastnosti do kusovníku */
  metaOnly: W("údaje", "vlastnosti", "props", "properties", "meta", "daten", "eigenschaften"),
  spacing: W("rozteč", "krok", "spacing", "pitch", "step", "abstand", "teilung"),
  count: W("počet", "ks", "count", "anzahl"),
  direction: W("směr", "direction", "dir", "richtung"),
  circular: W("kruhové", "kruhový", "kruhově", "circular", "polar", "kreisförmig", "kreisfoermig", "kreis"),
  linear: W("lineární", "linear"),
  angle: W("úhel", "angle", "winkel"),
  axis: W("osa", "axis", "achse"),
  offset: W("odsazení", "offset", "versatz", "abstand"),
  washer: W("podložka", "podložkou", "podložky", "washer", "scheibe", "unterlegscheibe"),
  nut: W("matice", "maticí", "matka", "nut", "mutter"),
  without: W("bez", "no", "without", "ohne"),
  suppress: W("potlačit", "vypnout", "suppress", "disable", "unterdrücken", "unterdruecken", "deaktivieren"),
  unsuppress: W("zapnout", "aktivovat", "unsuppress", "enable", "aktivieren", "einschalten"),
  del: W("smazat", "odstranit", "odebrat", "delete", "remove", "löschen", "loeschen", "entfernen"),
  structured: W("strukturovaně", "strukturovaný", "strukturovane", "stromově", "structured", "tree", "strukturiert"),
  flat: W("plochý", "plochy", "flat", "flach"),
  csv: W("csv"),
  tabWord: W("záložka", "záložku", "záložky", "tab", "tabs", "registerkarte", "registerkarten"),
  close: W("zavřít", "uzavřít", "close", "closed", "schließen", "schliessen"),
  /** `sestava vazba N plocha [a|b] <plocha>` – znovu vybrat plochu (ztracená reference) */
  face: W("plocha", "plochu", "face", "fläche", "flaeche"),
};

/** pravidlo plochy: slova (bez diakritiky) a jejich význam */
const SIDE: Record<string, Vec3> = { "+x": [1, 0, 0], "-x": [-1, 0, 0], "+y": [0, 1, 0], "-y": [0, -1, 0], "+z": [0, 0, 1], "-z": [0, 0, -1], horni: [0, 0, 1], nahore: [0, 0, 1], top: [0, 0, 1], upper: [0, 0, 1], oben: [0, 0, 1], spodni: [0, 0, -1], dole: [0, 0, -1], bottom: [0, 0, -1], lower: [0, 0, -1], unten: [0, 0, -1], dolni: [0, 0, -1], vrchni: [0, 0, 1],
  // vlna 27: strany jako u pohledů výkresu a kamery (přední = −Y, levá = −X)
  predni: [0, -1, 0], celni: [0, -1, 0], vpredu: [0, -1, 0], zepredu: [0, -1, 0], front: [0, -1, 0], vorne: [0, -1, 0], vordere: [0, -1, 0],
  zadni: [0, 1, 0], vzadu: [0, 1, 0], zezadu: [0, 1, 0], back: [0, 1, 0], rear: [0, 1, 0], hinten: [0, 1, 0], hintere: [0, 1, 0],
  leva: [-1, 0, 0], levou: [-1, 0, 0], vlevo: [-1, 0, 0], zleva: [-1, 0, 0], left: [-1, 0, 0], links: [-1, 0, 0], linke: [-1, 0, 0],
  prava: [1, 0, 0], pravou: [1, 0, 0], vpravo: [1, 0, 0], zprava: [1, 0, 0], right: [1, 0, 0], rechts: [1, 0, 0], rechte: [1, 0, 0] };
/** slova, která u mechanických vazeb znamenají smysl závitu / ozubení (`šroub "A" links`), ne levou plochu */
const HAND = W("left", "links");
const F_PLANE = W("rovinná", "rovinné", "rovinnou", "planar", "plane", "plan", "eben", "ebene", "flach");
const F_CYL = W("válcová", "válcové", "válcovou", "kuželová", "kuželové", "cylindrical", "cylinder", "cyl", "cone", "conical", "zylindrisch", "zylinder", "kegel", "konisch");
const F_LARGEST = W("největší", "largest", "biggest", "max", "größte", "grösste", "groesste", "grosste");
const F_SMALLEST = W("nejmenší", "smallest", "min", "kleinste");
const F_DIAM = W("ø", "⌀", "průměr", "prumer", "diameter", "durchmesser", "dm");
/** pokročilé vazby: koule, hrany (kružnice, úsečka) a vrcholy */
export const F_SPHERE = W("koule", "kulová", "kulovou", "sphere", "spherical", "kugel");
export const F_CIRCLE = W("kružnice", "kružnici", "oblouk", "circle", "arc", "kreis", "bogen");
export const F_LINE = W("úsečka", "úsečku", "přímka", "přímku", "line", "linie", "gerade", "strecke");
export const F_POINT = W("vrchol", "vertex", "ecke");
const KIND_WORDS = [F_PLANE, F_CYL, F_SPHERE, F_CIRCLE, F_LINE, F_POINT];
const isFaceWord = (tk: Tok | undefined): boolean => {
  if (!tk) return false;
  if (tk.q) return /^([fev]\d+|[øØ⌀]\d[\d.,]*|r\d[\d.,]*)@./i.test(tk.t); // LT28-19: „"Ø180@Válec"“ = plocha dílu i v jedněch uvozovkách
  const bare = tk.t.replace(/@.+$/, "");
  const w = fold(bare);
  return /^[fev]\d+$/.test(w) || w in SIDE || KIND_WORDS.some((k) => k.has(w)) || F_LARGEST.has(w) || F_SMALLEST.has(w) || F_DIAM.has(w) || /^[øØ⌀]\d/.test(bare) || /^r\d+([.,]\d+)?$/.test(w);
};

/* ───────────────────────── čtení ───────────────────────── */

class Cur {
  i = 0;
  constructor(readonly tk: Tok[]) {}
  get done() {
    return this.i >= this.tk.length;
  }
  peek(k = 0): Tok | undefined {
    return this.tk[this.i + k];
  }
  next(): Tok | undefined {
    return this.tk[this.i++];
  }
  /** slovo (bez diakritiky) aktuálního tokenu; text v uvozovkách není slovo volby */
  word(k = 0): string {
    const t = this.peek(k);
    return t && !t.q ? fold(t.t) : "";
  }
  is(set: Set<string>, k = 0) {
    return set.has(this.word(k));
  }
  num(what: string): number {
    const t = this.next();
    if (!t || !isNum(t.t)) throw new Error(tr("{0}: čekám číslo{1}", what, t ? tr(", ne „{0}“", t.t) : ""));
    return num(t.t);
  }
  vec(what: string): Vec3 {
    return [this.num(what), this.num(what), this.num(what)];
  }
  str(what: string): string {
    const t = this.next();
    if (!t || !t.t.trim()) throw new Error(tr("{0}: chybí hodnota", what));
    return t.t.trim();
  }
}

/** název komponenty (v uvozovkách nebo jedno slovo) nebo pořadí `#3` */
function compArg(c: Cur, usage: string): string {
  const t = c.next();
  if (!t || !t.t.trim()) throw new Error(usage);
  return t.t.trim();
}

/**
 * plocha za názvem komponenty: `F12`, `F3@Díl`, hrana `E5`, vrchol `V3`, pravidlo (`+Z`, `horní`, `největší`, `válcová Ø8`, `Ø10`, `R4`,
 * `koule`, `kružnice Ø40`, `úsečka +X`). `split` = další plocha začíná dalším číslem plochy, druhým směrem nebo druhým druhem
 * (dvě plochy jedné komponenty za sebou: `F3 F5`, `+X -X`). „min N“ / „max N“ jsou meze vazby, ne pravidlo plochy.
 */
function faceArg(c: Cur, split = false, hand = false): FaceSpec | undefined {
  const raw: string[] = [];
  const spec: FaceSpec = { rule: [], raw: "" };
  while (isFaceWord(c.peek()) || (raw.length && isNum(c.peek()?.t ?? "") && !c.peek()!.q && (F_CYL.has(fold(raw[raw.length - 1])) || F_CIRCLE.has(fold(raw[raw.length - 1])) || F_DIAM.has(fold(raw[raw.length - 1]))))) {
    const w0 = c.word();
    if (hand && HAND.has(w0)) break;
    if ((w0 === "min" || w0 === "max") && isNum(c.peek(1)?.t ?? "")) break;
    if (split && raw.length) {
      const isIdx = /^[fev]\d/.test(w0);
      if (isIdx && (spec.index !== undefined || spec.rule.length)) break;
      if (w0 in SIDE && spec.rule.some((x) => x in SIDE)) break;
      if (KIND_WORDS.some((k) => k.has(w0) && spec.rule.some((x) => k.has(x) || KIND_WORDS.some((k2) => k2.has(x))))) break;
      if (spec.index !== undefined && !isNum(c.peek()?.t ?? "")) break;
      // „Ø10 -Z“ = válec Ø10 a rovina −Z (Závěs: osa + dosedací rovina)
      if ((spec.diameter !== undefined || spec.radius !== undefined) && (w0 in SIDE || KIND_WORDS.some((k) => k.has(w0)))) break;
    }
    const full = c.next()!.t;
    raw.push(full);
    const at = full.indexOf("@");
    const t = at > 0 ? full.slice(0, at) : full;
    if (at > 0) spec.leaf = full.slice(at + 1);
    const w = fold(t);
    const f = /^([fev])(\d+)$/.exec(w);
    if (f) {
      if (Number(f[2]) < 1) throw new Error(f[1] === "e" ? tr("číslo hrany začíná E1") : f[1] === "v" ? tr("číslo vrcholu začíná V1") : tr("číslo plochy začíná F1"));
      spec.index = Number(f[2]) - 1;
      if (f[1] !== "f") spec.ent = f[1] === "e" ? "edge" : "vertex";
    } else if (/^[øØ⌀]\d/.test(t) || (isNum(t) && raw.length > 1)) spec.diameter = num(t);
    else if (/^r\d/.test(w)) spec.radius = num(t.slice(1));
    else if (!F_DIAM.has(w)) spec.rule.push(w);
  }
  if (!raw.length) return undefined;
  spec.raw = raw.join(" ");
  return spec;
}

/** slova pravidel ploch pro výběr entit pokročilých vazeb (cad/asm-agent-kin.ts) */
export const faceArgWords = () => ({ plane: F_PLANE, cyl: F_CYL, side: SIDE, largest: F_LARGEST, smallest: F_SMALLEST });

/** čtení tokenů pro další parsery sestavy (pohybová studie) */
export { Cur as AsmCursor, W as asmWords, isNum as asmIsNum, num as asmNum };

/** číslo nebo název (záložka, vazba) */
const target = (t: Tok): string | number => (!t.q && /^#?\d+$/.test(t.t) ? Number(t.t.replace("#", "")) : t.t.trim());

const SUB_HELP = () => tr("plochy, vazba, vazby, volnosti, komponenta, odebrat, duplikovat, izolovat, skrýt, zobrazit, ukotvit, uvolnit, pole, zrcadlit, šroub, podsestava, rozpustit, upravit, hotovo, otevřít, pružina, pružiny, obnovit, svar, svary");

/**
 * Rozbor příkazu sestavy. `cmd` = kanonický název příkazu z agent.ts (assembly, bom, moldbase, tabs, tab, closetab, closed),
 * `line` = celý řádek včetně prvního slova (uvozovky se tu teprve rozliší od slov voleb).
 */
export function parseAsmText(cmd: string, line: string): AsmCmd {
  const all = asmTokens(line);
  const c = new Cur(all.slice(1));
  switch (cmd) {
    case "bom":
      return parseBom(c);
    case "moldbase":
      return parseMoldBase(c);
    case "tabs":
      if (c.is(O.close)) return closeTab(c, 1);
      return { k: "tabs" };
    case "tab": {
      if (c.done) return { k: "tabs" };
      if (c.is(O.close)) return closeTab(c, 1);
      return { k: "tab", target: target(c.next()!) };
    }
    case "closetab":
    case "closed":
      if (!c.is(O.tabWord)) throw new Error(tr("zavřít: zavřít záložku [\"název\"|N] – bez názvu zavře aktivní záložku"));
      return closeTab(c, 1);
    default:
      return parseAssembly(c);
  }
}

function closeTab(c: Cur, skip: number): AsmCmd {
  c.i += skip;
  const t = c.next();
  return t ? { k: "closeTab", target: target(t) } : { k: "closeTab" };
}

function parseBom(c: Cur): AsmCmd {
  const out = { k: "bom" as const, structured: false, csv: false };
  while (!c.done) {
    if (c.is(O.structured)) out.structured = true;
    else if (c.is(O.flat)) out.structured = false;
    else if (c.is(O.csv)) out.csv = true;
    else throw new Error(tr("kusovník: neznámá volba „{0}“ – kusovník [strukturovaně] [csv]", c.peek()!.t));
    c.i++;
  }
  return out;
}

/* ───────────────────────── rám formy ───────────────────────── */

type MoldKey = "aPlate" | "bPlate" | "clamp" | "support" | "spacer" | "spacerWidth" | "ejector" | "retainer" | "pillar";
const MOLD_KEYS: [MoldKey, Set<string>, number][] = [
  ["aPlate", W("deska-a", "deska_a", "a", "aplate", "a-plate", "a-platte", "aplatte"), 10],
  ["bPlate", W("deska-b", "deska_b", "b", "bplate", "b-plate", "b-platte", "bplatte"), 10],
  ["clamp", W("upínací", "upínací-desky", "clamp", "clamping", "aufspann", "aufspannplatte"), 10],
  ["support", W("opěrná", "opěrná-deska", "support", "stütz", "stuetz", "stützplatte"), 10],
  ["spacer", W("rozpěrky", "rozpěrka", "spacer", "spacers", "leiste", "leisten"), 40],
  ["spacerWidth", W("šířka-rozpěrek", "šířka-rozpěrky", "spacerwidth", "spacer-width", "leistenbreite"), 20],
  ["ejector", W("vyhazovací", "vyhazovací-deska", "ejector", "auswerfer", "auswerferplatte"), 8],
  ["retainer", W("kotevní", "kotevní-deska", "retainer", "halte", "halteplatte"), 8],
  ["pillar", W("sloupky", "sloupek", "pillar", "pillars", "säule", "säulen", "saule", "saeule"), 10],
];
const CAVITY = W("dutina", "dutinu", "dutiny", "kapsa", "kapsy", "cavity", "pocket", "nest", "tasche");
const FORMY = W("formy", "forma", "formu", "mold", "mould");
/** materiál podle id, popisku nebo anglického / německého názvu třídy (null = neznámý) – jedno pravidlo s příkazem dílu
 *  `materiál …` a polem označení v GUI (material-designation.ts `knownMaterialId`) */
export const materialId = (q: string): string | null => knownMaterialId(q);
const materialList = () => MATERIALS.map((m) => m.id).join(", ");

function parseMoldBase(c: Cur): AsmCmd {
  if (c.is(FORMY)) c.i++;
  const p: MoldBaseParams = { ...defaultMoldBase, cavity: defaultMoldBase.cavity ? { ...defaultMoldBase.cavity } : null };
  const free: number[] = [];
  let name: string | undefined;
  while (!c.done) {
    const w = c.word();
    const key = MOLD_KEYS.find(([, s]) => s.has(w));
    if (key) {
      c.i++;
      p[key[0]] = c.num(c.tk[c.i - 1].t);
    } else if (CAVITY.has(w)) {
      c.i++;
      p.cavity = { w: c.num(tr("dutina")), l: c.num(tr("dutina")), depth: c.num(tr("dutina")) };
    } else if (O.without.has(w) && CAVITY.has(c.word(1))) {
      c.i += 2;
      p.cavity = null;
    } else if (O.material.has(w)) {
      c.i++;
      const q = c.str(tr("materiál"));
      const id = materialId(q);
      if (!id) throw new Error(tr("rám formy: neznámý materiál „{0}“ – materiály: {1}", q, materialList()));
      p.material = id;
    } else if (O.name.has(w)) {
      c.i++;
      name = c.str(tr("název"));
    } else if (isNum(c.peek()!.t) && !c.peek()!.q) free.push(num(c.next()!.t));
    else throw new Error(tr("rám formy: neznámá volba „{0}“ – rám formy <šířka> <délka> [deska-a N] [deska-b N] [upínací N] [opěrná N] [rozpěrky N] [šířka-rozpěrek N] [vyhazovací N] [kotevní N] [sloupky Ø] [dutina X Y H | bez dutiny] [materiál …]", c.peek()!.t));
  }
  if (free.length === 1 || free.length > 2) throw new Error(tr("rám formy: zadejte šířku i délku (dvě čísla), např. rám formy 296 346"));
  if (free.length === 2) [p.width, p.length] = free;
  if (!(p.width >= 100) || !(p.length >= 100)) throw new Error(tr("rám formy: šířka a délka musí být alespoň 100 mm"));
  for (const [k, , min] of MOLD_KEYS) if (!(p[k] >= min)) throw new Error(tr("rám formy: {0} musí být alespoň {1} mm", MOLD_LABEL()[k], min));
  if (2 * p.spacerWidth + 26 > p.width) throw new Error(tr("rám formy: rozpěrky ({0} mm) jsou na šířku {1} mm příliš široké – vyhazovací paket se mezi ně nevejde", p.spacerWidth, p.width));
  if (p.cavity) {
    const cv = p.cavity;
    if (!(cv.w > 0 && cv.l > 0 && cv.depth > 0)) throw new Error(tr("rám formy: dutina potřebuje tři kladné rozměry X Y H"));
    if (cv.w >= p.width || cv.l >= p.length || cv.depth >= p.aPlate) throw new Error(tr("rám formy: dutina {0}×{1}×{2} se nevejde do desky A {3}×{4}×{5}", cv.w, cv.l, cv.depth, p.width, p.length, p.aPlate));
  }
  // VER6-RAM-VODITKA: pouzdra, která by do sebe narážela, ✗ při zápisu – jedno pravidlo s průvodcem (moldBaseIssues)
  const guides = moldGuideIssue(p);
  if (guides) throw new Error(tr("rám formy: {0}", guides));
  return { k: "moldbase", params: p, ...(name ? { name } : {}) };
}
const MOLD_LABEL = (): Record<MoldKey, string> => ({ aPlate: tr("Deska A (pevná)"), bPlate: tr("Deska B (pohyblivá)"), clamp: tr("Upínací desky"), support: tr("Opěrná deska"), spacer: tr("Výška rozpěrek"), spacerWidth: tr("Šířka rozpěrek"), ejector: tr("Vyhazovací deska"), retainer: tr("Kotevní deska"), pillar: tr("Ø vodicích sloupků") });

/* ───────────────────────── sestava … ───────────────────────── */

const COMP_HELP = () => tr("v x y z, otočení rx ry rz, posun dx dy dz, pootočit X 90, ukotvit, uvolnit, skrýt, zobrazit, barva #hex, název \"…\", číslo \"…\", skupina \"…\", materiál …, přezdívka \"…\", druh vyráběný|normálie|nakupovaný|auto, katalog \"…\", výrobce \"…\", rozměr \"…\", třída \"…\"") + tr(", řez ano|ne|auto");

function parseAssembly(c: Cur): AsmCmd {
  if (c.done) return { k: "list" };
  const first = c.peek()!;
  const w = c.word();
  // „sestava zobrazit vše“ / „alle einblenden“
  if ((ALL.has(w) && SUB.find(([k]) => k === "show")![1].has(c.word(1))) || (SUB.find(([k]) => k === "show")![1].has(w) && ALL.has(c.word(1)))) {
    c.i += 2;
    return { k: "showAll" };
  }
  const sub = first.q ? undefined : SUB.find(([, s]) => s.has(w))?.[0];
  if (!sub) throw new Error(tr("neznámý podpříkaz sestavy „{0}“ – podpříkazy: {1} (bez podpříkazu vypíše komponenty)", first.t, SUB_HELP()));
  c.i++;
  switch (sub) {
    case "list":
      return { k: "list" };
    case "faces": {
      const comp = compArg(c, tr("chybí název komponenty: sestava plochy \"Čep\" [rovinné|válcové]"));
      let kind: "plane" | "cylinder" | undefined;
      while (!c.done) {
        if (c.is(F_PLANE)) kind = "plane";
        else if (c.is(F_CYL)) kind = "cylinder";
        else throw new Error(tr("sestava plochy: neznámá volba „{0}“ – rovinné | válcové", c.peek()!.t));
        c.i++;
      }
      return { k: "faces", comp, ...(kind ? { kind } : {}) };
    }
    case "freedom":
      // „sestava stupně volnosti“ / „degrees of freedom“ – první slovo samo nic neznamená
      if (DEGREES.has(w)) {
        if (c.is(OF)) c.i++;
        if (!c.is(FREEDOM)) throw new Error(tr("sestava stupně: čekám „volnosti“ – sestava volnosti"));
        c.i++;
      }
      return { k: "freedom" };
    case "chain":
      return parseChain(c);
    case "gearSense":
      if (c.is(WHEEL_TURN)) c.i++; // „sestava smysl otáčení“
      return { k: "gearSense" };
    case "mates":
      // „sestava vazby přepočítat“ = tlačítko Přepočítat vazby v panelu sestavy (vlna 24, kolo 3b – VAZ-limitAngle/limitDistance)
      if (!c.done && c.is(RESOLVE)) {
        c.i++;
        return { k: "mates", resolve: true };
      }
      return { k: "mates" };
    case "mate":
      return parseMate(c);
    case "comp":
      return parseComp(c);
    case "remove": {
      const comps: string[] = [];
      while (!c.done) comps.push(compArg(c, ""));
      if (!comps.length) throw new Error(tr("chybí název komponenty: sestava odebrat \"Čep\" [\"Čep (2)\" …]"));
      return { k: "remove", comps };
    }
    case "duplicate": {
      const comp = compArg(c, tr("chybí název komponenty: sestava duplikovat \"Čep\" [posun 50 0 0]"));
      let offset: Vec3 = [50, 0, 0];
      while (!c.done) {
        if (c.is(O.move) || c.is(O.offset) || c.is(O.at)) {
          c.i++;
          offset = c.vec(tr("posun"));
        } else throw new Error(tr("sestava duplikovat: neznámá volba „{0}“ – posun dx dy dz", c.peek()!.t));
      }
      return { k: "duplicate", comp, offset };
    }
    case "isolate":
      return { k: "isolate", comp: compArg(c, tr("chybí název komponenty: sestava izolovat \"Čep\"")) };
    case "hide":
    case "show":
    case "fix":
    case "release": {
      const comp = compArg(c, tr("chybí název komponenty: sestava skrýt|zobrazit|ukotvit|uvolnit \"Čep\""));
      if (!c.done) throw new Error(tr("nečekané „{0}“ za názvem komponenty – další volby zadejte příkazem sestava komponenta", c.peek()!.t));
      return { k: "comp", comp, patch: sub === "hide" ? { hidden: true } : sub === "show" ? { hidden: false } : { fixed: sub === "fix" } };
    }
    case "pattern":
      return parsePattern(c);
    case "mirror": {
      const comp = compArg(c, tr("chybí název komponenty: sestava zrcadlit \"Čep\" XY|XZ|YZ [odsazení N] [tvar|poloha]"));
      let plane: "XY" | "XZ" | "YZ" = "YZ";
      let offset = 0;
      let mode: "position" | "geometry" | undefined;
      while (!c.done) {
        const u = c.peek()!.t.toUpperCase();
        if (u === "XY" || u === "XZ" || u === "YZ") {
          plane = u;
          c.i++;
        } else if (c.is(O.offset)) {
          c.i++;
          offset = c.num(tr("odsazení"));
        } else if (c.is(MIRROR_GEOM)) {
          c.i++;
          mode = "geometry";
        } else if (c.is(MIRROR_POS)) {
          c.i++;
          mode = "position";
        } else throw new Error(tr("sestava zrcadlit: neznámá volba „{0}“ – XY | XZ | YZ, odsazení N, tvar (zrcadlový díl) | poloha (jen poloha)", c.peek()!.t));
      }
      return { k: "mirror", comp, plane, offset, ...(mode ? { mode } : {}) };
    }
    case "bolt": {
      const comp = compArg(c, tr("chybí název komponenty: sestava šroub \"Deska\" F12|Ø9 [matice] [bez podložky] [obráceně]"));
      const face = faceArg(c);
      const out = { k: "bolt" as const, comp, ...(face ? { face } : {}), washer: true, nut: false, flip: false };
      while (!c.done) {
        if (c.is(O.without) && c.is(O.washer, 1)) {
          out.washer = false;
          c.i += 2;
          continue;
        }
        if (c.is(O.washer)) out.washer = true;
        else if (c.is(O.nut)) out.nut = true;
        else if (c.is(O.flip)) out.flip = true;
        else throw new Error(tr("sestava šroub: neznámá volba „{0}“ – plocha díry (F12 | Ø9), matice, bez podložky, obráceně", c.peek()!.t));
        c.i++;
      }
      return out;
    }
    case "sub": {
      const comps: string[] = [];
      let name: string | undefined;
      while (!c.done) {
        if (c.is(O.as) || c.is(O.name)) {
          c.i++;
          name = c.str(tr("název podsestavy"));
        } else comps.push(compArg(c, ""));
      }
      if (!comps.length) throw new Error(tr("chybí název komponenty: sestava podsestava \"A\" \"B\" [jako \"Podsestava 1\"]"));
      return { k: "sub", comps, ...(name ? { name } : {}) };
    }
    case "dissolve":
      return { k: "dissolve", comp: compArg(c, tr("chybí název komponenty: sestava rozpustit \"Podsestava 1\"")) };
    case "edit":
      return { k: "edit", comp: compArg(c, tr("chybí název komponenty: sestava upravit \"Čep\" … sestava hotovo")) };
    case "done":
      return { k: "done" };
    case "open":
      return { k: "open", comp: compArg(c, tr("chybí název komponenty: sestava otevřít \"Čep\"")) };
    case "springs":
      return c.done ? { k: "springs" } : { k: "springs", comp: compArg(c, SPRING_USE()) };
    case "spring":
      return c.done ? { k: "springs" } : parseSpring(c);
    case "weld":
    case "welds":
      return parseAsmWeld(c, sub);
    case "refresh": {
      // sestava obnovit "Deska A" ["Čep" …] | vše [údaje] – kopie dílu z dílu v záložce (asm-refresh.ts, bod 22g)
      const comps: string[] = [];
      let all = false;
      let metaOnly = false;
      // sestava obnovit samo ano|ne (vlna 27, MG27-05)
      if (!c.peek()?.q && !c.done && AUTO.has(c.word())) {
        c.i++;
        const v = c.done ? "ano" : c.str(tr("ano nebo ne")).toLowerCase();
        const on = /^(ano|zap|zapnout|yes|on|ja|ein|an)$/.test(v);
        if (!on && !/^(ne|vyp|vypnout|no|off|nein|aus)$/.test(v)) throw new Error(tr("sestava obnovit samo: čekám ano nebo ne, ne „{0}“", v));
        return { k: "refresh", comps: [], metaOnly: false, auto: on };
      }
      while (!c.done) {
        if (!c.peek()!.q && ALL.has(c.word())) {
          c.i++;
          all = true;
        } else if (!c.peek()!.q && O.metaOnly.has(c.word())) {
          c.i++;
          metaOnly = true;
        } else comps.push(compArg(c, ""));
      }
      if (!all && !comps.length) throw new Error(tr("chybí název komponenty: sestava obnovit \"Deska A\" | vše [údaje]"));
      return { k: "refresh", comps: all ? "all" : comps, metaOnly };
    }
    case "same": {
      const take = (w: Set<string>) => !c.done && w.has(c.word()) && !!++c.i;
      take(SAME.parts);
      const unify = take(SAME.unify);
      if (!c.done) throw new Error(tr("sestava stejné díly: neznámé slovo „{0}“ – platí: sestava stejné díly [sjednotit]", c.word()));
      return { k: "sameParts", unify };
    }
    case "derive": {
      // sestava odvozený díl [jako "Svařenec"] [oddělené] · sestava odvozený obnovit (v odvozeném dílu)
      let name: string | undefined;
      let join: "fuse" | "keep" = "fuse";
      let refresh = false;
      while (!c.done) {
        const t = c.peek()!;
        if (!t.q && DERIVE.part.has(c.word())) c.i++;
        else if (!t.q && DERIVE.keep.has(c.word())) {
          c.i++;
          join = "keep";
        } else if (!t.q && DERIVE.fuse.has(c.word())) {
          c.i++;
          join = "fuse";
        } else if (!t.q && DERIVE.refresh.has(c.word())) {
          c.i++;
          refresh = true;
        } else if (!t.q && (O.as.has(c.word()) || O.name.has(c.word()))) {
          c.i++;
          if (c.done) throw new Error(tr("sestava odvozený díl jako: chybí název dílu v uvozovkách"));
          name = c.peek()!.t;
          c.i++;
        } else throw new Error(tr("sestava odvozený: neznámá volba „{0}“ – sestava odvozený díl [jako \"Název\"] [oddělené] | sestava odvozený obnovit", t.t));
      }
      return { k: "derive", join, ...(name ? { name } : {}), ...(refresh ? { refresh } : {}) };
    }
  }
}

const SP = {
  between: W("mezi", "between", "zwischen"),
  and: W("a", "and", "und", "&"),
  free: W("volná", "volna", "l0", "free", "frei"),
  solid: W("blok", "doraz", "ln", "solid", "block"),
  rate: W("tuhost", "c", "rate", "stiffness", "federrate", "steifigkeit"),
  // nová pružina z tabulky a díry vzoru (vlna 21, cad/asm-spring-between.ts)
  create: W("nová", "nova", "nový", "new", "neu", "neue"),
  d: W("d", "drát", "drat", "wire", "draht"),
  De: W("de"),
  n: W("n", "závity", "zavity", "coils", "windungen"),
  at: W("v", "na", "at", "bei"),
  name: W("název", "nazev", "name"),
  material: W("materiál", "material", "werkstoff"),
  holes: W("do", "díry", "diry", "všechny", "vsechny", "all", "alle", "pattern", "vzor"),
  holeWords: W("děr", "der", "díry", "diry", "vzoru", "vzor", "všech", "vsech", "holes", "hole", "of", "pattern", "bohrungen", "bohrung", "des", "musters", "muster"),
  help: W("nápověda", "napoveda", "help", "hilfe", "?"),
  // vedení pružiny dírou / kapsou (SpringDef.guided – dřív jen „Pružina mezi díly“, vlna E: i textem a v exportu skriptu)
  guided: W("vedená", "vedena", "vedený", "vedeny", "guided", "geführt", "gefuehrt", "gefuhrt"),
  yes: W("ano", "yes", "ja", "true"),
  no: W("ne", "no", "nein", "false"),
};
export const SPRING_USE = () => tr("sestava pružina \"Pružina\" mezi \"Deska A\" [F3] \"Deska B\" [F7] [volná L0] [blok Ln] [tuhost c] [vedená ano|ne] · sestava pružina \"Pružina\" odebrat · sestava pružiny");
function parseSpring(c: Cur): AsmCmd {
  // „sestava pružina nápověda“ (bez uvozovek – komponenta „nápověda“ v uvozovkách zůstává komponentou)
  if (c.is(SP.help) && c.i + 1 >= c.tk.length) return { k: "spring", comp: "", help: true };
  const comp = compArg(c, tr("chybí název komponenty: {0}", SPRING_USE()));
  const out: Extract<AsmCmd, { k: "spring" }> = { k: "spring", comp };
  // „sestava pružina nová d 2 De 20 L0 35 n 6 mezi "A" F3 "B" F7 [v x y z] [do děr vzoru] [název "P"]“ (cad/asm-spring-between.ts)
  if (SP.create.has(fold(comp)) && !c.peek()?.q) out.create = {};
  while (!c.done) {
    if (out.create && c.is(SP.d) && isNum(c.peek(1)?.t ?? "")) {
      c.i++;
      out.create.d = c.num(tr("drát d"));
    } else if (out.create && c.is(SP.De) && isNum(c.peek(1)?.t ?? "")) {
      c.i++;
      out.create.De = c.num(tr("vnější průměr De"));
    } else if (out.create && c.is(SP.n) && isNum(c.peek(1)?.t ?? "")) {
      c.i++;
      out.create.n = c.num(tr("činné závity n"));
    } else if (out.create && c.is(SP.at) && isNum(c.peek(1)?.t ?? "")) {
      c.i++;
      out.create.at = c.vec(tr("poloha"));
    } else if (out.create && c.is(SP.name)) {
      c.i++;
      out.create.name = c.str(tr("název"));
    } else if (out.create && c.is(SP.material)) {
      c.i++;
      out.create.material = c.str(tr("materiál"));
    } else if (c.is(SP.holes) && (c.is(SP.holeWords, 1) || fold(c.peek()?.t ?? "") === "pattern")) {
      // „do děr vzoru“, „do všech děr“, „všechny díry“, „all holes“, „pattern“, „alle Bohrungen“
      c.i++;
      while (!c.done && c.is(SP.holeWords)) c.i++;
      out.holes = true;
    } else if (c.is(SP.between)) {
      c.i++;
      out.a = compArg(c, tr("pružina: chybí komponenta A za „mezi“ – {0}", SPRING_USE()));
      const fa = faceArg(c);
      if (fa) out.faceA = fa;
      if (c.is(SP.and)) c.i++;
      out.b = compArg(c, tr("pružina: chybí komponenta B – {0}", SPRING_USE()));
      const fb = faceArg(c);
      if (fb) out.faceB = fb;
    } else if (c.is(SP.free)) {
      c.i++;
      out.free = c.num(tr("volná délka"));
    } else if (c.is(SP.solid)) {
      c.i++;
      out.solid = c.num(tr("délka na doraz"));
    } else if (c.is(SP.rate)) {
      c.i++;
      out.rate = c.num(tr("tuhost"));
    } else if (c.is(O.del)) {
      c.i++;
      out.remove = true;
    } else if (c.is(SP.guided)) {
      // „vedená“ = ano; „vedená ne“ = výslovně nevedená (vzpěr se hlásí i u pružiny v díře)
      c.i++;
      out.guided = !c.is(SP.no);
      if (c.is(SP.yes) || c.is(SP.no)) c.i++;
    } else throw new Error(tr("sestava pružina: neznámá volba „{0}“ – {1}", c.peek()!.t, SPRING_USE()));
  }
  if (out.free !== undefined && !(out.free > 0)) throw new Error(tr("sestava pružina: {0} musí být kladná", tr("volná délka")));
  // blok 0 / tuhost 0 = zrušit dřív zadanou hodnotu (délka na doraz z modelu, bez síly)
  for (const [v, what] of [[out.solid, tr("délka na doraz")], [out.rate, tr("tuhost")]] as const)
    if (v !== undefined && !(v >= 0)) throw new Error(tr("sestava pružina: {0} nesmí být záporná (0 = zrušit zadanou hodnotu)", what));
  if (out.free !== undefined && out.solid && out.solid >= out.free) throw new Error(tr("sestava pružina: délka na doraz {0} mm musí být menší než volná délka {1} mm", out.solid, out.free));
  return out;
}

/** `sestava komponenta "Čep" řez ano|ne|auto` – podélný řez součásti ve výkresu (ISO 128-50, vlna 26) */
const CUT = { word: W("řez", "section", "schnitt"), yes: W("ano", "řezat", "yes", "cut", "ja"), no: W("ne", "neřezat", "no", "whole", "nein"), auto: W("auto", "automaticky", "automatic", "automatisch") };

function parseComp(c: Cur): AsmCmd {
  const comp = compArg(c, tr("chybí název komponenty: sestava komponenta \"Čep\" [v x y z] [otočení rx ry rz] [ukotvit|uvolnit] …"));
  const p: CompPatch = {};
  while (!c.done) {
    if (c.is(O.at)) {
      c.i++;
      p.at = c.vec(tr("poloha"));
    } else if (c.is(O.move)) {
      c.i++;
      p.move = c.vec(tr("posun"));
    } else if (c.is(O.rotation)) {
      c.i++;
      p.rotation = c.vec(tr("otočení"));
    } else if (c.is(O.turn)) {
      c.i++;
      // pootočit X 90 / pootočit 90 X
      let axis = "XYZ".indexOf((c.peek()?.t ?? "").toUpperCase());
      let deg: number;
      if (axis >= 0) {
        c.i++;
        deg = c.num(tr("pootočit"));
      } else {
        deg = c.num(tr("pootočit"));
        axis = "XYZ".indexOf((c.next()?.t ?? "").toUpperCase());
      }
      if (axis < 0) throw new Error(tr("pootočit: osa X | Y | Z a úhel, např. pootočit X 90"));
      p.turn = { axis: axis as 0 | 1 | 2, deg };
    } else if (c.is(SUB.find(([k]) => k === "fix")![1]) || c.word() === "fixed" || c.word() === "fest") {
      c.i++;
      p.fixed = true;
    } else if (c.is(SUB.find(([k]) => k === "release")![1])) {
      c.i++;
      p.fixed = false;
    } else if (c.is(SUB.find(([k]) => k === "hide")![1])) {
      c.i++;
      p.hidden = true;
    } else if (c.is(SUB.find(([k]) => k === "show")![1])) {
      c.i++;
      p.hidden = false;
    } else if (c.is(O.color)) {
      c.i++;
      const v = c.str(tr("barva"));
      if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) throw new Error(tr("barva: čekám #rrggbb (např. #e03930), ne „{0}“", v));
      p.color = v.toLowerCase();
    } else if (c.is(O.name)) {
      c.i++;
      p.name = c.str(tr("název"));
    } else if (c.is(O.number)) {
      c.i++;
      p.number = c.str(tr("číslo"));
    } else if (c.is(O.group)) {
      c.i++;
      p.group = c.str(tr("skupina"));
    } else if (c.is(O.material)) {
      c.i++;
      p.material = c.str(tr("materiál"));
    } else if (c.is(O.density) || c.is(O.mass)) {
      const f = c.is(O.density) ? "density" : "massEach";
      c.i++;
      let t = c.str(f === "density" ? tr("hustota") : tr("hmotnost"));
      const u = c.peek();
      if (u && !u.q && /^(k?g|kg\/(m3|m³|dm3)|g\/(cm3|cm³)|t\/(m3|m³))$/i.test(u.t)) t += c.next()!.t;
      p[f] = massValue(f, t);
    } else if (c.is(O.supply)) {
      c.i++;
      const t = c.next();
      const k = t ? supplyKindOf(t.t) : null;
      if (!t || !k) throw new Error(tr("druh: čekám {0}, ne „{1}“", supplyWordsHelp(), t?.t ?? ""));
      p.supply = { ...(p.supply ?? {}), kind: k === "auto" ? null : k };
    } else if (c.is(O.catalog) || c.is(O.vendor) || c.is(O.size) || c.is(O.grade)) {
      const key = c.is(O.catalog) ? "catalog" : c.is(O.vendor) ? "vendor" : c.is(O.size) ? "size" : "grade";
      c.i++;
      // `katalog ""` = údaj zrušit (jako přezdívka)
      const t = c.peek();
      const v = t && t.q && !t.t.trim() ? (c.i++, "") : c.str(key === "catalog" ? tr("katalog") : key === "vendor" ? tr("výrobce") : key === "size" ? tr("rozměr") : tr("třída"));
      p.supply = { ...(p.supply ?? {}), [key]: v };
    } else if (p.supply && (c.is(O.supplyRev) || c.is(O.supplyLink))) {
      const key = c.is(O.supplyRev) ? "rev" : "link";
      c.i++;
      const t = c.peek();
      p.supply = { ...p.supply, [key]: t && t.q && !t.t.trim() ? (c.i++, "") : c.str(key === "rev" ? tr("revize") : tr("odkaz")) };
    } else if (c.is(CUT.word)) {
      c.i++;
      const t = c.next()?.t ?? "";
      const v = CUT.yes.has(fold(t)) ? "cut" : CUT.no.has(fold(t)) ? "whole" : CUT.auto.has(fold(t)) ? "auto" : null;
      if (!v) throw new Error(tr("řez komponenty: čekám ano (řezat), ne (podélně neřezat – hřídel, čep, šroub) nebo auto, ne „{0}“", t));
      p.section = v;
    } else if (c.is(O.alias) || c.is(O.as)) {
      c.i++;
      // `přezdívka ""` nebo `přezdívka` na konci řádku = zrušit
      const t = c.peek();
      if (!t || (t.q && !t.t.trim())) {
        if (t) c.i++;
        p.alias = "";
      } else p.alias = c.str(tr("přezdívka"));
    } else throw new Error(tr("sestava komponenta: neznámá volba „{0}“ – volby: {1}", c.peek()!.t, COMP_HELP()));
  }
  return { k: "comp", comp, patch: p };
}

function parsePattern(c: Cur): AsmCmd {
  const comp = compArg(c, tr("chybí název komponenty: sestava pole \"Čep\" 4 rozteč 25 [směr X] · sestava pole \"Čep\" kruhové 6 [úhel 360] [osa Z] [v cx cy cz]"));
  let circular = false;
  let count: number | undefined;
  let spacing: number | undefined;
  let dir: Vec3 | undefined;
  let angle = 360;
  let axis: "X" | "Y" | "Z" | Vec3 = "Z";
  let center: Vec3 = [0, 0, 0];
  const readDir = (what: string): Vec3 | "X" | "Y" | "Z" => {
    const t = c.peek();
    if (t && isNum(t.t)) return c.vec(what);
    const m = /^([+-]?)([xyz])$/i.exec(t?.t ?? "");
    if (!m) throw new Error(tr("{0}: X | Y | Z | -X … nebo vektor dx dy dz", what));
    c.i++;
    const k = "xyz".indexOf(m[2].toLowerCase());
    const v: Vec3 = [0, 0, 0];
    v[k] = m[1] === "-" ? -1 : 1;
    return m[1] === "-" ? v : (m[2].toUpperCase() as "X" | "Y" | "Z");
  };
  const vecOf = (d: Vec3 | "X" | "Y" | "Z"): Vec3 => (Array.isArray(d) ? d : d === "X" ? [1, 0, 0] : d === "Y" ? [0, 1, 0] : [0, 0, 1]);
  while (!c.done) {
    if (c.is(O.circular)) {
      c.i++;
      circular = true;
    } else if (c.is(O.linear)) c.i++;
    else if (c.is(O.count)) {
      c.i++;
      count = c.num(tr("počet"));
    } else if (c.is(O.spacing)) {
      c.i++;
      spacing = c.num(tr("rozteč"));
    } else if (c.is(O.direction)) {
      c.i++;
      dir = vecOf(readDir(tr("směr")));
    } else if (c.is(O.angle)) {
      c.i++;
      angle = c.num(tr("úhel"));
    } else if (c.is(O.axis)) {
      c.i++;
      axis = readDir(tr("osa"));
    } else if (c.is(O.at)) {
      c.i++;
      center = c.vec(tr("střed osy"));
    } else if (isNum(c.peek()!.t) && count === undefined) count = c.num(tr("počet"));
    else throw new Error(tr("sestava pole: neznámá volba „{0}“ – pole \"X\" N rozteč P [směr X|dx dy dz] · pole \"X\" kruhové N [úhel 360] [osa Z|dx dy dz] [v cx cy cz]", c.peek()!.t));
  }
  if (!(count !== undefined && count >= 2 && Number.isInteger(count))) throw new Error(tr("sestava pole: počet kusů musí být celé číslo alespoň 2 (včetně originálu)"));
  if (circular) {
    if (Array.isArray(axis) && !(Math.hypot(...axis) > 1e-9)) throw new Error(tr("Osa kruhového pole je nulový vektor – zadejte směr osy."));
    return { k: "pattern", comp, pattern: { kind: "circular", count, angle, axis, center } };
  }
  if (!(spacing !== undefined && spacing !== 0)) throw new Error(tr("sestava pole: lineární pole potřebuje rozteč: sestava pole \"X\" {0} rozteč 25 [směr X]", count));
  const d = dir ?? [1, 0, 0];
  if (!(Math.hypot(...d) > 1e-9)) throw new Error(tr("směr nesmí být nulový vektor"));
  return { k: "pattern", comp, pattern: { kind: "linear", count, spacing, direction: d } };
}

const MATE_ACTION = (c: Cur, k = 0) => c.is(O.value, k) || c.is(O.flip, k) || c.is(O.suppress, k) || c.is(O.unsuppress, k) || c.is(O.del, k) || c.is(O.name, k) || c.is(O.face, k);

function parseMate(c: Cur): AsmCmd {
  const MATE_USE = tr("sestava vazba kontakt|zarovnat|vystředit|souosost|vzdálenost|úhel|rovnoběžně \"A\" <plocha A> \"B\" <plocha B> [hodnota N] [obráceně] [název \"…\"] · sestava vazba ukotvit \"A\" · sestava vazba <č.|\"název\"> hodnota=N|obráceně|potlačit|zapnout|smazat");
  if (c.done) throw new Error(tr("vazba: {0}", MATE_USE));
  let kind = c.peek()!.q ? undefined : MATE_KIND[c.word()];
  // víceslovné názvy: „mez vzdálenosti“, „limit angle“, „hřeben a pastorek“, „universal joint“
  if (!kind && LIMIT_WORD.has(c.word())) {
    kind = DIST_WORD.has(c.word(1)) ? "limitDistance" : ANGLE_WORD.has(c.word(1)) ? "limitAngle" : undefined;
    if (kind) c.i++;
  }
  if (kind && isKinMate(kind as KinMateType) && !(c.peek(1) && MATE_ACTION(c, 1))) {
    c.i++;
    if (kind === "rack" && AND_WORD.has(c.word()) && MATE_KIND[c.word(1)] === "rack") c.i += 2;
    if (kind === "universal" && JOINT_WORD.has(c.word())) c.i++;
    return parseKinMate(c, kind as KinMateType);
  }
  if (kind && !(c.peek(1) && MATE_ACTION(c, 1))) {
    c.i++;
    const a = compArg(c, tr("vazba {0}: chybí komponenta A – {1}", tr(kindLabel(kind)), MATE_USE));
    if (kind === "fixed") {
      if (!c.done) throw new Error(tr("vazba Ukotvit má jen jednu komponentu: sestava vazba ukotvit \"A\""));
      return { k: "mate", kind, a, flip: false, center: false };
    }
    const faceA = faceArg(c);
    // slovo mezi názvy, které není plocha: říct to o něm, ne až o názvu druhé komponenty (vlna 27)
    const odd = c.peek();
    if (!faceA && odd && !odd.q && c.peek(1)?.q) throw new Error(tr("vazba: „{0}“ za komponentou „{1}“ není plocha – zadejte F12, +Z, horní, dolní, přední, zadní, levá, pravá, největší nebo válcová Ø8 (výpis: sestava plochy \"{1}\") – {2}", odd.t, a, MATE_USE));
    const b = compArg(c, tr("vazba {0}: chybí cílová komponenta B – {1}", tr(kindLabel(kind)), MATE_USE));
    const faceB = faceArg(c);
    const out: Extract<AsmCmd, { k: "mate" }> = { k: "mate", kind, a, b, flip: false, center: kind === "center", ...(faceA ? { faceA } : {}), ...(faceB ? { faceB } : {}) };
    while (!c.done) {
      if (c.is(O.value)) {
        c.i++;
        out.value = c.num(tr("hodnota"));
      } else if (c.is(O.flip)) {
        c.i++;
        out.flip = true;
      } else if (c.is(O.center)) {
        c.i++;
        out.center = true;
      } else if (c.is(O.name)) {
        c.i++;
        out.name = c.str(tr("název"));
      } else if (isNum(c.peek()!.t) && out.value === undefined && (kind === "distance" || kind === "angle")) out.value = c.num(tr("hodnota"));
      else throw new Error(tr("vazba: neznámá volba „{0}“ (plochu zadejte hned za názvem komponenty: F12, +Z, horní, přední, levá, největší, válcová Ø8) – {1}", c.peek()!.t, MATE_USE));
    }
    if (out.value !== undefined && kind !== "distance" && kind !== "angle") throw new Error(tr("hodnotu má jen vazba Vzdálenost a Úhel"));
    if (out.center && kind !== "mate" && kind !== "center") throw new Error(tr("„střed“ (ztotožnit středy ploch) jde jen u vazby Kontakt"));
    if (out.center) out.kind = "center";
    return out;
  }
  // úprava existující vazby: číslo (pořadí ve výpisu „sestava vazby“) nebo název
  const ref = c.next()!;
  const out: Extract<AsmCmd, { k: "mateEdit" }> = { k: "mateEdit", ref: String(target(ref)) };
  while (!c.done) {
    if (c.is(O.value)) {
      c.i++;
      out.value = c.num(tr("hodnota"));
    } else if (c.is(O.flip)) {
      c.i++;
      out.flip = true;
    } else if (c.is(O.suppress)) {
      c.i++;
      out.suppress = true;
    } else if (c.is(O.unsuppress)) {
      c.i++;
      out.suppress = false;
    } else if (c.is(O.del)) {
      c.i++;
      out.del = true;
    } else if (c.is(O.name)) {
      c.i++;
      out.name = c.str(tr("název"));
    } else if (c.is(KO.min) || c.is(KO.max)) {
      const k = c.is(KO.min) ? "min" : "max";
      c.i++;
      out[k] = c.num(k);
    } else if (c.is(KO.ratio) || c.is(KO.pitch) || c.is(KO.travel) || c.is(KO.pos)) {
      c.i++;
      out.value = c.num(tr("hodnota"));
    } else if (c.is(O.face)) {
      // znovu vybrat plochu strany vazby (ztracená reference): „plocha b F6“, „plocha +Z“ (strana = ztracená)
      c.i++;
      const w = c.word();
      const side = w === "a" || w === "b" || w === "c" || w === "d" ? (c.i++, w) : undefined;
      const spec = faceArg(c);
      if (!spec) throw new Error(tr("vazba „{0}“: plocha – zadejte stranu a plochu: plocha b F6 | plocha +Z (výpis ploch: sestava plochy \"…\")", ref.t));
      out.face = { ...(side ? { side } : {}), spec };
    } else if (c.is(WHEELS)) {
      c.i++;
      out.wheels = wheelsArg(c);
    } else if (c.is(PREFER_WORD)) {
      // preferovaná strana meze: preferovat max | min | ne (EN prefer, DE bevorzugen)
      c.i++;
      if (c.is(KO.min) || c.is(KO.max)) {
        out.prefer = c.is(KO.min) ? "min" : "max";
        c.i++;
      } else if (c.is(PREFER_NONE)) {
        out.prefer = null;
        c.i++;
      } else throw new Error(tr("preferovat: min | max | ne – strana meze, u které má díl zůstat, když ho vazby neurčují"));
    } else throw new Error(tr("vazba „{0}“: neznámá úprava „{1}“ – hodnota=N | obráceně | potlačit | zapnout | smazat | název \"…\" | plocha a|b <plocha> (novou vazbu začněte druhem: kontakt, zarovnat, vystředit, souosost, vzdálenost, úhel, rovnoběžně, ukotvit)", ref.t, c.peek()!.t));
  }
  if (out.value === undefined && out.flip === undefined && out.suppress === undefined && !out.del && out.name === undefined && out.min === undefined && out.max === undefined && !out.face && out.prefer === undefined && !out.wheels) throw new Error(tr("vazba „{0}“: co s ní? hodnota=N | obráceně | potlačit | zapnout | smazat | název \"…\" | plocha a|b <plocha>", ref.t));
  return out;
}

/** sestava zrcadlit … tvar = zrcadlový díl (Q-U07, vlna 24) × poloha = kopie se zrcadlenou polohou (výchozí) */
const MIRROR_GEOM = W("tvar", "geometricky", "geometrie", "zrcadlový", "geometry", "shape", "geometrisch", "form");
const MIRROR_POS = W("poloha", "polohu", "position", "placement", "lage");
const LIMIT_WORD = W("mez", "limit", "grenze", "grenzwert");
/** preferovaná strana meze (vlna 22, bod 2) */
const PREFER_WORD = W("preferovat", "preference", "preferovaná", "prefer", "preferred", "bevorzugen", "bevorzugt");
const WHEELS = W("druh", "typ", "type", "kind", "art");
const WHEEL_WORDS: [Wheels, Set<string>][] = [
  ["external", W("vnější", "external", "outer", "aussen", "außen", "aussenverzahnung", "außenverzahnung")],
  ["internal", W("vnitřní", "internal", "inner", "innen", "innenverzahnung")],
  ["chain", W("řetěz", "řetězový", "chain", "kette")],
  ["belt", W("řemen", "řemenový", "belt", "riemen")],
  ["other", W("jiný", "jiné", "převodovka", "other", "any", "andere", "anderes")],
];
/** druh soukolí za slovem `druh` (KT28-15) */
function wheelsArg(c: Cur): Wheels {
  const hit = WHEEL_WORDS.find(([, w]) => c.is(w));
  if (!hit) throw new Error(tr("druh soukolí: vnější | vnitřní | řetěz | řemen | jiný (jiný = smysl otáčení nekontrolovat)"));
  c.i++;
  return hit[0];
}
const PREFER_NONE = W("ne", "žádná", "zadna", "vyp", "none", "no", "off", "keine", "nein", "aus");
const DIST_WORD = W("vzdálenosti", "vzdálenost", "distance", "abstand", "abstands");
const ANGLE_WORD = W("úhlu", "úhel", "angle", "winkel", "winkels");
const AND_WORD = W("a", "and", "und", "&");
const JOINT_WORD = W("joint", "kloub", "gelenk");
/** volby pokročilých vazeb */
const KO = {
  ratio: W("poměr", "převodový", "ratio", "übersetzung", "uebersetzung", "verhältnis", "verhaeltnis"),
  teeth: W("zuby", "zubů", "zubu", "teeth", "zähne", "zaehne", "zähnezahl"),
  pitch: W("stoupání", "pitch", "lead", "steigung"),
  travel: W("dráha", "posuv", "na-otáčku", "travel", "per-rev", "weg", "vorschub"),
  module: W("modul", "module", "modulus"),
  from: W("od", "from", "von"),
  to: W("do", "to", "bis"),
  min: W("min", "minimum"),
  max: W("max", "maximum"),
  left: W("levý", "levotočivý", "levotočivě", "left", "left-hand", "lh", "links", "linksgängig"),
  internal: W("vnitřní", "vnitřně", "stejně", "internal", "inner", "same", "innen", "innenverzahnung", "gleichsinnig"),
  about: W("rovina", "podle", "souměrnosti", "about", "mirror", "um", "bezüglich", "spiegelebene", "symmetrieebene"),
  pos: W("poloha", "position", "pos", "lage"),
};
/** vazby, které potřebují dvě plochy na jedné straně (Šířka: 2 plochy jazýčku a 2 stěny drážky; Drážka: 2 konce; Závěs: osa + dosedací rovina) */
const TWO_A = new Set<MateKind>(["width", "hinge"]);
const TWO_B = new Set<MateKind>(["width", "slot", "hinge"]);
const KIN_USE = () =>
  tr(
    "sestava vazba kolmo|tečně|shodně|symetricky|šířka|dráha|drážka|závěs|zámek|mez vzdálenosti|mez úhlu|ozubení|hřeben|šroub|vačka|kardan \"A\" <plocha|E5|V3> [2. plocha] \"B\" <plocha> [2. plocha] [rovina \"C\" <plocha>] [poměr N | zuby z1 z2 | stoupání P | dráha mm/ot | modul m zuby z] [min N] [max N] [poloha N] [obráceně|levý|vnitřní] [druh vnější|vnitřní|řetěz|řemen|jiný] [název \"…\"]",
  );

/** Pokročilá / mechanická vazba: komponenty, plochy (u Šířky / Drážky / Závěsu po dvou), rovina souměrnosti, poměr, stoupání, meze. */
function parseKinMate(c: Cur, kind: KinMateType): AsmCmd {
  const label = tr(MATE_LABEL[kind]);
  const a = compArg(c, tr("vazba {0}: chybí komponenta A – {1}", label, KIN_USE()));
  const out: Extract<AsmCmd, { k: "mate" }> = { k: "mate", kind, a, flip: false, center: false };
  if (kind !== "lock") {
    const fa = faceArg(c, TWO_A.has(kind), true);
    if (fa) out.faceA = fa;
    if (TWO_A.has(kind)) {
      const fa2 = faceArg(c, false, true);
      if (fa2) out.faceA2 = fa2;
    }
  }
  out.b = compArg(c, tr("vazba {0}: chybí cílová komponenta B – {1}", label, KIN_USE()));
  if (kind !== "lock") {
    const fb = faceArg(c, TWO_B.has(kind), true);
    if (fb) out.faceB = fb;
    if (TWO_B.has(kind)) {
      const fb2 = faceArg(c, false, true);
      if (fb2) out.faceB2 = fb2;
    }
  }
  const val = (what: string) => {
    c.i++;
    out.value = c.num(what);
  };
  while (!c.done) {
    const tk = c.peek()!;
    const rng = !tk.q ? /^([+-]?\d+(?:[.,]\d+)?)(?:\.\.|…)([+-]?\d+(?:[.,]\d+)?)$/.exec(tk.t) : null;
    if (rng) {
      c.i++;
      out.min = num(rng[1]);
      out.max = num(rng[2]);
    } else if (c.is(KO.about)) {
      c.i++;
      if (c.peek()?.q || (c.peek() && !isFaceWord(c.peek()))) out.c = compArg(c, tr("rovina souměrnosti: chybí komponenta"));
      const fc = faceArg(c, false, true);
      if (!fc) throw new Error(tr("rovina souměrnosti: zadejte rovinnou plochu (F12, +X…) – rovina \"Rám\" F3, nebo rovina F3 (plocha komponenty B)"));
      out.faceC = fc;
    } else if (c.is(O.value) || c.is(KO.ratio) || c.is(KO.pitch) || c.is(KO.travel)) val(tr("hodnota"));
    else if (c.is(KO.pos)) val(tr("poloha"));
    else if (c.is(KO.teeth)) {
      c.i++;
      const z1 = c.num(tr("zuby"));
      const z2 = isNum(c.peek()?.t ?? "") && !c.peek()!.q ? c.num(tr("zuby")) : undefined;
      if (!(z1 > 0) || (z2 !== undefined && !(z2 > 0))) throw new Error(tr("počet zubů musí být kladný"));
      if (kind === "rack") {
        if (out.value === undefined) throw new Error(tr("hřeben: zadejte „modul m zuby z“ (dráha na otáčku = π·m·z) nebo „dráha N“"));
        out.value = Math.PI * out.value * z1;
      } else if (z2 === undefined) throw new Error(tr("ozubení: zuby z1 z2 – počty zubů kola A a kola B"));
      else out.value = z2 / z1;
    } else if (c.is(KO.module)) {
      c.i++;
      out.value = c.num(tr("modul"));
      if (!c.is(KO.teeth)) throw new Error(tr("hřeben: za modulem čekám „zuby z“ (počet zubů pastorku)"));
    } else if (c.is(KO.min) || c.is(KO.from)) {
      c.i++;
      out.min = c.num(tr("min"));
      if (c.is(KO.to)) {
        c.i++;
        out.max = c.num(tr("max"));
      }
    } else if (c.is(KO.max) || c.is(KO.to)) {
      c.i++;
      out.max = c.num(tr("max"));
    } else if (kind === "gear" && c.is(WHEELS)) {
      c.i++;
      out.wheels = wheelsArg(c);
    } else if (c.is(O.flip) || c.is(KO.left) || c.is(KO.internal)) {
      c.i++;
      out.flip = true;
    } else if (c.is(O.name)) {
      c.i++;
      out.name = c.str(tr("název"));
    } else if (isNum(tk.t) && !tk.q && out.value === undefined) out.value = c.num(tr("hodnota"));
    else throw new Error(tr("vazba {0}: neznámá volba „{1}“ – {2}", label, tk.t, KIN_USE()));
  }
  if ((kind === "limitDistance" || kind === "limitAngle") && out.min === undefined && out.max === undefined) throw new Error(tr("vazba {0}: zadejte meze – min N max N (nebo od N do M, N..M)", label));
  if (out.min !== undefined && out.max !== undefined && out.min > out.max) throw new Error(tr("vazba {0}: min {1} je větší než max {2}", label, out.min, out.max));
  if ((kind === "gear" || kind === "screw" || kind === "rack") && out.value !== undefined && !(out.value > 0)) throw new Error(tr("vazba {0}: hodnota musí být kladná", label));
  return out;
}

/* ───────────────────────── čisté pomocné funkce ───────────────────────── */

export const kindLabel = (k: MateKind): string => (k === "center" ? "Vystředit" : MATE_LABEL[k]);

export { fmt };
export const pt = (v: Vec3, d = 2) => `[${v.map((x) => fmt(x, d)).join("; ")}]`;

/** Komponenta nejvyšší úrovně podle názvu (bez ohledu na velikost písmen a diakritiku) nebo pořadí `#3`; chyba vyjmenuje komponenty. */
export function findComp(doc: CadDoc, ref: string): AsmComponent {
  const comps = doc.components ?? [];
  const list = () => comps.map((c, i) => `#${i + 1} ${c.name}${c.alias ? ` [${c.alias}]` : ""}`).join(", ") || tr("žádné");
  const n = /^#(\d+)$/.exec(ref.trim());
  if (n) {
    const c = comps[Number(n[1]) - 1];
    if (!c) throw new Error(tr("komponenta {0} v sestavě není – komponenty: {1}", ref, list()));
    return c;
  }
  // přezdívka instance (vložit … jako "K48") má přednost před názvem – je jednoznačná
  const byAlias = comps.filter((c) => c.alias && fold(c.alias) === fold(ref.trim()));
  const exact = comps.filter((c) => c.name === ref);
  const hits = exact.length ? exact : comps.filter((c) => fold(c.name) === fold(ref));
  if (byAlias.length === 1) {
    // přezdívka i název jiné komponenty (vložený díl se jmenuje jako přezdívka) – nevybírat potichu
    const other = hits.filter((c) => c.id !== byAlias[0].id);
    if (other.length) throw new Error(tr("„{0}“ je přezdívka #{1} i název {2} – zadejte pořadím: {3}", ref, comps.indexOf(byAlias[0]) + 1, other.map((c) => `#${comps.indexOf(c) + 1}`).join(", "), [byAlias[0], ...other].map((c) => `#${comps.indexOf(c) + 1}`).join(", ")));
    return byAlias[0];
  }
  if (hits.length === 1) return hits[0];
  if (hits.length > 1) throw new Error(tr("„{0}“ je v sestavě {1}× – zadejte pořadí: {2}", ref, hits.length, hits.map((c) => `#${comps.indexOf(c) + 1}${c.alias ? ` (${c.alias})` : ""}`).join(", ")));
  throw new Error(tr("komponenta „{0}“ v sestavě není – komponenty: {1}", ref, list()));
}

/**
 * Proč přezdívku `alias` nejde dát komponentě `selfId` (null = jde): prázdná, začíná „#“ (pořadí), má ji jiná komponenta, nebo je
 * názvem jiné komponenty (odkaz by nebyl jednoznačný).
 */
export function aliasProblem(doc: CadDoc, alias: string, selfId?: string): string | null {
  const a = alias.trim();
  if (!a) return tr("přezdívka nesmí být prázdná");
  if (a.startsWith("#")) return tr("přezdívka nesmí začínat „#“ (to je pořadí komponenty) – např. jako \"K48\"");
  const comps = (doc.components ?? []).filter((c) => c.id !== selfId);
  const i = comps.findIndex((c) => c.alias && fold(c.alias) === fold(a));
  if (i >= 0) return tr("přezdívku „{0}“ už má komponenta „{1}“ – zvolte jinou", a, comps[i].name);
  const n = comps.find((c) => fold(c.name) === fold(a));
  if (n) return tr("„{0}“ je název jiné komponenty – přezdívka musí být jednoznačná", a);
  return null;
}
/** Proč název `name` nejde dát komponentě `selfId` (null = jde): je přezdívkou jiné komponenty – odkaz názvem by vedl na ni. */
export function renameProblem(doc: CadDoc, name: string, selfId?: string): string | null {
  const comps = doc.components ?? [];
  const o = comps.find((c) => c.id !== selfId && c.alias && fold(c.alias) === fold(name.trim()));
  return o ? tr("„{0}“ je přezdívka komponenty #{1} {2} – název musí být jiný (nebo nejdřív změňte přezdívku)", name.trim(), comps.indexOf(o) + 1, o.name) : null;
}
/** Volby nové komponenty z příkazu `vložit … [ukotvit] [jako "K48"]` (s kontrolou přezdívky). */
export function insertExtras(doc: CadDoc, op: { fixed: boolean; alias?: string }): Partial<AsmComponent> {
  if (op.alias !== undefined) {
    const p = aliasProblem(doc, op.alias);
    if (p) throw new Error(tr("vložit: {0}", p));
  }
  return { ...(op.fixed ? { fixed: true } : {}), ...(op.alias?.trim() ? { alias: op.alias.trim() } : {}) };
}
/** dovětek hlášky „✓ komponenta … vložena do sestavy“: „ (ukotvená) · přezdívka „K48““ */
export const insertNote = (op: { fixed: boolean; alias?: string }) => `${op.fixed ? tr(" (ukotvená)") : ""}${op.alias?.trim() ? tr(" · přezdívka „{0}“", op.alias.trim()) : ""}`;

/** Řádek seznamu ploch komponenty ve světových souřadnicích sestavy (`leafId` = list – díl; `part` = cesta dílu uvnitř podsestavy). */
export type CompFaceRow = FaceRow & { leafId: string; part?: string; /** `part` bez pořadí stejných dílů („Kostka“ u „Kostka#2“) */ base?: string; /** přezdívky dílu a vnořených podsestav nad ním */ aliases?: string[] };

/** Odkaz na plochu ve výpisu i ve vazbě: `F12`, u dílu v podsestavě `F3@Díl`. */
export const faceRefText = (r: CompFaceRow) => `F${r.face + 1}${r.part ? `@${r.part.split(" › ").pop()}` : ""}`;
const kindText = (r: FaceRow) => (r.kind === "plane" ? tr("rovinná") : r.cone ? tr("kuželová") : r.turned ? tr("rotační") : `${tr("válcová")} Ø${fmt((r.radius ?? 0) * 2)}`);
/** Krátký popis plochy (do hlášek): „F3 válcová Ø10“, „F1 rovinná +Z“. */
export const faceShort = (r: CompFaceRow) => `${faceRefText(r)} ${kindText(r)}${r.kind === "plane" ? ` ${dirLabel(r.normal)}` : ""}`;

/** Řádek výpisu `sestava plochy`: číslo, druh, normála / osa, střed, plocha / délka. */
export function faceLine(r: CompFaceRow): string {
  const head = `${r.part ? `${r.part} › ` : ""}${faceRefText(r)}`;
  if (r.kind === "plane") return `${head} · ${tr("rovinná")} · ${tr("normála {0}", dirLabel(r.normal))} · ${tr("střed {0}", pt(r.origin))}${r.area != null ? ` · ${fmt(r.area, 1)} mm²` : ""}`;
  return `${head} · ${kindText(r)} · ${tr("osa {0}", axisLabel(r.normal))} · ${tr("střed osy {0}", pt(r.origin))} · ${tr("délka {0} mm", fmt(r.length ?? 0))}`;
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unitOf = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** `@Díl` za plochou: název dílu v podsestavě (u stejných i s pořadím „Kostka#2“), nebo celá cesta „Podsestava › Díl“ */
export const leafMatch = (r: { part?: string; base?: string; aliases?: string[] }, leaf: string): boolean => [r.part, r.base, ...(r.aliases ?? [])].some((p) => fold(p?.split(" › ").pop() ?? "") === fold(leaf) || fold(p ?? "") === fold(leaf));

/** díly podsestavy do hlášky „nemá díl …“: názvy s přezdívkou v hranaté závorce, nejvýš 12 */
export function leafOffer(rows: readonly { part?: string; aliases?: string[] }[]): string {
  const names = [...new Set(rows.map((r) => (r.part ? `${r.part.split(" › ").pop()}${r.aliases?.length ? ` [${r.aliases[r.aliases.length - 1]}]` : ""}` : "")).filter(Boolean))];
  return names.length ? tr("díly podsestavy: {0}", names.slice(0, 12).join(", ") + (names.length > 12 ? tr(" … (celkem {0})", names.length) : "")) : tr("není to podsestava, „@“ vynech");
}

/**
 * Výběr plochy podle čísla nebo pravidla. `need` = druh, který vazba potřebuje (Souosost / šroub válcovou, ostatní rovinnou).
 * Pravidlo: `+Z|-X…|horní|spodní` = rovinná plocha s touto normálou (válcová s osou v tomto směru), `válcová|rovinná` = druh,
 * `Ø8` / `R4` = průměr / poloměr válce, `největší|nejmenší` = podle velikosti. Zbude-li víc ploch, vezme se krajní ve směru
 * pravidla (u `horní` nejvyšší), jinak největší. Chyba vyjmenuje plochy, které by šly použít.
 */
export function pickFace(spec: FaceSpec | undefined, rows: CompFaceRow[], need: "plane" | "cylinder" | null, compName: string, what = ""): { row: CompFaceRow; note?: string } {
  /** nabídka ploch do chybové hlášky: „válcové plochy: F4 válcová Ø16, F2 válcová Ø10“ */
  const offer = (list: CompFaceRow[]) => {
    const l = sortFaceRows(list.filter((r) => !need || r.kind === need));
    const text = l.length ? l.slice(0, 12).map(faceShort).join(", ") + (l.length > 12 ? tr(" … (celkem {0})", l.length) : "") : tr("žádné");
    return need === "cylinder" ? tr("válcové plochy: {0}", text) : need === "plane" ? tr("rovinné plochy: {0}", text) : tr("plochy: {0}", text);
  };
  if (!spec) {
    const cands = rows.filter((r) => !need || r.kind === need);
    if (need === "cylinder" && cands.length === 1) return { row: cands[0] };
    throw new Error(tr("{0}chybí plocha komponenty „{1}“ – zadejte F-číslo (sestava plochy \"{1}\") nebo pravidlo (+Z, horní, největší, válcová Ø8); {2}", what, compName, offer(rows)));
  }
  if (spec.index !== undefined) {
    const hit = rows.filter((r) => r.face === spec.index && (!spec.leaf || leafMatch(r, spec.leaf)));
    if (!hit.length) throw new Error(tr("{0}komponenta „{1}“ nemá plochu {2}, kterou by vazba uměla použít – {3}", what, compName, spec.raw, offer(rows)));
    if (hit.length > 1) throw new Error(tr("{0}plocha {1} je ve více dílech podsestavy „{2}“ – upřesněte díl: {3}", what, spec.raw, compName, hit.map(faceRefText).join(", ")));
    if (need && hit[0].kind !== need) throw new Error(tr("{0}plocha {1} komponenty „{2}“ je {3} – vazba potřebuje {4} plochu; {5}", what, spec.raw, compName, kindText(hit[0]), need === "cylinder" ? tr("válcovou") : tr("rovinnou"), offer(rows)));
    return { row: hit[0] };
  }
  let list = spec.leaf ? rows.filter((r) => leafMatch(r, spec.leaf!)) : rows;
  if (spec.leaf && !list.length) throw new Error(tr("{0}komponenta „{1}“ nemá díl „{2}“ – plocha dílu v podsestavě: +Z@\"Název dílu\"", what, compName, spec.leaf) + "; " + leafOffer(rows));
  let order: "largest" | "smallest" | null = null;
  let side: Vec3 | null = null;
  for (const w of spec.rule) {
    if (F_PLANE.has(w)) {
      if (need === "cylinder") throw new Error(tr("{0}„{1}“: vazba potřebuje válcovou plochu, ne rovinnou", what, spec.raw));
      list = list.filter((r) => r.kind === "plane");
    } else if (F_CYL.has(w)) {
      if (need === "plane") throw new Error(tr("{0}„{1}“: vazba potřebuje rovinnou plochu, ne válcovou", what, spec.raw));
      list = list.filter((r) => r.kind === "cylinder" && (/^ku|^cone|^conical|^kegel|^konisch/.test(w) ? !!r.cone : true));
    } else if (SIDE[w]) {
      side = SIDE[w];
      const s = side;
      list = list.filter((r) => (r.kind === "plane" ? dot(unitOf(r.normal), s) > 0.999 : Math.abs(dot(unitOf(r.normal), s)) > 0.999));
    } else if (F_LARGEST.has(w)) order = "largest";
    else if (F_SMALLEST.has(w)) order = "smallest";
  }
  if (spec.diameter !== undefined || spec.radius !== undefined) {
    const d = spec.diameter ?? 2 * spec.radius!;
    list = list.filter((r) => r.kind === "cylinder" && !r.cone && !r.turned && Math.abs(2 * (r.radius ?? 0) - d) <= Math.max(0.05, d * 0.005));
    // LT28-19: přesný průměr má přednost před blízkým – „Ø69,8“ je píst, ne oko Ø70 na témž díle
    const exact = list.filter((r) => Math.abs(2 * (r.radius ?? 0) - d) <= 0.005);
    if (exact.length) list = exact;
  }
  if (need) list = list.filter((r) => r.kind === need);
  if (!list.length) throw new Error(tr("{0}komponenta „{1}“: žádná {2} plocha neodpovídá „{3}“ – {4}", what, compName, need === "cylinder" ? tr("válcová") : need === "plane" ? tr("rovinná") : tr("použitelná"), spec.raw, offer(rows)));
  let row: CompFaceRow;
  if (order) {
    const s = sortFaceRows(list);
    row = order === "largest" ? s[0] : s[s.length - 1];
  } else if (side) {
    const s = side;
    row = [...list].sort((a, b) => dot(b.origin, s) - dot(a.origin, s) || a.face - b.face)[0];
  } else row = sortFaceRows(list)[0];
  return { row, ...(list.length > 1 ? { note: tr("{0} z {1} vyhovujících", faceRefText(row), list.length) } : {}) };
}

const STATUS_TEXT = (s: MateStatus | undefined): string => (s === "ok" ? "ok" : s === "conflict" ? tr("konflikt") : s === "missing" ? tr("chybí plocha") : s === "suppressed" ? tr("potlačeno") : s === "lost" ? tr("ztracená reference") : tr("nepřepočteno"));

/* ── ztracené reference vazeb (vlna 22, bod 20 – cad/mate-remap.ts) ── */
/** „F3“ / „E2“ / „V1“ – entita odkazu vazby */
export const refEntText = (r: MateRef): string => `${r.ent === "edge" ? "E" : r.ent === "vertex" ? "V" : "F"}${r.face + 1}`;
const LOST_KIND: Record<string, string> = { plane: "rovinná", cylinder: "válcová", cone: "kuželová", turned: "rotační", sphere: "kulová", line: "hrana – úsečka", circle: "hrana – kružnice", curve: "hrana – křivka", point: "vrchol" };
/** Otisk ztracené entity (souřadnice dílu): „rovinná +Z · střed [10; 20; 5] · 800 mm²“. */
export function lostPrintText(p: LostRef): string {
  if (p.why === "unknown") return tr("původní geometrie neznámá");
  const kind = tr(LOST_KIND[p.kind] ?? "plocha");
  const parts = [p.kind === "plane" ? `${kind} ${dirLabel(p.normal)}` : p.kind === "cylinder" || p.kind === "cone" ? `${kind} Ø${fmt((p.radius ?? 0) * 2)} · ${tr("osa {0}", axisLabel(p.normal))}` : p.kind === "circle" || p.kind === "sphere" ? `${kind} R${fmt(p.radius ?? 0)}` : kind];
  parts.push(p.kind === "line" && p.pts?.length === 2 ? `${pt(p.pts[0])}–${pt(p.pts[1])}` : tr("střed {0}", pt(p.origin)));
  if (p.area !== undefined && (p.kind === "plane" || p.kind === "cylinder" || p.kind === "cone")) parts.push(`${fmt(p.area, 1)} mm²`);
  return parts.join(" · ");
}
const LOST_WHY: Record<LostRef["why"], string> = {
  none: "po úpravě dílu neexistuje",
  ambiguous: "po úpravě dílu odpovídá více plochám – nejde jednoznačně určit",
  unknown: "po úpravě dílu nejde ověřit (původní geometrie není k dispozici)",
  gone: "díl v podsestavě už není",
};
/** Strany vazby se ztracenou referencí: „B F3 dílu „Deska A“ (rovinná +Z · střed [10; 20; 5] · 800 mm²) po úpravě dílu neexistuje“. */
export function lostRefsText(doc: CadDoc, m: Partial<Record<"a" | "b" | "c" | "d", MateRef>>): string {
  const comp = (id: string) => doc.components?.find((x) => x.id === id)?.name ?? "?";
  return (["a", "b", "c", "d"] as const)
    .filter((k) => m[k]?.lost)
    .map((k) => {
      const r = m[k]!;
      const part = r.leaf ? leafNames(doc, r.leaf.split("/")) : comp(r.compId);
      return tr("{0} {1} dílu „{2}“ ({3}) {4}", k.toUpperCase(), refEntText(r), part, lostPrintText(r.lost!), tr(LOST_WHY[r.lost!.why]));
    })
    .join("; ");
}
/** názvy komponent na cestě listu podsestavy („Podsestava › Díl“) */
function leafNames(doc: CadDoc, path: string[]): string {
  const out: string[] = [];
  let comps = doc.components ?? [];
  for (const id of path) {
    const c = comps.find((x) => x.id === id);
    if (!c) break;
    out.push(c.name);
    comps = c.source.kind === "asm" ? (c.source.doc.components ?? []) : [];
  }
  return out.join(" › ") || "?";
}
/** Argumenty kódu `mate.lost` (engine/codes.ts) pro vazbu `m`: číslo + text vazby, ztracené strany, oprava (nový výběr / smazání). */
/**
 * Pružina se ztracenou dosedací plochou (vlna 22, bod 20 – kolo 4): „„Pružina“ „Deska A“ F3 → „Přidržovač“ F5 – ztracená reference:
 * A F3 dílu „Deska A“ (otisk) po úpravě dílu neexistuje – sestava pružina … | … odebrat“ – řádek výpisu vazeb a text ✗ mate.lost.
 */
export function springLostDetail(doc: CadDoc, c: AsmComponent): string {
  const s = c.spring!;
  const name = (id: string) => doc.components?.find((x) => x.id === id)?.name ?? "?";
  return tr("pružina „{0}“ „{1}“ {2} → „{3}“ {4} – {5}: {6} – {7}", c.name, name(s.a.compId), refEntText(s.a), name(s.b.compId), refEntText(s.b), STATUS_TEXT("lost"), lostRefsText(doc, { a: s.a, b: s.b }), springFixCmd(doc, c));
}

export function mateLostArgs(doc: CadDoc, m: Mate): [string, string, string] {
  const no = (doc.mates ?? []).indexOf(m) + 1;
  const side = (["a", "b", "c", "d"] as const).find((k) => m[k]?.lost) ?? "a";
  // ztracená hrana / vrchol: oprava číslem téže entity (E… / V…) – v aplikaci „Vybrat hranu / vrchol znovu“ v seznamu vazeb
  const ent = m[side]?.ent;
  const fix =
    ent === "edge"
      ? tr("vyberte hranu znovu (sestava vazba {0} plocha {1} E…), nebo vazbu smažte (sestava vazba {0} smazat)", no, side)
      : ent === "vertex"
        ? tr("vyberte vrchol znovu (sestava vazba {0} plocha {1} V…), nebo vazbu smažte (sestava vazba {0} smazat)", no, side)
        : tr("vyberte plochu znovu (sestava vazba {0} plocha {1} …), nebo vazbu smažte (sestava vazba {0} smazat)", no, side);
  return [`${no} ${mateText(doc, m)}`, lostRefsText(doc, m), fix];
}

/** Souhrn vazeb: „3 (2 ok, 1 konflikt)“. */
export function matesSummary(doc: CadDoc, status?: Record<string, MateStatus>): string {
  const mates = doc.mates ?? [];
  if (!mates.length) return "0";
  if (!status) return tr("{0} (stav se přepočítá)", mates.length);
  const c: Record<string, number> = {};
  for (const m of mates) {
    const s = status[m.id] ?? (m.suppressed ? "suppressed" : undefined);
    const k = STATUS_TEXT(s);
    c[k] = (c[k] ?? 0) + 1;
  }
  return `${mates.length} (${Object.entries(c).map(([k, n]) => `${n} ${k}`).join(", ")})`;
}

/** Text vazby: „Souosost „Čep“ F3 → „Deska“ F7 · 5 mm · obráceně“. */
export function mateText(doc: CadDoc, m: Mate): string {
  // název v uvozovkách s přezdívkou instance („S“ [K50]) – vazba dvou stejně pojmenovaných instancí jde rozlišit
  const comp = (id: string) => doc.components?.find((x) => x.id === id);
  const alias = (id: string) => (comp(id)?.alias ? ` [${comp(id)!.alias}]` : "");
  const name = (id: string) => `„${comp(id)?.name ?? "?"}“${alias(id)}`;
  const face = (r: Mate["a"]) => (r.face >= 0 ? ` ${r.ent === "edge" ? "E" : r.ent === "vertex" ? "V" : "F"}${r.face + 1}` : r.radius ? ` R${fmt(r.radius)}` : "");
  const label = m.name ?? (m.type === "mate" && m.center ? tr("Vystředit") : tr(MATE_LABEL[m.type]));
  const parts = [m.type === "fixed" ? `${label} ${name(m.a.compId)}` : `${label} ${name(m.a.compId)}${face(m.a)}${m.c && m.type !== "symmetric" && m.c.compId === m.a.compId ? `+${face(m.c).trim()}` : ""} → ${name(m.b.compId)}${face(m.b)}${m.d ? `+${face(m.d).trim()}` : ""}${m.c && m.type === "slot" ? `+${face(m.c).trim()}` : ""}`];
  if (m.type === "distance") parts.push(`${fmt(m.value ?? 0)} mm`);
  if (m.type === "angle") parts.push(`${fmt(m.value ?? 0)}°`);
  parts.push(...kinMateParts(m, (r) => `${alias(r.compId)}${face(r)}`, (id) => comp(id)?.name ?? "?"));
  if (m.flip) parts.push(m.type === "screw" ? tr("levý závit") : m.type === "gear" ? tr("stejný smysl otáčení") : m.type === "tangent" ? tr("vnitřní dotyk") : tr("obráceně"));
  if (m.prefer) parts.push(m.prefer === "max" ? tr("preferuje max") : tr("preferuje min")); // vlna 22, bod 2
  if (m.suppressed) parts.push(tr("potlačeno"));
  return parts.join(" · ");
}

/** slovo druhu soukolí tak, jak se zadává (KT28-15) */
const wheelsWord = (w: Wheels): string => ({ external: tr("vnější"), internal: tr("vnitřní"), chain: tr("řetěz"), belt: tr("řemen"), other: tr("jiný") })[w];
/** Hodnoty pokročilé vazby do textu: poměr, stoupání, dráha na otáčku, meze, poloha v drážce, rovina souměrnosti. */
function kinMateParts(m: Mate, face: (r: Mate["a"]) => string, name: (id: string) => string): string[] {
  switch (m.type) {
    case "gear":
      return [tr("poměr {0}", fmt(m.value ?? 1, 4)), ...(m.wheels ? [tr("druh: {0}", wheelsWord(m.wheels))] : [])];
    case "screw":
      return [tr("stoupání {0} mm", fmt(m.value ?? 0, 4))];
    case "rack":
      return [tr("{0} mm/ot", fmt(m.value ?? 0, 4))];
    case "slot":
      return m.value !== undefined ? [tr("poloha {0} mm", fmt(m.value))] : [];
    case "symmetric":
      return m.c ? [tr("rovina „{0}“{1}", name(m.c.compId), face(m.c))] : [];
    case "limitDistance":
    case "limitAngle":
      return [`⟨${m.min !== undefined ? fmt(m.min) : "−∞"}; ${m.max !== undefined ? fmt(m.max) : "∞"}⟩${m.type === "limitAngle" ? "°" : " mm"}`];
    default:
      return [];
  }
}

/** Výpis vazeb (`sestava vazby`): číslo, druh, komponenty a plochy, hodnota, stav. */
export function mateLines(doc: CadDoc, status?: Record<string, MateStatus>): string[] {
  const mates = doc.mates ?? [];
  // dosedací plochy pružin jsou reference jako strany vazeb: ztracená se ve výpisu vazeb ukáže vždy (kolo 4, spring-lost.ts)
  const lostSprings = lostSpringComps(doc);
  const out = [tr("Vazby sestavy „{0}“: {1}", doc.name, matesSummary(doc, status)) + (lostSprings.length ? tr(" · pružiny se ztracenou dosedací plochou: {0}", lostSprings.length) : "")];
  // ztracená reference je vlastnost dokumentu (ne výsledek řešení): vždy „ztracená reference“ s otiskem a opravou
  mates.forEach((m, i) => out.push(` ${i + 1}. ${mateText(doc, m)} – ${mateLost(m) ? `${STATUS_TEXT("lost")}: ${lostRefsText(doc, m)} – ${tr("sestava vazba {0} plocha {1} <plocha> | smazat", i + 1, lostSides(m)[0])}` : STATUS_TEXT(status?.[m.id] ?? (m.suppressed ? "suppressed" : undefined))}`));
  if (!mates.length) out.push(tr(" (žádné – sestava vazba kontakt|souosost … \"A\" <plocha> \"B\" <plocha>)"));
  for (const c of lostSprings) out.push(` ${springLostDetail(doc, c)}`);
  return out;
}

/** Vazba podle čísla (pořadí ve výpisu) nebo názvu / druhu; chyba vyjmenuje vazby. */
export function findMate(doc: CadDoc, ref: string): Mate {
  const mates = doc.mates ?? [];
  const list = () => mates.map((m, i) => `${i + 1}. ${m.name ?? tr(MATE_LABEL[m.type])}`).join(", ") || tr("žádné");
  if (/^#?\d+$/.test(ref)) {
    const m = mates[Number(ref.replace("#", "")) - 1];
    if (!m) throw new Error(tr("vazba {0} v sestavě není – vazby: {1}", ref, list()));
    return m;
  }
  const f = fold(ref);
  const named = mates.filter((m) => m.name && fold(m.name) === f);
  const hits = named.length ? named : mates.filter((m) => !m.name && (fold(tr(MATE_LABEL[m.type])) === f || fold(MATE_LABEL[m.type]) === f));
  if (hits.length === 1) return hits[0];
  if (hits.length > 1) throw new Error(tr("vazba „{0}“ je v sestavě {1}× – zadejte číslo: {2}", ref, hits.length, hits.map((m) => mates.indexOf(m) + 1).join(", ")));
  throw new Error(tr("vazba „{0}“ v sestavě není – vazby: {1}", ref, list()));
}

const srcText = (c: AsmComponent) => (c.source.kind === "asm" ? tr("podsestava ({0} ks)", c.source.doc.components?.length ?? 0) : c.source.kind === "file" ? tr("soubor {0}", c.source.format.toUpperCase()) : tr("díl"));
const rotText = (r: Vec3) => (r.some((x) => Math.abs(x) > 1e-9) ? ` ∠${pt(r)}` : "");
const isFixed = (doc: CadDoc, c: AsmComponent) => !!c.fixed || (doc.mates ?? []).some((m) => m.type === "fixed" && m.a.compId === c.id && !m.suppressed);

/** Výpis komponent (`sestava`): pořadí, název, druh, poloha, natočení, ukotvení, viditelnost. */
export function componentLines(doc: CadDoc, status?: Record<string, MateStatus>): string[] {
  const comps = doc.components ?? [];
  const out = [tr("Sestava „{0}“: komponent {1} · vazby {2}", doc.name, comps.length, matesSummary(doc, status))];
  comps.forEach((c, i) => {
    // druh položky kusovníku: normálie / nakupovaný vždy, vyráběný jen zadaný ručně (bom-model.ts, bod 19)
    const sp = c.source.kind === "asm" ? null : supplyOf(c);
    const kind = sp && (sp.kind !== "make" || sp.explicit) ? tr("druh {0}", supplyWord(sp.kind)) + (sp.catalog ? ` · ${tr("katalog {0}", sp.catalog)}` : "") + (sp.vendor ? ` · ${tr("výrobce {0}", sp.vendor)}` : "") : "";
    const flags = [isFixed(doc, c) ? tr("ukotvená ⚓") : "", c.hidden ? tr("skrytá") : "", c.number ? tr("č. {0}", c.number) : "", c.group ? tr("skupina {0}", c.group) : "", kind].filter(Boolean);
    out.push(` #${i + 1} ${c.name}${c.alias ? ` [${c.alias}]` : ""} · ${srcText(c)} · ${tr("poloha {0}", pt(c.placement.position))}${rotText(c.placement.rotation) ? ` · ${tr("natočení {0}", pt(c.placement.rotation))}` : ""}${flags.length ? ` · ${flags.join(" · ")}` : ""}`);
  });
  if (!comps.length) out.push(tr(" (prázdná – vložit \"díl\" · normálie M8x30 · rám formy)"));
  return out;
}

/** „⚠ vazba 2 Drážka … v konfliktu: <důvod> – sestava vazba 2 potlačit | smazat“ – stav, kontrola sestavy, načtení */
export const mateConflictLine = (c: { no: number; mate: string; why: string }) => tr("⚠ vazba {0} {1} v konfliktu: {2} – sestava vazba {0} potlačit | smazat", c.no, c.mate, c.why);

/** Řádky stavu sestavy pro `docStatusText`: komponenty s polohou (⚓ = ukotvená) a souhrn vazeb. */
export function asmStatusLines(doc: CadDoc, status?: Record<string, MateStatus>, matesStale = false, springs?: SpringCheck, conflicts: readonly { no: number; mate: string; why: string }[] = []): string[] {
  const links = chainLinks(doc); // KT28-18: články řetězu jedním řádkem
  const comps = (doc.components ?? []).filter((c) => !links.has(c.id));
  const MAX = 60;
  const items = comps.slice(0, MAX).map((c) => `${c.name}${c.alias ? ` [${c.alias}]` : ""} ${pt(c.placement.position)}${rotText(c.placement.rotation)}${isFixed(doc, c) ? " ⚓" : ""}${c.hidden ? tr(" (skrytá)") : ""}${c.source.kind === "asm" ? tr(" (podsestava)") : ""}`);
  const out = [tr("Komponenty: {0}", items.join(" · ") || tr("žádné")) + (comps.length > MAX ? tr(" … a dalších {0} (sestava)", comps.length - MAX) : "")];
  if (doc.chains?.length) out.push(...chainLines(doc));
  // stav vazeb pro jiné polohy, než má dokument (přepočet by komponenty posunul) – nikdy mlčky „ok“ (engine/result-key.ts)
  if (doc.mates?.length) out.push(tr("Vazby: {0}", matesSummary(doc, status)) + (matesStale ? ` – ${tr("NEPLATÍ pro polohy v dokumentu: stav je až po přepočtu vazeb, který by komponenty posunul (sestava vazby)")}` : ""));
  // vazba v konfliktu s důvodem – jako výpis `sestava vazby` (VER6-SLOT-NACTENI): nikdy jen „1 konflikt“ bez proč
  for (const c of conflicts) out.push(` ${mateConflictLine(c)}`);
  const sp = springStatusLine(doc, springs); // pružiny: délka (z ploch / uložená), L0, Ln, síla, ✓/⚠/✗ (vlna 22, bod 7)
  if (sp) out.push(sp);
  const ms = doc.motion;
  if (ms?.motors.length) out.push(tr("Pohybová studie: motorů {0} · kroků {1} · {2} s{3} – pohyb stav", ms.motors.length, ms.steps, fmt(ms.duration, 3), ms.collisions ? tr(" · kolize") : ""));
  return out;
}

/** Materiál a hmotnost dílu do kusovníku – jedna funkce pro text, CLI i aplikaci (bom-model.ts, vlna 22 bod 22g/19). */
export { bomPartInfo } from "./bom-model";

/**
 * Kusovník jako textová tabulka (do protokolu). Plochý kusovník s více druhy položek je v oddílech (Vyráběné díly /
 * Normálie / Nakupované díly – bom-model.ts); nakupovaná položka bez čísla ukáže katalogové číslo, výrobce v závorce.
 */
export function bomText(rows: BomRow[], docName: string, structured: boolean): string {
  const qty = rows.filter((r) => !structured || (r.level ?? 0) === 0).reduce((s, r) => s + r.qty, 0);
  const leafRows = structured ? rows.filter((r) => !r.assembly) : rows;
  const total = structured ? rows.filter((r) => (r.level ?? 0) === 0).reduce((s, r) => s + (r.massKg ?? 0) * r.qty, 0) : leafRows.reduce((s, r) => s + (r.massKg ?? 0) * r.qty, 0);
  // řádky bez hmotnosti (nepostavený díl, materiál s neznámou hustotou): součet je NEÚPLNÝ, ne „celkem“ (MG27-04)
  const none = (structured ? rows.filter((r) => (r.level ?? 0) === 0) : leafRows).filter((r) => r.massKg == null);
  const head = tr("Kusovník „{0}“ ({1}): položek {2}, kusů {3}, hmotnost Σ {4} kg{5}", docName, structured ? tr("strukturovaný") : tr("plochý"), rows.length, qty, fmt(total, 3), none.length ? tr(" – NEÚPLNÁ, bez známé hmotnosti: {0}", `${none.slice(0, 5).map((r) => `„${r.name}“`).join(", ")}${none.length > 5 ? ` + ${none.length - 5}` : ""}`) : "");
  const lines = [head, tr("Poz. | Název | Číslo / norma | Ks | Materiál | kg/ks")];
  // RPL-N-BOM-STRUKT: díly podsestavy „└ “ pod jejím řádkem – kusy na 1 ks podsestavy, hmotnost už v řádku podsestavy
  const tree = structured && rows.some((r) => (r.level ?? 0) > 0);
  if (tree) lines.splice(1, 0, tr("└ = díl podsestavy (pozice podsestavy ve sloupci CSV „Nadřazená pozice“): kusy na 1 ks podsestavy, hmotnost je zahrnutá v řádku podsestavy"));
  const sections = !structured && kindsIn(rows).length > 1;
  let cur: SupplyKind | undefined;
  for (const r of rows) {
    if (sections && (r.kind ?? "make") !== cur) {
      cur = r.kind ?? "make";
      lines.push(`— ${supplySection(cur)} —`);
    }
    const number = r.number ?? r.catalog ?? "";
    lines.push(`${"  ".repeat(r.level ?? 0)}${r.pos} | ${r.level ? `${"· ".repeat(r.level - 1)}└ ` : ""}${r.name}${r.vendor ? ` (${r.vendor})` : ""} | ${number} | ${r.qty} | ${r.material ?? ""} | ${r.massKg != null ? fmt(r.massKg, 3) : "–"}`);
  }
  return lines.join("\n");
}

/**
 * Upozornění kusovníku jako řádky ⚠ (kód `bom.make-incomplete`): vyráběné díly bez čísla výkresu a bez označení materiálu.
 * Prázdný seznam = nic nechybí v TĚCHTO řádcích – kusovník nic dalšího netvrdí (výkresy hlídá `docSupply`).
 */
export function bomWarnings(rows: BomRow[], hints?: ReadonlyMap<string, StaleHint>, gui = false): string[] {
  const n = bomNotes(rows);
  const out: string[] = [];
  // údaj, který má díl v záložce, ale kopie v sestavě je starší: neradit „v dílu“, ale obnovit kopii (bod 22g, kolo 6)
  const num = (x: string) => hints?.get(x)?.number;
  const mat = (x: string) => hints?.get(x)?.material;
  const noNumber = n.noNumber.filter((x) => !num(x));
  const noMaterial = n.noMaterial.filter((x) => !mat(x));
  // B10d / Q-X7 (U7): v GUI hláška nabídne cestu myší (panel, nabídka), textový příkaz jen v konzoli a CLI
  if (noNumber.length)
    out.push(
      gui
        ? tr("vyráběné díly bez čísla výkresu: {0} – doplňte pole „Číslo / norma“ v panelu komponenty (klik na díl v modelu nebo ve stromu), nebo číslo v razítku výkresu dílu", noNumber.join(", "))
        : tr("vyráběné díly bez čísla výkresu: {0} – číslo: číslo \"…\" v dílu, nebo sestava komponenta \"…\" číslo \"…\"", noNumber.join(", ")),
    );
  if (noMaterial.length)
    out.push(
      gui
        ? tr("vyráběné díly bez označení materiálu (jen třída): {0} – v dílu zvolte materiál s označením (Analýza › Hmotnost › Materiál)", noMaterial.join(", "))
        : tr("vyráběné díly bez označení materiálu (jen třída): {0} – materiál 1.2379 v dílu", noMaterial.join(", ")),
    );
  for (const x of [...new Set([...n.noNumber.filter(num), ...n.noMaterial.filter(mat)])]) {
    const h = hints!.get(x)!;
    const what = [n.noNumber.includes(x) && h.number ? tr("číslo {0}", h.number) : "", n.noMaterial.includes(x) && h.material ? tr("materiál {0}", h.material) : ""].filter(Boolean).join(", ");
    out.push(gui ? tr("{0}: v kusovníku chybí {1} – díl v záložce je má, kopie v sestavě je starší: tlačítko „Obnovit z dílů“ níže", x, what) : tr("{0}: v kusovníku chybí {1} – díl v záložce je má, kopie v sestavě je starší: sestava obnovit {2}", x, what, h.ref));
  }
  return out;
}

/** Otevřená záložka dokumentu (výpis `záložky`, `window.mcad.tabs()`). */
export type TabInfo = { id: string; title: string; kind: "part" | "assembly" | "drawing" | "draft"; active: boolean };

/** Záložka podle pořadí (1 = první), id nebo názvu (bez ohledu na velikost písmen a diakritiku); chyba vyjmenuje záložky. */
export function resolveTab(list: TabInfo[], target: string | number): TabInfo {
  const names = () => list.map((t, i) => `${i + 1}. ${t.title}`).join(", ") || tr("žádné");
  if (typeof target === "number" || /^#?\d+$/.test(String(target))) {
    const n = typeof target === "number" ? target : Number(String(target).replace("#", ""));
    const t = list[n - 1];
    if (!t) throw new Error(tr("záložka {0} není – záložky: {1}", n, names()));
    return t;
  }
  const byId = list.find((t) => t.id === target);
  if (byId) return byId;
  const exact = list.filter((t) => t.title === target);
  const hits = exact.length ? exact : list.filter((t) => fold(t.title) === fold(target));
  if (hits.length === 1) return hits[0];
  if (hits.length > 1) {
    // díl a jeho výkres mají podobný název – přednost má dokument (ne výkres)
    const docs = hits.filter((t) => t.kind !== "drawing");
    if (docs.length === 1) return docs[0];
    throw new Error(tr("záložka „{0}“ je otevřená {1}× – zadejte číslo: {2}", target, hits.length, hits.map((t) => list.indexOf(t) + 1).join(", ")));
  }
  throw new Error(tr("záložka „{0}“ není otevřená – záložky: {1}", target, names()));
}
