/**
 * Textové příkazy ručních nástrojů skici (vlna 24, kolo 4 – mapa rozhraní SK-*): oříznout, prodloužit, rozdělit,
 * zaoblit / srazit roh, přesunout, kopírovat, otočit, zrcadlit, měřítko, pole, rozložit, měřit, tečný oblouk, drážka
 * obloukem, body ze seznamu, kreslení s odkazy na body (uchopení textem: `e1.b`, `x(e1,e2)`, `kolmo(e3)`, `tečně(e5)`,
 * `na(e3,x,y)`, `počátek`), import DXF / obrázku podkladu a dokončení / zavření skici.
 *
 * Geometrie je společné jádro skicáře (sketch-ops.ts, sketch-tools.ts, sketch-kbd.ts) – klik ve skicáři a textový příkaz
 * dávají tentýž výsledek. Názvy příkazů jsou tytéž jako v samostatném 2D CADu (cad/draft, test w24r4/a-vocab).
 * Rozbor (parseSketchToolLine) volá agent-edit.ts → řádek je úprava skici (EditCmd „sketchTool“) a provede se ve všech
 * cestách agenta stejně: textové příkazy, CLI mncad, HTTP i window.mncad.run.
 */
import { tr, getLang } from "./i18n";
import { circleFrom3, keyPoints, prims, type Prim } from "./sketch";
import { circularPattern, d2, explode, extend, intersect, linearPattern, nearestOnPrim, patternCountError, scaleFactorError, transformEntity, trim, xfMirror, xfMove, xfRotate, xfScale, type Xf } from "./sketch-ops";
import { arcFromCenter, circleFrom2, cornerEdit, rectFrom3, keepRefs, measurePicks, perpFoot, slotArcEntities, splitAt, splitCircle, tangentArc, tangentPoints, type MeasurePick } from "./sketch-tools";
import { entitiesFromPoints, maxShift, moveAnchors, parseCoordList, pruneRedundant, type ChainKind } from "./sketch-kbd";
import { analyzeSketch, refCircle, refLine, refPoint, solveSketch } from "./sketch-solver";
import { dxfForSketch, DXF_UNIT_MM, type DxfUnit } from "./sketch-dxf-import";
import { newUnderlay, UNDERLAY_MAX_CHARS } from "./sketch-underlay";
import { describeConstraint, entityText, normKey, solveSketchFeature, withTextIds } from "./agent-sketch";
import type { CadDoc, Feature, SketchConstraint, SketchDim, SketchEntity, SketchRef, Vec2 } from "./types";

type SketchF = Extract<Feature, { type: "sketch" }>;

/* ───────────────────────── typy ───────────────────────── */
/** bod v příkazu: souřadnice, nebo odkaz (e1.b, x(e1,e2), kolmo(e3), tečně(e5), na(e3,x,y), počátek) vyhodnocený nad skicou */
export type PtSpec = { xy: Vec2 } | { ref: string };
export type SketchToolCmd =
  | { kind: "trim"; id: string; at?: PtSpec }
  | { kind: "extend"; id: string; end?: string; at?: PtSpec }
  | { kind: "split"; id: string; at: PtSpec[] }
  | {
      kind: "corner";
      mode: "fillet" | "chamfer";
      a: string;
      b: string;
      v: number;
      v2?: number;
      free: boolean;
    }
  | {
      kind: "move" | "copy";
      ids: string[];
      by?: Vec2;
      from?: PtSpec;
      to?: PtSpec;
      count: number;
    }
  | { kind: "rotate"; ids: string[]; ang: number; c?: PtSpec }
  | { kind: "scale"; ids: string[]; k: number; c?: PtSpec }
  | {
      kind: "mirror";
      ids: string[];
      axis: { id: string } | { a: PtSpec; b: PtSpec } | { base: "X" | "Y" };
    }
  | {
      kind: "pattern";
      ids: string[];
      n: number;
      step?: Vec2;
      n2?: number;
      step2?: Vec2;
      circular?: { total: number; c?: PtSpec };
    }
  | { kind: "explode"; ids: string[] }
  | { kind: "measure"; refs: string[] }
  | { kind: "tanArc"; from: string; to: PtSpec; free: boolean }
  | {
      kind: "slotArc";
      c: PtSpec;
      s: PtSpec;
      e: PtSpec;
      w: number;
      free: boolean;
    }
  | { kind: "points"; as: ChainKind; free: boolean; text: string }
  | { kind: "draw"; text: string; free: boolean }
  | {
      kind: "import";
      file: string;
      unit?: DxfUnit | "file";
      toOrigin: boolean;
      offset?: Vec2;
      layers?: string[];
      width?: number;
      center?: Vec2;
    }
  | { kind: "finish"; close: boolean };
/** výsledek rozboru: blok skici pokračuje (`keep`), nebo příkazem končí (`close` – skica bloku je ještě cílem) */
export type SketchToolParse = { cmd: SketchToolCmd; block: "keep" | "close" };

/** rozbor entity řádku (agent.ts parseEntities) – vkládá agent.ts, aby nevznikl kruhový import */
type EntityParser = {
  entities: (line: string) => SketchEntity[];
  isEntity: (word: string) => boolean;
};
let entityParser: EntityParser | null = null;
export function setSketchEntityParser(p: EntityParser) {
  entityParser = p;
}

/* ───────────────────────── pomocné ───────────────────────── */
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const W = (...w: string[]) => new Set(w.map(fold));
const isNum = (t: string) => /^[+-]?(\d+[.,]?\d*|[.,]\d+)(mm|°)?$/i.test(t.trim());
const num = (t: string) => parseFloat(t.trim().replace(",", "."));
const fmt = (v: number) => {
  const s = String(Math.round(v * 1000) / 1000).replace(/^-0$/, "0");
  return getLang() === "en" ? s : s.replace(".", ",");
};
const pt = (p: Vec2) => `[${fmt(p[0])}; ${fmt(p[1])}]`;
/** id entity skici v příkazu: malými písmeny s číslicí (e3, k3j9x2a); E5 / F3 / V2 jsou hrany, plochy a vrcholy tělesa */
const ID = /^[a-z][a-z0-9_-]*\d[a-z0-9_-]*$/;
const DOTTED = /^[a-z][a-z0-9_-]*\d[a-z0-9_-]*\.[^\s.]+$/;
const FUNC = /^([^\s(]+)\((.*)\)$/;
const isId = (t: string) => ID.test(t);
/** slova oddělená mezerami a středníky; text v uvozovkách je jedno slovo; mezery uvnitř závorek se vypustí */
function words(text: string): string[] {
  const t = text.replace(/\(([^()]*)\)/g, (m) => m.replace(/\s+/g, ""));
  const out: string[] = [];
  const re = /"([^"]*)"|„([^“]*)“|'([^']*)'|([^\s;]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) out.push(m[1] ?? m[2] ?? m[3] ?? m[4]);
  return out;
}

/* ───────────────────────── slova (CS / EN / DE; názvy jako 2D CAD) ───────────────────────── */
export const TOOL_WORDS = {
  trim: W("oříznout", "oriznout", "ořízni", "orizni", "trim", "stutzen", "zuschneiden"),
  extend: W("prodloužit", "prodlouzit", "prodluž", "prodluz", "extend", "dehnen", "verlängern", "verlaengern"),
  split: W("rozdělit", "rozdelit", "přerušit-v-bodě", "prerusit-v-bode", "split", "breakatpoint", "teilen", "bruchpunkt", "trennen"),
  fillet: W("zaoblit", "zaoblení", "zaobleni", "fillet", "abrunden"),
  chamfer: W("srazit", "sražení", "srazeni", "zkosit", "zkosení", "zkoseni", "chamfer", "fase", "fasen", "abschrägen", "abschraegen"),
  move: W("přesunout", "presunout", "posunout", "posun", "move", "verschieben", "schieben"),
  copy: W("kopírovat", "kopirovat", "kopie", "copy", "kopieren"),
  rotate: W("otočit", "otocit", "rotovat", "rotate", "drehen"),
  mirror: W("zrcadlit", "zrcadlení", "zrcadleni", "mirror", "spiegeln"),
  scale: W("měřítko", "meritko", "změnit-měřítko", "zmenit-meritko", "scale", "skalieren", "varia"),
  pattern: W("pole", "pattern", "array", "muster", "reihe"),
  patternCirc: W("pole-polární", "pole-polarni", "pole-kruhové", "pole-kruhove", "arraypolar", "reihepolar", "reihe-polar"),
  patternLin: W("pole-obdélníkové", "pole-obdelnikove", "pole-lineární", "pole-linearni", "arrayrect", "reiherechteck", "reihe-rechteckig"),
  explode: W("rozložit", "rozlozit", "explode", "ursprung", "zerlegen", "auflösen", "aufloesen"),
  measure: W("měřit", "merit", "změřit", "zmerit", "measure", "messen"),
  arc: W("oblouk", "arc", "bogen"),
  slot: W("drážka", "drazka", "slot", "nut", "langloch"),
  sketch: W("skica", "náčrt", "nacrt", "sketch", "skizze"),
};
const CORNER = W("roh", "rohu", "corner", "ecke");
/** slova nástrojů skici bez 3D významu – samotné slovo vypíše zápis příkazu (prodloužit, rotovat, zrcadlit… mají vlastní 3D příkaz) */
const BARE_USE = W("oříznout", "oriznout", "ořízni", "orizni", "trim", "stutzen", "zuschneiden", "rozložit", "rozlozit", "explode", "zerlegen", "otočit", "otocit", "měřítko", "meritko", "skalieren");
const SKETCH_KW = W("skica", "skice", "sketch", "skizze");
const BY = W("o", "by", "um", "delta");
const FROM = W("z", "ze", "od", "from", "von", "base", "zakladni");
const TO = W("do", "na", "to", "nach", "bis");
const AROUND = W("kolem", "okolo", "střed", "stred", "center", "centre", "about", "around", "zentrum", "mittelpunkt", "bei");
const AT = W("u", "v", "at", "bei", "na", "an", "in", "bod", "point", "punkt");
const AXIS = W("osa", "axis", "achse", "podle", "about");
const COUNT = W("počet", "pocet", "kusů", "kusu", "kusy", "count", "copies", "anzahl", "kopien", "×", "x");
const STEP = W("krok", "rozteč", "roztec", "step", "spacing", "schritt", "abstand");
const ANGLE = W("úhel", "uhel", "rozsah", "angle", "total", "winkel");
const CIRC = W("kruhové", "kruhove", "kruhově", "kruhove", "polární", "polarni", "circular", "polar", "kreis", "kreisförmig", "kreisfoermig");
const LIN = W("lineární", "linearni", "obdélníkové", "obdelnikove", "linear", "rect", "rechteckig");
const WIDTH = W("šířka", "sirka", "šířky", "width", "breite");
const TANGENT = W("tečně", "tecne", "tečný", "tecny", "tečna", "tecna", "tangent", "tangential", "tangentiell");
const CENTER_W = W("středem", "stredem", "střed", "stred", "center", "centre", "mittelpunkt", "zentrum");
const FREE = W("bez vazeb", "bezvazeb", "no constraints", "noconstraints", "ohne bedingungen", "ohnebedingungen", "volně", "volne", "free", "frei", "lose");
const IMPORT = W("import", "importovat", "vložit", "vlozit", "insert", "importieren", "einfügen", "einfuegen");
const FINISH = W("dokončit", "dokoncit", "hotovo", "ukončit", "ukoncit", "finish", "done", "fertig", "beenden", "abschließen", "abschliessen");
const CLOSE = W("zavřít", "zavrit", "close", "schließen", "schliessen");
const POINTS_HEAD = W("body ze seznamu", "body seznam", "seznam bodů", "seznam bodu", "points from list", "point list", "pointlist", "punkte aus liste", "punktliste");
const UNIT_W = W("jednotky", "jednotka", "units", "unit", "einheiten", "einheit");
const ORIGIN_DEST = W("k počátku", "k pocatku", "do počátku", "do pocatku", "to origin", "zum ursprung", "ursprung");
const OFFSET_W = W("posun", "posunout", "odsazení", "odsazeni", "offset", "versatz", "verschiebung");
const LAYERS_W = W("hladiny", "hladina", "vrstvy", "layers", "layer", "ebenen", "ebene", "layern");
const POLY = W("čára", "cara", "lomená", "lomena", "lomená čára", "polyline", "linie", "polylinie");
const SPLINE = W("spline", "křivka", "krivka");
const LINES = W("úsečky", "usecky", "lines", "linien", "strecken", "řetěz", "retez");
const ORIGIN = W("počátek", "pocatek", "origin", "ursprung");
const XFN = W("x", "int", "pr", "průsečík", "prusecik", "intersection", "schnittpunkt", "schnitt");
const PERFN = W("per", "kol", "kolmo", "kolmice", "perp", "perpendicular", "lot", "senkrecht");
const TANFN = W("tan", "tec", "tečně", "tecne", "tečna", "tecna", "tangent", "tangente");
const NEAFN = W("nea", "bli", "blízko", "blizko", "na", "near", "nearest", "nächster", "naechster", "auf");

