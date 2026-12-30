/**
 * Vlna 28 (RZ28-02): vlastní razítko textem – stejné úpravy jako okno Vzhled razítka (edit.ts).
 *  - `výkres vzhled-razítka` – výpis: rozměr, sloupce, řádky, políčka a chybějící povinné údaje
 *  - `… začít iso7200|kompaktní|nástrojářská` · `… začít prázdné šířka=120 výška=40 sloupců=4 řádků=3`
 *  - `… sloupec B 25` · `… sloupec přidat C [20]` · `… sloupec smazat B` · stejně `řádek 2 …`
 *  - `… políčko B2 údaj=číslo | text="…" | vlastní="Číslo zakázky" | obrázek="razitko.png"` a k tomu `popisek="…" písmo=4 tučně=ano
 *    zarovnání=střed druh=úzké barva=#e03930 výplň=#eeeeee rámeček=0,5 vlevo=0 nahoře=1 vpravo=… dole=… velikost-popisku=2`
 *  - `… sloučit A1:B2` · `… rozdělit A1 [sloupce|řádky]`
 *  - `… údaj "Číslo zakázky" "Z-26-118"` – hodnota vlastního údaje na tomto listu
 *  - `… všechny listy` · `… zrušit` · `… vývoz ["Firma"]` · `… dovoz "firma.razitko.json"`
 * EN `drawing title-layout …`, DE `zeichnung schriftfeld-layout …`. Uložit pro další výkresy: `výkres hlavička uložit "Firma" výchozí`.
 */
import type { RawTok } from "../agent-drawing";
import { loadTitleImage } from "../agent-title";
import type { DrawingMeta } from "../drawing";
import { tr } from "../i18n";
import { drawTitleBlock, parseTemplate, titleTemplateOf, type TitleTemplate } from "../title-block";
import type { CadDoc, DrawingDoc } from "../types";
import { dataLabel, dataOf } from "./data";
import { areaOf, blankLayout, insertLine, mergeCells, removeLine, resizeLine, setCell, setSide, splitCell, startLayout, type Area } from "./edit";
import { layoutFile, readLayoutFile } from "./file";
import { cellName, colName, layoutH, layoutOf, layoutW, missingData, ownNames, parseCell, SIDES, sideWidth, spanC, spanR, type GridCell, type Side, type TitleLayout } from "./layout";
import { titleLimit } from "../w28tarify/limit";

