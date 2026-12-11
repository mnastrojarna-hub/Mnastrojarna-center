/**
 * Vlna 25, stopa mat (A18, plán kap. 4b body 1–2): matice příkaz × jazyk × varianta zadání.
 *
 * Šablony nejpoužívanějších příkazů (cs / en / de) a OBECNÝ generátor lidských variant: desetinná čárka i tečka,
 * jednotky (mm, °, deg, rad), mezery navíc, bez diakritiky, velká písmena, synonyma a zkratky z registru (agent.ts SYN),
 * jiné pořadí pojmenovaných parametrů, výchozí hodnoty, překlep. Každá varianta jde přes skutečný parser (`parseAgentText`
 * – stejná cesta pro konzoli, CLI, API i řádek {"cmd": …}) a porovná se s kanonickým zápisem:
 *   - varianta „stejně“: musí dát stejné operace bez chyby a bez nového varování;
 *   - překlep: musí dát chybu (s radou), nebo přesně stejný výsledek – NIKDY tiše jiný.
 * Čisté funkce bez jádra (jádro kontroluje mat-metamorf.test.ts).
 *
 * Šablona: `seg[0]` = hlava s pozičními hodnotami, další segmenty = pojmenované volby (smí se přeházet); segment s „?“
 * = výchozí hodnota (smí se vynechat). Sloty: {len:12,5} délka mm, {ang:90} úhel °, {cnt:6} počet, {ax:X} osa, {pl:XZ} rovina.
 */
import { AGENT_COMMANDS, canon, parseAgentText, selectEdges, selectFaces, synonymsOf, type AgentOp, type AgentProgram } from "../agent";
import { MOVE_HEADS, ROTATE_HEADS } from "../agent-xform";
import { LOFT_HEADS, SWEEP_HEADS } from "../agent-loft";

export type Lang = "cs" | "en" | "de";
export type Tpl = { id: string; command: string; lang: Lang; seg: string[]; /** řádek v AGENT_COMMANDS (začátek `cmd`) */ row: string; /** kontext před řádkem (skica…) */ ctx?: string; /** vlastní parser příkazu: synonyma hlavy z jeho seznamu, ostatní slova bez synonym registru */ heads?: string[] };
export type Status = "prošlo" | "selhalo" | "nezkoušeno";
export type Cell = { tpl: string; command: string; lang: Lang; variant: string; line: string; status: Status; detail?: string };

const T = (id: string, command: string, row: string, cs: string[], en: string[], de: string[], ctx?: string, heads?: string[]): Tpl[] => [
  { id: `${id}.cs`, command, lang: "cs", seg: cs, row, ctx, heads },
  { id: `${id}.en`, command, lang: "en", seg: en, row, ctx, heads },
  { id: `${id}.de`, command, lang: "de", seg: de, row, ctx, heads },
];
const SK = "skica XY: obdélník 20 20";