/** dva údaje za sebou jako jedno slovo (víceslovné volby „bez vazeb“, „k počátku“) */
function joinPhrases(tk: string[], sets: Set<string>[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < tk.length; i++) {
    const two = i + 1 < tk.length ? fold(`${tk[i]} ${tk[i + 1]}`) : "";
    if (two && sets.some((s) => s.has(two))) {
      out.push(`${tk[i]} ${tk[i + 1]}`);
      i++;
    } else out.push(tk[i]);
  }
  return out;
}
const isPtRef = (t: string) => DOTTED.test(t) || ORIGIN.has(fold(t)) || (FUNC.test(t) && [XFN, PERFN, TANFN, NEAFN].some((s) => s.has(fold(FUNC.exec(t)![1]))));
/** bod z tokenů od `i`: odkaz (jeden token) nebo dvě čísla; vrací bod a počet spotřebovaných tokenů */
/** zbytek řádku `prodloužit e1 …` má tvar prodloužení plochy (jedna délka, G0–G2, další hrany e…, slovo délka) – ne bod skici */
const EXT_LEN = W("délka", "delka", "length", "länge", "laenge", "lange");
function surfaceExtendShape(rest: string[]): boolean {
  if (!rest.length || !rest.every((t) => isNum(t) || /^g[012]$/i.test(t) || /^e\d+$/i.test(t) || EXT_LEN.has(fold(t)))) return false;
  const nums = rest.filter((t) => isNum(t)).length;
  return rest.some((t) => /^g[012]$/i.test(t) || EXT_LEN.has(fold(t))) || nums === 1;
}

function takePt(tk: string[], i: number, usage: string): { p: PtSpec; n: number } {
  const t = tk[i];
  if (t !== undefined && isPtRef(t)) return { p: { ref: t }, n: 1 };
  if (t !== undefined && isNum(t) && tk[i + 1] !== undefined && isNum(tk[i + 1])) return { p: { xy: [num(t), num(tk[i + 1])] }, n: 2 };
  throw new Error(usage);
}

/* ───────────────────────── rozbor ───────────────────────── */
/**
 * Rozbor řádku nástroje skici. null = řádek není nástroj skici (pak ho čtou další parsery – 3D zaoblit, pole prvku…).
 * Nástroj skici poznáme podle id entity skici (e3) nebo odkazu na bod (e1.b) hned za příkazem.
 */
export function parseSketchToolLine(line: string): SketchToolParse | null {
  // „změnit měřítko e1 2“ (dvě slova; samotné „změnit“ je upravit prvek – agent-edit.ts)
  const m = /^\s*(?:změnit|zmenit|change|ändern|aendern)\s+(měřítko|meritko|scale|maßstab|massstab)\s+([\s\S]*)$/i.exec(line) ?? /^\s*(\S+)\s*([\s\S]*)$/.exec(line);
  if (!m) return null;
  const head = fold(m[1]) === "massstab" ? "meritko" : fold(m[1]);
  const rest = m[2].trim();
  let tk = joinPhrases(words(rest), [FREE, ORIGIN_DEST, CORNER]);
  const free = tk.some((t) => FREE.has(fold(t)));
  tk = tk.filter((t) => !FREE.has(fold(t)));
  // vlna 25 A18b: „zaoblit roh e1 e2 5 mm“ – samostatné mm za číslem je jen jednotka (dřív ✗ použití nástroje)
  tk = tk.filter((t, i, a) => !(fold(t) === "mm" && i > 0 && isNum(a[i - 1])));
  const f0 = fold(tk[0] ?? "");
  const keep = (cmd: SketchToolCmd): SketchToolParse => ({
    cmd,
    block: "keep",
  });

  // body ze seznamu (dvě až tři slova na začátku)
  const lw = words(line);
  for (const n of [3, 2]) {
    if (lw.length >= n && POINTS_HEAD.has(fold(lw.slice(0, n).join(" ")))) return keep(parsePoints(lw.slice(n), line, n));
  }
  if (TOOL_WORDS.sketch.has(head)) {
    if (IMPORT.has(f0)) return keep(parseImport(tk.slice(1)));
    if ((FINISH.has(f0) || CLOSE.has(f0)) && tk.length === 1) return { cmd: { kind: "finish", close: CLOSE.has(f0) }, block: "close" };
    return null;
  }
  if (TOOL_WORDS.measure.has(head)) {
    if (SKETCH_KW.has(f0)) return keep({ kind: "measure", refs: checkMeasure(tk.slice(1)) });
    if (tk.length && tk.every((t) => DOTTED.test(t))) return keep({ kind: "measure", refs: checkMeasure(tk) });
    return null;
  }
  if (TOOL_WORDS.arc.has(head) && TANGENT.has(f0)) {
    const use = tr("oblouk tečně <konec> <bod> – začátek je konec úsečky / oblouku (e1.b), konec bod x y nebo odkaz: oblouk tečně e1.b 60 20");
    if (!tk[1] || !DOTTED.test(tk[1])) throw new Error(use);
    const to = takePt(tk, 2, use);
    if (tk.length !== 2 + to.n) throw new Error(use);
    return keep({ kind: "tanArc", from: tk[1], to: to.p, free });
  }
  if (TOOL_WORDS.slot.has(head) && TOOL_WORDS.arc.has(f0)) return keep(parseSlotArc(tk.slice(1), free));
  // entita s odkazem na bod (kreslení s uchopením): úsečka e1.b 50 0 · kružnice 10 v x(e1,e2) · pomocná úsečka počátek e3.střed
  if (entityParser && (entityParser.isEntity(m[1]) || (entityParser.isEntity(tk[0] ?? "") && /^(pomocn|konstruk|construction|hilfs)/.test(head))) && words(rest).some(isPtRef)) {
    return keep({
      kind: "draw",
      text: line.replace(/\s+(bez vazeb|no constraints|ohne bedingungen)\s*$/i, ""),
      free,
    });
  }

  const isTool = (k: keyof typeof TOOL_WORDS) => TOOL_WORDS[k].has(head);
  const corner = isTool("fillet") || isTool("chamfer");
  if (corner) {
    const t = CORNER.has(f0) ? tk.slice(1) : tk;
    if (!isId(t[0] ?? "") || (!CORNER.has(f0) && !isId(t[1] ?? ""))) return null;
    return keep(parseCorner(isTool("fillet") ? "fillet" : "chamfer", t, free));
  }
  // ostatní nástroje: první údaj je id entity skici (nebo odkaz na její bod u prodloužit)
  const first = tk[0] ?? "";
  if (isTool("extend") && DOTTED.test(first)) {
    if (tk.length !== 1) throw new Error(tr("prodloužit e1.b – konec úsečky, který se prodlouží k nejbližší entitě (nebo prodloužit e1 u x y)"));
    const [id, end] = first.split(".");
    return keep({ kind: "extend", id, end });
  }
  // samotné slovo nástroje, které nemá 3D význam (oříznout, rozložit, otočit, měřítko): zápis místo „neznámý příkaz“
  if (!tk.length && BARE_USE.has(head))
    throw new Error(
      isTool("trim")
        ? tr("oříznout e3 [u x y] – úsek entity e3 u bodu x y se odstraní (bez bodu celá entita mezi průsečíky, je-li jediný úsek)")
        : isTool("explode")
          ? tr("rozložit e3 [e4 …] – obdélník, mnohoúhelník, drážka a lomená čára se rozloží na úsečky a oblouky")
          : isTool("rotate")
            ? tr("otočit e1 [e2 …] o úhel [kolem x y] – kladný úhel proti směru hodin, střed bez zadání = počátek")
            : tr("měřítko e1 [e2 …] k [kolem x y] – k > 0 (2 = dvojnásobek), střed bez zadání = počátek"),
    );
  if (!isId(first)) return null;
  if (isTool("trim") || isTool("extend")) {
    const kind = isTool("trim") ? "trim" : "extend";
    const use = kind === "trim" ? tr("oříznout e3 [u x y] – úsek entity e3 u bodu x y se odstraní (bez bodu celá entita mezi průsečíky, je-li jediný úsek)") : tr("prodloužit e1 u x y · prodloužit e1.b – úsečka se prodlouží ke nejbližší entitě");
    if (tk.length === 1) return keep(kind === "trim" ? { kind, id: first } : { kind, id: first });
    // R4O2-1 (vlna 24, kolo 6): jedno slovo = jeden význam – malé e1 je entita skici; zápis prodloužení plochy (délka, G1/G2)
    // s malým e = ✗ s oběma zápisy (ne nápověda nástroje skici, ne tiché přepnutí na hranu plochy)
    if (kind === "extend" && surfaceExtendShape(tk.slice(1))) throw new Error(tr("prodloužit {0}: malé {0} je entita skici (prodloužit {0} u x y · prodloužit {0}.b); hrana plochy se píše velkým E – prodloužit {1} {2} [G1|G2] (nebo prodloužit plochu {1} …)", first, first.toUpperCase(), tk.slice(1).find((t) => isNum(t)) ?? "5"));
    const k = AT.has(fold(tk[1])) ? 2 : 1;
    const at = takePt(tk, k, use);
    if (tk.length !== k + at.n) throw new Error(use);
    return keep({ kind, id: first, at: at.p });
  }
  if (isTool("split")) {
    const use = tr("rozdělit e1 v x y – úsečka / oblouk v bodě; kružnice dvěma body: rozdělit e2 v x1 y1 x2 y2");
    const k = AT.has(fold(tk[1] ?? "")) ? 2 : 1;
    const at: PtSpec[] = [];
    let i = k;
    while (i < tk.length) {
      const p = takePt(tk, i, use);
      at.push(p.p);
      i += p.n;
    }
    if (!at.length || at.length > 2) throw new Error(use);
    return keep({ kind: "split", id: first, at });
  }
  const ids: string[] = [];
  let i = 0;
  while (i < tk.length && isId(tk[i])) ids.push(tk[i++]);
  const after = tk.slice(i);
  if (isTool("explode")) {
    if (after.length) throw new Error(tr("rozložit e3 [e4 …] – obdélník, mnohoúhelník, drážka a lomená čára se rozloží na úsečky a oblouky"));
    return keep({ kind: "explode", ids });
  }
  if (isTool("move") || isTool("copy")) {
    const kind = isTool("move") ? "move" : "copy";
    const cmd = parseMove(kind, ids, after);
    return cmd ? keep(cmd) : null;
  }
  if (isTool("rotate")) return keep(parseRotScale("rotate", ids, after));
  if (isTool("scale")) return keep(parseRotScale("scale", ids, after));
  if (isTool("mirror")) return keep(parseMirror(ids, after));
  if (isTool("pattern") || isTool("patternCirc") || isTool("patternLin")) return keep(parsePattern(ids, after, isTool("patternCirc")));
  return null;
}

