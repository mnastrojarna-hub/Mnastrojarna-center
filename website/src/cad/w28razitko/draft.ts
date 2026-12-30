/**
 * Vlna 28 (RZ28-04): vlastní razítko ve 2D výkresech. Blok razítka rozvržení (`ISO7200_TITLE`) se postaví z téhož rozvržení
 * a týmž vykreslovačem jako razítko výkresu modelu (cad/title-block.ts drawTitleBlock); údaje jsou atributy bloku, takže je
 * vyplní panel, příkaz i jiný CAD. Vyplněný údaj, na který razítko nemá políčko, se vypíše nad ním – nic se neztratí.
 */
import { attribsFor, findBlock } from "../draft/layout/blocks";
import { hexRgb } from "../draft/colors";
import { ensureBlock, setLayoutPaper, TB, TB_TECH_TAGS, TITLE_BLOCK, titleBlock, titleHeight } from "../draft/layout/sheets";
import type { DAttDef, DInsert } from "../draft/layout/types";
import type { DraftBlock, DraftEntity, DraftModel } from "../draft/model";
import type { DrawingMeta, DText, Poly } from "../drawing";
import { tr } from "../i18n";
import { drawTitleBlock, fieldLabel, imageRects, type TitleLogo } from "../title-block";
import { defaultTemplateRec, findTemplate } from "../title-templates";
import { cellName, layoutH, layoutOf, layoutW, type TitleLayout } from "./layout";
import { titleRight } from "./right";

export type DraftTitle = { name?: string; layout: TitleLayout; logo?: TitleLogo; company?: string };
declare module "../draft/model" {
  interface DraftBlock {
    /** vlastní razítko firmy: rozvržení, výška, šířky políček podle značky atributu a pevné texty */
    title?: DraftTitle & { h: number; widths: Record<string, number>; texts: string[] };
  }
}

const TAGS: Record<string, string> = { name: "NAZEV", number: "CISLO_VYKRESU", material: "MATERIAL", scale: "MERITKO", format: "FORMAT", mass: "HMOTNOST", author: "KRESLIL", date: "DATUM", revision: "REVIZE", heatTreatment: "TEPELNE", hardness: "TVRDOST", surfaceTreatment: "POVRCH", edges: "HRANY", tolerance: "TOLERANCE", roughness: "DRSNOST", note: "POZNAMKA", sheet: "LIST", checkedBy: "KONTROLOVAL", approvedBy: "SCHVALIL", customer: "ZAKAZNIK", project: "PROJEKT", stock: "POLOTOVAR", quantity: "POCET", company: "FIRMA", angleTol: "TOL_UHLU", chamferTol: "TOL_SRAZENI", geoTol: "TOL_GEOMETRIE" };
const FIXED_K = new Set(["brand", "projection", "image", "text"]);
/** značka atributu vlastního údaje podle jeho názvu */
export const slug = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "") || "UDAJ";

let seq = 0;
const nid = () => `t${++seq}`;
const H = (size: number) => Math.round(size * 0.711 * 100) / 100;

