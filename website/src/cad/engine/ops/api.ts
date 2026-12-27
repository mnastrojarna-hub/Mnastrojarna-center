/**
 * Příkazy pro 3D okno a stav aplikace (agent-api.ts): řez, styl zobrazení, výběr, barva ploch, akce rozšíření, analýzy,
 * formařské nástroje. Provádí je aplikace (`host.ui.api` → agent-api-host.ts); bez aplikace (CLI) zobrazení a výběr
 * nemají účinek (ℹ `ui.no-view`), ostatní je ✗ `host.app-only` – nikdy tiše. Výjimka: akce, které čtou jen dokument a píšou
 * text (tabulka pružin – doc-actions.ts), provádí engine sám v aplikaci i v CLI.
 */
import type { ApiCmd } from "../../agent-api";
import { runCatalog } from "../../agent-catalog";
import { isMeshAnalyze, meshAnalysisLine } from "../../analysis-report";
import { getExt } from "../../ext/registry";
import { shrinkageStep } from "../../mold";
import { isMoldCmd, moldBody, moldStep, moldWhat } from "../../mold-step";
import { tr } from "../../i18n";
import type { UiApiResult } from "../host";
import { flush, runOf } from "../run-doc";
import { startRunDoc, type RunDocStart } from "../runs";
import { appOp } from "./app";
import { docAction } from "./doc-actions";
import { surfOp } from "./surf";
import { settingsOp, settingsPatchOp, snapSettingsOp } from "./settings";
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
    case "snap":
      return tr("uchopení ve skicáři – v textu zadejte bod odkazem: e1.b, x(e1,e2), kolmo(e3), tečně(e5), na(e3,x,y), počátek");
    case "viewPref":
    case "lightView":
      return tr("volby zobrazení");
    case "pickFilter":
      return tr("filtr výběru");
    case "deleteSel":
      return tr("smazat výběr (výběr je jen v 3D okně – textem smazat <prvek>, prvek deleteFace faces=F3)");
    case "catalog":
      return tr("katalog");
    case "example":
    case "app":
      return tr("program");
    case "explode":
      return tr("rozložený pohled sestavy");
    case "settings":
      return tr("nastavení");
    default:
      return (c as { kind: string }).kind;
  }
}
/** příkazy, které jen mění zobrazení / výběr ve 3D okně */
const VIEW_ONLY = new Set<ApiCmd["kind"]>(["section", "sectionOff", "display", "fit", "select", "selectClear", "selectShow", "snap", "viewPref", "pickFilter", "lightView"]);