function checkMeasure(refs: string[]): string[] {
  if (!refs.length || refs.length > 2) throw new Error(tr("měřit skica e1 [e2] · měřit e1.a e2.b – jedna nebo dvě entity / body skici (jako nástroj Měřit)"));
  return refs;
}

function parseCorner(mode: "fillet" | "chamfer", t: string[], free: boolean): SketchToolCmd {
  const use = mode === "fillet" ? tr("zaoblit roh e1 e2 R – roh dvou úseček zaoblí poloměrem R (jako nástroj Zaoblit ve skicáři)") : tr("srazit roh e1 e2 D [D2] – roh dvou úseček srazí (D2 = druhá vzdálenost, jinak stejná)");
  const [a, b, v, v2, ...more] = t;
  if (!isId(a ?? "") || !isId(b ?? "") || !isNum(v ?? "") || (v2 !== undefined && !isNum(v2)) || more.length || (mode === "fillet" && v2 !== undefined)) throw new Error(use);
  if (!(num(v) > 0) || (v2 !== undefined && !(num(v2) > 0))) throw new Error(tr("{0}: hodnota musí být kladná", mode === "fillet" ? tr("zaoblit roh") : tr("srazit roh")));
  return {
    kind: "corner",
    mode,
    a,
    b,
    v: num(v),
    ...(v2 !== undefined ? { v2: num(v2) } : {}),
    free,
  };
}

function parseMove(kind: "move" | "copy", ids: string[], tk: string[]): SketchToolCmd | null {
  const use = kind === "move" ? tr("přesunout e1 [e2 …] o dx dy · přesunout e1 z x1 y1 do x2 y2 (body i odkazem: z e1.a do e3.b)") : tr("kopírovat e1 [e2 …] o dx dy [počet N] · kopírovat e1 z x1 y1 do x2 y2 [počet N]");
  if (!tk.length)
    return kind === "move"
      ? null
      : (() => {
          throw new Error(use);
        })();
  let by: Vec2 | undefined;
  let from: PtSpec | undefined;
  let to: PtSpec | undefined;
  let count = 1;
  let i = 0;
  while (i < tk.length) {
    const w = fold(tk[i]);
    if (BY.has(w) && !by && isNum(tk[i + 1] ?? "") && isNum(tk[i + 2] ?? "")) {
      by = [num(tk[i + 1]), num(tk[i + 2])];
      i += 3;
    } else if (FROM.has(w) && !from) {
      const p = takePt(tk, i + 1, use);
      from = p.p;
      i += 1 + p.n;
    } else if (TO.has(w) && !to) {
      const p = takePt(tk, i + 1, use);
      to = p.p;
      i += 1 + p.n;
    } else if (COUNT.has(w) && kind === "copy" && /^\d+$/.test(tk[i + 1] ?? "")) {
      count = Number(tk[i + 1]);
      i += 2;
    } else {
      // „přesunout e1 nahoru“ apod. je přesun prvku v historii (agent-edit.ts)
      if (kind === "move" && i === 0) return null;
      throw new Error(use);
    }
  }
  if (by ? from || to : !(from && to)) throw new Error(use);
  if (!(count >= 1) || count > 500) throw new Error(tr("kopírovat: počet kopií 1 až 500"));
  if (!ids.length) throw new Error(use);
  return { kind, ids, ...(by ? { by } : { from, to }), count };
}

function parseRotScale(kind: "rotate" | "scale", ids: string[], tk: string[]): SketchToolCmd {
  const use = kind === "rotate" ? tr("otočit e1 [e2 …] o úhel [kolem x y] – kladný úhel proti směru hodin, střed bez zadání = počátek") : tr("měřítko e1 [e2 …] k [kolem x y] – k > 0 (2 = dvojnásobek), střed bez zadání = počátek");
  if (!ids.length) throw new Error(use);
  let v: number | undefined;
  let c: PtSpec | undefined;
  let i = 0;
  while (i < tk.length) {
    const w = fold(tk[i]);
    if (v === undefined && BY.has(w) && isNum(tk[i + 1] ?? "")) {
      v = num(tk[i + 1]);
      i += 2;
    } else if (v === undefined && isNum(tk[i])) {
      v = num(tk[i]);
      i += 1;
    } else if (!c && AROUND.has(w)) {
      const p = takePt(tk, i + 1, use);
      c = p.p;
      i += 1 + p.n;
    } else throw new Error(use);
  }
  if (v === undefined) throw new Error(use);
  const kErr = kind === "scale" ? scaleFactorError(v) : null;
  if (kErr) throw new Error(kErr);
  return kind === "rotate" ? { kind, ids, ang: v, ...(c ? { c } : {}) } : { kind, ids, k: v, ...(c ? { c } : {}) };
}

function parseMirror(ids: string[], tk: string[]): SketchToolCmd {
  const use = tr("zrcadlit e1 [e2 …] osa e3 · osa x1 y1 x2 y2 · osa X|Y – zrcadlené kopie (jako nástroj Zrcadlit ve skicáři)");
  if (!ids.length || !tk.length) throw new Error(use);
  const t = AXIS.has(fold(tk[0])) ? tk.slice(1) : tk;
  if (t.length === 1 && /^[xy]$/i.test(t[0]))
    return {
      kind: "mirror",
      ids,
      axis: { base: t[0].toUpperCase() as "X" | "Y" },
    };
  if (t.length === 1 && isId(t[0])) return { kind: "mirror", ids, axis: { id: t[0] } };
  const a = takePt(t, 0, use);
  const b = takePt(t, a.n, use);
  if (t.length !== a.n + b.n) throw new Error(use);
  return { kind: "mirror", ids, axis: { a: a.p, b: b.p } };
}

function parsePattern(ids: string[], tk0: string[], circ0: boolean): SketchToolCmd {
  const use = tr("pole e1 [e2 …] N krok dx dy [N2 krok dx dy] · pole e1 kruhové N [úhel 360] [kolem x y] – N = počet kusů včetně originálu");
  if (!ids.length) throw new Error(use);
  let tk = tk0;
  let circ = circ0;
  if (tk.length && CIRC.has(fold(tk[0]))) {
    circ = true;
    tk = tk.slice(1);
  } else if (tk.length && LIN.has(fold(tk[0]))) tk = tk.slice(1);
  // R4O2-10/11: počet stejnou kontrolou jako nástroj Pole ve skicáři (sketch-ops.ts) – celé číslo 2–500, nic tiše
  if (!isNum(tk[0] ?? "")) throw new Error(use);
  const n = num(tk[0]);
  const nErr = patternCountError(n);
  if (nErr) throw new Error(nErr);
  if (circ) {
    let total = 360;
    let c: PtSpec | undefined;
    let i = 1;
    while (i < tk.length) {
      const w = fold(tk[i]);
      if (ANGLE.has(w) && isNum(tk[i + 1] ?? "")) {
        total = num(tk[i + 1]);
        i += 2;
      } else if (AROUND.has(w)) {
        const p = takePt(tk, i + 1, use);
        c = p.p;
        i += 1 + p.n;
      } else throw new Error(use);
    }
    if (!Number.isFinite(total) || total === 0 || Math.abs(total) > 360) throw new Error(tr("rozsah kruhového pole musí být nenulový a nejvýš 360°"));
    return {
      kind: "pattern",
      ids,
      n,
      circular: { total, ...(c ? { c } : {}) },
    };
  }
  const step = (i: number): Vec2 | null => (STEP.has(fold(tk[i] ?? "")) && isNum(tk[i + 1] ?? "") && isNum(tk[i + 2] ?? "") ? [num(tk[i + 1]), num(tk[i + 2])] : null);
  const s1 = step(1);
  if (!s1) throw new Error(use);
  if (tk.length === 4) return { kind: "pattern", ids, n, step: s1 };
  const n2 = /^\d+$/.test(tk[4] ?? "") ? Number(tk[4]) : NaN;
  const s2 = step(5);
  if (!(n2 >= 1) || !s2 || tk.length !== 8) throw new Error(use);
  const n2Err = n2 > 1 ? (patternCountError(n2) ?? patternCountError(n, n2)) : null;
  if (n2Err) throw new Error(n2Err);
  return { kind: "pattern", ids, n, step: s1, n2, step2: s2 };
}

function parseSlotArc(tk: string[], free: boolean): SketchToolCmd {
  const use = tr("drážka oblouk cx cy x1 y1 x2 y2 šířka w – střed osy, začátek a konec osy (proti směru hodin), šířka drážky");
  let i = 0;
  const c = takePt(tk, i, use);
  i += c.n;
  const s = takePt(tk, i, use);
  i += s.n;
  const e = takePt(tk, i, use);
  i += e.n;
  if (WIDTH.has(fold(tk[i] ?? ""))) i++;
  if (!isNum(tk[i] ?? "") || tk.length !== i + 1) throw new Error(use);
  const w = num(tk[i]);
  if (!(w > 0)) throw new Error(tr("drážka oblouk: šířka musí být kladná"));
  return { kind: "slotArc", c: c.p, s: s.p, e: e.p, w, free };
}