type Cell = { r: number; c: number };
type Patch = Partial<Omit<GridCell, "r" | "c" | "rs" | "cs" | "img">>;
export type LayCmd = { op: "tlayout" } & (
  | { act: "list" | "clear" | "all" }
  | { act: "start"; tpl: TitleTemplate | "blank"; w?: number; h?: number; cols?: number; rows?: number }
  | { act: "line"; axis: "c" | "r"; how: "size" | "add" | "delete"; at: number; size?: number }
  | { act: "cell"; at: Cell; patch: Patch; image?: string; sides: [Side[], number][] }
  | { act: "merge"; area: Area }
  | { act: "split"; at: Cell; axis: "c" | "r" }
  | { act: "own"; name: string; value: string }
  | { act: "export"; name?: string }
  | { act: "import"; file: string }
);

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/[\s_.-]+/g, "");
const W = (s: string) => new Set(s.split(" "));
const HEAD_W = W("vzhledrazitka razitkovzhled vlastnirazitko titlelayout titleblocklayout schriftfeldlayout schriftfeldgestaltung");
const ACT = {
  start: W("zacit zacni novy nove start begin new neu beginnen"),
  col: W("sloupec column col spalte"),
  row: W("radek row line zeile"),
  cell: W("policko bunka cell field feld zelle"),
  merge: W("sloucit spojit merge join verbinden zusammenfuhren"),
  split: W("rozdelit split teilen"),
  own: W("udaj hodnota value data wert angabe"),
  all: W("vsechny all alle"),
  clear: W("zrusit odstranit smazat clear remove delete entfernen loschen"),
  export: W("vyvoz export exportieren"),
  import: W("dovoz import importieren nacist load laden"),
};
const ADD_W = W("pridat vlozit add insert hinzufugen einfugen");
const DEL_W = W("smazat odebrat odstranit delete remove loschen entfernen");
const BLANK_W = W("prazdne prazdny prazdna blank empty leer");
const ROWS_W = W("radky radek rows row zeilen");
const COLS_W = W("sloupce sloupec columns cols spalten");
const YES = W("ano yes ja on 1");
const NO = W("ne no nein off 0");
const KEY = {
  data: W("udaj data angabe"),
  text: W("text"),
  own: W("vlastni own eigene eigen"),
  image: W("obrazek image picture bild"),
  label: W("popisek label beschriftung"),
  labelSize: W("velikostpopisku labelsize beschriftungsgrosse"),
  size: W("pismo vyska velikost size height schrift schrifthohe grosse"),
  bold: W("tucne tucny bold fett"),
  align: W("zarovnani align ausrichtung"),
  font: W("druh druhpisma font schriftart"),
  color: W("barva color farbe"),
  bg: W("vypln pozadi fill background fullung hintergrund"),
  frame: W("ramecek ramecky frame border rahmen"),
  l: W("vlevo left links"),
  t: W("nahore top oben"),
  r: W("vpravo right rechts"),
  b: W("dole bottom unten"),
};
const START = { w: W("sirka width breite"), h: W("vyska height hohe"), cols: W("sloupcu sloupce columns cols spalten"), rows: W("radku radky rows zeilen") };
const FONTS: Record<"condensed" | "slab" | "mono", Set<string>> = { condensed: W("uzke uzky condensed narrow schmal"), slab: W("patkove patkovy slab serif serifen"), mono: W("strojove strojovy mono typewriter schreibmaschine") };
const LEFT = W("vlevo left links");
const CENTER = W("stred nastred center centre middle mitte zentriert");
const RIGHT = W("vpravo right rechts");
const NONE = W("ne no nein zadna zadny zadne none keine bez normalni normal roboto");
const NAMED: Record<string, string> = { cervena: "#e03930", red: "#e03930", rot: "#e03930", cerna: "#111111", black: "#111111", schwarz: "#111111", seda: "#6c6d6f", grey: "#6c6d6f", gray: "#6c6d6f", grau: "#6c6d6f", bila: "#ffffff", white: "#ffffff", weiss: "#ffffff", modra: "#1f5fa8", blue: "#1f5fa8", blau: "#1f5fa8", zelena: "#2e7d32", green: "#2e7d32", grun: "#2e7d32" };

export const LAYOUT_USAGE = () => tr("výkres vzhled-razítka · začít iso7200|kompaktní|nástrojářská|prázdné [šířka= výška= sloupců= řádků=] · sloupec B 25 · sloupec přidat|smazat C · řádek 2 12 · políčko B2 údaj=číslo|text=\"…\"|vlastní=\"…\"|obrázek=\"soubor.png\" [popisek= písmo= tučně= zarovnání= druh= barva= výplň= rámeček= vlevo= nahoře= vpravo= dole=] · sloučit A1:B2 · rozdělit A1 · údaj \"název\" \"hodnota\" · všechny listy · vývoz · dovoz \"soubor\" · zrušit");

