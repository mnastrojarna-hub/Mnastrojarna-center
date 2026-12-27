/** Tabulka, pozice, kusovník, značka svaru a normalizované díly (DD27-11). */
import { tr } from "../../i18n";
import { SYMBOL_TYPES, symbolText, weldSymbolGeometry, type SymbolData, type SymbolKind } from "../../ext/weld-symbol";
import { registerCommand, type Choice, type CmdCtx, type CmdGen } from "../commands";
import { noteSizes } from "../annot/dimgeom";
import { dist } from "../geom";
import { refreshInserts } from "../layout/blocks";
import type { DInsert } from "../layout/types";
import type { DraftBlock, DraftEntity, DraftModel, NewEntity, Vec2 } from "../model";
import { isVisible } from "../layers";
import { parseTable, tableBlock, tableEntities, tableText, type TableData } from "./table";
import { PART_KINDS, partBlock, parsePart } from "./stdpart";

declare module "../model" {
  interface DraftBase {
    /** číslo pozice (kroužek s odkazem) – z něj se skládá kusovník */
    pos?: string;
  }
}
/** velikost poznámek ve výkresu: výška písma [jednotky výkresu] a násobek „milimetrů na papíře“ */
export const noteK = (m: DraftModel) => {
  const s = noteSizes({ model: m });
  const h = s.txt * s.kDraw;
  return { h, k: h / 3 };
};
/** bloky programu nesou zdroj v definici – blok se přidá nebo nahradí */
const putBlock = (c: CmdCtx, b: DraftBlock) =>
  c.tx.setModel((m) => {
    const has = (m.blocks ?? []).some((x) => x.name === b.name);
    const out = { ...m, blocks: has ? (m.blocks ?? []).map((x) => (x.name === b.name ? b : x)) : [...(m.blocks ?? []), b] };
    return has ? refreshInserts(out, [b.name]) : out;
  });
const insert = (block: string, p: Vec2, rot = 0): NewEntity => ({ type: "insert", block, p, sx: 1, sy: 1, rot }) as NewEntity;
/** přidá prvky jako jednu skupinu */
function addGroup(c: CmdCtx, list: NewEntity[], extra: object = {}): string[] {
  const grp = c.tx.newId();
  return list.map((e) => c.tx.add({ ...e, grp, ...extra } as NewEntity));
}
const isTable = (m: DraftModel, e: DraftEntity) => e.type === "insert" && !!m.blocks?.find((b) => b.name === e.block)?.table;

registerCommand({
  id: "TABLE",
  names: { cs: ["tabulka"], en: ["table"], de: ["tabelle"] },
  alias: ["TB"],
  group: "annotate",
  desc: () => tr("vloží tabulku: buňky oddělené středníkem, řádky svislou čárou; první řádek je záhlaví; bod je levý horní roh"),
  usage: () => tr("tabulka \"Poz;Název;Ks|1;Deska;2|2;Šroub M8;4\" 150,80"),
  run: function* (c): CmdGen {
    const t = yield { k: "text", msg: tr("Buňky tabulky (sloupce ;, řádky |)") };
    if (t.k !== "text") return;
    const rows = parseTable(t.s);
    if (!rows.length || !rows[0].length) return c.reject(tr("tabulka je prázdná"));
    const data: TableData = { rows, h: noteK(c.tx.model).h, head: rows.length > 1 };
    const pre = tableEntities(data, c.kctx());
    const p = yield { k: "point", msg: tr("Klikněte, kam patří levý horní roh tabulky"), preview: (q) => pre.ents.map((e) => (e.type === "line" ? { ...e, a: [e.a[0] + q[0], e.a[1] + q[1]] as Vec2, b: [e.b[0] + q[0], e.b[1] + q[1]] as Vec2 } : { ...e, p: [(e as { p: Vec2 }).p[0] + q[0], (e as { p: Vec2 }).p[1] + q[1]] as Vec2 } as NewEntity)) };
    if (p.k !== "point") return;
    const b = tableBlock(c.tx.model, data);
    putBlock(c, b);
    const id = c.tx.add(insert(b.name, p.p));
    c.log(tr("✓ tabulka {0} × {1} (řádky × sloupce), {2}", rows.length, rows[0].length, id));
  },
});
registerCommand({
  id: "TABLEDIT",
  names: { cs: ["upravit-tabulku"], en: ["tabledit"], de: ["tabelle-bearbeiten"] },
  group: "annotate",
  desc: () => tr("změní buňky vložené tabulky; bez nových buněk vypíše ty současné"),
  usage: () => tr("upravit-tabulku e5 | upravit-tabulku e5 \"Poz;Název|1;Deska\""),
  run: function* (c): CmdGen {
    const e = yield { k: "entity", msg: tr("Klikněte na tabulku"), filter: (x) => isTable(c.tx.model, x) };
    if (e.k !== "ent") return;
    const b = c.tx.model.blocks!.find((x) => x.name === (c.tx.get(e.id) as DInsert).block)!;
    const now = tableText(b.table!.rows);
    c.out("table", b.table!.rows);
    if (!c.interactive && !c.moreInput?.()) return c.log(now);
    const t = yield { k: "text", msg: tr("Buňky tabulky (sloupce ;, řádky |)"), def: now };
    if (t.k !== "text") return;
    const rows = parseTable(t.s);
    if (!rows.length) return c.reject(tr("tabulka je prázdná"));
    putBlock(c, { ...b, ...tableBlock(c.tx.model, { ...b.table!, rows, head: rows.length > 1 }, b.name) });
    c.log(tr("✓ tabulka upravena: {0} × {1}", rows.length, rows[0].length));
  },
});