function parsePoints(tk: string[], line: string, headWords: number): SketchToolCmd {
  let as: ChainKind = "polyline";
  let free = false;
  let i = 0;
  for (; i < tk.length; i++) {
    const w = fold(tk[i]);
    const two = fold(`${tk[i]} ${tk[i + 1] ?? ""}`);
    if (POLY.has(two)) {
      as = "polyline";
      i++;
    } else if (POLY.has(w)) as = "polyline";
    else if (SPLINE.has(w)) as = "spline";
    else if (LINES.has(w)) as = "line";
    else if (FREE.has(w) || FREE.has(two)) {
      free = true;
      if (FREE.has(two)) i++;
    } else if (W("pevně", "pevne", "fixed", "fest").has(w)) free = false;
    else break;
  }
  // zbytek řádku za slovy příkazu a volbami = seznam souřadnic (stejný rozbor jako dialog Body ze seznamu a vložení ze schránky)
  let pos = 0;
  for (const w of [...words(line).slice(0, headWords), ...tk.slice(0, i)]) pos = line.indexOf(w, pos) + w.length;
  const text = tk.length > i ? line.slice(pos).trim() : "";
  if (!text) throw new Error(tr("body ze seznamu [čára|spline|úsečky] [volně] x1 y1 x2 y2 … – čísla po dvojicích X Y (jako dialog Body ze seznamu)"));
  return { kind: "points", as, free, text };
}

function parseImport(tk: string[]): SketchToolCmd {
  const use = tr('skica import "soubor.dxf" [jednotky mm|cm|m|in|ft] [k počátku] [posun dx dy] [hladiny A;B] · skica import "obrázek.png" [šířka W] [střed x y] (podklad)');
  const file = tk[0];
  if (!file || isNum(file)) throw new Error(use);
  const out: Extract<SketchToolCmd, { kind: "import" }> = {
    kind: "import",
    file,
    toOrigin: false,
  };
  let i = 1;
  while (i < tk.length) {
    const w = fold(tk[i]);
    if (UNIT_W.has(w) && tk[i + 1]) {
      const u = fold(tk[i + 1]);
      const unit = u === "soubor" || u === "file" || u === "datei" ? "file" : (Object.keys(DXF_UNIT_MM) as DxfUnit[]).find((k) => fold(k) === u);
      if (!unit) throw new Error(tr("jednotky DXF: {0} nebo soubor", Object.keys(DXF_UNIT_MM).join(" | ")));
      out.unit = unit;
      i += 2;
    } else if (ORIGIN_DEST.has(w)) {
      out.toOrigin = true;
      i++;
    } else if (OFFSET_W.has(w) && isNum(tk[i + 1] ?? "") && isNum(tk[i + 2] ?? "")) {
      out.offset = [num(tk[i + 1]), num(tk[i + 2])];
      i += 3;
    } else if (LAYERS_W.has(w) && tk[i + 1]) {
      out.layers = tk[i + 1]
        .split(/[;,]/)
        .map((s) => s.trim())
        .filter(Boolean);
      i += 2;
    } else if (WIDTH.has(w) && isNum(tk[i + 1] ?? "")) {
      out.width = num(tk[i + 1]);
      if (!(out.width > 0)) throw new Error(tr("šířka podkladu musí být kladná"));
      i += 2;
    } else if (CENTER_W.has(w) && isNum(tk[i + 1] ?? "") && isNum(tk[i + 2] ?? "")) {
      out.center = [num(tk[i + 1]), num(tk[i + 2])];
      i += 3;
    } else throw new Error(use);
  }
  return out;
}

/* ───────────────────────── odkazy na body ───────────────────────── */
export type SnapKindText = "end" | "mid" | "center" | "quad" | "int" | "near" | "perp" | "tan" | "origin";
type Resolved = { p: Vec2; kind: SnapKindText | null; ref?: SketchRef };

const entOf = (sk: SketchF, id: string): SketchEntity => {
  const e = sk.entities.find((x) => x.id === id);
  if (!e) throw new Error(tr("entita „{0}“ ve skice „{1}“ není – entity: {2}", id, sk.name, sk.entities.map((x) => x.id).join(", ") || "—"));
  return e;
};
const primsOf = (sk: SketchF, id: string): Prim[] => {
  const ps = prims(entOf(sk, id));
  if (!ps.length) throw new Error(tr("entita {0} nemá křivku (bod, elipsa) – odkaz ji nepoužije", id));
  return ps;
};

/** Vyhodnotí bod příkazu nad skicou: souřadnice nebo odkaz (jako uchopení ve skicáři). `prev` = předchozí bod (kolmo, tečně). */
export function resolvePt(sk: SketchF, spec: PtSpec, prev: Vec2 | null = null): Resolved {
  if ("xy" in spec) return { p: spec.xy, kind: null };
  const t = spec.ref;
  if (ORIGIN.has(fold(t))) return { p: [0, 0], kind: "origin" };
  const dm = /^([^.]+)\.(.+)$/.exec(t);
  if (dm && !FUNC.test(t)) {
    const e = entOf(sk, dm[1]);
    const k = normKey(e, dm[2]);
    const map = new Map(sk.entities.map((x) => [x.id, x]));
    const p = refPoint(map, { e: e.id, k });
    if (!p) throw new Error(tr("entita {0} nemá bod „{1}“ – body: {2}", e.id, dm[2], Object.keys(keyPoints(e)).join(", ")));
    const kind: SnapKindText = k === "mid" && e.type === "line" ? "mid" : k === "center" ? "center" : /^q\d$/.test(k) ? "quad" : k === "mid" || /^m\d$/.test(k) ? "mid" : "end";
    return { p: [p[0], p[1]], kind, ref: { e: e.id, k } };
  }
  const fm = FUNC.exec(t);
  if (!fm) throw new Error(tr("„{0}“ není bod – x y, e1.b, x(e1,e2), kolmo(e3), tečně(e5), na(e3,x,y) nebo počátek", t));
  const fn = fold(fm[1]);
  const args = fm[2]
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const nums = (from: number) => args.slice(from).map((a) => num(a));
  if (XFN.has(fn)) {
    if (args.length < 2 || !isId(args[0]) || !isId(args[1])) throw new Error(tr("průsečík: x(e1,e2) · x(e1,e2,2) = druhý průsečík · x(e1,e2,x,y) = průsečík nejblíž bodu"));
    const pa = primsOf(sk, args[0]);
    const pb = primsOf(sk, args[1]);
    const pts: Vec2[] = [];
    for (const a of pa) for (const b of pb) for (const x of intersect(a, b)) if (!pts.some((q) => d2(q, x) < 1e-6)) pts.push(x);
    if (!pts.length) throw new Error(tr("entity {0} a {1} se neprotínají", args[0], args[1]));
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const sel = nums(2);
    let p: Vec2;
    if (sel.length === 2) p = pts.reduce((b, q) => (d2(q, sel as Vec2) < d2(b, sel as Vec2) ? q : b));
    else if (sel.length === 1) {
      const k = Math.round(sel[0]);
      if (!(k >= 1 && k <= pts.length)) throw new Error(tr("průsečík {0}: entity {1} a {2} mají {3} průsečíků: {4}", k, args[0], args[1], pts.length, pts.map((q, i) => `${i + 1} ${pt(q)}`).join(", ")));
      p = pts[k - 1];
    } else if (pts.length === 1) p = pts[0];
    else throw new Error(tr("entity {0} a {1} mají {2} průsečíků: {3} – vyberte x({0},{1},číslo) nebo x({0},{1},x,y)", args[0], args[1], pts.length, pts.map((q, i) => `${i + 1} ${pt(q)}`).join(", ")));
    return { p: [r6(p[0]), r6(p[1])], kind: "int" };
  }
  if (PERFN.has(fn) || TANFN.has(fn)) {
    const isPer = PERFN.has(fn);
    if (!args.length || !isId(args[0])) throw new Error(isPer ? tr("kolmo(e3) – pata kolmice z předchozího bodu na entitu e3") : tr("tečně(e5[,1|2]) – bod dotyku tečny z předchozího bodu ke kružnici / oblouku e5"));
    if (!prev) throw new Error(tr("{0}: chybí předchozí bod – kolmo / tečně navazuje na bod zadaný před ním (úsečka 0 0 kolmo(e3))", t));
    const ps = primsOf(sk, args[0]);
    if (isPer) {
      const feet = ps.map((pr) => perpFoot(pr, prev)).filter((x): x is Vec2 => !!x);
      if (!feet.length) throw new Error(tr("z bodu {0} nevede kolmice na {1} (pata mimo úsečku)", pt(prev), args[0]));
      const p = feet.reduce((b, q) => (d2(q, prev) < d2(b, prev) ? q : b));
      return { p: [r6(p[0]), r6(p[1])], kind: "perp" };
    }
    const tps = ps.flatMap((pr) => tangentPoints(pr, prev));
    if (!tps.length) throw new Error(tr("z bodu {0} nevede tečna ke {1} (bod je uvnitř nebo {1} není kružnice / oblouk)", pt(prev), args[0]));
    const k = args[1] !== undefined ? Math.round(num(args[1])) : tps.length === 1 ? 1 : NaN;
    if (!(k >= 1 && k <= tps.length)) throw new Error(tr("z bodu {0} vedou ke {1} {2} tečny: {3} – vyberte tečně({1},číslo)", pt(prev), args[0], tps.length, tps.map((q, i) => `${i + 1} ${pt(q)}`).join(", ")));
    const p = tps[k - 1];
    return { p: [r6(p[0]), r6(p[1])], kind: "tan" };
  }
  if (NEAFN.has(fn)) {
    const q = nums(1);
    if (!isId(args[0] ?? "") || q.length !== 2 || q.some((v) => !Number.isFinite(v))) throw new Error(tr("na(e3,x,y) – bod entity e3 nejblíž bodu x y"));
    const ps = primsOf(sk, args[0]);
    const cands = ps.map((pr) => nearestOnPrim(pr, q as Vec2));
    const p = cands.reduce((b, c) => (d2(c, q as Vec2) < d2(b, q as Vec2) ? c : b));
    return {
      p: [r6(p[0]), r6(p[1])],
      kind: "near",
      ref: { e: args[0], k: "self" },
    };
  }
  throw new Error(tr("„{0}“ není bod – x y, e1.b, x(e1,e2), kolmo(e3), tečně(e5), na(e3,x,y) nebo počátek", t));
}
const r6 = (v: number) => Math.round(v * 1e6) / 1e6;

