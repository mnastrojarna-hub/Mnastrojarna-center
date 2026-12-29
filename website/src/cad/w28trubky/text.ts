/**
 * TR28 textem. Nová trubka → řádek `prvek tube.bent …` (jedna cesta s formulářem):
 *   trubka ohýbaná D d r R body x y z; x y z r60; x y z [odebrat|průnik|nové] [název "…"]
 *   trubka ohýbaná čtverec 30 2 r 90 … · obdélník 40 20 2 [roh 3] · ovál 40 20 2 · profil "Skica 1"
 *   dráha: body … | lra 140 0 90; 80 90 45 r60; 120 | dráha "Skica 2"
 *   konce: začátek|konec šikmo 45 | sedlo 60 pod 45 | rozšířit 36 25 15 | lem 50 | drážka 10 2 | zploštit 30 30 4 | víčko 3
 *          (k tomu: natočení 30, posun 5, mezera 1) · díry 10 120 90; 8 300 0 skrz · klíč=hodnota (clamp=60 stock=3000)
 * Výpisy a soubory: trubka stav|kontrola|csv ["Trubka 1"] · trubka rozvin dxf|svg|pdf|výkres [začátek|konec|celá] [A4] ["Trubka 1"].
 */
import { tr } from "../i18n";
import type { DevelopCmd } from "../w27rozvin/parse";
import { parseLra, toXyz } from "./lra";
import { pathText } from "./path";
import { END_NUMS, type EndKind } from "./spec";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const set = (s: string) => new Set(s.split(" ").map(fold));
const HEAD = /^(?:trubka\s+ohybana|ohybana[\s-]+trubka|bent[\s-]+tube|tube\s+bent|biegerohr|gebogenes\s+rohr|rohr\s+gebogen)(?=\s|$)/;
const MODES: [Set<string>, string][] = [
  [set("odebrat cut abziehen entfernen"), "cut"],
  [set("průnik intersect schnittmenge"), "intersect"],
  [set("nové new neu"), "new"],
  [set("přidat add hinzufügen"), "add"],
];
const SHAPE: [Set<string>, string][] = [
  [set("kruh round rund kreis"), "round"],
  [set("čtverec square quadrat"), "square"],
  [set("obdélník jäkl rect rectangle rechteck"), "rect"],
  [set("ovál oval"), "oval"],
  [set("profil průřez section profile querschnitt"), "sketch"],
];
const PATH = { body: set("body bodů přes points through punkte"), lra: set("lra ohyby tabulka table bends tabelle"), sketch: set("dráha path pfad bahn") };
const SIDE = { a: set("začátek start anfang"), b: set("konec end ende") };
const END: [Set<string>, EndKind, (typeof END_NUMS)[number][]][] = [
  [set("rovně rovný flat gerade"), "flat", []],
  [set("šikmo šikmý miter mitre schräg"), "miter", ["Ang"]],
  [set("sedlo sedlový výřez cope saddle sattel"), "cope", ["D"]],
  [set("rozšířit zúžit rozšíření zúžení expand reduce swage aufweiten einziehen"), "swage", ["D", "Len", "Tr"]],
  [set("lem flange flare bördel"), "flange", ["D"]],
  [set("drážka prolis bead sicke"), "bead", ["Len", "T"]],
  [set("zploštit zploštění press flatten flachdrücken"), "press", ["Len", "Tr", "T"]],
  [set("víčko cap deckel"), "cap", ["T"]],
];
const EXTRA: [Set<string>, (typeof END_NUMS)[number]][] = [
  [set("pod at angle under unter winkel"), "Ax"],
  [set("natočení otočit rotate rotation drehung"), "Rot"],
  [set("posun mimo offset versatz"), "Off"],
  [set("mezera gap spalt"), "Gap"],
];
const W = {
  radius: set("r poloměr radius"),
  corner: set("roh rohy corner ecke"),
  roll: set("natočit natočení roll drehen"),
  holes: set("díry díra holes hole bohrungen bohrung"),
  name: set("název name jméno benennung"),
};