/** blok razítka z rozvržení; `extra` = vyplněné údaje bez políčka (značka → popisek), vypíšou se nad razítkem */
export function ownTitleBlock(t: DraftTitle, extra: Record<string, string> = {}): DraftBlock {
  const l = t.layout;
  const [W, Hh] = [layoutW(l), layoutH(l)];
  // údaje se nahradí zástupným znakem: vykreslovač řekne, kde a jak velký text v políčku bude
  const tagOf = new Map<string, { tag: string; label: string; w: number }>();
  const own: Record<string, string> = {};
  const used = new Set<string>();
  const cells = l.cells.map((c) => {
    if (!c.k || FIXED_K.has(c.k)) return c;
    const label = c.label ?? (c.k === "own" ? (c.text ?? "") : fieldLabel(c.k));
    const base = c.k === "own" ? slug(c.text ?? "") : (TAGS[c.k] ?? slug(c.k));
    const key = `${cellName(c)}`;
    const mark = String.fromCharCode(0xe100 + tagOf.size);
    let w = 0;
    for (let i = 0; i < (c.cs ?? 1); i++) w += l.cols[c.c + i];
    let tag = base;
    // týž údaj ve dvou políčkách = týž atribut nejde; druhé políčko dostane vlastní
    for (let n = 2; used.has(tag); n++) tag = `${base}_${n}`;
    used.add(tag);
    tagOf.set(mark, { tag, label, w: Math.max(2, w - 3) });
    own[key] = mark;
    return { ...c, k: "own", text: key, label };
  });
  const polys: Poly[] = [];
  const texts: DText[] = [];
  drawTitleBlock({ W, H: Hh, margin: 0, above: 0, ctx: { sheet: "", scaleLabel: "", projection: "E" }, polys, texts, meta: { name: "", number: "", author: "", revision: "", date: "", material: "", layout: { ...l, cells }, own, ...(t.logo ? { logo: t.logo } : {}), ...(t.company ? { company: t.company } : {}) } as unknown as DrawingMeta });
  const y = (v: number) => Math.round((Hh - v) * 1000) / 1000;
  const pt = (p: readonly [number, number] | readonly number[]): [number, number] => [Math.round(p[0] * 1000) / 1000, y(p[1])];
  const ents: DraftEntity[] = [];
  const add = (e: Record<string, unknown>) => ents.push({ id: nid(), layer: "0", color: "ByBlock", ...e } as unknown as DraftEntity);
  const hatch = (loops: [number, number][][], color: string) => add({ type: "hatch", pattern: "SOLID", solid: true, scale: 1, angle: 0, color, loops: loops.map((pts) => ({ pts, outer: true })) });
  /*
   * 2D výkres kreslí bílou jako barvu proti podkladu (na papíře černě). Bílé písmo a logo na barevném políčku proto dostane
   * odstín těsně pod bílou, bílé podbarvení se nekreslí (papír je bílý) a písmo bez barvy je na podbarvení vždy tmavé.
   */
  const white = (c?: string) => !!c && (hexRgb(c)?.every((v) => v > 245) ?? false);
  const NEAR = "#f2f2f2";
  const inkFills = polys.filter((p) => p.fill && !p.img && !white(p.color)).map((p) => [Math.min(...p.pts.map((q) => q[0])), Math.min(...p.pts.map((q) => q[1])), Math.max(...p.pts.map((q) => q[0])), Math.max(...p.pts.map((q) => q[1]))]);
  const onInk = (x: number, yy: number) => inkFills.some(([x0, y0, x1, y1]) => x >= x0 - 0.01 && x <= x1 + 0.01 && yy >= y0 - 0.01 && yy <= y1 + 0.01);
  for (const p of polys) {
    if (p.img) {
      const rects = imageRects(p.img);
      if (rects.length) hatch(rects.map((q) => [pt([q.x0, q.y0]), pt([q.x1, q.y0]), pt([q.x1, q.y1]), pt([q.x0, q.y1])]), white(p.img.trace!.color) && onInk(p.pts[0][0], p.pts[0][1]) ? NEAR : p.img.trace!.color);
      else add({ type: "polyline", pts: p.pts.slice(0, 4).map(pt), closed: true, lineweight: 0.18 });
    } else if (p.fill) {
      if (!white(p.color)) hatch([p.pts.map(pt)], p.color ?? "#111111");
    }
    else if (p.pts.length === 2) add({ type: "line", a: pt(p.pts[0]), b: pt(p.pts[1]), lineweight: p.width ?? 0.25 });
    else {
      const closed = p.pts.length > 3 && Math.hypot(p.pts[0][0] - p.pts[p.pts.length - 1][0], p.pts[0][1] - p.pts[p.pts.length - 1][1]) < 1e-6;
      add({ type: "polyline", pts: (closed ? p.pts.slice(0, -1) : p.pts).map(pt), ...(closed ? { closed: true } : {}), lineweight: p.width ?? 0.35 });
    }
  }
  const widths: Record<string, number> = {};
  const fixed: string[] = [];
  const attdef = (tag: string, prompt: string, def: string, p: [number, number], h: number, more: Record<string, unknown> = {}) => add({ type: "attdef", tag, prompt, def, p, h, ...more });
  const defs: Record<string, string> = { NAZEV: tr("Bez názvu"), MERITKO: "1:1", FORMAT: "A3", HMOTNOST: "—", REVIZE: "–", LIST: tr("List {0}/{1}", 1, 1).replace(/^\D+/, "") };
  for (const q of texts) {
    if (q.y < 0) continue; // patička nad razítkem se skládá níž
    const p = pt([q.x, q.y]);
    const al = q.anchor === "middle" ? "center" : q.anchor === "end" ? "right" : undefined;
    const ink = onInk(q.x, q.y);
    const look = { ...(q.color ? { color: ink && white(q.color) ? NEAR : q.color } : q.brand ? { color: "#e03930" } : ink ? { color: "#111111" } : {}), ...(al ? { halign: al, p2: p } : {}) };
    const a = tagOf.get(q.s);
    if (a) {
      widths[a.tag] = a.w;
      attdef(a.tag, a.label || a.tag, defs[a.tag] ?? "", p, H(q.size), look);
    } else {
      add({ type: "text", p, h: H(q.size), s: q.s, ...look, ...(q.font === "condensed" ? { wf: 0.88 } : {}) });
      fixed.push(q.s.trim());
    }
  }
  let up = Hh + 1.8;
  if (!used.has("LIST")) attdef("LIST", tr("List"), tr("List {0}/{1}", 1, 1), [0, up], H(2.5));
  if (!used.has("LIST")) up += 3.7;
  if (!used.has("POZNAMKA")) attdef("POZNAMKA", tr("Poznámka nad razítkem"), tr("Rozměry v mm"), [0, up], H(2.5));
  if (!used.has("POZNAMKA")) up += 3.7;
  for (const [tag, label] of Object.entries(extra)) {
    if (used.has(tag)) continue;
    add({ type: "text", p: [0, up], h: H(2.5), s: `${label}:` });
    fixed.push(`${label}:`);
    attdef(tag, label, "", [Math.min(60, label.length * 1.5 + 4), up], H(2.5));
    up += 3.7;
  }
  return { name: TITLE_BLOCK, base: [W, 0], desc: tr("Vlastní razítko {0}", t.name ?? "").trim(), entities: ents, title: { ...t, h: Hh + Math.max(0, up - Hh - 9.2), widths, texts: fixed } };
}