/** Automatické vazby k uchopenému bodu jako ve skicáři (lastAuto): koncový bod / střed / kvadrant = totožnost, střed úsečky = ve středu, na křivce = bod na křivce. */
function snapConstraints(sk: SketchF, e: SketchEntity, r: Resolved, forceKey?: string): SketchConstraint[] {
  if (!r.ref || !r.kind) return [];
  const kp = keyPoints(e);
  // souřadnice entit se zaokrouhlují na 1e-4 mm (r4) – shoda bodu s tolerancí 1e-3
  const keys = forceKey
    ? [forceKey]
    : Object.entries(kp)
        .filter(([, p]) => d2(p, r.p) < 1e-3)
        .map(([k]) => k);
  const key = keys.find((k) => !/^(mid|m\d)$/.test(k)) ?? keys[0];
  const uidc = () => Math.random().toString(36).slice(2, 9);
  if (!key) {
    // bod leží na nové kružnici / oblouku (kružnice body …): totožnost nejde, bod na křivce ano (skicář: onCurve)
    if ((e.type === "circle" || e.type === "arc") && (r.kind === "end" || r.kind === "center" || r.kind === "quad"))
      return [
        {
          id: uidc(),
          type: "pointOnCurve",
          refs: [r.ref, { e: e.id, k: "self" }],
        },
      ];
    return [];
  }
  const me: SketchRef = {
    e: e.id,
    k: key === "p" && e.type === "point" ? "p" : key,
  };
  if (r.kind === "end" || r.kind === "center" || r.kind === "quad") return [{ id: uidc(), type: "coincident", refs: [r.ref, me] }];
  if (r.kind === "mid" && sk.entities.find((x) => x.id === r.ref!.e)?.type === "line") return [{ id: uidc(), type: "midpoint", refs: [me, { e: r.ref.e, k: "self" }] }];
  if (r.kind === "near") {
    const t = sk.entities.find((x) => x.id === r.ref!.e)?.type;
    if (t === "line" || t === "circle" || t === "arc") return [{ id: uidc(), type: "pointOnCurve", refs: [me, r.ref] }];
  }
  return [];
}

/* ───────────────────────── provedení ───────────────────────── */
export type SketchToolEnv = {
  /** vstupní soubory (CLI --input, přílohy konzole, window.mncad.attach) */
  readInput?: (name: string) => Promise<{ name: string; data: Uint8Array }>;
  /** aplikace: zavřít editor skici (Dokončit / Zavřít ve skicáři) */
  closeSketch?: (sketchId: string, mode: "finish" | "close") => void;
};
export type SketchToolResult = {
  doc: CadDoc;
  log: string[];
  changed: boolean;
  removed: string[];
};

/** stav po změně: vazby a kóty smazaných entit pryč, skica vyřešená (řešič drží přesunuté entity – `weights`) */
function settle(sk: SketchF, entities: SketchEntity[], constraints: SketchConstraint[] = sk.constraints ?? [], dims: SketchDim[] = sk.dims ?? [], weights?: Record<string, number>): { feature: SketchF; text: string; ok: boolean } {
  const cons = keepRefs(entities, constraints);
  const dms = keepRefs(entities, dims);
  const base: SketchF = { ...sk, entities, constraints: cons, dims: dms };
  if (!cons.length && !dms.some((d) => d.driving)) return { feature: base, text: "", ok: true };
  const pre = weights ? solveSketch(entities, cons, dms, { weights }) : null;
  const r = solveSketchFeature(pre?.ok ? { ...base, entities: pre.entities } : base);
  return { feature: r.feature, text: ` → ${r.text}`, ok: r.ok };
}
/** nové entity dostanou textová id (e7, e8…) – vazby a kóty na ně se přejmenují */
function renameNew(
  before: SketchEntity[],
  after: SketchEntity[],
  cons: SketchConstraint[] = [],
): {
  entities: SketchEntity[];
  constraints: SketchConstraint[];
  added: string[];
} {
  const old = new Set(before.map((e) => e.id));
  const fresh = after.filter((e) => !old.has(e.id));
  const named = withTextIds(before, fresh); // id smazané entity (oříznutá e3) se znovu nepoužije – vazby na ni nesmí ožít
  const map = new Map(fresh.map((e, i) => [e.id, named[i].id]));
  return {
    entities: after.map((e) => (map.has(e.id) ? { ...e, id: map.get(e.id)! } : e)),
    constraints: cons.map((c) =>
      c.refs.some((r) => map.has(r.e))
        ? {
            ...c,
            refs: c.refs.map((r) => (map.has(r.e) ? { ...r, e: map.get(r.e)! } : r)),
          }
        : c,
    ),
    added: named.map((e) => e.id),
  };
}
/** přidá vazby po jedné; co by skicu přeurčilo, se nepřidá (jako `vazba …`) a ohlásí se ℹ */
function addConstraintsChecked(sk: SketchF, extra: SketchConstraint[], notes: string[]): SketchF {
  if (!extra.length) return sk;
  let cur = sk;
  const bad = (f: SketchF) => {
    const a = analyzeSketch(f.entities, f.constraints ?? [], f.dims ?? []);
    return new Set([...a.conflicts, ...a.redundant]);
  };
  const before = bad(cur);
  const ents = new Map(sk.entities.map((e) => [e.id, e]));
  for (const c of extra) {
    const trial: SketchF = {
      ...cur,
      constraints: [...(cur.constraints ?? []), c],
    };
    const fresh = [...bad(trial)].filter((id) => !before.has(id));
    if (fresh.length) notes.push(`ℹ ${tr("vazba {0} nepřidána – skicu by přeurčila (tutéž geometrii už určují jiné vazby)", describeConstraint(c, ents))}`);
    else cur = trial;
  }
  return cur;
}
const idList = (ids: string[]) => ids.join(", ") || "—";

