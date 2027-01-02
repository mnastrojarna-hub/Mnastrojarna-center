/**
 * `ukázat chybu [N]` (ZV28-08). Obsluha si jen poznamená řádek; místa a obrázky vypíše `showErrors` na konci běhu, kdy jsou známé
 * i nálezy závěrečné stavby. Běh bez vlastních chyb ukáže místa z předchozího běhu téhož okna.
 */
import { tr } from "../../i18n";
import { motionStoreOf } from "../../motion-cache";
import { poseDoc } from "../../motion";
import type { CadDoc } from "../../types";
import { spotKv, spotLine, spotsOf, type Spot } from "../../w28vazba/misto";
import { docKeyOf, runOf } from "../run-doc";
import type { Workspace } from "../workspace";
import { say, type OpCtx, type OpHandler } from "./util";

const last = new WeakMap<Workspace, Spot[]>();
const pick = new WeakMap<Workspace, Spot>();
const asked = new WeakMap<object, { line: number; no?: number }>();
/** místa chyb posledního běhu (okno: tlačítko Ukázat) */
export const lastSpots = (ws: Workspace): Spot[] => last.get(ws) ?? [];

/** místo, které si běh vyžádal ukázat v okně (vydá se jednou) */
export function takeAskedSpot(ws: Workspace): Spot | null {
  const s = pick.get(ws) ?? null;
  pick.delete(ws);
  return s;
}

/** přísný běh skončí u první chyby – řádka `ukázat chybu` za ní by se jinak nikdy neprovedla */
export function askAfterStop(ctx: OpCtx, ops: readonly { k: string; line: number }[]): void {
  const op = ctx.report.stopped && !asked.has(runOf(ctx)) ? ops.find((x) => x.k === "showError") : undefined;
  if (op) asked.set(runOf(ctx), { line: op.line, ...(op as { cmd?: object }).cmd });
}

export const showErrorOp: OpHandler<"showError"> = async (op, ctx) => {
  asked.set(runOf(ctx), { line: op.line, ...op.cmd });
  say(ctx, tr("→ místa chyb: výpis na konci běhu"));
};

/** dokument místa podle názvu: rozpracovaný dokument běhu, jinak záložka */
const docOf = (ctx: OpCtx, name?: string): CadDoc => {
  const cur = runOf(ctx).doc;
  if (!name || cur.name === name) return cur;
  return ctx.ws.tabs().map((t) => ctx.ws.docOf?.(t.id)).find((d) => d?.name === name) ?? cur;
};

/** konec běhu: zapamatovat místa; byla-li řádka `ukázat chybu`, vypsat je a zapsat obrázky */
export async function showErrors(ctx: OpCtx): Promise<void> {
  const own = spotsOf(ctx.report.entries);
  const ask = asked.get(runOf(ctx));
  const spots = own.length || !ask ? own : lastSpots(ctx.ws);
  last.set(ctx.ws, spots);
  if (!ask) return;
  const { docItems, modelPicture, nearModel, pickSpots } = await import("../../w28vazba/ukazat");
  const shown = pickSpots(spots, ask.no);
  const head = spots.length ? tr("Místa chyb a upozornění: {0}", spots.length) : tr("Místa chyb: žádná – běh nemá chybu ani upozornění, které by šlo ukázat");
  ctx.log?.push(ask.line, "showError", [head, ...(ask.no && !shown.length ? [tr(" místo {0} v seznamu není (1 až {1})", ask.no, spots.length)] : (ask.no ? shown : spots).map(spotLine))], undefined, `n=${spots.length}${shown.map((s) => `\n${spotKv(s)}`).join("")}`);
  // v okně se místo označí přímo v modelu nebo na listu (w28vazba/misto-okna.ts), obrázek by se zbytečně stahoval
  if (typeof document !== "undefined" && !ctx.host.spotPng) {
    if (shown[0]) pick.set(ctx.ws, shown[0]);
    return;
  }
  for (const s of shown) {
    try {
      const d = docOf(ctx, s.doc);
      const png = s.sheet ? await sheetPicture(ctx, d, s) : await modelOf(ctx, d, s, { docItems, modelPicture, nearModel });
      if (!png) continue;
      const f = await ctx.host.files.write({ name: `${d.name}_${tr("chyba")}-${s.no}.png`, mime: "image/png", data: png, doc: d.name, format: "png" });
      ctx.report.ok(ask.line, tr("obrázek místa {0}: {1}", s.no, f.name), d.name);
      ctx.log?.body.push({ line: ask.line, text: `✓ ${tr("obrázek místa {0}: {1}", s.no, f.name)}` });
    } catch (e) {
      // obrázek je doplněk: souřadnice už jsou vypsané, běh kvůli němu neselže
      const { noteBug } = await import("../../w28hlaseni/quiet");
      noteBug(e, "show-error.picture");
      say(ctx, tr(" obrázek místa {0} se nepodařilo vytvořit", s.no));
    }
  }
}

type Kit = Pick<typeof import("../../w28vazba/ukazat"), "docItems" | "modelPicture" | "nearModel">;
async function modelOf(ctx: OpCtx, d: CadDoc, s: Spot, k: Kit): Promise<Uint8Array | null> {
  // zaseknutý mechanismus se kreslí v poloze, ve které se zasekl
  const place = s.step !== undefined ? motionStoreOf(ctx.ws.asm).byDoc.get(docKeyOf(ctx))?.res.steps.find((q) => q.i === s.step)?.place : undefined;
  const items = await k.docItems(place ? poseDoc(d, place) : d, ctx.host.kernel);
  const marks = s.model!.filter((m) => k.nearModel(items, m.at));
  return items.length && marks.length ? k.modelPicture(items, marks) : null;
}

async function sheetPicture(ctx: OpCtx, d: CadDoc, s: Spot): Promise<Uint8Array | null> {
  const p = s.sheet!;
  const idx = (d.drawings ?? []).findIndex((x) => (p[0].sheetId ? x.id === p[0].sheetId : x.name === p[0].sheet));
  if (idx < 0) return null;
  const [{ drawingMemo }, { drawExtras }, { renderSheet }, { sheetPng }] = await Promise.all([import("../sheet-eval"), import("../asm-status"), import("../../drawing-export"), import("../../w28vazba/raster-listu")]);
  const { out } = await renderSheet(d, idx, drawingMemo(ctx.host.kernel), await drawExtras(ctx.ws, ctx.host.kernel, d));
  return sheetPng(out, p);
}