/** šablony nejpoužívanějších příkazů (plán 4b bod 2) */
export const TEMPLATES: Tpl[] = [
  ...T("pole-kruhove", "pole kruhové", "pole N rozteč", ["pole kruhové {cnt:6}", "úhel {ang:90}", "osa {ax:X}"], ["pattern circular {cnt:6}", "angle {ang:90}", "axis {ax:X}"], ["muster kreisförmig {cnt:6}", "winkel {ang:90}", "achse {ax:X}"]),
  ...T("pole-kruhove-vychozi", "pole kruhové", "pole N rozteč", ["pole kruhové {cnt:6}", "?úhel {ang:360}", "?osa {ax:Z}"], ["pattern circular {cnt:6}", "?angle {ang:360}", "?axis {ax:Z}"], ["muster kreisförmig {cnt:6}", "?winkel {ang:360}", "?achse {ax:Z}"]),
  ...T("pole-linearni", "pole lineární", "pole N rozteč", ["pole {cnt:4}", "rozteč {len:25,5}", "směr {ax:Y}"], ["pattern {cnt:4}", "spacing {len:25.5}", "direction {ax:Y}"], ["muster {cnt:4}", "abstand {len:25,5}", "richtung {ax:Y}"]),
  ...T("pole-linearni-2d", "pole lineární", "pole N rozteč", ["pole {cnt:3} rozteč {len:20} směr X", "{cnt:2} rozteč {len:15,5} směr Y"], ["pattern {cnt:3} spacing {len:20} direction X", "{cnt:2} spacing {len:15.5} direction Y"], ["muster {cnt:3} abstand {len:20} richtung X", "{cnt:2} abstand {len:15,5} richtung Y"]),
  ...T("rotovat", "rotovat", "rotovat [úhel]", ["rotovat {ang:90}", "osa {ax:X}"], ["revolve {ang:90}", "axis {ax:X}"], ["rotieren {ang:90}", "achse {ax:X}"], SK),
  ...T("rotovat-vychozi", "rotovat", "rotovat [úhel]", ["rotovat", "?{ang:360}"], ["revolve", "?{ang:360}"], ["rotieren", "?{ang:360}"], SK),
  ...T("otocit", "otočit těleso", "otočit [těleso N]", ["otočit o {ang:37,5}", "kolem {ax:X}"], ["rotate by {ang:37.5}", "about {ax:X}"], ["verdrehen um {ang:37,5}", "achse {ax:X}"], undefined, ROTATE_HEADS),
  ...T("otocit-vychozi", "otočit těleso", "otočit [těleso N]", ["otočit o {ang:90}", "?kolem {ax:Z}"], ["rotate by {ang:90}", "?about {ax:Z}"], ["verdrehen um {ang:90}", "?achse {ax:Z}"], undefined, ROTATE_HEADS),
  ...T("posunout", "posunout těleso", "otočit [těleso N]", ["posunout o {len:10,5} {len:0} {len:-3}"], ["move by {len:10.5} {len:0} {len:-3}"], ["verschieben um {len:10,5} {len:0} {len:-3}"], undefined, MOVE_HEADS),
  ...T("zrcadlit", "zrcadlit", "zrcadlit XY", ["zrcadlit {pl:XZ}", "odsazení {len:5,5}"], ["mirror {pl:XZ}", "offset {len:5.5}"], ["spiegeln {pl:XZ}", "versatz {len:5,5}"]),
  ...T("kopie", "kopie tělesa", "těleso N", ["kopie", "posun {len:50} {len:0} {len:0}"], ["copy", "offset {len:50} {len:0} {len:0}"], ["kopieren", "versatz {len:50} {len:0} {len:0}"]),
  ...T("vysunout", "vysunout", "vysunout H", ["vysunout {len:12,5}", "symetricky"], ["extrude {len:12.5}", "symmetric"], ["extrudieren {len:12,5}", "symmetrisch"], SK),
  ...T("odebrat", "vysunout odebrat", "vysunout H", ["vysunout {len:4}", "odebrat", "obráceně"], ["extrude {len:4}", "cut", "reverse"], ["extrudieren {len:4}", "ausschneiden", "umkehren"], SK),
  ...T("dira", "díra", "díra D", ["díra {len:8,5}", "hloubka {len:12}", "v {len:20} {len:20}"], ["hole {len:8.5}", "depth {len:12}", "at {len:20} {len:20}"], ["bohrung {len:8,5}", "tiefe {len:12}", "bei {len:20} {len:20}"]),
  ...T("dira-skrz", "díra", "díra D", ["díra {len:6,6}", "skrz", "v {len:10} {len:5}"], ["hole {len:6.6}", "through", "at {len:10} {len:5}"], ["bohrung {len:6,6}", "durch", "bei {len:10} {len:5}"]),
  ...T("zaoblit", "zaoblit", "zaoblit R", ["zaoblit {len:2,5}", "hrany svislé"], ["fillet {len:2.5}", "edges vertical"], ["verrunden {len:2,5}", "kanten senkrecht"]),
  ...T("zkosit", "zkosit", "srazit C", ["srazit {len:1,5}", "hrany horní"], ["chamfer {len:1.5}", "edges top"], ["fase {len:1,5}", "kanten oben"]),
  ...T("pole-krivka", "pole po křivce", "pole po křivce", ['pole po křivce "Skica 1" {cnt:3}', "rozteč {len:12,5}", "?tečně"], ['pattern along curve "Skica 1" {cnt:3}', "spacing {len:12.5}", "?tangent"], ['muster entlang kurve "Skica 1" {cnt:3}', "abstand {len:12,5}", "?tangential"], undefined, ["pole", "pattern", "muster"]),
  ...T("sablonovat", "šablonovat", "šablonovat", ['šablonovat "Skica 1" "Skica 2"', "?přidat"], ['loft "Skica 1" "Skica 2"', "?add"], ['ausformen "Skica 1" "Skica 2"', "?hinzufügen"], undefined, LOFT_HEADS),
  ...T("tazeni", "tažení", "šablonovat", ['tažení "Skica 1" po "Skica 2"', "?přidat"], ['sweep "Skica 1" along "Skica 2"', "?add"], ['ziehen "Skica 1" entlang "Skica 2"', "?hinzufügen"], undefined, SWEEP_HEADS),
  ...T("skica", "skica", "skica XY", ["skica XY: obdélník {len:40} {len:20,5}"], ["sketch XY: rect {len:40} {len:20.5}"], ["skizze XY: rechteck {len:40} {len:20,5}"]),
  ...T("kvadr", "kvádr", "kvádr X Y Z", ["kvádr {len:40} {len:20,5} {len:10}", "v {len:5} {len:0} {len:0}"], ["box {len:40} {len:20.5} {len:10}", "at {len:5} {len:0} {len:0}"], ["quader {len:40} {len:20,5} {len:10}", "bei {len:5} {len:0} {len:0}"]),
  ...T("valec", "válec", "válec D H", ["válec {len:12,5} {len:30}", "osa {ax:X}"], ["cylinder {len:12.5} {len:30}", "axis {ax:X}"], ["zylinder {len:12,5} {len:30}", "achse {ax:X}"]),
];

