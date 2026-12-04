/**
 * Příkazy pro 3D okno a stav aplikace (agent-api.ts): řez, styl zobrazení, výběr, barva ploch, akce rozšíření, analýzy,
 * formařské nástroje. Provádí je aplikace (`host.ui.api` → agent-api-host.ts); bez aplikace (CLI) zobrazení a výběr
 * nemají účinek (ℹ `ui.no-view`), ostatní je ✗ `host.app-only` – nikdy tiše. Výjimka: akce, které čtou jen dokument a píšou
 * text (tabulka pružin – doc-actions.ts), provádí engine sám v aplikaci i v CLI.
 */
import type { ApiCmd } from "../../agent-api";
import { isMeshAnalyze, meshAnalysisLine } from "../../analysis-report";
import { getExt } from "../../ext/registry";
import { shrinkageStep } from "../../mold";
import { tr } from "../../i18n";
import type { UiApiResult } from "../host";
import { flush, runOf } from "../run-doc";
import { startRunDoc, type RunDocStart } from "../runs";
import { docAction } from "./doc-actions";
import { coded, say, sayKv, type OpHandler } from "./util";

/** popis příkazu pro hlášku bez aplikace */
function apiLabel(c: ApiCmd): string {
  switch (c.kind) {
    case "section":
    case "sectionOff":
      return tr("řez");
    case "display":
    case "fit":
      return tr("zobrazení");
    case "select":
    case "selectClear":
    case "selectShow":
      return tr("výběr");
    case "faceColor":
      return tr("barva plochy");
    case "action":
      return tr("akce {0}", c.id);
    case "analyze":
      return tr("analýza");
    case "parting":
      return tr("dělicí rovina");
    case "ejectors":
      return tr("vyhazovače");
    case "cooling":
      return tr("chlazení");
    case "shrinkage":
      return tr("smrštění");
    default:
      return (c as { kind: string }).kind;
  }
}
/** příkazy, které jen mění zobrazení / výběr ve 3D okně */
const VIEW_ONLY = new Set<ApiCmd["kind"]>(["section", "sectionOff", "display", "fit", "select", "selectClear", "selectShow"]);

export const apiOp: OpHandler<"api"> = async (op, ctx) => {
  const r = runOf(ctx);
  // akce nad samotným dokumentem (`pružina tabulka`, `akce spring.table`) provádí engine – v aplikaci i v CLI stejně (doc-actions.ts)
  const own = op.cmd.kind === "action" && op.cmd.id ? docAction(op.cmd.id) : null;
  if (own && op.cmd.kind === "action") {
    const out = await own(r.doc, op.cmd.arg ?? "");
    return sayKv(ctx, out.kv, ...out.lines);
  }
  // akce s čistým textovým výstupem (tabulka ozubení): engine ji provede sám – stejně v aplikaci i v CLI
  const report = op.cmd.kind === "action" ? getExt(op.cmd.id)?.report : undefined;
  if (report && op.cmd.kind === "action") return say(ctx, ...report(r.doc, op.cmd.arg));
  const ui = ctx.host.ui?.api;
  // TXT-09: analýzy nad sítí (úkosy, tloušťka, křivost) počítá engine i bez aplikace – text shodný s aplikací
  // (analysis-report.ts); barevná mapa („zobrazit“) je jen ve 3D okně → ℹ ui.no-view
  if (!ui && isMeshAnalyze(op.cmd)) {
    const d = r.doc;
    if (d.kind === "assembly" || d.kind === "draft") return coded(ctx, "host.app-only", { args: [tr("analýza sestavy")] });
    const res = await ctx.host.kernel.build(d);
    if (!res.mesh || !res.mesh.triangles.length) throw new Error(tr("{0}: díl nemá těleso – nejdřív vytvořte tvar", tr("analýza")));
    say(ctx, meshAnalysisLine(op.cmd, res.mesh));
    if (op.cmd.show) coded(ctx, "ui.no-view", { args: [tr("barevná mapa analýzy")] });
    return;
  }
  // TXT-02: smrštění mění jen dokument (prvek měřítka) – engine ho provede i bez aplikace, stejně jako aplikace
  if (!ui && op.cmd.kind !== "shrinkage") return coded(ctx, VIEW_ONLY.has(op.cmd.kind) ? "ui.no-view" : "host.app-only", { args: [apiLabel(op.cmd)] });
  const res: UiApiResult | null = ui ? await ui(op.cmd, r.doc) : op.cmd.kind === "shrinkage" ? shrinkageStep(r.doc, op.cmd.pct, op.cmd.label) : null;
  if (!res) return;
  let st: RunDocStart | null = null;
  if (res.open) {
    await flush(ctx);
    r.currentBody = null;
    st = await startRunDoc(ctx, res.open, { origin: "new" }); // sestava z vyhazovačů / chlazení – opakovaný běh (engine/runs.ts)
  } else if (res.doc) {
    r.doc = res.doc;
    r.changed = true;
  }
  r.added.push(...(res.added ?? []));
  say(ctx, ...res.log);
  st?.report();
};