/** Provede nástroj skici nad skicou `si` dokumentu `doc` (kopie dokumentu se vrací). */
export async function applySketchTool(doc0: CadDoc, si: number, cmd: SketchToolCmd, env: SketchToolEnv = {}): Promise<SketchToolResult> {
  const doc: CadDoc = { ...doc0, features: [...doc0.features] };
  const sk = doc.features[si] as SketchF;
  const res: SketchToolResult = { doc, log: [], changed: false, removed: [] };
  const name = sk.name;
  const done = (next: SketchF, line: string, notes: string[] = []) => {
    doc.features[si] = next;
    res.changed = true;
    res.log.push(line, ...notes);
    return res;
  };
  const need = (ids: string[]) => ids.map((id) => entOf(sk, id));
  const P = (s: PtSpec, prev: Vec2 | null = null) => resolvePt(sk, s, prev);
  switch (cmd.kind) {
    case "trim":
    case "extend": {
      const e = entOf(sk, cmd.id);
      let at: Vec2;
      if (cmd.kind === "extend" && cmd.end) {
        if (e.type !== "line") throw new Error(tr("prodloužit: {0} není úsečka (prodlužuje se úsečka)", e.id));
        const k = normKey(e, cmd.end);
        if (k !== "a" && k !== "b") throw new Error(tr("prodloužit: konec úsečky je {0}.a nebo {0}.b", e.id));
        at = e[k];
      } else if (cmd.at) at = P(cmd.at).p;
      else if (cmd.kind === "trim") {
        // bez bodu jen entita bez průsečíků (smaže se celá) – jinak by se tiše vybral jeden z úseků
        const ps = prims(e);
        if (!ps.length) throw new Error(tr("entitu {0} nelze oříznout", e.id));
        const p0 = ps[0];
        at = p0.kind === "line" ? p0.a : [p0.c[0] + p0.r * Math.cos(p0.a0), p0.c[1] + p0.r * Math.sin(p0.a0)];
        const others = sk.entities.filter((x) => x.id !== e.id).flatMap(prims);
        if (ps.some((a) => others.some((b) => intersect(a, b).length))) throw new Error(tr("oříznout {0} u x y – {0} protínají jiné entity, zadejte bod úseku, který se odstraní", e.id));
      } else
        // bez konce a bez bodu: rada nástroje skici i zápis prodloužení plochy (jeden význam – malé e = entita skici, R4O2-1)
        throw new Error(tr("prodloužit {0}: chybí konec úsečky – prodloužit {0}.b nebo prodloužit {0} u x y (úsečka se prodlouží ke nejbližší entitě); hrana plochy se píše velkým E – prodloužit {1} 5 [G1|G2]", e.id, e.id.toUpperCase()));
      const r = cmd.kind === "trim" ? trim(sk.entities, e.id, at) : extend(sk.entities, e.id, at);
      if (!r) throw new Error(cmd.kind === "trim" ? tr("úsek entity {0} u bodu {1} nelze oříznout (kružnice potřebuje 2 průsečíky)", e.id, pt(at)) : tr("úsečku {0} nelze k ničemu prodloužit (ve směru konce u {1} nic neleží)", e.id, pt(at)));
      const nm = renameNew(sk.entities, r);
      const s = settle(sk, nm.entities);
      if (cmd.kind === "extend") {
        const after = s.feature.entities.find((x) => x.id === e.id)!;
        return done(s.feature, `${s.ok ? "✓" : "⚠"} ${tr("ve skice „{0}“ prodlouženo: {1}", name, entityText(after))}${s.text}`);
      }
      const gone = !r.some((x) => x.id === e.id);
      return done(
        s.feature,
        `${s.ok ? "✓" : "⚠"} ${tr("ve skice „{0}“ oříznuto {1} u {2}: {3}", name, e.id, pt(at), nm.added.length ? tr("zbylé úseky {0}", idList(nm.added)) : gone ? tr("entita smazána celá (bez průsečíků)") : tr("beze změny"))}${s.text}`,
      );
    }
    case "split": {
      const e = entOf(sk, cmd.id);
      const pts = cmd.at.map((x) => P(x).p);
      let r: SketchEntity[] | null;
      if (e.type === "circle") {
        if (pts.length !== 2) throw new Error(tr("kružnici rozdělí dva body: rozdělit {0} v x1 y1 x2 y2", e.id));
        r = splitCircle(sk.entities, e.id, pts[0], pts[1]);
      } else {
        if (pts.length !== 1) throw new Error(tr("úsečku / oblouk rozdělí jeden bod: rozdělit {0} v x y", e.id));
        r = splitAt(sk.entities, e.id, pts[0]);
      }
      if (!r)
        throw new Error(
          e.type === "line" || e.type === "arc" || e.type === "circle"
            ? tr("{0} nelze rozdělit v {1} (bod musí ležet uvnitř křivky, ne na jejím konci)", e.id, pts.map(pt).join(", "))
            : tr("rozdělit lze úsečku, oblouk nebo kružnici – {0} je {1} (nejdřív rozložit {0})", e.id, e.type),
        );
      const nm = renameNew(sk.entities, r);
      const s = settle(sk, nm.entities);
      return done(s.feature, `${s.ok ? "✓" : "⚠"} ${tr("ve skice „{0}“ rozděleno {1} v {2} → {3}", name, e.id, pts.map(pt).join(", "), idList(nm.added))}${s.text}`);
    }
    case "corner": {
      const [a, b] = need([cmd.a, cmd.b]);
      if (a.type !== "line" || b.type !== "line") throw new Error(tr("{0}: roh tvoří dvě úsečky – {1} je {2}, {3} je {4}", cmd.mode === "fillet" ? tr("zaoblit roh") : tr("srazit roh"), a.id, a.type, b.id, b.type));
      const ce = cornerEdit(sk.entities, sk.constraints ?? [], a.id, b.id, cmd.mode, cmd.v, !cmd.free, cmd.v2);
      if (!ce) throw new Error(tr("roh {0}–{1} nelze upravit (hodnota je příliš velká nebo úsečky jsou rovnoběžné)", a.id, b.id));
      const nm = renameNew(sk.entities, ce.entities, ce.constraints);
      const s = settle(sk, nm.entities, nm.constraints);
      const what = cmd.mode === "fillet" ? tr("zaoblen R{0}", fmt(cmd.v)) : tr("sražen {0}", cmd.v2 !== undefined && cmd.v2 !== cmd.v ? `${fmt(cmd.v)} × ${fmt(cmd.v2)}` : fmt(cmd.v));
      return done(s.feature, `${s.ok ? "✓" : "⚠"} ${tr("ve skice „{0}“ roh {1}–{2} {3} → {4}", name, a.id, b.id, what, entityText(s.feature.entities.find((x) => x.id === nm.added[0])!))}${cmd.free ? tr(" (bez vazeb)") : ""}${s.text}`);
    }
    case "move":
    case "copy":
    case "rotate":
    case "scale":
    case "mirror": {
      const chosen = need(cmd.ids);
      const ids = new Set(chosen.map((e) => e.id));
      if (cmd.kind === "mirror") {
        let a: Vec2;
        let b: Vec2;
        let axisText: string;
        if ("base" in cmd.axis) {
          a = [0, 0];
          b = cmd.axis.base === "X" ? [1, 0] : [0, 1];
          axisText = tr("osa {0}", cmd.axis.base);
        } else if ("id" in cmd.axis) {
          const ax = entOf(sk, cmd.axis.id);
          if (ax.type !== "line") throw new Error(tr("osa zrcadlení je úsečka – {0} je {1}", ax.id, ax.type));
          [a, b] = [ax.a, ax.b];
          axisText = tr("osa {0}", ax.id);
        } else {
          a = P(cmd.axis.a).p;
          b = P(cmd.axis.b, a).p;
          axisText = tr("osa {0}–{1}", pt(a), pt(b));
        }
        if (d2(a, b) < 1e-9) throw new Error(tr("osa zrcadlení: dva různé body"));
        const copies = chosen.map((x) => transformEntity(x, xfMirror(a, b), true));
        const nm = renameNew(sk.entities, [...sk.entities, ...copies]);
        const s = settle(sk, nm.entities);
        return done(s.feature, `${s.ok ? "✓" : "⚠"} ${tr("ve skice „{0}“ zrcadleno {1} podle {2} → kopie {3}", name, idList(cmd.ids), axisText, idList(nm.added))}${s.text}`);
      }
      let T: Xf;
      let what: string;
      if (cmd.kind === "move" || cmd.kind === "copy") {
        const d: Vec2 =
          cmd.by ??
          (() => {
            const a = P(cmd.from!).p;
            const b = P(cmd.to!, a).p;
            return [b[0] - a[0], b[1] - a[1]];
          })();
        T = xfMove(d);
        what = tr("o [{0}; {1}]", fmt(d[0]), fmt(d[1]));
        if (cmd.kind === "copy") {
          const made = linearPattern(chosen, d, cmd.count + 1);
          const nm = renameNew(sk.entities, [...sk.entities, ...made]);
          const s = settle(sk, nm.entities);
          return done(s.feature, `${s.ok ? "✓" : "⚠"} ${tr("ve skice „{0}“ zkopírováno {1} {2}{3} → {4}", name, idList(cmd.ids), what, cmd.count > 1 ? tr(" ({0}×)", cmd.count) : "", idList(nm.added))}${s.text}`);
        }
      } else {
        const rs = cmd as Extract<SketchToolCmd, { kind: "rotate" | "scale" }>;
        const c = rs.c ? P(rs.c).p : ([0, 0] as Vec2);
        T = rs.kind === "rotate" ? xfRotate(c, rs.ang) : xfScale(c, rs.k);
        what = rs.kind === "rotate" ? tr("o {0}° kolem {1}", fmt(rs.ang), pt(c)) : tr("{0}× kolem {1}", fmt(rs.k), pt(c));
        if (!rs.c) what += tr(" (počátek – střed nezadán)");
      }
      // přesun / otočení / měřítko na místě: vazby „Pevně“ vybraných entit jdou s nimi, řešič drží vybrané entity (jako skicář)
      const next = sk.entities.map((x) => (ids.has(x.id) ? transformEntity(x, T) : x));
      const cons = moveAnchors(sk.constraints ?? [], next, ids);
      const s = settle(sk, next, cons, sk.dims ?? [], Object.fromEntries([...ids].map((id) => [id, 1])));
      const notes = maxShift(s.feature.entities, next, ids) > 1e-3 ? [`⚠ ${tr("část výběru zůstala na místě – drží ji vazby nebo kóty k entitám mimo výběr (např. „Pevně“, kóta od počátku); přidejte je do příkazu, nebo vazbu smažte")}`] : [];
      const verb = cmd.kind === "move" ? tr("přesunuto") : cmd.kind === "rotate" ? tr("otočeno") : tr("změněno měřítko");
      return done(s.feature, `${s.ok ? "✓" : "⚠"} ${tr("ve skice „{0}“ {1} {2} {3}", name, verb, idList(cmd.ids), what)}${s.text}`, notes);
    }
    case "pattern": {
      const chosen = need(cmd.ids);
      let made: SketchEntity[];
      let what: string;
      if (cmd.circular) {
        const c = cmd.circular.c ? P(cmd.circular.c).p : ([0, 0] as Vec2);
        made = circularPattern(chosen, c, cmd.n, cmd.circular.total);
        what = tr("kruhové {0} ks v {1}° kolem {2}", cmd.n, fmt(cmd.circular.total), pt(c)) + (cmd.circular.c ? "" : tr(" (počátek – střed nezadán)"));
      } else {
        made = linearPattern(chosen, cmd.step!, cmd.n, cmd.step2, cmd.n2 ?? 1);
        what = tr("lineární {0} ks po [{1}; {2}]", cmd.n, fmt(cmd.step![0]), fmt(cmd.step![1])) + (cmd.n2 && cmd.step2 ? tr(" × {0} ks po [{1}; {2}]", cmd.n2, fmt(cmd.step2[0]), fmt(cmd.step2[1])) : "");
      }
      const nm = renameNew(sk.entities, [...sk.entities, ...made]);
      const s = settle(sk, nm.entities);
      return done(
        s.feature,
        `${s.ok ? "✓" : "⚠"} ${tr("ve skice „{0}“ pole {1} z {2} → nové entity {3}", name, what, idList(cmd.ids), nm.added.length > 6 ? `${nm.added[0]}–${nm.added[nm.added.length - 1]} (${nm.added.length})` : idList(nm.added))}${s.text}`,
      );
    }
    case "explode": {
      const chosen = need(cmd.ids);
      const bad = chosen.filter((e) => explode(e).length === 1 && explode(e)[0] === e);
      if (bad.length) throw new Error(tr("rozložit lze obdélník, mnohoúhelník, drážku a lomenou čáru – {0}", bad.map((e) => `${e.id} ${e.type}`).join(", ")));
      const out: SketchEntity[] = [];
      for (const e of sk.entities) out.push(...(cmd.ids.includes(e.id) ? explode(e) : [e]));
      const nm = renameNew(sk.entities, out);
      const s = settle(sk, nm.entities);
      return done(s.feature, `${s.ok ? "✓" : "⚠"} ${tr("ve skice „{0}“ rozloženo {1} → {2}", name, idList(cmd.ids), idList(nm.added))}${s.text}`);
    }
    case "measure": {
      const picks: MeasurePick[] = cmd.refs.map((t): MeasurePick => {
        if (isId(t)) {
          const e = entOf(sk, t);
          if (e.type === "point") return { kind: "point", p: e.p, ref: { e: e.id, k: "p" } };
          return {
            kind: e.type === "line" ? "line" : e.type === "circle" || e.type === "arc" ? "circle" : "entity",
            ref: { e: e.id, k: "self" },
          };
        }
        const dm = /^([^.]+)\.(.+)$/.exec(t);
        if (dm && !FUNC.test(t)) {
          const e = entOf(sk, dm[1]);
          const k = normKey(e, dm[2]);
          const map = new Map(sk.entities.map((x) => [x.id, x]));
          if (/^[gs]\d+$/.test(k) && refLine(map, { e: e.id, k })) return { kind: "line", ref: { e: e.id, k } };
        }
        const r = P({ ref: t });
        return { kind: "point", p: r.p, ...(r.ref ? { ref: r.ref } : {}) };
      });
      for (const p of picks) if (p.kind === "circle" && !refCircle(new Map(sk.entities.map((x) => [x.id, x])), p.ref)) throw new Error(tr("entitu {0} nelze změřit", p.ref.e));
      const m = measurePicks(sk.entities, picks, (n, dd = 3) => fmt(Math.round(n * 10 ** dd) / 10 ** dd));
      res.log.push(`= ${tr("měřit ve skice „{0}“ {1}", name, cmd.refs.join(" "))} · ${m.title}${m.rows.length ? ": " + m.rows.map(([k, v]) => `${k} ${v}`).join(" · ") : ""}`);
      return res;
    }
    case "tanArc": {
      const dm = /^([^.]+)\.(.+)$/.exec(cmd.from)!;
      const src = entOf(sk, dm[1]);
      const k = normKey(src, dm[2]);
      if (!((src.type === "line" && (k === "a" || k === "b")) || (src.type === "arc" && (k === "a" || k === "c")))) throw new Error(tr("tečný oblouk začíná na konci úsečky (e1.a / e1.b) nebo oblouku (e2.a / e2.c) – {0}", cmd.from));
      const s0 = refPoint(new Map(sk.entities.map((x) => [x.id, x])), {
        e: src.id,
        k,
      })!;
      const to = P(cmd.to, s0);
      const arc = tangentArc(sk.entities, { e: src.id, k }, s0, to.p);
      if (!arc) throw new Error(tr("tečný oblouk z {0} do {1} nelze vytvořit (bod leží na tečně – použijte úsečku)", cmd.from, pt(to.p)));
      const [named] = withTextIds(sk.entities, [arc]);
      const extra: SketchConstraint[] = cmd.free
        ? []
        : [
            {
              id: uidLocal(),
              type: "coincident",
              refs: [
                { e: src.id, k },
                { e: named.id, k: "a" },
              ],
            },
            {
              id: uidLocal(),
              type: "tangent",
              refs: [
                { e: src.id, k: "self" },
                { e: named.id, k: "self" },
              ],
            },
            ...snapConstraints(sk, named, to),
          ];
      return addChecked(sk, [named], extra, (s, notes) =>
        done(s.feature, `${s.ok ? "✓" : "⚠"} ${tr("ve skice „{0}“ tečný oblouk {1}", name, entityText(s.feature.entities.find((x) => x.id === named.id)!))}${cmd.free ? tr(" (bez vazeb)") : ""}${s.text}`, notes),
      );
    }
    case "slotArc": {
      const c = P(cmd.c);
      const s0 = P(cmd.s, c.p);
      const e0 = P(cmd.e, s0.p);
      const r = slotArcEntities(c.p, s0.p, e0.p, cmd.w);
      if (!r) throw new Error(tr("drážka oblouk: šířka {0} musí být menší než dvojnásobek poloměru osy ({1}) a body osy různé", fmt(cmd.w), fmt(2 * d2(c.p, s0.p))));
      const nm = renameNew(sk.entities, [...sk.entities, ...r.entities], r.constraints);
      const center = nm.entities.find((x) => x.id === nm.added[0])!;
      // jako skicář: bod středu se váže ke středu vnějšího oblouku (k: "center")
      const extra = cmd.free ? [] : snapConstraints(sk, center, c, "center");
      const base: SketchF = {
        ...sk,
        entities: nm.entities,
        constraints: [...(sk.constraints ?? []), ...nm.constraints],
      };
      const notes: string[] = [];
      const withSnap = addConstraintsChecked(base, extra, notes);
      const s = settle(sk, withSnap.entities, withSnap.constraints);
      return done(s.feature, `${s.ok ? "✓" : "⚠"} ${tr("ve skice „{0}“ drážka obloukem R{1} šířka {2} → {3}", name, fmt(d2(c.p, s0.p)), fmt(cmd.w), idList(nm.added))}${s.text}`, notes);
    }
    case "points": {
      const r = parseCoordList(cmd.text);
      if (!r.ok)
        throw new Error(
          r.reason === "odd"
            ? tr("seznam souřadnic má lichý počet čísel ({0}) – čísla musí jít po dvojicích X Y", r.numbers)
            : r.reason === "text"
              ? tr("seznam souřadnic: „{0}“ není číslo (čísla po dvojicích X Y)", r.token ?? "?")
              : r.reason === "many"
                ? tr("seznam souřadnic je příliš dlouhý")
                : tr("seznam souřadnic je prázdný – čísla po dvojicích X Y"),
        );
      if (r.points.length < 2) throw new Error(tr("seznam má jediný bod – čára potřebuje aspoň dva"));
      const out = entitiesFromPoints(cmd.as, r.points, {
        fixed: !cmd.free,
        coincident: true,
      });
      const nm = renameNew(sk.entities, [...sk.entities, ...out.entities], out.constraints);
      const kept = pruneRedundant(nm.entities, sk.constraints ?? [], sk.dims ?? [], nm.constraints);
      const s = settle(sk, nm.entities, [...(sk.constraints ?? []), ...kept.constraints], [...(sk.dims ?? []), ...kept.dims]);
      const what = cmd.as === "line" ? tr("řetěz úseček") : cmd.as === "spline" ? tr("spline") : tr("lomená čára");
      const anchor = cmd.free ? tr("bez ukotvení") : out.anchor === "points" ? tr("body ukotveny vazbou „Pevně“") : out.anchor === "entity" ? tr("křivka ukotvena jednou vazbou „Pevně“") : tr("bez ukotvení (bodů je příliš mnoho)");
      return done(s.feature, `${s.ok ? "✓" : "⚠"} ${tr("ve skice „{0}“ ze seznamu {1} bodů → {2} {3}, {4}", name, r.points.length, what, idList(nm.added), anchor)}${r.merged ? tr(" · opakované body vynechány: {0}", r.merged) : ""}${s.text}`);
    }
    case "draw": {
      if (!entityParser) throw new Error(tr("kreslení s odkazy na body potřebuje rozbor entit (textové příkazy)"));
      // odkazy → souřadnice zleva doprava; předchozí bod = poslední dvě čísla před odkazem (kolmo / tečně navazují na něj)
      const tk = words(cmd.text);
      const out: string[] = [];
      const snaps: Resolved[] = [];
      const nums: number[] = [];
      for (const t of tk) {
        if (isPtRef(t)) {
          const prev = nums.length >= 2 ? ([nums[nums.length - 2], nums[nums.length - 1]] as Vec2) : null;
          const r = P({ ref: t }, prev);
          snaps.push(r);
          out.push(String(r.p[0]), String(r.p[1]));
          nums.push(r.p[0], r.p[1]);
        } else {
          out.push(/[\s;]/.test(t) ? `"${t}"` : t);
          if (isNum(t)) nums.push(num(t));
        }
      }
      const ents = entityParser.entities(out.join(" "));
      const named = withTextIds(sk.entities, ents);
      const extra = cmd.free ? [] : named.flatMap((e) => snaps.flatMap((r) => snapConstraints(sk, e, r)));
      const text = named.map((e) => entityText(e)).join(", ");
      return addChecked(sk, named, extra, (s, notes) => done(s.feature, `${s.ok ? "✓" : "⚠"} ${tr("do skici „{0}“: {1}", name, text)}${extra.length ? tr(" · vazby k uchopeným bodům: {0}", extra.length) : ""}${s.text}`, notes));
    }
    case "import":
      return importFile(res, si, cmd, env);
    case "finish": {
      const a = solveSketchFeature(sk);
      const n = sk.entities.length;
      if (cmd.close && n === 0) {
        doc.features.splice(si, 1);
        res.changed = true;
        res.removed.push(sk.id);
        env.closeSketch?.(sk.id, "close");
        res.log.push(tr("✓ skica „{0}“ zavřena – byla prázdná, proto smazána (jako tlačítko Zavřít)", name));
        return res;
      }
      env.closeSketch?.(sk.id, cmd.close ? "close" : "finish");
      res.log.push(`✓ ${cmd.close ? tr("skica „{0}“ zavřena", name) : tr("skica „{0}“ dokončena", name)}: ${tr("{0} entit", n)} · ${a.text}${cmd.close ? "" : tr(" · další krok: vysunout H / rotovat …")}`);
      return res;
    }
  }
}
const uidLocal = () => Math.random().toString(36).slice(2, 9);
function addChecked(sk: SketchF, added: SketchEntity[], extra: SketchConstraint[], then: (s: { feature: SketchF; text: string; ok: boolean }, notes: string[]) => SketchToolResult): SketchToolResult {
  const notes: string[] = [];
  const base = addConstraintsChecked({ ...sk, entities: [...sk.entities, ...added] }, extra, notes);
  const s = settle(sk, base.entities, base.constraints ?? []);
  return then(s, notes);
}