export const bentUsage = () => tr("trubka ohýbaná [čtverec|obdélník|ovál] D d r R body x y z; x y z; x y z [r vlastní] [konec šikmo 45|sedlo 60 pod 90|…] [odebrat|průnik|nové] [název \"…\"]");
type Tok = { s: string; q?: string; end?: boolean };
const NUM = /^[øØ]?[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/;

/** slova; „;“ a „, “ (čárka s mezerou) oddělují řádky tabulky */
function tokens(text: string): Tok[] {
  const out: Tok[] = [];
  for (const m of text.matchAll(/([^\s=;"„]+)=(?:"([^"]*)"|„([^“”"]*)[“”"]|([^\s;]+))|"([^"]*)"|„([^“”"]*)[“”"]|(;)|([^\s;]+)/g)) {
    if (m[1] !== undefined) out.push({ s: "=", q: `${m[1]}=${m[2] ?? m[3] ?? m[4]}` });
    else if (m[5] !== undefined || m[6] !== undefined) out.push({ s: "", q: m[5] ?? m[6] });
    else if (m[7]) out.push({ s: ";" });
    else {
      const comma = /,$/.test(m[8]) && m[8].length > 1;
      const w = comma ? m[8].slice(0, -1) : m[8];
      // „r60“ → r 60, „Ø30“ → 30
      const r = /^[rR]([\d.,]+)$/.exec(w);
      if (r) out.push({ s: "r" }, { s: r[1] });
      else out.push({ s: w.replace(/^[øØ](?=[\d.,])/, "") });
      if (comma) out.push({ s: ";" });
    }
  }
  return out;
}

export function bentTubeLine(line: string): string | null {
  const text = line.trim().normalize("NFC");
  // diakritika se odstraňuje jen kvůli hlavě a drží délku, takže pozice konce hlavy sedí
  const head = HEAD.exec([...text].map(fold).join(""));
  if (!head) return null;
  const t = tokens([...text].slice(head[0].length).join(""));
  const fail = (what: string): never => {
    throw new Error(tr("trubka ohýbaná: {0} – {1}", what, bentUsage()));
  };
  let i = 0;
  const w = (k = i) => (t[k] && t[k].q === undefined ? fold(t[k].s) : "");
  const isNum = (k = i) => !!t[k] && t[k].q === undefined && NUM.test(t[k].s);
  const num = (what: string): string => (isNum() ? t[i++].s.replace(",", ".").replace(/^\+/, "") : fail(tr("chybí {0}", what)));
  const quoted = (what: string): string => (t[i]?.q !== undefined && t[i].s === "" ? t[i++].q! : fail(tr("chybí {0} v uvozovkách", what)));
  /** číselné řádky tabulky až po první jiné slovo */
  const table = (): string => {
    const rows: string[] = [];
    let row: string[] = [];
    for (; i < t.length; i++) {
      if (w() === ";") {
        if (row.length) rows.push(row.join(" "));
        row = [];
      } else if (isNum()) row.push(t[i].s.replace(",", ".").replace(/^\+/, ""));
      else if (row.length && ((W.radius.has(w()) && isNum(i + 1)) || /^(skrz|through|durch)$/.test(w()))) row.push(w() === "r" || W.radius.has(w()) ? "r" : "skrz");
      else break;
    }
    if (row.length) rows.push(row.join(" "));
    return rows.join("; ");
  };
  const kv: [string, string][] = [];
  const raw: string[] = [];
  let name = "";
  let mode = "";
  let shape = "round";
  const sh = SHAPE.find(([s]) => s.has(w()));
  if (sh) (shape = sh[1]), i++;
  const size = tr("rozměry nebo body");
  if (!t.length || (shape !== "sketch" && !isNum())) fail(tr("chybí {0}", size));
  if (shape === "round") kv.push(["outer", num(tr("vnější průměr"))], ["inner", num(tr("vnitřní průměr"))]);
  else if (shape === "sketch") kv.push(["shape", shape], ["sectionId", quoted(tr("název skici průřezu"))]);
  else {
    kv.push(["shape", shape], ["w", num(tr("šířka průřezu"))]);
    if (shape !== "square") kv.push(["h", num(tr("výška průřezu"))]);
    kv.push(["t", num(tr("stěna"))]);
    if (W.corner.has(w())) i++, kv.push(["rc", num(tr("poloměr rohu"))]);
  }
  if (!t[i]) fail(tr("chybí {0}", size));
  if (!W.radius.has(w())) fail(tr("chybí {0}", tr("poloměr ohybu r")));
  i++;
  const R = num(tr("poloměr ohybu r"));
  kv.push(["radius", R]);
  if (PATH.body.has(w())) i++, kv.push(["path", table()]);
  else if (PATH.lra.has(w())) i++, kv.push(["path", pathText(toXyz(parseLra(table(), Number(R)), undefined, Number(R)), 6)]);
  else if (PATH.sketch.has(w())) i++, kv.push(["pathId", quoted(tr("název skici dráhy"))]);
  else fail(tr("chybí {0}", size));
  while (i < t.length) {
    const x = w();
    const m = MODES.find(([s]) => s.has(x));
    if (x === ";") i++;
    else if (m) (mode = m[1]), i++;
    else if (t[i].s === "=" && t[i].q !== undefined) {
      const [k, ...v] = t[i++].q!.split("=");
      if (W.name.has(fold(k))) name = v.join("=");
      else raw.push(`${k}=${/\s/.test(v.join("=")) ? JSON.stringify(v.join("=")) : v.join("=")}`);
    } else if (W.name.has(x)) {
      i++;
      if (!t[i]) fail(tr("chybí {0}", tr("název")));
      name = t[i].q ?? t[i].s;
      i++;
    } else if (W.holes.has(x)) {
      i++;
      const h = t[i]?.q !== undefined && t[i].s === "" ? t[i++].q! : table();
      kv.push(["holes", h || fail(tr("chybí {0}", tr("rozměry děr")))]);
    } else if (SIDE.a.has(x) || SIDE.b.has(x)) {
      const side = SIDE.a.has(x) ? "a" : "b";
      i++;
      const e = END.find(([s]) => s.has(w())) ?? fail(tr("neznámý konec „{0}“", t[i]?.q ?? t[i]?.s ?? ""));
      i++;
      if (END[2] === e && /^(vyrez|cut|na)$/.test(w())) i++;
      kv.push([`${side}End`, e[1]]);
      // poslední číslo zploštění a délky rozšíření smí chybět – doplní se podle velikosti trubky
      e[2].forEach((k, n) => void ((isNum() || n === 0) && kv.push([`${side}${k}`, num(tr("rozměr konce"))])));
      for (let g; (g = EXTRA.find(([s]) => s.has(w()) && isNum(i + 1))); ) i++, kv.push([`${side}${g[1]}`, num(tr("rozměr konce"))]);
    } else if (W.roll.has(x)) i++, kv.push(["roll", num(tr("natočení průřezu"))]);
    else fail(tr("neznámé slovo „{0}“", t[i].q ?? t[i].s));
  }
  const val = (v: string) => (/^[\w.+-]+$/.test(v) ? v : JSON.stringify(v));
  return `prvek tube.bent ${kv.map(([k, v]) => `${k}=${k === "path" ? JSON.stringify(v) : val(v)}`).join(" ")}${mode ? ` mode=${mode}` : ""}${raw.length ? ` ${raw.join(" ")}` : ""}${name ? ` název=${JSON.stringify(name)}` : ""}`;
}

export type TubeCmd = Extract<DevelopCmd, { op: "tube" }>;
const TUBE = set("trubka tube rohr biegerohr");
const WHAT: [Set<string>, TubeCmd["what"]][] = [
  [set("stav ohyby lra xyz status bends biegungen"), "status"],
  [set("kontrola check prüfen prüfung"), "check"],
  [set("csv"), "csv"],
  [set("rozvin šablona develop template abwicklung schablone"), "pattern"],
];
const WHICH: [Set<string>, TubeCmd["which"]][] = [
  [set("začátek start anfang"), "a"],
  [set("konec end ende"), "b"],
  [set("konce ends enden"), "ends"],
  [set("celá celou plášť whole all ganz ganze"), "all"],
];
export const tubeUsage = () => tr("trubka stav|kontrola|csv [\"název\"] · trubka rozvin dxf|svg|pdf|výkres [začátek|konec|celá] [A4] [\"název\"]");
/** `trubka stav …`; null = jiný příkaz (i `trubka 30 20 50` = rovná trubka) */
export function parseTubeCmd(line: string): TubeCmd | null {
  const t = tokens(line.trim().normalize("NFC"));
  if (!t.length || t[0].q !== undefined || !TUBE.has(fold(t[0].s)) || !t[1] || t[1].q !== undefined) return null;
  const what = WHAT.find(([s]) => s.has(fold(t[1].s)))?.[1];
  if (!what) return null;
  const c: TubeCmd = { op: "tube", what, paper: "A4" };
  for (const x of t.slice(2)) {
    if (x.q !== undefined && x.s === "") {
      c.name = x.q;
      continue;
    }
    const f = fold(x.s);
    const wh = WHICH.find(([s]) => s.has(f));
    if (f === "export" || (f === "csv" && what === "status")) c.what = f === "csv" ? "csv" : c.what;
    else if (what === "pattern" && /^(dxf|svg|pdf)$/.test(f)) c.format = f as TubeCmd["format"];
    else if (what === "pattern" && /^(vykres|drawing|zeichnung)$/.test(f)) c.drawing = true;
    else if (what === "pattern" && wh) c.which = wh[1];
    else if (what === "pattern" && /^(a[0-5]|\d+x\d+)$/.test(f)) c.paper = f.toUpperCase().replace("X", "x");
    else throw new Error(tr("trubka: nerozumím „{0}“ – {1}", x.q ?? x.s, tubeUsage()));
  }
  return c;
}