export const apiOp: OpHandler<"api"> = async (op, ctx) => {
  // nastavení … (vlna 24 r4, SET* / KSET): engine stejně v aplikaci i v CLI, aplikace jen použije výsledek (engine/ops/settings.ts)
  if (op.cmd.kind === "settings") return settingsOp(op.cmd, ctx);
  const r = runOf(ctx);
  // vlna 24, kolo 4 (DA-020 až DA-031): ukázka a program … – ukázka a adresy i v CLI, okna aplikace přes host.ui.api (ops/app.ts)
  if (op.cmd.kind === "example" || op.cmd.kind === "app" || op.cmd.kind === "explode") return appOp(op.cmd, ctx);
  // akce nad samotným dokumentem (`pružina tabulka`, `akce spring.table`) provádí engine – v aplikaci i v CLI stejně (doc-actions.ts)
  const own = op.cmd.kind === "action" && op.cmd.id ? docAction(op.cmd.id) : null;
  if (own && op.cmd.kind === "action") {
    const out = await own(r.doc, op.cmd.arg ?? "");
    return sayKv(ctx, out.kv, ...out.lines);
  }
  // TXT-06: panel „Návaznost a křivost hran“ textem = tatáž analýza jako `analýza návaznosti` (tabulka všech hran z jádra),
  // ne „akce nic nevytvořila“ – stejně v aplikaci i v CLI; vybrané hrany a obarvení řekne přesný příkaz
  if (op.cmd.kind === "action" && op.cmd.id === "surf.analysis") {
    await surfOp({ k: "surf", cmd: { kind: "continuity", edges: [], show: false }, line: op.line }, ctx);
    return say(ctx, tr("  (panel Návaznost a křivost hran textem; jen vybrané hrany a obarvení ve 3D okně: analýza návaznosti E3 E5 zobrazit · hřebeny křivosti: analýza hřebenu E3)"));
  }
  // AKCE-gear.wizard / gear.pair bez parametrů: průvodce je okno pro myš – textem ✓ a přesné příkazy (dřív v CLI ✗ host.app-only,
  // v aplikaci návod jen s `prvek gear.*`); s parametry je provede rozbor jako `kolo …` / `soukolí …` (agent.ts)
  if (op.cmd.kind === "action" && (op.cmd.id === "gear.wizard" || op.cmd.id === "gear.pair")) {
    const pair = op.cmd.id === "gear.pair";
    return say(
      ctx,
      pair ? tr("✓ akce Soukolí – průvodce je okno pro myš; textem se soukolí (dva díly, sestava, vazba ozubení) zadá přímo:") : tr("✓ akce Kola a ozubení – průvodce je okno pro myš; textem se kolo zadá přímo:"),
      ...(pair
        ? ["soukolí čelní m 2 z1 20 z2 40 b 20", "akce gear.pair čelní m 2 z1 20 z2 40 b 20", tr("druhy a slova: soukolí nápověda čelní")]
        : ["kolo čelní m 2 z 24 b 20 díra 20 pero", "akce gear.wizard čelní m 2 z 24 b 20", "prvek gear.spur m=2 z=24 b=20 bore=20 keyway=true", tr("druhy a slova: kolo nápověda · soukolí: akce gear.pair")]),
    );
  }
  // akce s čistým textovým výstupem (tabulka ozubení): engine ji provede sám – stejně v aplikaci i v CLI
  const report = op.cmd.kind === "action" ? getExt(op.cmd.id)?.report : undefined;
  if (report && op.cmd.kind === "action") return say(ctx, ...report(r.doc, op.cmd.arg));
  // a2 (kolo 4, CAT-002…006): katalog normálií čte jen knihovnu – engine ho provede sám v aplikaci i v CLI
  if (op.cmd.kind === "catalog") return say(ctx, ...runCatalog(op.cmd.cmd));
  const ui = ctx.host.ui?.api;
  // vlna 25 kolo 17 (S17-10): rozvin plechu DXF/SVG, tabulka ohybů a svarů i bez aplikace (w25shdx17/cli-actions.ts)
  if (!ui && op.cmd.kind === "action" && (await (await import("../../w25shdx17/cli-actions")).cliAction(op.cmd.id, ctx))) return;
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
  // SURF-39 (vlna 24 r4): `analýza skrýt` mění jen překryv 3D okna – v CLI ℹ ui.no-view (ne „jen v aplikaci“)
  if (!ui && op.cmd.kind === "analyze" && op.cmd.what === "hide") return coded(ctx, "ui.no-view", { args: [tr("barvy hran a hřebeny křivosti")] });
  // R4O2-8 (vlna 24, kolo 6): volby zobrazení / uchopení, které jsou klíčem Nastavení, zapíšou bez aplikace tentýž klíč jako
  // `nastavení …` (pravoúhlá → ortho, pozadí → bg, myš → mouse, uchopení mřížka → snapGrid, vazby → autoConstraints)
  if (!ui && op.cmd.kind === "viewPref") return settingsPatchOp(op.cmd.patch, ctx);
  if (!ui && op.cmd.kind === "snap") return snapSettingsOp(op.cmd, ctx);
  // R4O2-14 (vlna 24 r6): zebra a vypnutí barevných map jsou taky jen překryv 3D okna → ℹ ui.no-view jako `analýza skrýt`
  // (zebra na sestavě je chyba stejně jako v aplikaci)
  if (!ui && op.cmd.kind === "analyze" && (op.cmd.what === "zebra" || op.cmd.what === "off")) {
    if (op.cmd.what === "zebra" && r.doc.kind === "assembly") throw new Error(tr("analýza: otevřený dokument je sestava – formařské nástroje a analýzy pracují s dílem"));
    return coded(ctx, "ui.no-view", { args: [op.cmd.what === "zebra" ? tr("zebra pruhy (návaznost ploch)") : tr("vypnutí barevných analýz")] });
  }
  // R4O2-14: dělicí rovina, vyhazovače a chlazení jsou čistě geometrické – engine je počítá i bez aplikace (mold-step.ts,
  // tentýž kód jako aplikace); řez dělicí rovinou je jen ve 3D okně → ℹ ui.no-view
  let mold: UiApiResult | null = null;
  let moldView = false;
  if (!ui && isMoldCmd(op.cmd)) {
    const b = await moldBody(r.doc, moldWhat(op.cmd), (d) => ctx.host.kernel.build(d));
    const m = moldStep(op.cmd, r.doc, { mesh: b.mesh, bbox: b.metrics.bbox }, false);
    mold = { log: m.log, ...(m.doc ? { doc: m.doc } : {}), ...(m.added ? { added: m.added } : {}), ...(m.open ? { open: m.open } : {}) };
    moldView = !!m.section;
  }
  // TXT-02: smrštění mění jen dokument (prvek měřítka) – engine ho provede i bez aplikace, stejně jako aplikace
  if (!ui && !mold && op.cmd.kind !== "shrinkage") return coded(ctx, VIEW_ONLY.has(op.cmd.kind) ? "ui.no-view" : "host.app-only", { args: [apiLabel(op.cmd)] });
  const res: UiApiResult | null = ui ? await ui(op.cmd, r.doc) : mold ?? (op.cmd.kind === "shrinkage" ? shrinkageStep(r.doc, op.cmd.pct, op.cmd.label) : null);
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
  if (moldView) coded(ctx, "ui.no-view", { args: [tr("řez dělicí rovinou")] });
  st?.report();
};
