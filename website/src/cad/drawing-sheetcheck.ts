/**
 * Kontroly listu nad rámec úplnosti kót dílu (vlna 24, kolo 3, stopa d) – čisté funkce bez jádra, stejné pro `výkres stav`,
 * vyhodnocení listu na konci bloku / běhu a panel „Co chybí“ v GUI:
 *
 * - **C1** `drawing.detail-without-dims` ⚠ – detail na listu nemá jedinou kótu ani popis (kóty listu v kruhu detailu);
 *   agent kótuje v detailu `výkres kóta vodorovně|svisle|šikmo pohled detail A x1 y1 x2 y2` (drawing-marks.ts › detailDim);
 * - **C4** `drawing.dia-concentric` ⚠ – dva a více průměrů téhož pohledu se společným středem (Ø na soustředných kružnicích
 *   v čelním pohledu); průměry rotačních ploch patří do podélného pohledu nebo řezu (`výkres dokótovat` je tam dává sám);
 * - **B08 / K1-7** `drawing.asm-incomplete` – list sestavy: celkové rozměry, kusovník, pozice (balónky) a výkres každého
 *   vyráběného dílu; list agenta ✗, list člověka ⚠ (export brání jen kontrola kót dílu – viz poznámky stopy d). Chybějící
 *   výkresy dílů hlásí výslovná kontrola (výkres stav / kontrola kót / panel), samočinné vyhodnocení listu jen obsah listu.
 *
 * Svařenec kreslený jedním listem je díl (svary jsou prvky dílu) – kontroluje ho kontrola kót dílu z výsledného tělesa.
 */
import { docSupply } from "./bom-model";
import { sourceKey } from "./assembly";
import { dimCheck } from "./dim-check";
import { viewsBbox } from "./dim-complete";
import { annToSheet, type DrawingOptions, type DrawingResult } from "./drawing";
import type { DrawingIssue } from "./drawing-issues";
import { CodedError } from "./engine/codes";
import { gearTablesOf } from "./gears/data";
import { tr } from "./i18n";
import type { CadDoc, DrawingAnnotation, DrawingDoc, Vec2 } from "./types";

type Res = Pick<DrawingResult, "views" | "texts" | "details" | "balloons" | "tables" | "bomLayout">;

/** body poznámky v mm listu (kóta / popis) – kde na listu leží */
function annPoints(res: Res, a: DrawingAnnotation): Vec2[] {
  const S = (q: Vec2) => annToSheet(res.views, a.view, q);
  if (a.type === "dim") {
    if ("c" in a && a.c) return [S(a.c)];
    const out: Vec2[] = [];
    for (const k of ["a", "b", "a2", "b2"] as const) {
      const q = (a as unknown as Record<string, Vec2 | undefined>)[k];
      if (q) out.push(S(q));
    }
    return out;
  }
  if (a.type === "callout") return [S(a.tip)];
  return [];
}

/** C1: detaily listu bez jediné kóty / popisu → ⚠ drawing.detail-without-dims (jedno hlášení na list) */
export function detailIssues(res: Res, anns: readonly DrawingAnnotation[], sheetId?: string): DrawingIssue[] {
  const empty: string[] = [];
  for (const d of res.details ?? []) {
    const inside = anns.some((a) => (a.type === "dim" || a.type === "callout") && annPoints(res, a).some((p) => p[0] >= d.x - 0.5 && p[0] <= d.x + d.w + 0.5 && p[1] >= d.y - 0.5 && p[1] <= d.y + d.h + 0.5));
    if (!inside) empty.push(d.label);
  }
  if (!empty.length) return [];
  return [{ level: "warn", code: "drawing.detail-without-dims", kind: "detail-without-dims", text: tr("detail {0} nemá jedinou kótu – detail kreslí místo, které se má kótovat (zápich, sražení, rádius); kótujte v něm, nebo detail odeberte", empty.join(", ")), data: { details: empty }, ...(sheetId ? { sheetId } : {}) }];
}