registerCommand({
  id: "BALLOON",
  names: { cs: ["pozice"], en: ["balloon"], de: ["positionsnummer"] },
  group: "annotate",
  desc: () => tr("číslo pozice v kroužku s odkazem na díl; další pozice pokračuje sama, dokud nedáte Hotovo"),
  usage: () => tr("pozice 1 60,40 90,70 | pozice 3 e5@10,10 30,30"),
  run: function* (c): CmdGen {
    const next = () => 1 + Math.max(0, ...c.tx.entities.map((e) => Number(e.pos) || 0));
    const n0 = yield { k: "int", msg: tr("Číslo první pozice"), def: next(), min: 1 };
    if (n0.k !== "num") return;
    let n = n0.v;
    const { h, k } = noteK(c.tx.model);
    const r = (s: string) => h * (s.length > 2 ? 1.6 : 1.25);
    const make = (s: string, a: Vec2, q: Vec2): NewEntity[] => {
      const d = dist(a, q);
      const R = r(s);
      const u: Vec2 = d > 1e-9 ? [(a[0] - q[0]) / d, (a[1] - q[1]) / d] : [0, -1];
      const dot = 0.6 * k;
      return [
        ...(d > R ? [{ type: "line", a, b: [q[0] + u[0] * R, q[1] + u[1] * R], lineweight: 0.25 } as NewEntity] : []),
        { type: "polyline", closed: true, width: dot, pts: [[a[0] - dot / 2, a[1]], [a[0] + dot / 2, a[1]]], bulges: [1, 1] } as NewEntity,
        { type: "circle", c: q, r: R, lineweight: 0.35 } as NewEntity,
        { type: "text", p: q, h, s, halign: "middle", valign: "middle" } as NewEntity,
      ];
    };
    let cnt = 0;
    for (;;) {
      const a = yield { k: "point", msg: tr("Pozice {0}: klikněte na díl", n), none: cnt > 0 || !c.interactive };
      if (a.k !== "point") break;
      const q = yield { k: "point", msg: tr("Klikněte, kam patří číslo"), base: a.p, preview: (x) => make(String(n), a.p, x) };
      if (q.k !== "point") break;
      addGroup(c, make(String(n), a.p, q.p), { pos: String(n) });
      cnt++;
      n++;
    }
    if (!cnt) return c.reject(tr("chybí místo pozice"));
    c.log(tr("✓ pozic: {0} – kusovník: příkaz kusovník", cnt));
  },
});

/** řádky kusovníku: pozice (kroužky) a vložené normalizované díly a bloky s počtem */
export function bomRows(m: DraftModel, list: readonly DraftEntity[]): string[][] {
  const vis = list.filter((e) => isVisible(m, e));
  const pos = [...new Set(vis.map((e) => e.pos).filter((x): x is string => !!x))].sort((a, b) => Number(a) - Number(b));
  const cnt = new Map<string, number>();
  for (const e of vis) {
    if (e.type !== "insert") continue;
    const b = m.blocks?.find((x) => x.name === e.block);
    if (!b || b.anonymous || b.table) continue;
    const nm = b.desc || b.name;
    cnt.set(nm, (cnt.get(nm) ?? 0) + Math.max(1, e.cols ?? 1) * Math.max(1, e.rows ?? 1));
  }
  const parts = [...cnt];
  const n = Math.max(pos.length, parts.length);
  return [[tr("Poz."), tr("Název"), tr("Kusů")], ...Array.from({ length: n }, (_, i) => [pos[i] ?? String(i + 1), parts[i]?.[0] ?? "", parts[i] ? String(parts[i][1]) : "1"])];
}
registerCommand({
  id: "BOM",
  names: { cs: ["kusovník"], en: ["bom", "partslist"], de: ["stückliste", "stueckliste"] },
  group: "annotate",
  desc: () => tr("vloží kusovník podle pozic a vložených bloků (počty spočítá); názvy pak upravíte poklepáním na tabulku"),
  usage: () => tr("kusovník 150,80"),
  run: function* (c): CmdGen {
    const rows = bomRows(c.tx.model, c.tx.entities);
    if (rows.length < 2) return c.reject(tr("není co vypsat – nejdřív vložte pozice nebo bloky"));
    const data: TableData = { rows, h: noteK(c.tx.model).h, head: true };
    const p = yield { k: "point", msg: tr("Klikněte, kam patří levý horní roh kusovníku") };
    if (p.k !== "point") return;
    const b = tableBlock(c.tx.model, data);
    putBlock(c, b);
    c.tx.add(insert(b.name, p.p));
    c.out("bom", rows);
    c.log(tr("✓ kusovník, řádků {0}", rows.length - 1));
  },
});