/** tokeny za slovem výkres → povel; null = jiný podpříkaz */
export function parseLay(rt: RawTok[]): LayCmd | null {
  const w = (t: RawTok | undefined) => (t && !t.q && !t.key ? fold(t.s) : "");
  if (!HEAD_W.has(w(rt[0]))) return null;
  const r = rt.slice(1);
  if (!r.length) return { op: "tlayout", act: "list" };
  const bad = (t: RawTok | undefined): never => {
    throw new Error(tr("výkres vzhled-razítka: neznámé „{0}“ – {1}", t ? (t.key ? `${t.key}=${t.s}` : t.s) : "…", LAYOUT_USAGE()));
  };
  const num = (t: RawTok | undefined): number => (t && /^\d+([.,]\d+)?$/.test(t.s.trim()) ? Number(t.s.trim().replace(",", ".")) : bad(t));
  const cell = (t: RawTok | undefined): Cell => (t && !t.key ? parseCell(t.s) : null) ?? bad(t);
  const act = (Object.keys(ACT) as (keyof typeof ACT)[]).find((k) => ACT[k].has(w(r[0]))) ?? bad(r[0]);
  const x = r.slice(1);
  switch (act) {
    case "start": {
      const tpl = BLANK_W.has(w(x[0])) ? "blank" : x[0] && !x[0].key ? (parseTemplate(x[0].s) ?? bad(x[0])) : "iso7200";
      const o: { w?: number; h?: number; cols?: number; rows?: number } = {};
      for (const t of x.slice(x[0] && !x[0].key ? 1 : 0)) {
        const k = t.key ? (Object.keys(START) as (keyof typeof START)[]).find((q) => START[q].has(fold(t.key!))) : undefined;
        if (!k || tpl !== "blank") bad(t);
        else o[k] = num(t);
      }
      return { op: "tlayout", act, tpl, ...o };
    }
    case "col":
    case "row": {
      const axis = act === "col" ? "c" : "r";
      const how = ADD_W.has(w(x[0])) ? "add" : DEL_W.has(w(x[0])) ? "delete" : "size";
      const y = how === "size" ? x : x.slice(1);
      const at = axis === "c" ? parseCell(`${y[0]?.s ?? ""}1`)?.c : /^\d+$/.test(y[0]?.s ?? "") ? Number(y[0].s) - 1 : undefined;
      if (at === undefined || at < 0 || y.length > (how === "delete" ? 1 : 2)) bad(y[0]);
      const size = how === "size" || y[1] ? num(y[1]) : undefined;
      return { op: "tlayout", act: "line", axis, how, at: at!, ...(size !== undefined ? { size } : {}) };
    }
    case "cell": {
      const at = cell(x[0]);
      const patch: Record<string, unknown> = {};
      const sides: [Side[], number][] = [];
      let image: string | undefined;
      if (x.length < 2) bad(x[1]);
      for (const t of x.slice(1)) {
        const k = t.key ? (Object.keys(KEY) as (keyof typeof KEY)[]).find((q) => KEY[q].has(fold(t.key!))) : undefined;
        const v = fold(t.s);
        if (!k) bad(t);
        else if (k === "data") {
          const d = dataOf(t.s);
          if (d === null) throw new Error(tr("údaj „{0}“ razítko nezná – např. název, číslo, revize, materiál, měřítko, hmotnost, promítání, list, kreslil, datum, logo, prázdné; vlastní údaj: vlastní=\"Číslo zakázky\"", t.s));
          patch.k = d || undefined;
          patch.text = undefined;
        } else if (k === "text" || k === "own") {
          patch.k = k;
          patch.text = k === "text" ? t.s.replace(/\\n/g, "\n") : t.s.trim();
          if (k === "own" && !patch.text) bad(t);
        } else if (k === "image") {
          patch.k = "image";
          image = t.s;
        } else if (k === "label") patch.label = t.s;
        else if (k === "size" || k === "labelSize") {
          const n = num(t);
          if (n < 1 || n > (k === "size" ? 30 : 10)) bad(t);
          patch[k] = n;
        } else if (k === "bold") patch.bold = YES.has(v) ? true : NO.has(v) ? undefined : bad(t);
        else if (k === "align") patch.align = LEFT.has(v) ? undefined : CENTER.has(v) ? "center" : RIGHT.has(v) ? "right" : bad(t);
        else if (k === "font") patch.font = NONE.has(v) ? undefined : ((Object.keys(FONTS) as (keyof typeof FONTS)[]).find((f) => FONTS[f].has(v)) ?? bad(t));
        else if (k === "color" || k === "bg") patch[k] = NONE.has(v) ? undefined : (NAMED[v] ?? (/^#[0-9a-f]{6}$/i.test(t.s) ? t.s.toLowerCase() : bad(t)));
        else sides.push([k === "frame" ? SIDES : [k], NONE.has(v) ? 0 : num(t)]);
      }
      return { op: "tlayout", act, at, patch: patch as Patch, ...(image ? { image } : {}), sides };
    }
    case "merge": {
      const m = x.length === 1 ? x[0].s.split(":") : [x[0]?.s, x[1]?.s];
      const [a, b] = m.map((s) => parseCell(s ?? ""));
      if (m.length !== 2 || !a || !b || x.length > 2) return bad(x[0]);
      return { op: "tlayout", act, area: areaOf(a, b) };
    }
    case "split":
      if (x[1] && !ROWS_W.has(w(x[1])) && !COLS_W.has(w(x[1]))) bad(x[1]);
      return { op: "tlayout", act, at: cell(x[0]), axis: ROWS_W.has(w(x[1])) ? "r" : "c" };
    case "own":
      if (x.length !== 2 || x.some((t) => t.key) || !x[0].s.trim()) bad(x[2] ?? x[0]);
      return { op: "tlayout", act, name: x[0].s.trim(), value: x[1].s.trim() };
    case "import":
      if (x.length !== 1 || !x[0].s) bad(x[0]);
      return { op: "tlayout", act, file: x[0].s };
    case "export":
      if (x.length > 1) bad(x[1]);
      return { op: "tlayout", act, ...(x[0]?.s.trim() ? { name: x[0].s.trim() } : {}) };
    case "all":
    case "clear":
      return { op: "tlayout", act };
  }
}

const mm = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");
/** chybějící povinné údaje jednou větou; nic nezakazuje */
export function missingLine(l: TitleLayout): string | null {
  const m = missingData(l);
  return m.length ? tr("⚠ razítko neukazuje: {0} – ISO 7200 a dílna s nimi počítají, výkres ale půjde vydat i tak", m.map((k) => dataLabel(k)).join(", ")) : null;
}
const cellText = (l: TitleLayout, x: GridCell): string => {
  const f = SIDES.map((s) => sideWidth(l, x, s));
  const bits = [
    dataLabel(x.k, x.text) + (x.k === "text" && x.text ? ` „${x.text.replace(/\n/g, " / ")}“` : ""),
    x.label !== undefined ? tr("popisek „{0}“", x.label) : "",
    x.size ? tr("písmo {0}", mm(x.size)) : "",
    x.bold ? tr("tučně") : "",
    x.color ?? "",
    l.e && f.some((q) => q !== 0.25 && q !== 0.7) ? tr("rámeček {0}", f.map((q) => (q === null ? "?" : mm(q))).join("/")) : "",
  ];
  const to = spanR(x) > 1 || spanC(x) > 1 ? `:${cellName({ r: x.r + spanR(x) - 1, c: x.c + spanC(x) - 1 })}` : "";
  return `  ${cellName(x)}${to}: ${bits.filter(Boolean).join(", ")}`;
};
/** výpis razítka do protokolu */
export function layoutLines(l: TitleLayout): string[] {
  const own = ownNames(l);
  return [
    tr("= vlastní razítko {0} × {1} mm · sloupce {2} · řádky {3}", mm(layoutW(l)), mm(layoutH(l)), l.cols.map((v, i) => `${colName(i)} ${mm(v)}`).join(", "), l.rows.map((v, i) => `${i + 1}: ${mm(v)}`).join(", ")),
    ...[...l.cells].sort((a, b) => a.r - b.r || a.c - b.c).map((x) => cellText(l, x)),
    ...(own.length ? [tr("  vlastní údaje: {0}", own.map((n) => `„${n}“`).join(", "))] : []),
    ...[missingLine(l)].filter((s): s is string => !!s),
  ];
}

export type LayEnv = { doc: CadDoc; sheet: () => DrawingDoc; put: (s: DrawingDoc) => void; input?: (name: string) => Promise<{ name: string; bytes: Uint8Array } | null> };
/** provede povel nad razítkem aktivního listu */
export async function applyLay(c: LayCmd, x: LayEnv): Promise<{ log: string[]; changed: boolean; open: boolean; file?: { name: string; text: string } }> {
  const meta = () => x.sheet().meta as Partial<DrawingMeta> & Record<string, unknown>;
  const save = (patch: Record<string, unknown>) => {
    const m: Record<string, unknown> = { ...meta(), ...patch };
    for (const k of Object.keys(patch)) if (patch[k] === undefined) delete m[k];
    x.put({ ...x.sheet(), meta: m });
  };
  const note: string[] = [];
  /** hranice tarifu, jen když na listu opravdu je vlastní razítko (AG28-07) */
  const limit = () => [titleLimit([meta()])?.tell_user].filter(Boolean).map((s) => `ℹ ${s}`);
  const set = (l: TitleLayout, what: string) => {
    save({ layout: l });
    const small = drawTitleBlock({ W: 420, H: 297, margin: 10, ctx: { sheet: "A3", scaleLabel: "1:1", projection: "E" }, meta: { name: "", material: "", ...meta() } as DrawingMeta, polys: [], texts: [], above: 0 }).fields.filter((f) => f.where === "cell" && f.small && f.key !== "scale" && f.key !== "format");
    return { log: [`✓ ${what} · ${tr("razítko {0} × {1} mm", mm(layoutW(l)), mm(layoutH(l)))}`, ...small.map((f) => tr("⚠ pole „{0}“ se do políčka vejde jen písmem {1} mm – zvětšete políčko", f.label, mm(f.size))), ...note, ...limit()], changed: true, open: true };
  };
  const own = layoutOf(meta());
  // první úprava vezme dnešní razítko listu
  const cur = () => own ?? startLayout(titleTemplateOf(meta()));
  switch (c.act) {
    case "list":
      return { log: own ? [...layoutLines(own), ...note, ...limit()] : [tr("= list má vestavěné razítko – vlastní: výkres vzhled-razítka začít iso7200"), ...note, ...limit()], changed: false, open: false };
    case "start": {
      const l = c.tpl === "blank" ? blankLayout(c.w, c.h, c.cols, c.rows) : startLayout(c.tpl);
      return set(l, tr("vlastní razítko založeno"));
    }
    case "line": {
      const l = cur();
      const name = c.axis === "c" ? tr("sloupec {0}", colName(c.at)) : tr("řádek {0}", c.at + 1);
      if (c.how === "add") return set(insertLine(l, c.axis, c.at, c.size), tr("přidán {0}", name));
      if (c.how === "delete") return set(removeLine(l, c.axis, c.at), tr("odebrán {0}", name));
      return set(resizeLine(l, c.axis, c.at, c.size!), `${name} ${mm(c.size!)} mm`);
    }
    case "cell": {
      let l = setCell(cur(), c.at.r, c.at.c, c.patch);
      if (c.image) {
        const { logo, warnings } = await loadTitleImage(c.image, x.input);
        if (warnings.length) note.unshift(...warnings.map((s) => `! ${s}`));
        l = setCell(l, c.at.r, c.at.c, { img: logo });
      } else if ("k" in c.patch) l = setCell(l, c.at.r, c.at.c, { img: undefined });
      for (const [s, w] of c.sides) l = setSide(l, c.at.r, c.at.c, s, w);
      const cell = l.cells.find((q) => c.at.r >= q.r && c.at.r < q.r + spanR(q) && c.at.c >= q.c && c.at.c < q.c + spanC(q))!;
      return set(l, tr("políčko{0}", cellText(l, cell).replace(/^ /, "")));
    }
    case "merge":
      return set(mergeCells(cur(), c.area), tr("políčka sloučena do {0}", cellName({ r: c.area.r0, c: c.area.c0 })));
    case "split":
      return set(splitCell(cur(), c.at.r, c.at.c, c.axis), tr("políčko {0} rozděleno", cellName(c.at)));
    case "own": {
      const { [c.name]: _old, ...rest } = meta().own ?? {};
      const next = c.value ? { ...rest, [c.name]: c.value } : rest;
      save({ own: Object.keys(next).length ? next : undefined });
      const shown = ownNames(own).includes(c.name);
      return { log: [tr("✓ údaj razítka „{0}“ = „{1}“", c.name, c.value), ...(shown ? [] : [tr("⚠ razítko políčko s údajem „{0}“ nemá – výkres vzhled-razítka políčko A1 vlastní=\"{0}\"", c.name)]), ...note, ...limit()], changed: true, open: true };
    }
    case "all": {
      if (!own) throw new Error(tr("list nemá vlastní razítko – nejdřív výkres vzhled-razítka začít iso7200"));
      const id = x.sheet().id;
      const { logo, company } = meta();
      let n = 1;
      x.doc.drawings = (x.doc.drawings ?? []).map((s) => {
        if (s.id === id) return s;
        n++;
        return { ...s, meta: { ...s.meta, layout: own, ...(logo ? { logo } : {}), ...(company ? { company } : {}) } };
      });
      return { log: [tr("✓ vlastní razítko mají všechny listy dokumentu ({0})", n), ...note, ...limit()], changed: true, open: true };
    }
    case "clear":
      save({ layout: undefined, own: undefined });
      return { log: [tr("✓ list má zase vestavěné razítko")], changed: true, open: true };
    case "export": {
      if (!own) throw new Error(tr("list nemá vlastní razítko – nejdřív výkres vzhled-razítka začít iso7200"));
      const m = meta();
      const file = layoutFile({ name: c.name ?? m.titleTpl ?? tr("Razítko"), layout: own, ...(m.logo ? { logo: m.logo } : {}), ...(m.company ? { company: m.company } : {}) });
      return { log: [tr("✓ vlastní razítko uloženo do souboru {0}", file.name)], changed: false, open: false, file };
    }
    case "import": {
      const f = await x.input?.(c.file);
      if (!f) throw new Error(tr("soubor „{0}“ nebyl nalezen – přetáhněte ho do okna CADu, nebo ho dejte do pracovní složky", c.file));
      const rec = await readLayoutFile(new TextDecoder().decode(f.bytes), c.file);
      save({ ...(rec.logo ? { logo: rec.logo } : {}), ...(rec.company ? { company: rec.company } : {}) });
      return set(rec.layout, tr("vlastní razítko „{0}“ načteno", rec.name || c.file));
    }
  }
}
