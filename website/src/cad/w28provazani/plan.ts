/**
 * Nabídka aktualizace (BD28-15 až 17): očíslované řádky „co se změní“ se starou a novou hodnotou. Sestavení nic nemění –
 * plochy i listy se zkusí na kopii dokumentu. Totéž čte okno aplikace i příkaz `aktualizovat výstupy`.
 */
import { formatName, modelId, nextRev, sameModel } from "../doc-outputs";
import { drawExtras } from "../engine/asm-status";
import { refindMarks } from "../engine/ops/functional";
import { asmHooks, type OpCtx } from "../engine/ops/util";
import { runOf } from "../engine/run-doc";
import { drawingMemo } from "../engine/sheet-eval";
import { sheetDimCheck } from "../drawing-dimcheck";
import { sheetOptions } from "../drawing-agent";
import { tr } from "../i18n";
import type { CadDoc, DrawingDoc, ExportRecord } from "../types";
import { changeText } from "../w27vykres/changes";
import { sheetBehind } from "../w28bezvykresu/sheet-state";
import { latestRecords, recordState, releaseOf, revisionFileName } from "../w26rodina/family";
import { sheetOutdated } from "../w28start/sheet-outdated";
import { freshSheet } from "./fresh-sheet";
import { foreignFile, foreignText, staleFaces } from "./links";
import { sheetTols, type TolDiff } from "./sheet-tols";

export type Side = "model" | "sheet";
export type LinkRow = {
  /** stálý klíč (okno aplikace, příkaz `aktualizovat výstupy "klíč"`) */
  key: string;
  kind: "faces" | "sheet" | "tol" | "file" | "foreign";
  text: string;
  /** název listu, kterého se řádek týká */
  sheet?: string;
  sheetId?: string;
  /** co se změní: stará → nová hodnota */
  was?: string;
  now?: string;
  /** auto = zařadí ho i `vše` · ask = rozpor, rozhodne člověk · revision = vydaný list, vznikne nová revize · show = jen ukáže rozdíl */
  act: "auto" | "ask" | "revision" | "show";
  /** u údajů ploch: čí hodnota platí (předvoleno, není-li rozpor) */
  side?: Side;
  model?: string;
  onSheet?: string;
  /** nová revize vydaného listu */
  rev?: string;
  /** soubor zestará až provedením řádků výše */
  after?: true;
  diff?: TolDiff;
  rec?: ExportRecord;
};
export type LinkPlan = { doc: string; rev: string; rows: LinkRow[]; /** kolik kót výkresu čeká na dohledání nebo se nevešlo do výpisu */ more: number };

let last: LinkPlan | null = null;
/** poslední sestavená nabídka (okno aplikace ji čte hned po příkazu) */
export const lastPlan = (): LinkPlan | null => last;

const MAX_CHANGES = 12;
const revOf = (s: DrawingDoc) => nextRev(s.issued?.rev);

/** výpočet listů týmž jádrem a doplňky jako příkazy výkresu */
export async function sheetEnv(ctx: OpCtx, d: CadDoc) {
  return { compute: drawingMemo(ctx.host.kernel), extras: await drawExtras(ctx.ws, ctx.host.kernel, d, { ...asmHooks(ctx), flat: ctx.host.ui?.bomFlat?.() ?? true }) };
}