/* ───────────────────────── import souboru do skici ───────────────────────── */
function b64(data: Uint8Array): string {
  let s = "";
  for (let i = 0; i < data.length; i += 0x8000) s += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return btoa(s);
}
/** rozměr obrázku z hlavičky PNG / JPEG (bez dekódování) */
export function imageSize(data: Uint8Array): { type: "image/png" | "image/jpeg"; w: number; h: number } | null {
  if (data.length > 24 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) {
    const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
    return { type: "image/png", w: v.getUint32(16), h: v.getUint32(20) };
  }
  if (data.length > 4 && data[0] === 0xff && data[1] === 0xd8) {
    let i = 2;
    while (i + 9 < data.length) {
      if (data[i] !== 0xff) return null;
      const mk = data[i + 1];
      const len = (data[i + 2] << 8) | data[i + 3];
      if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc)
        return {
          type: "image/jpeg",
          h: (data[i + 5] << 8) | data[i + 6],
          w: (data[i + 7] << 8) | data[i + 8],
        };
      i += 2 + len;
    }
  }
  return null;
}
async function importFile(res: SketchToolResult, si: number, cmd: Extract<SketchToolCmd, { kind: "import" }>, env: SketchToolEnv): Promise<SketchToolResult> {
  const doc = res.doc;
  const sk = doc.features[si] as SketchF;
  if (!env.readInput) throw new Error(tr("skica import: soubor „{0}“ přiložte (CLI --input, konzole: přiložit soubor, window.mncad.attach)", cmd.file));
  const f = await env.readInput(cmd.file);
  const ext = (/\.([^.]+)$/.exec(f.name)?.[1] ?? "").toLowerCase();
  if (ext === "dxf") {
    let r;
    try {
      r = dxfForSketch(new TextDecoder().decode(f.data), {
        ...(cmd.unit ? { unit: cmd.unit } : {}),
        toOrigin: cmd.toOrigin,
        ...(cmd.offset ? { offset: cmd.offset } : {}),
        ...(cmd.layers ? { layers: cmd.layers } : {}),
      });
    } catch (e) {
      throw new Error(tr("„{0}“ není čitelné DXF: {1}", f.name, (e as Error).message));
    }
    if (!r.entities.length) throw new Error(tr("v „{0}“ nejsou entity pro skicu (úsečky, oblouky, kružnice, křivky){1}", f.name, cmd.layers ? tr(" v hladinách {0}", cmd.layers.join(", ")) : ""));
    const named = withTextIds(sk.entities, r.entities);
    doc.features[si] = { ...sk, entities: [...sk.entities, ...named] };
    res.changed = true;
    const skipped = Object.entries(r.skipped).map(([t, n]) => `${t} ×${n}`);
    const size = r.bbox ? ` · ${fmt(r.bbox[1][0] - r.bbox[0][0])} × ${fmt(r.bbox[1][1] - r.bbox[0][1])} mm` : "";
    const ids = named.length > 6 ? `${named[0].id}–${named[named.length - 1].id}` : idList(named.map((e) => e.id));
    res.log.push(
      `✓ ${tr("do skici „{0}“ importováno z „{1}“: {2} entit ({3}){4}", sk.name, f.name, named.length, ids, size)}${r.fileUnit ? tr(" · jednotky souboru {0}", r.fileUnit) : ""}${skipped.length ? tr(" · přeskočeno: {0}", skipped.join(", ")) : ""}`,
    );
    return res;
  }
  if (ext === "dwg") throw new Error(tr('DWG do skici: v aplikaci window.mncad.importFile({{ name, base64 }}, {{ as: "sketch" }}), v textu převeďte výkres na DXF (2d otevřít → 2d export dxf)'));
  if (ext === "pdf") throw new Error(tr("PDF jako podklad skici vložte v aplikaci (skicář → Podklad); text vloží obrázek PNG nebo JPEG"));
  const img = imageSize(f.data);
  if (!img || !img.w || !img.h) throw new Error(tr("skica import: „{0}“ – do skici lze importovat DXF (entity) nebo obrázek PNG / JPEG (podklad)", f.name));
  const src = `data:${img.type};base64,${b64(f.data)}`;
  if (src.length > UNDERLAY_MAX_CHARS)
    throw new Error(tr("obrázek „{0}“ je pro podklad příliš velký ({1} kB, nejvýš {2} kB) – zmenšete ho, nebo ho vložte v aplikaci tlačítkem Podklad (zmenší ho sám)", f.name, Math.round(src.length / 1024), Math.round(UNDERLAY_MAX_CHARS / 1024)));
  const center = cmd.center ?? [0, 0];
  const had = !!doc.underlays?.[sk.id];
  const u = newUnderlay({
    src,
    w: img.w,
    h: img.h,
    name: f.name.replace(/^.*[\\/]/, ""),
    center,
    ...(cmd.width ? { mmPerPx: cmd.width / img.w } : {}),
  });
  doc.underlays = { ...(doc.underlays ?? {}), [sk.id]: u };
  res.changed = true;
  res.log.push(
    `✓ ${tr("skica „{0}“: podklad „{1}“ {2} × {3} px, šířka {4} mm, střed {5}{6}", sk.name, u.name ?? f.name, img.w, img.h, fmt(u.w * u.mmPerPx), pt(center), cmd.center ? "" : tr(" (počátek – střed nezadán)"))}${had ? tr(" · dosavadní podklad nahrazen") : ""}`,
  );
  return res;
}