/** C4: průměry na soustředných kružnicích téhož pohledu → ⚠ drawing.dia-concentric */
export function concentricIssues(res: Res, anns: readonly DrawingAnnotation[], o: Partial<DrawingOptions>, sheetId?: string, doc?: Pick<CadDoc, "features">): DrawingIssue[] {
  // díra se zahloubením / závitem (Ø díry + Ø zahloubení na společné ose) je obvyklé kótování – hlásí se jen skupina, kde aspoň
  // jeden průměr není průměrem díry (vnější rotační plocha – hřídel, čep)
  const holeR = new Set<number>();
  for (const f of doc?.features ?? []) {
    if (f.type !== "hole") continue;
    for (const d of [f.diameter, f.cbDiameter, f.csDiameter ?? 0, f.thread ? parseFloat(f.thread.replace(/^m/i, "")) : 0]) if (d > 0) holeR.add(Math.round((d / 2) * 1000) / 1000);
  }
  const groups = new Map<string, { view: string; r: Set<number> }>();
  for (const a of anns) {
    if (a.type !== "dim" || a.kind !== "diameter" || !("c" in a) || !a.c) continue;
    const key = `${a.view}:${a.c[0].toFixed(2)},${a.c[1].toFixed(2)}`;
    const g = groups.get(key) ?? { view: a.view, r: new Set<number>() };
    g.r.add(Math.round((a as { r: number }).r * 1000) / 1000);
    groups.set(key, g);
  }
  const bad = [...groups.values()].filter((g) => g.r.size >= 2 && [...g.r].some((r) => !holeR.has(r)));
  if (!bad.length) return [];
  void o;
  const list = bad.map((g) => `${[...g.r].sort((x, y) => y - x).map((r) => `Ø${(Math.round(r * 2 * 100) / 100).toString().replace(".", ",")}`).join(", ")} (${g.view})`).join("; ");
  return [{ level: "warn", code: "drawing.dia-concentric", kind: "dia-concentric", text: tr("průměry na soustředných kružnicích: {0} – průměry rotačních ploch kótujte v podélném pohledu nebo řezu (výkres dokótovat je tam dá sám)", list), data: { groups: bad.map((g) => ({ view: g.view, r: [...g.r] })) }, ...(sheetId ? { sheetId } : {}) }];
}

/** výsledek kontroly listu sestavy (B08 / K1-7) */
export type AsmSheetCheck = { lines: string[]; issues: DrawingIssue[]; missing: string[] };

/**
 * B08 / K1-7: list sestavy musí mít celkové rozměry, kusovník, pozice a každý vyráběný díl svůj výkres (úplnost kót dílů
 * kontrolují výkresy dílů). `partHasDrawing` = díl v záložce má výkres (kopie v sestavě bývá starší – hostitel ví víc).
 * List jen s kusovníkem kontroluje jen výkresy dílů. null = není list sestavy.
 */
export function asmSheetCheck(doc: CadDoc, s: Pick<DrawingDoc, "id" | "by"> | undefined, res: Res, o: Partial<DrawingOptions>, opt: { agent?: boolean; partHasDrawing?: (name: string) => boolean; parts?: boolean } = {}): AsmSheetCheck | null {
  // list jen s kusovníkem: kontroluje ho hlavní list sestavy (jedno hlášení na sestavu, ne na každý list)
  if (doc.kind !== "assembly" || (o.bomOnly && (doc.drawings ?? []).some((x) => !(x.options as Partial<DrawingOptions> | undefined)?.bomOnly))) return null;
  const missing: string[] = [];
  const lines: string[] = [];
  if (!o.bomOnly) {
    const chk = dimCheck(doc, viewsBbox(res.views), res.texts);
    const ok = chk.filter((x) => x.present).length;
    lines.push(tr("celkové rozměry {0}/{1}", ok, chk.length));
    if (ok < chk.length) missing.push(tr("celkové rozměry ({0}/{1}: {2})", ok, chk.length, chk.filter((x) => !x.present).map((x) => String(Math.round(x.value * 100) / 100).replace(".", ",")).join(", ")));
    const sheets = doc.drawings ?? [];
    const bomHere = !!res.bomLayout || !!res.tables?.some((t) => t.kind === "bom");
    const bomElsewhere = sheets.some((x) => (x.options as Partial<DrawingOptions> | undefined)?.bomOnly);
    const bom = bomHere || bomElsewhere;
    lines.push(bom ? tr("kusovník ano") : tr("kusovník chybí"));
    if (!bom) missing.push(tr("kusovník (výkres kusovník ano)"));
    const comps = doc.components?.length ?? 0;
    const pos = res.balloons?.filter((b) => !b.lost).length ?? 0;
    lines.push(tr("pozice {0}", pos));
    if (comps > 0 && !pos) missing.push(tr("pozice komponent (výkres balónky ano)"));
  }
  const sup = docSupply(doc, (c) => sourceKey(c.source));
  const noDrw = sup.make.filter((m) => !m.drawing && !opt.partHasDrawing?.(m.name)).map((m) => m.name);
  lines.push(tr("výkresy vyráběných dílů {0}/{1}", sup.make.length - noDrw.length, sup.make.length));
  // výkresy dílů jsou samostatné dokumenty: hlásí je výslovná kontrola (výkres stav / kontrola kót / panel), ne samočinné
  // vyhodnocení listu na konci bloku (to posuzuje obsah listu – sestava se kreslí dřív než výkresy dílů)
  const sheetOnly = missing.length;
  if (noDrw.length) missing.push(tr("výkres dílu: {0} (výkresy dílů, pak sestava obnovit vše)", noDrw.slice(0, 6).join(", ") + (noDrw.length > 6 ? tr(" a dalších {0}", noDrw.length - 6) : "")));
  const bad = opt.parts === false ? missing.slice(0, sheetOnly) : missing;
  const head = tr("Kontrola listu sestavy: {0}", lines.join(" · ")) + tr(" · připojovací rozměry nezkontrolovány (určí konstruktér); úplnost kót dílů kontrolují výkresy dílů");
  const issues: DrawingIssue[] = bad.length ? [{ level: opt.agent ? "error" : "warn", code: "drawing.asm-incomplete", kind: "asm-incomplete", text: tr("list sestavy neúplný – chybí: {0}", bad.join("; ")), data: { missing: bad, agent: !!opt.agent }, ...(s?.id ? { sheetId: s.id } : {}) }] : [];
  return { lines: [head], issues, missing };
}

