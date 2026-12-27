/**
 * Převod DWG ↔ DXF (DD27-09): načte, zapíše ve zvolené verzi a výsledek hned zase přečte a porovná se zdrojem – počet objektů
 * podle druhu, rozměr výkresu, vrstvy, bloky, listy a texty. Co formát neunese, je v `lost` dřív, než se soubor uloží.
 */
import { tr } from "../../i18n";
import type { DraftEntity, DraftModel } from "../model";
import { kindLabel } from "../kinds";
import { draftExport, draftImport, type DraftExportFormat, type DraftExportVersion, type DraftFile } from "../io";
import { withoutImages } from "./image-core";
import { extents } from "../status";
import "../layout/types";
import { shopNumber } from "./measure";

export type ConvertCheck = { ok: boolean; /** rozdíly a ztráty, čitelně */ lost: string[]; entities: [number, number]; layers: [number, number]; size: [number, number][] };
export type Converted = { file: DraftFile; from: string; check: ConvertCheck };

const texts = (l: readonly DraftEntity[]) =>
  l
    .map((e) => (e.type === "text" ? e.s : e.type === "mtext" ? e.s : null))
    .filter((s): s is string => s !== null)
    .map((s) => s.replace(/\\P/g, " ").replace(/\\[A-Za-z][^;\\]*;|[{}]/g, "").replace(/\s+/g, " ").trim())
    .sort();
const count = (l: readonly DraftEntity[]) => {
  const m = new Map<string, number>();
  for (const e of l) m.set(e.type, (m.get(e.type) ?? 0) + 1);
  return m;
};

/** porovná zdroj se znovu načteným výsledkem */
export function compareModels(a: DraftModel, b: DraftModel): ConvertCheck {
  const lost: string[] = [];
  const [ca, cb] = [count(a.entities), count(b.entities)];
  for (const [t, n] of ca) {
    const k = cb.get(t) ?? 0;
    if (t === "image") lost.push(tr("podložené obrázky ({0}) se do DWG a DXF neuloží, zůstávají jen v projektu a v PDF", n));
    else if (k < n) lost.push(k === 0 ? tr("{0}: {1} ks se uloží rozložené na čáry a texty", kindLabel(t), n) : tr("{0}: z {1} zůstane {2}, zbytek je rozložený", kindLabel(t), n, k));
  }
  const [ea, eb] = [extents(a, withoutImages(a).model.entities), extents(b, b.entities)];
  const sz = (x: typeof ea): [number, number] => (x ? [x.x1 - x.x0, x.y1 - x.y0] : [0, 0]);
  const [sa, sb] = [sz(ea), sz(eb)];
  const tol = 0.005 * Math.max(sa[0], sa[1], 1e-9);
  if (Math.abs(sa[0] - sb[0]) > tol || Math.abs(sa[1] - sb[1]) > tol) lost.push(tr("rozměr výkresu se liší: {0} → {1}", sa.map((v) => shopNumber(v)).join(" × "), sb.map((v) => shopNumber(v)).join(" × ")));
  // R12 píše názvy vrstev bez háčků a mezer – to není ztráta vrstvy
  const key = (s: string) => s.normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toLowerCase();
  const names = new Set(b.layers.map((l) => key(l.name)));
  const miss = a.layers.filter((l) => !names.has(key(l.name))).map((l) => l.name);
  if (miss.length) lost.push(tr("chybí vrstvy: {0}", miss.slice(0, 6).join(", ")));
  const [ta, tb] = [texts(a.entities), texts(b.entities)];
  const left = [...tb];
  const gone = ta.filter((s) => {
    const i = left.indexOf(s);
    if (i >= 0) left.splice(i, 1);
    return i < 0;
  });
  if (gone.length) lost.push(tr("texty se liší: {0}", gone.slice(0, 3).map((s) => `„${s.slice(0, 30)}“`).join(", ")));
  const [la, lb] = [a.layouts?.length ?? 0, b.layouts?.length ?? 0];
  const drawn = (a.layouts ?? []).filter((l) => l.entities.length).length;
  if (drawn && lb < drawn) lost.push(tr("listy: z {0} zůstane {1}", la, lb));
  const [ba, bb] = [new Set((a.blocks ?? []).filter((x) => !x.anonymous && !x.name.startsWith("*")).map((x) => x.name.toLowerCase())), new Set((b.blocks ?? []).map((x) => x.name.toLowerCase()))];
  const bm = [...ba].filter((x) => !bb.has(x));
  if (bm.length) lost.push(tr("chybí bloky: {0}", bm.slice(0, 6).join(", ")));
  return { ok: lost.length === 0, lost, entities: [a.entities.length, b.entities.length], layers: [a.layers.length, b.layers.length], size: [sa, sb] };
}

/** zapíše model a výsledek ověří zpětným čtením */
export async function exportChecked(model: DraftModel, format: DraftExportFormat, version?: DraftExportVersion, name?: string): Promise<{ file: DraftFile; check: ConvertCheck }> {
  const file = await draftExport(model, format, { name, version });
  const back = await draftImport(file.name, file.data);
  const check = compareModels(model, back.model);
  for (const w of file.warnings) if (!check.lost.includes(w)) check.lost.push(w);
  return { file, check: { ...check, ok: check.lost.length === 0 } };
}

export async function convertFile(name: string, bytes: Uint8Array, format: DraftExportFormat, version?: DraftExportVersion): Promise<Converted & { model: DraftModel }> {
  const src = await draftImport(name, bytes);
  const r = await exportChecked(src.model, format, version, name.replace(/\.[^.]+$/, ""));
  const skipped = Object.entries(src.report.skipped);
  if (skipped.length) r.check.lost.push(tr("ze zdroje se nenačetlo: {0}", skipped.map(([k, v]) => `${k} ${v}`).join(", ")));
  return { ...r, check: { ...r.check, ok: r.check.lost.length === 0 }, from: `${src.format.toUpperCase()} ${src.version}`, model: src.model };
}