/* ───────────────────────── entity jako ruční nástroje (kružnice / obdélník body, oblouk středem) ───────────────────────── */
const POINTS_W = W("body", "bodem", "bodů", "bodu", "points", "pts", "punkte");
/**
 * Varianty entit podle ručních nástrojů skicáře (táž geometrie – sketch-tools.ts, sketch.ts):
 * `kružnice body x1 y1 x2 y2` (Kružnice 2 body – průměr), `kružnice body x1 y1 x2 y2 x3 y3` (Kružnice 3 body),
 * `obdélník body x1 y1 x2 y2 x3 y3` (Obdélník 3 body – hrana p1→p2, výška k p3), `oblouk středem cx cy x1 y1 x2 y2`
 * (Oblouk středem – proti směru hodin). `kind` = kanonický druh entity (circle / rect / arc); null = běžný zápis.
 */
export function entityVariant(kind: string, rest: string[], construction: boolean): SketchEntity | null {
  let tk = rest;
  if (/^[23]$/.test(tk[0] ?? "") && POINTS_W.has(fold(tk[1] ?? ""))) tk = tk.slice(1);
  const pts = POINTS_W.has(fold(tk[0] ?? ""));
  const center = kind === "arc" && CENTER_W.has(fold(tk[0] ?? ""));
  if (!pts && !center) return null;
  const nums = tk.slice(1);
  const use =
    kind === "circle"
      ? tr("kružnice body x1 y1 x2 y2 (průměr) · kružnice body x1 y1 x2 y2 x3 y3 (tři body na kružnici)")
      : kind === "rect"
        ? tr("obdélník body x1 y1 x2 y2 x3 y3 – hrana p1→p2, výška k bodu p3 (jako Obdélník 3 body)")
        : tr("oblouk středem cx cy x1 y1 x2 y2 – střed, začátek (poloměr) a směr konce, proti směru hodin");
  if (nums.some((t) => !isNum(t)) || nums.length % 2) throw new Error(use);
  const P: Vec2[] = [];
  for (let i = 0; i < nums.length; i += 2) P.push([num(nums[i]), num(nums[i + 1])]);
  const base = construction ? { construction: true } : {};
  let e: SketchEntity | null = null;
  if (kind === "circle" && pts) {
    if (P.length === 2) e = circleFrom2(P[0], P[1]);
    else if (P.length === 3) {
      const cc = circleFrom3(P[0], P[1], P[2]);
      if (!cc) throw new Error(tr("tři body kružnice leží v přímce"));
      e = {
        id: uidLocal(),
        type: "circle",
        cx: r6(cc.c[0]),
        cy: r6(cc.c[1]),
        r: r6(cc.r),
      };
    } else throw new Error(use);
    if (!e) throw new Error(tr("body kružnice jsou totožné"));
  } else if (kind === "rect" && pts) {
    if (P.length !== 3) throw new Error(use);
    e = rectFrom3(P[0], P[1], P[2]);
    if (!e) throw new Error(tr("obdélník body: první dva body musí být různé a třetí mimo jejich přímku"));
  } else if (center) {
    if (P.length !== 3) throw new Error(use);
    e = arcFromCenter(P[0], P[1], P[2]);
    if (!e) throw new Error(tr("oblouk středem: začátek nesmí ležet ve středu"));
  } else throw new Error(use);
  return { ...e, ...base };
}

/* ───────────────────────── uchopení (přepínače skicáře) ───────────────────────── */
/** druhy uchopení skicáře (panel vlevo nahoře) + mřížka (pás), vodítka (⋯), automatické vazby (AV) a kóty při kreslení */
export type SnapMode = "end" | "mid" | "center" | "quad" | "int" | "near" | "perp" | "tan" | "origin" | "grid" | "infer" | "auto" | "dims";
export const SNAP_MODES: SnapMode[] = ["end", "mid", "center", "quad", "int", "near", "perp", "tan", "origin", "grid", "infer", "auto", "dims"];
/** `uchopení` (výpis) · `uchopení průsečík vyp` · `uchopení kolmo tečně zap` · `uchopení vše zap` – on null = přepnout (jako klik) */
export type SnapCmd = { kind: "snap"; modes: SnapMode[]; on: boolean | null };
/** popisky jako tlačítka skicáře */
export const SNAP_MODE_LABEL: Record<SnapMode, string> = {
  end: "Koncový bod",
  mid: "Střed úsečky",
  center: "Střed křivky",
  quad: "Kvadrant",
  int: "Průsečík",
  near: "Na křivce",
  perp: "Kolmo",
  tan: "Tečně",
  origin: "Počátek",
  grid: "Přichytit k mřížce",
  infer: "Zarovnání (vodítka)",
  auto: "Automatické vazby",
  dims: "Kóty při kreslení",
};
const SNAP_HEAD = W("uchopení", "uchopeni", "uchop", "uchopit", "snap", "snaps", "osnap", "fang", "objektfang");
const SNAP_WORDS: [SnapMode | "all", Set<string>][] = [
  ["end", W("koncový bod", "koncovy bod", "koncový", "koncovy", "konce", "konec", "end", "endpoint", "end point", "endpunkt")],
  ["mid", W("střed úsečky", "stred usecky", "polovina", "mid", "midpoint", "mitte", "mittelpunkt linie")],
  ["center", W("střed křivky", "stred krivky", "střed", "stred", "středy", "stredy", "center", "centre", "zentrum")],
  ["quad", W("kvadrant", "kvadranty", "quadrant", "quadrants", "quadranten")],
  ["int", W("průsečík", "prusecik", "průsečíky", "prusečiky", "prusečíky", "intersection", "int", "schnittpunkt", "schnitt")],
  ["near", W("na křivce", "na krivce", "nejbližší", "nejblizsi", "blízko", "blizko", "near", "nearest", "on curve", "nächster", "naechster", "auf kurve")],
  ["perp", W("kolmo", "kolmice", "perp", "perpendicular", "lot", "senkrecht")],
  ["tan", W("tečně", "tecne", "tečna", "tecna", "tangent", "tangente", "tangential")],
  ["origin", W("počátek", "pocatek", "origin", "ursprung")],
  ["grid", W("mřížka", "mrizka", "mřížku", "mrizku", "přichytit k mřížce", "prichytit k mrizce", "grid", "snap grid", "raster", "gitter")],
  ["infer", W("vodítka", "voditka", "zarovnání", "zarovnani", "zarovnání vodítka", "zarovnani voditka", "guides", "inference", "alignment", "ausrichtung", "hilfslinien", "spurlinien")],
  ["auto", W("vazby", "automatické vazby", "automaticke vazby", "av", "auto vazby", "constraints", "auto constraints", "autoconstraints", "bedingungen", "automatische bedingungen", "auto bedingungen")],
  ["dims", W("kóty", "koty", "kóty při kreslení", "koty pri kresleni", "kótovat", "kotovat", "dims", "dimensions", "auto dims", "bemaßung", "bemassung", "maße", "masse")],
  ["all", W("vše", "vse", "všechna", "vsechna", "všechny", "vsechny", "all", "alle")],
];
const ON = W("zap", "zapnout", "zapnuto", "ano", "on", "yes", "ein", "an", "ja", "1", "true");
const OFF = W("vyp", "vypnout", "vypnuto", "ne", "off", "no", "aus", "nein", "0", "false");
/** OSNAP druhy (panel uchopení) – `uchopení vše` je zapne / vypne najednou (mřížka, vodítka, vazby a kóty mají vlastní přepínač) */
export const SNAP_OSNAP: SnapMode[] = ["end", "mid", "center", "quad", "int", "near", "perp", "tan", "origin"];

export function parseSnapCommand(tokens: string[]): SnapCmd | null {
  if (!SNAP_HEAD.has(fold(tokens[0] ?? ""))) return null;
  const tk = tokens.slice(1);
  const use = tr("uchopení [koncový bod|střed úsečky|střed křivky|kvadrant|průsečík|na křivce|kolmo|tečně|počátek|mřížka|vodítka|vazby|kóty|vše …] [zap|vyp] – bez druhu výpis; bez zap/vyp přepne");
  const modes: SnapMode[] = [];
  let on: boolean | null = null;
  for (let i = 0; i < tk.length; ) {
    let hit = false;
    for (const n of [4, 3, 2, 1]) {
      if (i + n > tk.length) continue;
      const w = fold(tk.slice(i, i + n).join(" "));
      if (n === 1 && (ON.has(w) || OFF.has(w))) {
        if (on !== null) throw new Error(use);
        on = ON.has(w);
        i += 1;
        hit = true;
        break;
      }
      const m = SNAP_WORDS.find(([, set]) => set.has(w));
      if (m) {
        for (const k of m[0] === "all" ? SNAP_OSNAP : [m[0]]) if (!modes.includes(k)) modes.push(k);
        i += n;
        hit = true;
        break;
      }
    }
    if (!hit) throw new Error(tr("uchopení: neznámé slovo „{0}“ – {1}", tk[i], use));
  }
  if (on !== null && !modes.length) throw new Error(use);
  return { kind: "snap", modes, on };
}
/** text stavu uchopení: „Koncový bod ✓ · Průsečík ✗ …“ */
export function snapStateText(state: Record<SnapMode, boolean>, only?: SnapMode[]): string {
  return (only?.length ? only : SNAP_MODES).map((k) => `${tr(SNAP_MODE_LABEL[k])} ${state[k] ? tr("zap") : tr("vyp")}`).join(" · ");
}