/**
 * R22a (vlna 24, kolo 4 – OPP1-12): díl s ozubeným kolem bez tabulky ozubení na listu (`výkres tabulka ozubení ne`). Profil
 * zubu určuje jen tabulka (kontrola kót i R16 ho proto vynechávají) – list agenta ✗ a export odmítnut, člověk ⚠.
 */
export function gearTableIssues(doc: CadDoc, s: Pick<DrawingDoc, "id"> | undefined, o: Partial<DrawingOptions>, opt: { agent?: boolean } = {}): DrawingIssue[] {
  if (doc.kind === "assembly" || o.gearTable !== false || o.bomOnly) return [];
  const gears = gearTablesOf(doc);
  if (!gears.length) return [];
  const text = tr("díl s ozubením bez tabulky ozubení (R22a): {0} – profil zubu určuje jen tabulka; zapněte ji: výkres tabulka ozubení ano", gears.map((g) => g.name).join(", "));
  return [{ level: opt.agent ? "error" : "warn", code: "drawing.gear-table-missing", kind: "other", text, data: { gears: gears.map((g) => g.name), agent: !!opt.agent }, ...(s?.id ? { sheetId: s.id } : {}) }];
}

/** Všechny kontroly listu stopy d (C1, C4, B08) a R22a pro vyhodnocení listu / `výkres stav`. */
export function sheetExtraIssues(doc: CadDoc, s: Pick<DrawingDoc, "id" | "by"> | undefined, res: Res, anns: readonly DrawingAnnotation[], o: Partial<DrawingOptions>, opt: { agent?: boolean; partHasDrawing?: (name: string) => boolean; parts?: boolean } = {}): DrawingIssue[] {
  return [...detailIssues(res, anns, s?.id), ...concentricIssues(res, anns, o, s?.id, doc), ...(asmSheetCheck(doc, s, res, o, opt)?.issues ?? []), ...gearTableIssues(doc, s, o, opt)];
}

/**
 * Brána exportu R22 (vlna 24, kolo 4 – OPP1-11, OPP1-12): list agenta s ✗ úplnosti listu sestavy (kusovník, pozice, celkové
 * rozměry – obsah listu) nebo bez tabulky ozubení se nezapíše; výkresy dílů posuzuje výslovná kontrola, ne export listu.
 * Vrací nálezy pro varování exportu (člověk: otevřené body → PRACOVNÍ).
 */
export function sheetTablesGate(doc: CadDoc, s: Pick<DrawingDoc, "id" | "by"> | undefined, sheetName: string, res: Res, o: Partial<DrawingOptions>, agent: boolean, gate: boolean): DrawingIssue[] {
  const issues = [...(asmSheetCheck(doc, s, res, o, { agent, parts: false })?.issues ?? []), ...gearTableIssues(doc, s, o, { agent })];
  const bad = gate ? issues.find((x) => x.level === "error") : undefined;
  if (bad) throw new CodedError(bad.code, [sheetName, tr("export odmítnut – {0}", bad.text)], undefined, "error");
  return issues;
}