/* ───────────── vykreslení šablony ───────────── */

type Render = { dec: "," | "."; len: (s: string) => string; ang: (s: string) => string };
const SLOT = /\{(len|ang|cnt|ax|pl):([^}]*)\}/g;
const decOf = (lang: Lang): "," | "." => (lang === "en" ? "." : ",");
const toNum = (s: string) => parseFloat(s.replace(",", "."));
const fmt = (n: number, dec: "," | ".") => String(Math.round(n * 1e12) / 1e12).replace(".", dec);
const plain = (lang: Lang): Render => ({ dec: decOf(lang), len: (s) => fmt(toNum(s), decOf(lang)), ang: (s) => fmt(toNum(s), decOf(lang)) });
const renderSeg = (seg: string, r: Render) =>
  seg.replace(/^\?/, "").replace(SLOT, (_, k: string, v: string) => (k === "len" ? r.len(v) : k === "ang" ? r.ang(v) : v));
const render = (segs: string[], r: Render, sep = " ") => segs.map((s) => renderSeg(s, r)).filter(Boolean).join(sep).trim();
const hasSlot = (t: Tpl, k: string) => t.seg.some((s) => s.includes(`{${k}:`));
const hasDecimal = (t: Tpl) => t.seg.some((s) => /\{(len|ang):-?\d+[.,]\d/.test(s));

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

export type Variant = { kind: string; line: string; expect: "same" | "error-or-same" };

/** obecný generátor lidských variant jedné šablony */
export function variants(t: Tpl): Variant[] {
  const out: Variant[] = [];
  const add = (kind: string, line: string, expect: Variant["expect"] = "same") => out.push({ kind, line, expect });
  const base = plain(t.lang);
  const optional = t.seg.some((s) => s.startsWith("?"));
  if (hasDecimal(t)) {
    add("desetinná čárka", render(t.seg, { ...base, len: (s) => fmt(toNum(s), ","), ang: (s) => fmt(toNum(s), ",") }));
    add("desetinná tečka", render(t.seg, { ...base, len: (s) => fmt(toNum(s), "."), ang: (s) => fmt(toNum(s), ".") }));
  }
  if (hasSlot(t, "len")) {
    add("jednotka mm (přípona)", render(t.seg, { ...base, len: (s) => `${base.len(s)}mm` }));
    add("jednotka mm (slovo)", render(t.seg, { ...base, len: (s) => `${base.len(s)} mm` }));
  }
  if (hasSlot(t, "ang")) {
    add("jednotka ° (přípona)", render(t.seg, { ...base, ang: (s) => `${base.ang(s)}°` }));
    add("jednotka ° (slovo)", render(t.seg, { ...base, ang: (s) => `${base.ang(s)} °` }));
    add("jednotka deg", render(t.seg, { ...base, ang: (s) => `${base.ang(s)} deg` }));
    add("jednotka rad", render(t.seg, { ...base, ang: (s) => `${fmt((toNum(s) * Math.PI) / 180, base.dec)} rad` }));
  }
  add("mezery navíc", `  ${render(t.seg, base, "   ")}  `.replace(/ (\S)/, "  $1"));
  const b = render(t.seg, base);
  if (fold(b) !== b.toLowerCase()) add("bez diakritiky", b.normalize("NFD").replace(/[̀-ͯ]/g, ""));
  add("velká písmena", b.replace(/"[^"]*"|[^"]+/g, (m) => (m.startsWith('"') ? m : m.toUpperCase())));
  // synonyma a zkratky z registru: každé slovo hlavy a voleb nahradit každým synonymem téhož kanonického slova
  const words = [...new Set(t.seg.flatMap((s) => s.replace(/^\?/, "").replace(SLOT, " ").split(/[\s:]+/)).filter((w) => /^[^\d"„{]/.test(w) && w.length > 1))];
  for (const w of words) {
    if (t.heads) {
      // vlastní parser: hlava = každé jeho sloveso; ostatní slova parser čte sám (bez synonym registru)
      if (w !== words[0]) continue;
      for (const h of t.heads.filter((x) => fold(x) !== fold(w))) add(`synonymum ${w}→${h}`, render([t.seg[0].replace(w, h), ...t.seg.slice(1)], base));
      continue;
    }
    const c = canon(w);
    const syns = synonymsOf(c).filter((x) => x !== fold(w) && x.length > 1 && !/[^a-z0-9ß-]/.test(x) === !/[^a-z0-9ß-]/.test(fold(w)));
    for (const sy of syns) {
      const re = new RegExp(`(^|[\\s?])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[\\s:])`);
      add(`synonymum ${w}→${sy}`, render(t.seg.map((s) => s.replace(re, `$1${sy}`)), base));
    }
  }
  if (t.seg.length > 2) {
    add("jiné pořadí (obrácené volby)", render([t.seg[0], ...t.seg.slice(1).reverse()], base));
    add("jiné pořadí (posunuté volby)", render([t.seg[0], ...t.seg.slice(2), t.seg[1]], base));
  }
  if (optional) add("výchozí hodnoty (vynechané volby)", render(t.seg.filter((s) => !s.startsWith("?")), base));
  // překlep: v každém klíčovém slově (≥ 4 znaky) prohodit dvě vnitřní písmena / vynechat písmeno
  for (const w of words.filter((x) => fold(x).length >= 4 && !/^["„]/.test(x))) {
    const f = [...w];
    const swapped = [...f];
    const i = Math.max(1, Math.floor(f.length / 2) - 1);
    [swapped[i], swapped[i + 1]] = [swapped[i + 1], swapped[i]];
    const dropped = f.filter((_, k) => k !== Math.floor(f.length / 2));
    for (const typo of [swapped.join(""), dropped.join("")]) {
      if (fold(typo) === fold(w) || synonymsOf(canon(typo)).length) continue; // není překlep (platné slovo)
      const re = new RegExp(`(^|[\\s?])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[\\s:])`);
      add(`překlep ${w}→${typo}`, render(t.seg.map((s) => s.replace(re, `$1${typo}`)), base), "error-or-same");
    }
  }
  return out;
}

/* ───────────── vyhodnocení přes parser ───────────── */

const norm = (p: AgentProgram) =>
  JSON.stringify(p.ops, (k, v) => (k === "id" || k === "line" || k === "lines" ? undefined : typeof v === "number" ? Math.round(v * 1e6) / 1e6 : v));
const warnKey = (p: AgentProgram) => (p.warnings ?? []).map((w) => w.code).sort().join(",");

/**
 * Pravidlo hran / ploch („hrany svislé“) vyhodnotí aplikace až nad tělesem (selectEdges / selectFaces) – tytéž funkce
 * nad prázdným tělesem: neznámé slovo pravidla = chyba (tak ji dostane uživatel při běhu; jádrem ověřeno v F02).
 */
function deferredError(p: AgentProgram): string | null {
  const BB = { min: [0, 0, 0], max: [1, 1, 1] } as unknown as Parameters<typeof selectEdges>[2];
  for (const op of p.ops as AgentOp[]) {
    if (op.k !== "select") continue;
    try {
      if (op.feature.type === "shell") selectFaces(op.rule, [], BB);
      else selectEdges(op.rule, [], BB);
    } catch (e) {
      return (e as Error).message;
    }
  }
  return null;
}

export function evaluate(t: Tpl): Cell[] {
  const ctx = t.ctx ? `${t.ctx}\n` : "";
  const baseLine = render(t.seg, plain(t.lang));
  const bp = parseAgentText(ctx + baseLine);
  const cells: Cell[] = [];
  const cell = (variant: string, line: string, status: Status, detail?: string) => cells.push({ tpl: t.id, command: t.command, lang: t.lang, variant, line, status, ...(detail ? { detail } : {}) });
  if (bp.errors.length || (bp.warnings ?? []).length) {
    cell("základ", baseLine, "selhalo", bp.errors.map((e) => e.message).join(" | ") || warnKey(bp));
    return cells;
  }
  cell("základ", baseLine, "prošlo");
  const ref = norm(bp);
  for (const v of variants(t)) {
    const p = parseAgentText(ctx + v.line);
    const same = !p.errors.length && norm(p) === ref && warnKey(p) === warnKey(bp);
    if (v.expect === "same") cell(v.kind, v.line, same ? "prošlo" : "selhalo", same ? undefined : (p.errors.map((e) => e.message.slice(0, 160)).join(" | ") || `jiný výsledek ${warnKey(p) ? "(⚠ " + warnKey(p) + ")" : ""}`.trim()));
    else if (p.errors.length) cell(v.kind, v.line, "prošlo", `chyba: ${p.errors[0].message.slice(0, 120)}`);
    else if (deferredError(p)) cell(v.kind, v.line, "prošlo", `chyba při výběru hran / ploch: ${deferredError(p)!.slice(0, 120)}`);
    else cell(v.kind, v.line, same ? "prošlo" : "selhalo", same ? "stejný výsledek" : `tiše jiný výsledek ${warnKey(p) ? "(jen ⚠ " + warnKey(p) + ")" : ""}`.trim());
  }
  return cells;
}

/** řádky registru (AGENT_COMMANDS) × jazyk: souhrn podle šablon, ostatní = nezkoušeno */
export function registryRows(cells: Cell[]): { row: string; lang: Lang; status: Status; tested: number; failed: number }[] {
  const out: { row: string; lang: Lang; status: Status; tested: number; failed: number }[] = [];
  for (const c of AGENT_COMMANDS) {
    for (const lang of ["cs", "en", "de"] as const) {
      const tpls = TEMPLATES.filter((t) => t.lang === lang && c.cmd.startsWith(t.row)).map((t) => t.id);
      const mine = cells.filter((x) => tpls.includes(x.tpl));
      const failed = mine.filter((x) => x.status === "selhalo").length;
      out.push({ row: c.cmd.slice(0, 90), lang, status: !mine.length ? "nezkoušeno" : failed ? "selhalo" : "prošlo", tested: mine.length, failed });
    }
  }
  return out;
}