export async function linkPlan(ctx: OpCtx): Promise<LinkPlan> {
  const doc = runOf(ctx).doc;
  const rows: LinkRow[] = [];
  if (doc.kind === "draft") return (last = { doc: doc.name, rev: "", rows, more: 0 });
  const id = modelId(doc);
  const faces = staleFaces(doc);
  let d = doc;
  if (faces) {
    const f = await refindMarks(ctx, doc);
    d = f.doc;
    if (f.refound) rows.push({ key: "faces", kind: "faces", text: f.lost ? tr("údaje u ploch: dohledat na nynějším modelu {0}, nedohledatelných {1}", f.refound, f.lost) : tr("údaje u ploch: dohledat na nynějším modelu ({0})", f.refound), was: tr("starší revize"), now: id.rev, act: "auto" });
  }
  const touched = new Set<string>();
  const part = d.kind !== "assembly";
  const env = d.drawings?.length ? await sheetEnv(ctx, d) : null;
  let more = 0;
  for (const [i, s] of (d.drawings ?? []).entries()) {
    const od = sheetOutdated(d, s, id);
    const behind = sheetBehind(d, s);
    if (!env || (!od && !behind && !(part && (d.functional?.length || s.basis?.tols)))) continue;
    const f = await freshSheet(d, i, env.compute, env.extras, id);
    const issued: Pick<LinkRow, "act" | "rev"> | null = s.issued ? { act: "revision", rev: revOf(s) } : null;
    if (od || (s.issued && !sameModel(s.issued, id))) {
      // otevřený výkres chytré kóty už přegeneroval: jejich změna čeká v seznamu listu
      const l = (f.doc.drawings![i].changes ?? []).map((c) => changeText(c));
      more += Math.max(0, l.length - MAX_CHANGES);
      rows.push({ key: `sheet:${s.id}`, kind: "sheet", text: tr("výkres {0}: přepočítat z nynějšího modelu", s.name), sheet: s.name, sheetId: s.id, now: l.length ? l.slice(0, MAX_CHANGES).join(", ") + (l.length > MAX_CHANGES ? " …" : "") : tr("hodnoty kót se nemění"), act: "auto", ...issued });
      touched.add(s.id);
    }
    if (!part) continue;
    const cur = f.doc.drawings![i];
    const st = sheetTols(f.doc, { ...cur, annotations: f.out.anns }, f.out.out, sheetDimCheck(f.doc, f.out.out, f.out.anns, sheetOptions(cur)));
    for (const x of st.diffs) {
      if (x.dir === "sheet" && !behind) continue; // údaj, který se na list nevešel, je už ohlášený; znovu až po změně modelu
      const side: Side | undefined = x.dir === "ask" ? undefined : x.dir === "model" ? "sheet" : "model";
      rows.push({ key: `tol:${s.id}:${x.key}`, kind: "tol", text: x.label, sheet: s.name, sheetId: s.id, model: x.model, onSheet: x.sheet, ...(side ? { side, was: side === "model" ? x.sheet : x.model, now: side === "model" ? x.model : x.sheet } : {}), act: x.dir === "ask" ? "ask" : "auto", ...(x.dir === "sheet" ? issued : null), diff: x });
      touched.add(s.id);
    }
    // otisk se liší, hodnoty na listu ale sedí: list jen potvrdí nynější tolerance
    if (behind && !st.diffs.some((x) => x.dir !== "model")) rows.push({ key: `stamp:${s.id}`, kind: "sheet", text: tr("výkres {0}: potvrdit nynější tolerance modelu", s.name), sheet: s.name, sheetId: s.id, now: tr("hodnoty na výkresu s modelem sedí"), act: "auto" });
  }
  const spec = rows.some((r) => r.kind === "faces" || (r.kind === "tol" && r.diff!.dir !== "sheet"));
  for (const rec of latestRecords(doc)) {
    const st = recordState(doc, rec, id);
    const mine = rec.what === "drawing" && [...touched].some((x) => !rec.sheets?.length || rec.sheets.includes(x));
    const step = rec.what === "model" && /^(?:step|stp)$/.test(rec.format) && spec;
    if (st !== "stale" && st !== "revision" && !mine && !step) continue;
    const s = (doc.drawings ?? []).find((x) => rec.sheets?.includes(x.id) && x.issued);
    const newFile = releaseOf(doc, rec, id) === "newFile";
    const revision = !newFile && !!s && !!rec.rev;
    const rev = revision ? revOf(s!) : newFile ? s?.issued?.rev : undefined;
    rows.push({ key: `file:${rec.id}`, kind: "file", text: `${formatName(rec.format)} „${rec.file}“${rec.src ? ` · ${rec.src.name}` : ""}`, ...(rec.sheets?.length === 1 ? { sheetId: rec.sheets[0] } : {}), now: rev ? tr("vznikne {0}, vydaný soubor zůstane", revisionFileName(rec.file, rev)) : tr("soubor se vytvoří znovu"), act: revision ? "revision" : "auto", ...(revision ? { rev } : {}), ...(st === "stale" || st === "revision" ? {} : { after: true as const }), rec });
  }
  const f = foreignFile(doc);
  if (f && f.state !== "same") rows.push({ key: "foreign", kind: "foreign", text: foreignText(f), now: tr("porovnat a ukázat rozdíl, soubor se nemění"), act: "show" });
  return (last = { doc: doc.name, rev: id.rev, rows, more });
}

/** údaje, které člověk změnil jen na výkresu (nebo na obou stranách) – pro hlášení na konci běhu; jen listy z nynějšího modelu */
export async function handTols(ctx: OpCtx, d: CadDoc): Promise<string[]> {
  if (d.kind === "assembly" || !d.functional?.length || !d.drawings?.some((s) => s.basis?.tols)) return [];
  const id = modelId(d);
  const env = await sheetEnv(ctx, d);
  const l: string[] = [];
  for (const [i, s] of d.drawings.entries()) {
    if (!s.basis?.tols || sheetOutdated(d, s, id) || sheetBehind(d, s)) continue;
    const f = await freshSheet(d, i, env.compute, env.extras, id);
    const st = sheetTols(d, { ...s, annotations: f.out.anns }, f.out.out, sheetDimCheck(d, f.out.out, f.out.anns, sheetOptions(s)));
    for (const x of st.diffs) if (x.dir !== "sheet") l.push(tr("{0}: výkres {1} má {2}, model {3}", x.label, s.name, val(x.sheet), val(x.model)));
  }
  return l;
}

const val = (s: string | undefined) => s || tr("není");
/** jeden řádek nabídky slovy */
export function rowText(r: LinkRow): string {
  if (r.kind !== "tol") return `${r.text}${r.now ? ` – ${r.was ? `${r.was} → ` : ""}${r.now}` : ""}${r.act === "revision" && r.rev ? ` · ${tr("vydá se nová revize {0}", r.rev)}` : ""}`;
  const head = tr("{0} (výkres {1})", r.text, r.sheet!);
  if (r.act === "ask") return `${head}: ${tr("rozpor – model {0}, výkres {1}", val(r.model), val(r.onSheet))}`;
  return `${head}: ${r.side === "model" ? tr("na výkres {0} → {1}", val(r.was), val(r.now)) : tr("do modelu {0} → {1}", val(r.was), val(r.now))}${r.act === "revision" ? ` · ${tr("vydá se nová revize {0}", r.rev!)}` : ""}`;
}