// ---------------------------------------------------------------- svar

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "");
const WELD: Record<string, SymbolKind> = { koutovy: "fillet", fillet: "fillet", kehlnaht: "fillet", bodovy: "spot", derovy: "plug", lemovy: "square" };
const weldKind = (s: string): SymbolKind | null => WELD[fold(s)] ?? SYMBOL_TYPES.find((t) => fold(t.v) === fold(s) || fold(t.l) === fold(s) || fold(t.l).replace("svar", "") === fold(s))?.v ?? null;
/** „a5“, „z6“, „a4 3x50(100)“, „a5 120“ */
export function parseWeldSize(s: string): Partial<SymbolData> | null {
  const m = /^\s*([azsØø])?\s*(\d+(?:[.,]\d+)?)(?:\s+(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)(?:\s*\(\s*(\d+(?:[.,]\d+)?)\s*\))?)?\s*$/i.exec(s);
  if (!m) return null;
  const n = (x: string) => Number(x.replace(",", "."));
  return { size: n(m[2]), ...(m[1] ? { prefix: m[1].toLowerCase().replace("ø", "Ø") } : {}), ...(m[4] ? { length: n(m[4]) } : {}), ...(m[3] ? { count: n(m[3]) } : {}), ...(m[5] ? { pitch: n(m[5]) } : {}) };
}
registerCommand({
  id: "WELD",
  names: { cs: ["svar"], en: ["weld"], de: ["schweißnaht", "schweissnaht"] },
  group: "annotate",
  desc: () => tr("značka svaru podle ISO 2553: druh, velikost (a5, z6, a4 3x50(100)), místo svaru a místo značky; volby kolem, montážní, oboustranný"),
  usage: () => tr("svar koutový a5 60,40 90,70 | svar koutový \"a4 3x50(100)\" 60,40 90,70 kolem | svar V s10 0,0 20,20"),
  run: function* (c): CmdGen {
    const t = yield { k: "text", msg: tr("Druh svaru"), def: "koutový", choices: SYMBOL_TYPES.map((x): Choice => ({ v: x.v, label: x.l })) };
    const kind = t.k === "text" ? weldKind(t.s) : null;
    if (!kind) return c.reject(tr("neznámý druh svaru – jsou: {0}", SYMBOL_TYPES.map((x) => x.l).join(", ")));
    const z = yield { k: "text", msg: tr("Velikost, například a5, z6 nebo a4 3x50(100)"), def: kind === "fillet" ? "a4" : "s5" };
    const size = z.k === "text" ? parseWeldSize(z.s) : null;
    if (!size) return c.reject(tr("velikost svaru se píše a5, z6, s10 nebo a4 3x50(100)"));
    const sym: SymbolData = { kind, size: 0, length: 0, pitch: 0, allAround: false, field: false, otherSide: false, note: "", ...size };
    const KW = [
      { id: "around", cs: "Kolem", en: "All-around", de: "Umlaufend" },
      { id: "field", cs: "Montážní", en: "Field", de: "Baustelle" },
      { id: "both", cs: "Oboustranný", en: "Both-sides", de: "Beidseitig" },
    ];
    const kws = () => KW.map((k) => ({ ...k, on: k.id === "around" ? sym.allAround : k.id === "field" ? sym.field : !!sym.both }));
    const flip = (id: string) => {
      if (id === "around") sym.allAround = !sym.allAround;
      else if (id === "field") sym.field = !sym.field;
      else sym.both = !sym.both;
    };
    let a: Vec2 | null = null;
    while (!a) {
      const p = yield { k: "point", msg: tr("Klikněte na místo svaru"), kw: kws() };
      if (p.k === "kw") flip(p.id);
      else if (p.k === "point") a = p.p;
      else return;
    }
    const tip = a;
    const { k } = noteK(c.tx.model);
    const make = (q: Vec2) => weldEntities(sym, q, tip, k);
    const q = yield { k: "point", msg: tr("Klikněte, kam patří značka"), base: tip, preview: make };
    if (q.k !== "point") return;
    while (c.moreInput?.()) {
      const p = yield { k: "kw", msg: tr("Volby svaru"), kw: kws() };
      if (p.k !== "kw") break;
      flip(p.id);
    }
    addGroup(c, make(q.p));
    c.log(tr("✓ svar: {0}", symbolText(sym)));
  },
});
/** značka svaru z výkresu z 3D (stejná kresba), přepočtená do 2D: osa y nahoru, násobek velikosti písma */
export function weldEntities(sym: SymbolData, knee: Vec2, tip: Vec2, k: number): NewEntity[] {
  const g = weldSymbolGeometry(sym, [0, 0], [(tip[0] - knee[0]) / k, -(tip[1] - knee[1]) / k], { flip: tip[0] > knee[0] });
  const P = (p: Vec2): Vec2 => [knee[0] + p[0] * k, knee[1] - p[1] * k];
  const out: NewEntity[] = [];
  for (const p of g.polys) {
    const pts = p.pts.map(P);
    if (p.fill) out.push({ type: "hatch", pattern: "SOLID", solid: true, scale: 1, angle: 0, loops: [{ pts: pts.slice(0, -1), outer: true }] } as NewEntity);
    else if (pts.length === 2) out.push({ type: "line", a: pts[0], b: pts[1], lineweight: 0.25, ...(p.layer === "hidden" ? { linetype: "DASHED", ltscale: 0.12 * k } : {}) } as NewEntity);
    else out.push({ type: "polyline", pts, lineweight: 0.25 } as NewEntity);
  }
  for (const t of g.texts) out.push({ type: "text", p: P([t.x, t.y]), h: t.size * k, s: t.s, halign: t.anchor === "end" ? "right" : t.anchor === "middle" ? "center" : "left" } as NewEntity);
  return out;
}

