/**
 * Vlna 27 – textové příkazy `rozvin …` (EN `develop`, DE `abwickeln`):
 *   rozvin kužel d1=400 d2=200 h=300 t=1 [šev=zámek 10] [název "Kužel"]   → prvek historie „Stáčený tvar“ (těleso i rozvin)
 *   rozvin stav ["Kužel"] · rozvin export dxf|svg|pdf [A3] ["Kužel"] · rozvin výkres ["Kužel"] · rozvin tvary [kužel]
 *   rozvin plocha F3 [F5 …] [export dxf|svg|pdf [A3]] [výkres] [t=2 k=0,4]
 */
import { tr } from "../i18n";
import { uid, type Feature } from "../types";
import { allChoices, allParams, clean, defaults, shapeLabel, SHAPES, type ShapeId } from "./spec";
import { SHAPE_EXT } from "./source";
import { parseTubeCmd } from "../w28trubky/text";
import type { PatternFormat } from "./draft";

export type DevelopCmd =
  | { op: "status"; name?: string }
  | { op: "shapes"; shape?: ShapeId }
  | { op: "export"; format: PatternFormat; paper: string; name?: string }
  | { op: "drawing"; name?: string }
  | { op: "tube"; what: "status" | "check" | "csv" | "pattern"; name?: string; format?: PatternFormat; which?: "all" | "a" | "b" | "ends"; drawing?: boolean; paper: string }
  | { op: "face"; faces: number[]; t?: number; k?: number; format?: PatternFormat; paper: string; drawing?: boolean };
export type DevelopOp = { k: "feature"; feature: Feature; line: number } | { k: "develop"; cmd: DevelopCmd; line: number };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const HEAD = new Set(["rozvin", "rozvinout", "develop", "unroll", "abwickeln", "abwicklung"]);
const words = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => v.split(" ").map((w) => [fold(w), k])));
const SHAPE_WORD = words({
  valec: "valec válec roura trubka cylinder tube zylinder rohr",
  kuzel: "kuzel kužel komolý cone frustum kegel kegelstumpf",
  trychtyr: "trychtyr trychtýř trichtýř nálevka funnel trichter",
  vystredny: "vystredny výstředný šikmý excentrický eccentric oblique exzentrisch schief",
  ctverec: "ctverec čtverec čtverecnakruh square squaretoround quadrat",
  prechod: "prechod přechod transition übergang",
  koleno: "koleno oblouk elbow bend bogen segmentbogen",
  odbocka: "odbocka odbočka průnik branch tee abzweig stutzen",
  kalhoty: "kalhoty kalhotový pants breeches hosenstück hosenrohr",
  koule: "koule sphere ball kugel",
  vaza: "vaza váza vase profil",
}) as Record<string, ShapeId>;
/** přídavná slova názvu tvaru, která nic neznamenají („kužel komolý“, „čtverec na kruh“) */
const FILL = new Set(["na", "kruh", "to", "round", "auf", "rund", "kuzel", "kus", "piece", "cone", "trubky", "ze", "segmentu"]);
const KEY = words({
  t: "t plech tloustka tloušťka thickness dicke blechdicke",
  k: "k kfaktor k-faktor kfactor",
  h: "h vyska výška height höhe",
  d: "d prumer průměr diameter durchmesser",
  n: "n dilku dílků pasu pásů gores pieces teile",
  tol: "tol odchylka tolerance abweichung",
  e: "e posun offset versatz",
  parts: "parts kusu kusů",
  seam: "seam sev šev naht",
  ref: "ref rozmery rozměry dims maße",
  points: "points body průměry prumery tabulka punkte",
  method: "method zpusob způsob dily díly methode",
  curve: "curve mezi",
  sheet: "sheet tabule plate tafel",
  name: "name nazev název jako",
  sketchId: "sketchid skica sketch skizze",
});
const VAL = words({
  outer: "vnejsi vnější outer außen",
  mid: "stredni střední mid mittel",
  inner: "vnitrni vnitřní inner innen",
  butt: "natupo butt stumpf",
  lap: "preplatovani přeplátování přeplatovaný lap überlappt",
  lock: "zamek zámek lock falz",
  gore: "dilky dílky svislé svisle gore gores segmente",
  band: "pasy pásy vodorovné vodorovne band bands ringe",
  spin: "pristrih přístřih kruhovy kruhový spin blank ronde",
  smooth: "plynule smooth glatt",
  line: "rovne rovně line gerade",
  circle: "kruh circle kreis",
  rect: "obdelnik obdélník rect rectangle rechteck",
  ellipse: "elipsa oval ovál ellipse",
  poly: "mnohouhelnik mnohoúhelník poly polygon vieleck",
  auto: "auto navrhnout",
  angle: "uhel úhel angle winkel",
});
const FMT = new Set(["dxf", "svg", "pdf"]);
const PAPER = /^(a[0-5]|\d+(?:[.,]\d+)?[x×]\d+(?:[.,]\d+)?)$/i;
const num = (s: string) => (/^[+-]?(\d+[.,]?\d*|[.,]\d+)(mm|°)?$/i.test(s) ? parseFloat(s.replace(",", ".")) : NaN);

