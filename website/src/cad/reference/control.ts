/**
 * Kontrolní výkres (vlna 24, R12, balík K2-3): list, na který se podle soupisu předlohy vloží tytéž kóty na tytéž entity
 * modelu jako v předloze – body kóty předlohy přenesené do modelu kontrolou kót předlohy (compare.ts `checkDims` → `place`),
 * kóta přichycená k vrcholům / kružnici pohledu (asociativní, hodnota z geometrie). Počet kusů u Ø / R z modelu (kružnice
 * téhož poloměru v pohledu). Vlastní výkres (`drawing`) „Kontrolní výkres“, aby se nemíchal s výrobním výkresem.
 */
import type { DrawingOptions, DrawingResult, SectionOpt } from "../drawing";
import type { ManualDim } from "../agent-drawing";
import { makeManualDim } from "../drawing-marks";
import { newSheet, newSheetOptions } from "../drawing-agent";
import { tr } from "../i18n";
import { uid, type CadDoc, type DrawingAnnotation, type DrawingDoc } from "../types";
import { viewName, type ModelViewKey } from "./parse";
import { controlName, controlSheetOf } from "./print";
export { controlName, controlSheetOf, isControlSheet } from "./print";
import type { RefInventory, RefItem } from "./inventory";
import type { RefDimCheck } from "./types";


/** `section` = pohled předlohy spárovaný s řezem modelu (vlna 26 N21-01); kontrolní výkres nese jeden řez */
export type ControlChecks = { view: ModelViewKey | "section"; refView: string; rows: RefDimCheck[]; section?: SectionOpt }[];
export type ControlResult = { doc: CadDoc; inv: RefInventory; sheet: DrawingDoc; placed: RefItem[]; nomodel: RefItem[]; unplaced: RefItem[]; views: ModelViewKey[]; errors: string[] };

/**
 * Založí / obnoví kontrolní výkres: pohledy modelu, ve kterých leží kóty předlohy, a kóta na místě každé kóty soupisu, jejíž
 * body se v modelu našly. Kóty, které na listu přidal uživatel / agent ručně, zůstávají; kóty dřívějšího sestavení se nahradí.
 */