const isTitle = (e: DraftEntity): e is DInsert => e.type === "insert" && (e as DInsert).block === TITLE_BLOCK;
const EMPTY = /^\s*[–—-]?\s*$/;
/** vymění razítko všech rozvržení výkresu (null = vestavěné); vyplněné údaje zůstanou */
export function setDraftTitle(m: DraftModel, t: DraftTitle | null, brand?: string): DraftModel {
  const old = findBlock(m, TITLE_BLOCK);
  const inserts = (m.layouts ?? []).flatMap((l) => l.entities.filter(isTitle));
  const plain = titleBlock(brand);
  const prompts = new Map((old?.entities ?? []).concat(plain.entities).filter((e): e is DAttDef => e.type === "attdef").map((d) => [d.tag, d.prompt]));
  const defOf = new Map(plain.entities.filter((e): e is DAttDef => e.type === "attdef").map((d) => [d.tag, d.def]));
  let blk = t ? ownTitleBlock(t) : plain;
  const has = () => new Set(blk.entities.filter((e): e is DAttDef => e.type === "attdef").map((d) => d.tag));
  const lost = Object.fromEntries(inserts.flatMap((i) => i.attribs ?? []).filter((a) => !EMPTY.test(a.value) && a.value !== defOf.get(a.tag) && !has().has(a.tag)).map((a) => [a.tag, prompts.get(a.tag) || TB_TECH_TAGS.find(([k]) => k === a.tag)?.[1] || a.tag]));
  if (Object.keys(lost).length) {
    if (t) blk = ownTitleBlock(t, lost);
    else {
      let up = TB.h + 9.2;
      const more = Object.entries(lost).flatMap(([tag, label]) => {
        const at = up;
        up += 3.7;
        return [{ type: "text", id: nid(), layer: "0", color: "ByBlock", p: [0, at], h: H(2.5), s: `${label}:` }, { type: "attdef", id: nid(), layer: "0", color: "ByBlock", tag, prompt: label, def: "", p: [Math.min(60, label.length * 1.5 + 4), at], h: H(2.5) }] as unknown as DraftEntity[];
      });
      blk = { ...blk, entities: [...blk.entities, ...more] };
    }
  }
  const h0 = titleHeight(m);
  let out: DraftModel = old ? { ...m, blocks: (m.blocks ?? []).map((b) => (b === old ? blk : b)) } : ensureBlock(m, blk);
  if (inserts.length)
    out = {
      ...out,
      layouts: (out.layouts ?? []).map((l) => (l.entities.some(isTitle) ? { ...l, entities: l.entities.map((e) => (isTitle(e) ? { ...e, attribs: attribsFor(out, blk, e, Object.fromEntries((e.attribs ?? []).map((a) => [a.tag, a.value]))) } : e)) } : l)),
    };
  // jinak vysoké razítko: výchozí výřez se přizpůsobí kreslicí ploše
  if (Math.abs(titleHeight(out) - h0) > 0.01) for (const l of m.layouts ?? []) if (l.entities.some(isTitle)) out = setLayoutPaper(out, l.id, l.paper.size, l.paper.landscape, undefined, h0);
  return out;
}

/** vlastní razítko pro nový 2D list: výchozí šablona hlavičky z Nastavení (null = vestavěné) */
export function defaultDraftTitle(): DraftTitle | null {
  const r = titleRight() === "own" ? defaultTemplateRec() : null;
  const l = layoutOf(r ?? undefined);
  return r && l ? { name: r.name, layout: l, ...(r.logo ? { logo: r.logo } : {}), ...(r.fields?.company ? { company: r.fields.company } : {}) } : null;
}
/** uložená šablona hlavičky podle názvu jako razítko 2D výkresu */
export function namedDraftTitle(name: string): DraftTitle {
  const r = findTemplate({}, name)?.rec;
  const l = layoutOf(r);
  if (!r || !l) throw new Error(r ? tr("šablona hlavičky „{0}“ nemá vlastní vzhled razítka – upravte ho v okně Vzhled razítka", name) : tr("šablona hlavičky „{0}“ není uložená v Nastavení", name));
  return { name: r.name, layout: l, ...(r.logo ? { logo: r.logo } : {}), ...(r.fields?.company ? { company: r.fields.company } : {}) };
}

const fixedOf = new WeakMap<DraftModel, DraftModel>();
/** výkres pro tisk a uložení DXF / DWG: bez práva na vlastní razítko má listy s razítkem „MCAD software“; model se nemění */
export function withDraftRight(m: DraftModel, right = titleRight()): DraftModel {
  if (right === "own" || !findBlock(m, TITLE_BLOCK) || !(m.layouts ?? []).some((l) => l.entities.some(isTitle))) return m;
  let out = fixedOf.get(m);
  if (!out) fixedOf.set(m, (out = setDraftTitle(m, null, "MCAD software")));
  return out;
}
