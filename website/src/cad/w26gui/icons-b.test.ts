/**
 * UI26-02: každý příkaz má v sadě B vlastní ikonu a dva různé příkazy nesdílejí kresbu. Sdílet smí jen totéž na jiném místě nabídek
 * (SAME) a položky, které volí hodnotu téhož příkazu (VALUES). Nový sdílený obrázek bez zápisu sem test shodí.
 */
import { execFileSync } from "node:child_process";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MATE_LABEL } from "@/cad/mates";
import { allExt } from "@/cad/ext";
import { LIBRARY } from "@/cad/library";
import { POINT_OPTIONS } from "@/cad/refs";
import { CadIcon } from "@/components/cad/cad-icons";
import { ICONS_B } from "@/components/cad/icons-b.data";
import { FILTER_LABEL } from "@/components/cad/selection";
import { CON_INFO, SNAP_LABEL } from "@/components/cad/sketcher";
import { cadUiFiles, scanControls } from "./controls-scan";
import { FAMILIES } from "./variants";

const ROOT = path.resolve(__dirname, "../../components/cad");
const { items } = scanControls(cadUiFiles(ROOT), ROOT);
/** jména ikon ve výrazu (porovnávání `x === "…"` se nepočítá, `fmt-${e.f}` = rodina ověřená zvlášť) */
const names = (src: string) => [...src.replace(/[!=]==\s*"[^"]*"/g, "").matchAll(/["`]([\w-]+)["`]/g)].map((m) => m[1]);