// ---------------------------------------------------------------- normalizované díly

registerCommand({
  id: "STDPART",
  names: { cs: ["normálie", "díl-z-normy"], en: ["stdpart"], de: ["normteil"] },
  group: "block",
  desc: () => tr("vloží normalizovaný díl jako blok: šroub, imbus, matice, podložka, ložisko; pohled shora nebo z boku; kusovník ho spočítá"),
  usage: () => tr("normálie šroub M8x30 bok 60,40 | normálie matice M8 shora 60,40 | normálie ložisko 6204 bok 0,0 90"),
  run: function* (c): CmdGen {
    const k = yield { k: "text", msg: tr("Který díl?"), choices: PART_KINDS.map((x): Choice => ({ v: x.id, label: x.label() })) };
    if (k.k !== "text") return;
    const kind = PART_KINDS.find((x) => x.id === fold(k.s) || x.words.includes(fold(k.s)) || fold(x.label()) === fold(k.s));
    if (!kind) return c.reject(tr("neznámý díl – jsou: {0}", PART_KINDS.map((x) => x.label()).join(", ")));
    const s = yield { k: "text", msg: kind.long ? tr("Rozměr, například M8x30") : tr("Rozměr, například {0}", kind.sizes()[4] ?? kind.sizes()[0]), choices: kind.sizes().slice(0, 14).map((v): Choice => ({ v: kind.long ? `${v}x30` : v })) };
    if (s.k !== "text") return;
    const spec = parsePart(kind, s.s);
    if (typeof spec === "string") return c.reject(spec);
    const v = yield { k: "kw", msg: tr("Který pohled"), kw: [{ id: "side", cs: "Bok", en: "Side", de: "Seite" }, { id: "top", cs: "Shora", en: "Top", de: "Oben" }], def: "side" };
    const top = v.k === "kw" && v.id === "top";
    const b = partBlock(c.tx.model, kind, spec, top);
    const pre = b.entities;
    const p = yield { k: "point", msg: tr("Klikněte, kam díl vložit"), preview: (q) => pre.map((e) => shift(e, q)) };
    if (p.k !== "point") return;
    let rot = 0;
    if (!top) {
      const r = yield { k: "angle", msg: tr("Natočení (0 = osa vodorovně)"), base: p.p, def: 0 };
      if (r.k === "num") rot = r.v;
    }
    if (!c.tx.model.blocks?.some((x) => x.name === b.name)) putBlock(c, b);
    c.tx.add(insert(b.name, p.p, rot));
    c.log(tr("✓ vloženo: {0}", b.desc ?? b.name));
  },
});
function shift(e: DraftEntity, q: Vec2): NewEntity {
  const S = (p: Vec2): Vec2 => [p[0] + q[0], p[1] + q[1]];
  if (e.type === "line") return { ...e, a: S(e.a), b: S(e.b) } as NewEntity;
  if (e.type === "circle" || e.type === "arc") return { ...e, c: S(e.c) } as NewEntity;
  if (e.type === "polyline") return { ...e, pts: e.pts.map(S) } as NewEntity;
  return e as NewEntity;
}