export async function buildControlSheet(
  doc: CadDoc,
  inv: RefInventory,
  checks: ControlChecks,
  compute: (doc: CadDoc, meta: Record<string, unknown>, opts: Partial<DrawingOptions>) => Promise<DrawingResult>,
  o: { by?: "agent" | "user" } = {},
): Promise<ControlResult> {
  const prev = controlSheetOf({ ...doc, refList: inv });
  // řez s nejvíc kótami; kóty jiných řezů se jen změří (parametr sedí, kóta chybí)
  const section = checks.filter((c) => c.section).sort((a, b) => b.rows.length - a.rows.length)[0]?.section;
  const secKey = (x?: SectionOpt) => (x ? `${x.plane}|${x.offset}` : "");
  const keys = [...new Set(checks.map((c) => c.view))].filter((k): k is ModelViewKey => k !== "section");
  if (!keys.length && section) keys.push(section.plane === "XY" ? "top" : section.plane === "YZ" ? "left" : "front");
  const views = (keys.length ? keys : (["front", "top"] as ModelViewKey[])).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  const base = newSheetOptions();
  const options: DrawingOptions = {
    ...base,
    ...(prev ? (prev.options as Partial<DrawingOptions>) : {}),
    views: { front: false, top: false, left: false, right: false, back: false, bottom: false, iso: false, ...Object.fromEntries(views.map((k) => [k, true])) } as DrawingOptions["views"],
    dimensions: "none",
    ...(section ? { section } : {}),
    // místa kót předlohy jsou v souřadnicích pohledů bez otočení (porovnání s předlohou počítá pohledy bez otočení)
    rotation: 0,
  } as DrawingOptions;
  const main = doc.drawings?.find((s) => s.id !== prev?.id);
  // razítko jako výrobní výkres (bez jeho údajů z nového listu: název, číslo, autor z dokumentu)
  const meta = { ...(prev?.meta ?? { ...newSheet(doc).meta, ...Object.fromEntries(Object.entries(main?.meta ?? {}).filter(([, v]) => v !== "" && v !== undefined)) }) };
  const res = await compute(doc, { ...meta, name: (meta.name as string) || doc.name, material: doc.materialName ?? doc.material }, options);
  // kóty dřívějšího sestavení (svázané s automatickými položkami) se nahradí; ostatní značky listu zůstávají
  const oldBound = new Set(inv.items.filter((x) => x.src === "auto" && x.bind).map((x) => x.bind!));
  const keep = (prev?.annotations ?? []).filter((a) => !oldBound.has(a.id));
  const anns: DrawingAnnotation[] = [...keep];
  const rowOf = new Map<string, { row: RefDimCheck; view: ModelViewKey | "section"; off?: boolean }>();
  for (const c of checks) for (const r of c.rows) rowOf.set(r.dim.id, { row: r, view: c.view, off: secKey(c.section) !== "" && secKey(c.section) !== secKey(section) });
  const n = new Map<string, number>();
  const placed: RefItem[] = [];
  const nomodel: RefItem[] = [];
  const unplaced: RefItem[] = [];
  const errors: string[] = [];
  const items = inv.items.map((it): RefItem => {
    if (it.kind !== "dim") return it;
    const { bind: _b, meas: _m, mview: _v, pl: _p, nomodel: _n, ...rest } = it;
    void _b, void _m, void _v, void _p, void _n;
    // ruční položka zůstává svázaná s kótou, kterou jí přiřadil uživatel / agent (předloha položka P3 kóta aN)
    if (it.src === "manual") {
      if (it.bind && !keep.some((a) => a.id === it.bind)) unplaced.push(it);
      return it;
    }
    const hit = it.refDim ? rowOf.get(it.refDim) : undefined;
    if (!hit) {
      unplaced.push(it);
      return rest;
    }
    const { row, view, off } = hit;
    if (row.how === "none") {
      const x = { ...rest, nomodel: true, mview: view };
      nomodel.push(x);
      return x;
    }
    if (off && row.model !== undefined) {
      const x: RefItem = { ...rest, meas: row.model };
      unplaced.push(x);
      return x;
    }
    if (!row.place || row.model === undefined) {
      unplaced.push(it);
      return rest;
    }
    const pl = row.place;
    const k = `${view}:${"c" in pl ? "r" : "l"}`;
    const i = n.get(k) ?? 0;
    n.set(k, i + 1);
    const md: ManualDim =
      "c" in pl
        ? { kind: it.shape === "radius" ? "radius" : "diameter", view, c: pl.c, r: pl.r, ang: 45 + 20 * (i % 3) }
        : { kind: Math.abs(pl.u[1]) < 1e-6 ? "horizontal" : Math.abs(pl.u[0]) < 1e-6 ? "vertical" : "aligned", view, p1: pl.a, p2: pl.b };
    try {
      let ann = makeManualDim(res, options, md, "c" in pl ? 8 : 10 + 7 * i, undefined, true).ann as DrawingAnnotation;
      if ("c" in pl && ann.type === "dim" && (ann.kind === "diameter" || ann.kind === "radius")) {
        // počet kusů z modelu: kružnice téhož poloměru v pohledu (ne opsaný počet z předlohy)
        const v = res.views.find((x) => x.key === view);
        const r = ann.r;
        const cs = new Set((v?.ents ?? []).flatMap((e) => (e.t === "arc" && Math.abs(e.r - r) < 0.01 && Math.abs(e.da) > 6 && !e.hidden ? [`${e.c[0].toFixed(2)},${e.c[1].toFixed(2)}`] : [])));
        if (cs.size > 1) ann = { ...ann, prefix: `${cs.size}× ` };
      }
      ann = { ...ann, ...(o.by ? { by: o.by } : {}) } as DrawingAnnotation;
      anns.push(ann);
      const x: RefItem = { ...rest, bind: ann.id, meas: row.model, mview: view, pl: pl as RefItem["pl"] };
      placed.push(x);
      return x;
    } catch (e) {
      errors.push(`${it.id}: ${(e as Error).message}`);
      const x: RefItem = { ...rest, meas: row.model, mview: view, pl: pl as RefItem["pl"] };
      unplaced.push(x);
      return x;
    }
  });
  const sheet: DrawingDoc = {
    id: prev?.id ?? uid(),
    name: prev?.name ?? controlName(),
    drawing: prev?.drawing ?? controlName(),
    options: options as unknown as Record<string, unknown>,
    meta,
    annotations: anns,
    ...(o.by ? { by: o.by } : prev?.by ? { by: prev.by } : {}),
  };
  const drawings = [...(doc.drawings ?? []).filter((s) => s.id !== sheet.id), sheet];
  const nextInv: RefInventory = { ...inv, items, sheet: sheet.id };
  return { doc: { ...doc, drawings, refList: nextInv }, inv: nextInv, sheet, placed, nomodel, unplaced, views, errors };
}

const ORDER: ModelViewKey[] = ["front", "top", "left", "right", "back", "bottom"];

/** řádky výsledku sestavení kontrolního výkresu */
export function controlLines(r: ControlResult): string[] {
  const dims = r.inv.items.filter((x) => x.kind === "dim").length;
  const out = [tr("✓ kontrolní výkres „{0}“: {1} z {2} kót soupisu na místech předlohy, hodnota z geometrie modelu (pohledy {3})", r.sheet.name, r.placed.length, dims, r.views.map(viewName).join(", "))];
  if (r.nomodel.length) out.push(tr("⚠ nemodelováno (body kóty předlohy v modelu nejsou): {0}", r.nomodel.map((x) => `${x.id} ${x.value}`).join(", ")));
  if (r.unplaced.length) out.push(tr("· bez místa v modelu (úhel, závit, sražení, ruční položka, pohled předlohy bez protějšku): {0} – kótu přidejte na list (výkres kóta …) a přiřaďte: předloha položka PN kóta aN", r.unplaced.map((x) => `${x.id} ${x.value}`).join(", ")));
  for (const e of r.errors.slice(0, 5)) out.push(`⚠ ${e}`);
  out.push(tr("· další krok: předloha protokol (SHODA / NESHODA / CHYBÍ / NEČITELNÉ položku po položce)"));
  return out;
}
