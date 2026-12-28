/**
 * Vlna 24, kolo 4 (stopa b – DA-020 až DA-031): `ukázka …` a `program …` (rozbor agent-app.ts).
 *
 * Ukázkový díl otevře engine sám jako nový dokument běhu (nová záložka v aplikaci, dokument běhu v CLI) – stejný dokument
 * jako Data › Ukázky (defaults.ts EXAMPLES). Dokumentace a příručka: adresa v protokolu (agent ji může stáhnout), v aplikaci
 * se navíc otevře nová záložka prohlížeče; paleta příkazů a úvodní obrazovka jsou jen okna aplikace (`host.ui.api`) –
 * bez aplikace ℹ ui.no-view s textovou náhradou, nikdy tiché ✓.
 */
import type { AppCmd } from "../../agent-app";
import { exampleWord, programUsage } from "../../agent-app";
import { EXAMPLES, exampleById } from "../../defaults";
import { loadExampleFile } from "../../w27ukazky/load";
import { hostAssets } from "../../host-assets";
import { getLang, langMeta, tr } from "../../i18n";
import { CAD_LINKS, cadAssistantsHref } from "@/content/cad-links";
import type { UiApiResult } from "../host";
import { flush, runOf } from "../run-doc";
import { freeRunDocName, startRunDoc } from "../runs";
import { docTabKind } from "../../draft/doc";
import { coded, say, sayKv, type OpCtx } from "./util";
import { noteBug } from "../../w28hlaseni/quiet";

const DEFAULT_SITE = "https://www.mnastrojarna.cz";

/** web CADu: v prohlížeči adresa stránky, v CLI stránka sdílení od hostitele (`MNCAD_ORIGIN`), jinak výchozí web */
export function siteOrigin(base?: string): string {
  if (typeof location !== "undefined" && /^https?:/.test(location.origin ?? "")) return location.origin;
  for (const u of [hostAssets().share?.linkPage, hostAssets().share?.page, base]) {
    try {
      if (u) return new URL(u).origin;
    } catch (bug0) {
      noteBug(bug0, "app.siteOrigin");
      /* neplatná adresa – další zdroj */
    }
  }
  return DEFAULT_SITE;
}
/** adresy tlačítek Dokumentace a Příručka PDF (jazyk rozhraní) */
export const appLinks = (base?: string) => {
  const o = siteOrigin(base);
  return { docs: o + langMeta().docs, manual: o + CAD_LINKS.pdf, md: o + CAD_LINKS.md, assistants: o + cadAssistantsHref(getLang()) };
};

export async function appOp(cmd: AppCmd, ctx: OpCtx): Promise<void> {
  const ui = ctx.host.ui?.api;
  if (cmd.kind === "explode") {
    // ASM-VIEW-001: rozložený pohled je stav 3D okna aplikace (posuvník 0–300 %), dokument se nemění
    const d = runOf(ctx).doc;
    if (d.kind !== "assembly") throw new Error(tr("rozložený pohled má jen sestava – „{0}“ je díl (nová sestava / záložka \"<sestava>\")", d.name));
    if (!ui) {
      coded(ctx, "ui.no-view", { args: [tr("rozložený pohled sestavy")] });
      return;
    }
    const res: UiApiResult = await ui(cmd, d);
    return say(ctx, ...res.log);
  }
  if (cmd.kind === "example") {
    if (!cmd.id) {
      say(ctx, tr("Ukázky (Data › Ukázky › Ukázkové díly) – otevře se jako nový dokument v nové záložce:"), ...EXAMPLES.map((e, i) => `  ${i + 1} ${exampleWord(e.id)} – ${e.label}${e.short ? ` (${e.short})` : ""}`), tr("zápis: ukázka {0} · ukázka 2", exampleWord(EXAMPLES[0].id)));
      return;
    }
    const ex = exampleById(cmd.id)!;
    const r = runOf(ctx);
    await flush(ctx);
    r.currentBody = null;
    const doc = ex.make ? ex.make() : await loadExampleFile(ex.file!);
    // REG4-3-6: druhá tatáž ukázka v běhu = „Příruba DN50 (2)“, ne druhá záložka stejného názvu
    const base = doc.name;
    doc.name = freeRunDocName(ctx.ws, base, docTabKind(doc), "new");
    const st = await startRunDoc(ctx, doc, { origin: "new" }); // opakovaný běh: záložka téže ukázky z dřívějšího běhu (engine/runs.ts)
    const n = doc.features?.length ?? 0;
    const parts = doc.components?.length ?? 0;
    if (parts) sayKv(ctx, `example=${ex.id} components=${parts}`, st.reused ? tr("✓ ukázka „{0}“ – znovu použitá záložka z dřívějšího běhu (sestava, komponent {1})", doc.name, parts) : tr("✓ ukázka „{0}“ – nová záložka (sestava, komponent {1})", doc.name, parts));
    else sayKv(ctx, `example=${ex.id} features=${n}`, st.reused ? tr("✓ ukázka „{0}“ – znovu použitá záložka z dřívějšího běhu ({1} prvků)", doc.name, n) : tr("✓ ukázka „{0}“ – nová záložka ({1} prvků)", doc.name, n));
    st.report();
    if (doc.name !== base) coded(ctx, "msg.note", { doc: doc.name, text: tr("záložka „{0}“ už je otevřená – ukázka má název „{1}“ (záložka \"{1}\")", base, doc.name) });
    return;
  }
  const links = appLinks(ctx.host.share?.base);
  switch (cmd.what) {
    case null:
      return say(ctx, tr("Program (Data › Program, Nápověda):"), `  ${tr("dokumentace")} – ${links.docs}`, `  ${tr("příručka")} – ${links.manual}`, `  ${tr("asistenti")} – ${links.assistants}`, `  ${tr("paleta [hledat …]")} – ${tr("paleta příkazů (Ctrl+K)")}`, `  ${tr("úvodní obrazovka")}`, tr("zápis: {0}", programUsage()));
    case "docs":
      say(ctx, `${tr("Dokumentace")}: ${links.docs}`, `${tr("Text pro agenty (Markdown)")}: ${links.md}`);
      break;
    case "assistants":
      say(ctx, `${tr("MNCAD pro AI asistenty")}: ${links.assistants}`);
      break;
    case "manual":
      say(ctx, `${tr("Příručka PDF")}: ${links.manual}`);
      break;
  }
  if (!ui) {
    const what = cmd.what === "docs" ? tr("otevřít dokumentaci v prohlížeči") : cmd.what === "manual" ? tr("otevřít příručku PDF v prohlížeči") : cmd.what === "assistants" ? tr("otevřít stránku pro AI asistenty v prohlížeči") : cmd.what === "palette" ? tr("paleta příkazů") : tr("úvodní obrazovka");
    coded(ctx, "ui.no-view", { args: [what] });
    if (cmd.what === "palette") say(ctx, tr("  textem: příkazy píšete rovnou; hledání v nápovědě = nápověda hledat <slova>"));
    return;
  }
  const res: UiApiResult = await ui(cmd, runOf(ctx).doc);
  say(ctx, ...res.log);
}