/** Táž funkce na více místech (pás, kontextová nabídka, paleta příkazů, úvodní obrazovka, skica × 2D výkres). */
const SAME: Record<string, string[]> = {
  "weld-symbol": ['"asmWeld"', '"weld"'],
  openTab: ['"osubTab"', '"ownTab"', '"openPart"', '"open"'],
  fileRefresh: ['"update"', '"upd"', '"files"'],
  "fmt-step": ['"load"', '"swap"', '"step"'],
  showComp: ['"hide"', '"hd"', '"v-show"', '"b-eye"', '"patHide"'],
  hideComp: ['"hide"', '"hd"', '"b-eye"', '"lv-std"', '"patHide"'],
  isolate: ['"iso"', '"lv-focus"'],
  asmLight: ['"light"', '"lv-motion"', '"lv-ask"'], // vlna 27: volby téže nabídky Odlehčit
  trash: ['"del"', '"delete"', '"f-del"', '"patDel"'],
  colorReset: ['"c-reset"', '"reset"'],
  props: ['"props"', '"inspect"', '"pr"'],
  measure: ['"meas"', '"measure"', '"v-ms"'],
  sketch: ['"sk"', '"sketch"'],
  pushPull: ['"pp"', '"pushPull"'],
  offsetFace: ['"of"', '"offsetFace"'],
  deleteFace: ['"df"', '"deleteFace"'],
  draft: ['"dr"', '"draft"'],
  shell: ['"sh"', '"shell"'],
  thicken: ['"th"', '"thicken"'],
  functional: ['"fn"', '"fnprof"'],
  fillet: ['"fi"', '"fillet"'],
  chamfer: ['"ch"', '"chamfer"'],
  transform: ['"mv"', '"gz"', '"transform"', '"body.move"'],
  subasmMake: ['"mksub"', '"mk"'],
  library: ['"library"', '"p.library"', '"lib"', "null", '"body-library"'],
  cube: ['"bodyMenu"', '"b-act"', '"patAll"'],
  edit: ['"f-edit"', '"edit"'],
  pattern: ['"f-pat"', '"pattern"', '"patEdit"'],
  mirror: ['"f-mir"', '"mirror"', '"body.mirror"'],
  copyBody: ['"copyBody"', '"body.copy"'],
  insertOpen: ["`ins-open-${t.id}`", "`body-open-${t.id}`", '"body-open-none"'],
  import: ['"ins-file"', '"body-file"'],
  new: ['"newpart"', '"new"', '"part"'],
  section: ['"section"', '"v-sec"'],
  iso: ['"iso"', '"v-iso"'],
  front: ['"front"', '"v-front"'],
  top: ['"top"', '"v-top"'],
  right: ['"right"', '"v-right"'],
  fit: ['"fit"', '"v-fit"', '"ze"'],
  drawingNew: ['"drw"', '"drawing"'],
  settings: ['"settings"', '"p.settings"'],
  home: ['"start"', '"p.start"'],
  save: ['"save"', '"lo-wblock-all"'],
  asmNew: ['"na"', '"asm"', '"newasm"'],
  asmFromPart: ['"nc"', '"to-asm-new"'],
  asmInsert: ['"ins"', '`to-asm-${t.id}`'],
  selectNone: ['"v-clr"', '"none"'],
  x: ['"v-cancel"', '"close"', '"cancel"'],
  help: ['"p.help"', '"help"'],
  docs: ['"p.docs"', '"docs"'],
  pdfBook: ['"p.pdf"', '"pdf"'],
  assistant: ['"p.assistants"', '"assistants"'],
  share: ['"p.share"', '"share"'],
  shareOpen: ['"p.sharecode"', '"sharecode"'],
  liveStart: ['"p.livestart"', '"live-start"'],
  liveJoin: ['"p.livejoin"', '"live-join"'],
  asmCache: ['"lv-disk"', '"p.cloud"', '"cloud"'],
  terminal: ['"p.agent"', '"agent"', '"agent-run"'],
  hintTags: ['"p.hints"', '"hints"'],
  new2d: ['"new2d"', '"draft"'],
  // vlna 27: totéž na listu výkresu (rozložená sestava, délka oblouku)
  explodeAsm: ['"exp"', '"explode"'],
  "dim-arc": ['"alen"', '"arclen"'],
  rotate: ['"rotate"', '"rot"'],
  "s-mirror": ['"mirror"', '"mir"'],
  "s-scale": ['"scale"', '"sc"'],
  offset: ['"offset"', '"off"'],
  explode: ['"explode"', '"exp"'],
  dwgOptions: ['"opts"', '"io-panel"'],
  blockInsert: ['"lo-insert"', '"ins-cmd"'],
  blockEdit: ['"lo-bedit"', '"be-cmd"', '"ctx-bedit"'],
  attEdit: ['"lo-attedit"', '"ctx-att"'],
  purge: ['"lo-purge"', '"pu-all"'],
  modelSpace: ['"lo-mspace"', '"ctx-ms"'],
  paperSpace: ['"lo-pspace"', '"ctx-pspace"'],
  plot: ['"lo-plot"', '"ctx-plot"'],
  "snap-infer": ['"snap-infer"', '"s-infer"'],
  "snap-auto": ['"snap-auto"', '"s-auto"'],
  // hlavní tlačítko a první (výchozí) způsob téhož příkazu v jeho nabídce
  circle: ['"circle"', '"c1"'],
  arc: ['"arc"', '"a1"'],
  ellipseAxis: ['"ellipse"', '"e1"'],
  spline: ['"spline"', '"s1"'],
  viewport: ['"lo-mview"', '"mv-rect"'],
  // celé pole komponent v místní nabídce stromu: tatáž akce jako u jednoho dílu
  subasmDissolve: ['"dis"', '"patFree"'],
  attCsv: ['"lo-attext"', '"attext-direct"'],
  subasmDissolve: ['"patFree"', '"dis"'], // rozpustit pole / podsestavu
  csys: ['"csys"', '"ins-origin"'],
};
/** Položky volí hodnotu (barvu, rozměr, verzi, styl…) téhož příkazu – obrázek říká příkaz, hodnotu nese popisek (u barev vzorek). */
const VALUES: Record<string, string> = {
  colorSwatch: "barvy a pozadí – místo obrázku vzorek barvy",
  part: "záložka / prvek odvozeného dílu – druh dokumentu",
  asm: "záložka – druh dokumentu",
  drawing: "záložka a seznam výkresů – druh dokumentu",
  datum: "existující pomocné roviny podle názvu",
  screw: "rozměry šroubu",
  pillar: "průměry sloupku",
  bush: "průměry pouzdra",
  ejectorPin: "průměry vyhazovače",
  example: "ukázkové díly podle názvu",
  check: "zaškrtnutá hodnota v nabídce a Potvrdit",
  layers: "hladiny podle názvu",
  linetype: "typy čar podle názvu",
  linetypeScale: "hodnoty měřítka čar",
  "text-style": "textové styly podle názvu",
  "dim-current": "kótovací styly podle názvu",
  "anno-scale": "měřítka poznámek",
  "fmt-dxf": "verze formátu DXF",
  "fmt-dwg": "verze formátu DWG",
  layoutNew: "formáty listu",
  viewportScale: "měřítka výřezu",
};

