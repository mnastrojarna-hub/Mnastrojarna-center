/**
 * Vlna 27 (VM27-08) textem: `výkres změny [hotovo]` (co na listu změnila změna modelu), `výkres ukázat a3` (kde kóta nebo
 * značka leží v modelu a který rozměr ji řídí), `výkres najít "Díra 1"` (kóty a značky prvku modelu).
 */
import type { RawTok } from "../agent-drawing";
import type { DrawingOptions, DrawingResult } from "../drawing";
import { closeChains } from "../w28hlaseni/close-chains";
import { annLabel, dimValue, shortId, resolveAnns } from "../drawing-marks";
import { tr } from "../i18n";
import type { CadDoc, DrawingAnnotation, DrawingDoc } from "../types";
import { modelDims } from "../w26rodina/model-dims";
import { changeText } from "./changes";
import { modelCoords, placeOf } from "./in-model";

export type FeedbackCmd = { k: "feedback"; op: "changes"; done?: true } | { k: "feedback"; op: "show"; ref: string } | { k: "feedback"; op: "find"; name: string } | { k: "feedback"; op: "arrange" };
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

export function parseFeedback(rt: RawTok[]): FeedbackCmd | null {
  if (!rt.length || rt[0].q || rt[0].key) return null;
  const w = fold(rt[0].s);
  const rest = rt.slice(1).map((t) => t.s).join(" ").trim();
  if (["zmeny", "changes", "modellanderungen"].includes(w)) {
    if (!rest) return { k: "feedback", op: "changes" };
    if (["hotovo", "videno", "smazat", "done", "seen", "clear", "fertig", "gesehen", "loschen"].includes(fold(rest))) return { k: "feedback", op: "changes", done: true };
    throw new Error(tr("výkres změny · výkres změny hotovo"));
  }
  // co na listu leží přes sebe, na volné místo (tlačítko Uspořádat)
  if (["usporadat", "arrange", "anordnen"].includes(w) && !rest) return { k: "feedback", op: "arrange" };
  if (["ukazat", "show", "zeigen"].includes(w)) {
    if (!rest) throw new Error(tr("výkres ukázat <id kóty nebo značky z výkres stav>, např. výkres ukázat a3"));
    return { k: "feedback", op: "show", ref: rest };
  }
  if (["najit", "find", "finden"].includes(w)) {
    if (!rest) throw new Error(tr("výkres najít \"<prvek modelu>\", např. výkres najít \"Díra 1\""));
    return { k: "feedback", op: "find", name: rest };
  }
  return null;
}

/** rozměry modelu, které kótu řídí */
export function drivenBy(doc: CadDoc, views: DrawingResult["views"], a: DrawingAnnotation) {
  if (a.type === "dim" && a.view !== "sheet") return modelDims(doc, a.kind, Math.round(dimValue(views, a) * 1e4) / 1e4);
  if (a.type === "callout") {
    const d = Number(/Ø(\d+(?:[.,]\d+)?)/.exec(a.lines[0] ?? "")?.[1]?.replace(",", "."));
    return d ? modelDims(doc, "diameter", d) : [];
  }
  return [];
}
/** kóty a popisy listu, jejichž rozměr řídí prvek modelu */
export const annsOfFeature = (doc: CadDoc, views: DrawingResult["views"], anns: readonly DrawingAnnotation[], featureId: string): DrawingAnnotation[] => anns.filter((a) => drivenBy(doc, views, a).some((m) => m.featureId === featureId));

export async function applyFeedback(ctx: { doc: CadDoc; sheet: () => DrawingDoc; put: (s: DrawingDoc) => void; compute: () => Promise<DrawingResult> }, cmd: FeedbackCmd): Promise<{ log: string[]; changed: boolean }> {
  let res = await ctx.compute();
  const anns = ctx.sheet().annotations;
  const ref = (id: string) => {
    const i = anns.findIndex((a) => a.id === id);
    return i < 0 ? "" : shortId(i, anns);
  };
  if (cmd.op === "arrange") {
    const { arrangeAnns, arrangeViews, overlapsOn } = await import("./arrange");
    const before = overlapsOn(res, anns).total;
    const o = ctx.sheet().options as Partial<DrawingOptions>;
    const views = arrangeViews(res, o);
    if (views) {
      ctx.put({ ...ctx.sheet(), options: views as Record<string, unknown> });
      res = await ctx.compute();
    }
    const r = arrangeAnns(res, ctx.sheet().annotations, o, true);
    if (r.moved.length) ctx.put({ ...ctx.sheet(), annotations: r.anns });
    const ch = closeChains(ctx.doc, res, ctx.sheet().annotations, ctx.sheet().options as Partial<DrawingOptions>);
    if (ch.made.length) ctx.put({ ...ctx.sheet(), annotations: ch.anns });
    const aux = ch.made.length ? [tr("  do závorky (rozměr určují i jiné kóty, R18b): {0}", ch.made.map((a) => annLabel(res.views, a)).join(" · "))] : [];
    const left = overlapsOn(res, ctx.sheet().annotations).total;
    if (!before && !left && !r.moved.length && !aux.length) return { log: [tr("ℹ na listu se nic nepřekrývá")], changed: false };
    return { log: [tr("✓ list uspořádán: překryvů {0} → {1}, přesunuto {2}", before, left, [...(views ? [tr("pohledy")] : []), ...r.moved.map(ref)].join(", ") || "0"), ...(left ? [tr("⚠ zbylé překryvy: větší formát nebo menší měřítko (výkres auto, výkres A3)")] : []), ...aux], changed: true };
  }
  if (cmd.op === "changes") {
    const c = ctx.sheet().changes ?? [];
    if (!c.length) return { log: [tr("ℹ změna modelu na listu nic nezměnila (nebo jsou změny vzaté na vědomí)")], changed: false };
    if (cmd.done) {
      const { changes: _c, ...rest } = ctx.sheet();
      void _c;
      ctx.put(rest);
      return { log: [tr("✓ změny listu vzaté na vědomí ({0})", c.length)], changed: true };
    }
    return { log: [tr("ℹ změny listu po změně modelu ({0}):", c.length), ...c.map((x) => `  ${changeText(x, ref(x.id))}`)], changed: false };
  }
  if (cmd.op === "show") {
    const list = resolveAnns(res.views, anns, cmd.ref);
    const log = list.flatMap((i) => {
      const a = anns[i];
      const p = placeOf(a, res.views);
      const by = drivenBy(ctx.doc, res.views, a);
      return [`ℹ ${shortId(i, anns)} ${annLabel(res.views, a).replace(/\n/g, " ")}: ${[p ? tr("místo v modelu {0}", modelCoords(p)) : tr("leží jen na listu"), by.length ? tr("řídí {0}", by.map((m) => m.label).join(", ")) : ""].filter(Boolean).join(" · ")}`];
    });
    return { log, changed: false };
  }
  const n = fold(cmd.name);
  const f = ctx.doc.features.find((x) => fold(x.name) === n) ?? ctx.doc.features.find((x) => fold(x.name).includes(n));
  if (!f) throw new Error(tr("prvek „{0}“ v modelu není – {1}", cmd.name, ctx.doc.features.map((x) => x.name).join(", ")));
  const l = annsOfFeature(ctx.doc, res.views, anns, f.id);
  return { log: [l.length ? tr("ℹ {0} na listu: {1}", f.name, l.map((a) => `${ref(a.id)} ${annLabel(res.views, a).replace(/\n/g, " ")}`).join(", ")) : tr("ℹ {0}: list žádnou jeho kótu nemá", f.name)], changed: false };
}