export const developUsage = () => tr('rozvin <tvar> klíč=hodnota … · rozvin stav · rozvin export dxf|svg|pdf [A3] · rozvin výkres · rozvin plocha F3 · rozvin tvary (tvary: {0})', SHAPES.join(", "));
/** nápověda klíčů jednoho tvaru */
export function shapeHelp(s: ShapeId): string {
  const d = defaults(s);
  return `${s} – ${shapeLabel(s)}: ${[...(s === "vaza" ? [`points="${String(d.points)}"`] : []), ...allParams(s).map((p) => `${p.key}=${String(d[p.key]).replace(".", ",")}`), ...allChoices(s).map((c) => `${c.key}=${c.options.map((o) => o.v).join("|")}`)].join(" ")}`;
}

type Tok = { t: string; q: boolean };
/** slova; `klíč="text s mezerami"` zůstane pohromadě */
const tokens = (line: string): Tok[] => [...line.trim().matchAll(/([^\s="„]+)=(?:"([^"]*)"|„([^“”"]*)[“”"])|"([^"]*)"|„([^“”"]*)[“”"]|(\S+)/g)].map((m) => (m[1] !== undefined ? { t: `${m[1]}=${m[2] ?? m[3]}`, q: false } : { t: m[4] ?? m[5] ?? m[6], q: m[6] === undefined }));

/** null = jiný příkaz; chyba zápisu = výjimka s nápovědou */
export function parseDevelopLine(line: string, no: number, name: (label: string) => string): DevelopOp | null {
  // TR28: trubka stav / kontrola / csv / rozvin (w28trubky)
  const tube = parseTubeCmd(line);
  if (tube) return { k: "develop", cmd: tube, line: no };
  const tk = tokens(line);
  if (!tk.length || tk[0].q || !HEAD.has(fold(tk[0].t).replace(/:$/, ""))) return null;
  const w = (i: number) => (tk[i] && !tk[i].q ? fold(tk[i].t) : "");
  const cmd = (c: DevelopCmd): DevelopOp => ({ k: "develop", cmd: c, line: no });
  const bad = (i: number): never => {
    throw new Error(tr("rozvin: nerozumím „{0}“ – {1}", tk[i]?.t ?? "", developUsage()));
  };
  const h = w(1);
  /** zbytek řádku: papír, název prvku */
  const rest = (from: number) => {
    let paper = "A4";
    let nm: string | undefined;
    for (let i = from; i < tk.length; i++) {
      if (tk[i].q) nm = tk[i].t;
      else if (PAPER.test(tk[i].t)) paper = tk[i].t.toUpperCase().replace("X", "x");
      else if (KEY[w(i)] === "name" && tk[i + 1]) nm = tk[++i].t;
      else bad(i);
    }
    return { paper, ...(nm !== undefined ? { name: nm } : {}) };
  };
  if (!h && !tk[1]?.q) return cmd({ op: "status" });
  if (tk[1]?.q || h === "stav" || h === "status") {
    const { paper, ...o } = rest(tk[1]?.q ? 1 : 2);
    void paper;
    return cmd({ op: "status", ...o });
  }
  if (h === "tvary" || h === "shapes" || h === "formen" || h === "napoveda" || h === "help" || h === "hilfe") {
    if (!tk[2]) return cmd({ op: "shapes" });
    const s = SHAPE_WORD[w(2)];
    return s ? cmd({ op: "shapes", shape: s }) : bad(2);
  }
  if (h === "vykres" || h === "drawing" || h === "zeichnung") {
    const { paper, ...o } = rest(2);
    void paper;
    return cmd({ op: "drawing", ...o });
  }
  if (h === "export" || h === "exportovat" || FMT.has(h)) {
    const i = FMT.has(h) ? 1 : 2;
    if (!FMT.has(w(i))) throw new Error(tr("rozvin export: dxf, svg nebo pdf (pdf tiskne 1:1 po listech, papír A4–A0 nebo 610x5000)"));
    return cmd({ op: "export", format: w(i) as PatternFormat, ...rest(i + 1) });
  }
  if (h === "plocha" || h === "plochy" || h === "face" || h === "faces" || h === "flache" || h === "flachen") {
    const c: Extract<DevelopCmd, { op: "face" }> = { op: "face", faces: [], paper: "A4" };
    for (let i = 2; i < tk.length; i++) {
      const f = /^f(\d+)$/i.exec(w(i));
      const m = /^([a-z-]+)=(.+)$/.exec(w(i));
      if (f && Number(f[1]) > 0) c.faces.push(Number(f[1]) - 1);
      else if (m && (KEY[m[1]] === "t" || KEY[m[1]] === "k") && Number.isFinite(num(m[2]))) c[KEY[m[1]] as "t" | "k"] = num(m[2]);
      else if (w(i) === "export" && FMT.has(w(i + 1))) c.format = w(++i) as PatternFormat;
      else if (FMT.has(w(i))) c.format = w(i) as PatternFormat;
      else if (w(i) === "vykres" || w(i) === "drawing" || w(i) === "zeichnung") c.drawing = true;
      else if (PAPER.test(tk[i].t)) c.paper = tk[i].t.toUpperCase().replace("X", "x");
      else bad(i);
    }
    if (!c.faces.length) throw new Error(tr("rozvin plocha: chybí číslo plochy – rozvin plocha F3 [F5 …] (čísla ukáže „stav“ nebo popisky výběru)"));
    if (c.t !== undefined && !(c.t >= 0 && c.t <= 50)) throw new Error(tr("rozvin plocha: tloušťka musí být 0 až 50 mm"));
    if (c.k !== undefined && !(c.k >= 0 && c.k <= 1)) throw new Error(tr("rozvin plocha: K faktor musí být 0 až 1"));
    return cmd(c);
  }
  // tvar
  const shape = SHAPE_WORD[h];
  if (!shape) return bad(1);
  const data: Record<string, unknown> = { ...defaults(shape), mode: "new" };
  const nums = new Map(allParams(shape).map((p) => [p.key.toLowerCase(), p]));
  const enums = new Map(allChoices(shape).map((c) => [c.key.toLowerCase(), c]));
  let label: string | undefined;
  let i = 2;
  while (i < tk.length && !tk[i].q && FILL.has(w(i))) i++;
  const put = (key0: string, val: string, at: number): number => {
    // vlastní klíč tvaru (d1, h2, cut…) má přednost před slovním názvem
    const kf = fold(key0);
    const key = nums.has(kf) || enums.has(kf) ? kf : (KEY[kf] ?? kf).toLowerCase();
    if (key === "name") return (label = val), 0;
    if (key === "points" || key === "sketchid") {
      if (shape !== "vaza") throw new Error(tr("rozvin: „{0}“ patří jen k váze", key0));
      data[key === "points" ? "points" : "sketchId"] = val;
      return 0;
    }
    if (key === "sheet") {
      const m = /^([\d.,]+)[x×]([\d.,]+)$/i.exec(val);
      if (!m) throw new Error(tr("rozvin: tabule se zadává jako 2000x1000"));
      data.sheetW = num(m[1]);
      data.sheetH = num(m[2]);
      return 0;
    }
    if (key === "mode") {
      if (!["new", "add", "cut", "intersect"].includes(fold(val))) throw new Error(tr("rozvin: mode = new, add, cut nebo intersect"));
      data.mode = fold(val);
      return 0;
    }
    const en = enums.get(key);
    if (en) {
      const v = en.options.find((o) => fold(o.v) === fold(val))?.v ?? VAL[fold(val)];
      if (!v || !en.options.some((o) => o.v === v)) throw new Error(tr("{0}: neznámá volba „{1}“ ({2})", en.label, val, en.options.map((o) => o.v).join(", ")));
      data[en.key] = v;
      // „šev=zámek 8“ – šířka přídavku hned za volbou
      if (en.key === "seam" && tk[at + 1] && !tk[at + 1].q && Number.isFinite(num(tk[at + 1].t))) return (data.seamW = num(tk[at + 1].t)), 1;
      return 0;
    }
    const pd = nums.get(key);
    if (!pd) throw new Error(tr("rozvin: tvar {0} nemá rozměr „{1}“ – {2}", shape, key0, shapeHelp(shape)));
    const v = num(val);
    if (!Number.isFinite(v)) throw new Error(tr("{0}: „{1}“ není číslo", pd.label, val));
    data[pd.key] = v;
    if (pd.key === "seamAngle") data.seamPos = "angle";
    return 0;
  };
  for (; i < tk.length; i++) {
    if (tk[i].q) bad(i);
    const m = /^([^=]+)=(.*)$/s.exec(tk[i].t);
    if (m) i += put(m[1], m[2], i);
    else if (tk[i + 1] && (nums.has(w(i)) || enums.has(w(i)) || KEY[w(i)])) i += 1 + put(tk[i].t, tk[i + 1].t, i + 1);
    else bad(i);
  }
  // rozměry se zkontrolují hned na řádku (u profilu ze skici až při stavbě)
  if (!data.sketchId) clean(data);
  const feature = { id: uid(), name: label ?? name(shapeLabel(shape)), type: "ext", ext: SHAPE_EXT, data } as Feature;
  return { k: "feature", feature, line: no };
}

export const DEVELOP_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  {
    cmd: 'rozvin válec|kužel|trychtýř|výstředný|čtverec|přechod|koleno|odbočka|kalhoty|koule|váza klíč=hodnota … · rozvin tvary [tvar]',
    en: "develop cylinder|cone|funnel|eccentric|square|transition|elbow|branch|pants|sphere|vase key=value … · develop shapes",
    de: "abwickeln zylinder|kegel|trichter|exzentrisch|quadrat|übergang|bogen|abzweig|hosenrohr|kugel|vase schlüssel=wert … · abwickeln formen",
    desc: tr("stáčený tvar z plechu: skutečné těleso s tloušťkou i rozvin z týchž rozměrů. rozvin kužel d1=400 d2=200 h=300 t=1 ref=outer|mid|inner seam=butt|lap|lock seamW=10; koule a váza method=gore|band|spin n=8 (0 = navrhnout podle tol=1); váza points=\"0 120; 80 200; 180 140\" nebo skica=\"Profil\"; klíče a výchozí hodnoty vypíše rozvin tvary kužel; úprava: upravit \"Kužel 1\" d1=450"),
  },
  {
    cmd: 'rozvin stav ["prvek"] · rozvin export dxf|svg|pdf [A3|610x5000] ["prvek"] · rozvin výkres ["prvek"]',
    en: 'develop status ["feature"] · develop export dxf|svg|pdf [A3] · develop drawing',
    de: 'abwickeln status ["element"] · abwickeln export dxf|svg|pdf [A3] · abwickeln zeichnung',
    desc: tr("rozvin stáčeného tvaru: rozměry přístřihů, délky čar stáčení a ohybů, poloměry zakružení, největší odchylka od tvaru (dev v mm) a zda se vejde na tabuli; DXF s vrstvami OBRYS, STACENI, OHYBY, SEV, TEXT, KOTY, PDF 1:1 po listech se značkami na slepení, výkres = nová záložka 2D výkresu s kótami"),
  },
  {
    cmd: "rozvin plocha F3 [F5 …] [t=2 k=0,4] [export dxf|svg|pdf [A3]] [výkres]",
    en: "develop face F3 [F5 …] [export dxf|svg|pdf] [drawing]",
    de: "abwickeln fläche F3 [F5 …] [export dxf|svg|pdf] [zeichnung]",
    desc: tr("rozvin plochy hotového modelu (i načteného STEP) včetně otvorů: rovina, válec a kužel přesně, ostatní plochy přibližně s vypsaným natažením a stlačením v %; t a k posunou rozvin z plochy na neutrální osu plechu"),
  },
  {
    cmd: 'trubka stav ["Trubka 1"] · trubka kontrola · trubka csv · trubka rozvin dxf|svg|pdf|výkres [začátek|konec|celá] [A3]',
    en: 'tube status ["Tube 1"] · tube check · tube csv · tube develop dxf|svg|pdf|drawing [start|end|whole]',
    de: 'rohr status ["Rohr 1"] · rohr prüfen · rohr csv · rohr abwicklung dxf|svg|pdf|zeichnung [anfang|ende|ganz]',
    desc: tr("ohýbaná trubka pro dílnu: tabulka ohybů (posuv, natočení, úhel, nastavit), body, délka polotovaru, polohy děr po ohnutí; kontrola = jde to ohnout, s radou a zdrojem; csv pro ohýbačku; rozvin = šablona sedlového nebo šikmého konce na papír 1:1 (pdf) a celý plášť pro laser (dxf)"),
  },
];