describe("sada ikon B", () => {
  it("každý příkaz má ikonu ze sady", () => {
    expect(items.length).toBeGreaterThan(400);
    const miss = items.flatMap((i) => names(i.icon).filter((n) => !(n in ICONS_B)).map((n) => `${i.file}:${i.line} ${i.id} → ${n}`));
    expect(miss).toEqual([]);
    const fam = [
      ...allExt().map((e) => e.icon ?? `ext ${e.ext} bez ikony`),
      ...LIBRARY.map((f) => `lib-${f.id}`),
      ...POINT_OPTIONS.map((o) => `pt-${o.id}`),
      ...Object.keys(MATE_LABEL).map((t) => `mate-${t === "mate" ? "contact" : t}`),
      ...Object.keys(FILTER_LABEL).map((f) => `flt-${f}`),
      ...Object.keys(SNAP_LABEL).map((k) => `snap-${k}`),
      ...["aux", "stepped", "aligned", "removed", "revolved", "bo", "bo1", "break"].map((k) => `vt-${k}`),
      ...Object.values(CON_INFO).map((c) => c.icon),
      ...Object.values(FAMILIES).flatMap((l) => l.map((f) => f.toggles?.icon).filter((x) => x !== undefined)),
    ];
    expect(fam.filter((n) => !(n in ICONS_B))).toEqual([]);
  });

  it("dva různé příkazy nesdílejí ikonu", () => {
    const by = new Map<string, Set<string>>();
    for (const i of items) for (const n of names(i.icon)) by.set(n, (by.get(n) ?? new Set()).add(i.id));
    const bad = [...by].filter(([n, ids]) => ids.size > 1 && !(n in VALUES) && [...ids].some((id) => !(SAME[n] ?? []).includes(id))).map(([n, ids]) => `${n}: ${[...ids].join(", ")}`);
    expect(bad).toEqual([]);
    const ext = new Map<string, string[]>();
    for (const e of allExt()) ext.set(e.icon!, [...(ext.get(e.icon!) ?? []), e.ext]);
    expect([...ext].filter(([, l]) => l.length > 1)).toEqual([]);
    const con = Object.values(CON_INFO).map((c) => c.icon);
    expect(new Set(con).size).toBe(con.length);
  });

  it("žádné dvě ikony nemají stejnou kresbu a data odpovídají kresbám", () => {
    const draw = Object.values(ICONS_B);
    expect(new Set(draw).size).toBe(draw.length);
    execFileSync("node", [path.resolve(__dirname, "../../../scripts/cad-icons/build.mjs"), "--check"]);
  });

  it("aplikace kreslí sadu B, drobná ikona (do 20 px) má jednoduchou čárovou předlohu", () => {
    const html = (name: string, className: string) => renderToStaticMarkup(createElement(CadIcon, { name, className }));
    expect(html("extrude", "h-12 w-12")).toContain('viewBox="0 0 48 48"');
    expect(html("extrude", "h-4 w-4")).toContain('viewBox="0 0 24 24"');
    expect(html("dim-angle", "h-4 w-4")).toContain('viewBox="0 0 48 48"');
    const all = Object.keys(ICONS_B).map((n) => html(n, "h-12 w-12"));
    expect(all.filter((h) => /undefined|NaN/.test(h) || !h.includes("<path"))).toEqual([]);
  });
});
