/** `zatížení …` (vlna 28, LT28-13) – zatížení křídla otevřeného draku a díl nosníku pro výpočet pevnosti; drak nemění. */
import { tr } from "../../i18n";
import { breathe } from "../../w28rychlost/breathe";
import { checkCraft } from "../../w28drak/check";
import { parseCraft } from "../../w28drak/parse";
import { weigh } from "../../w28drak/weigh";
import { sparCut, sparDoc } from "../../w28zatizeni/spar";
import { loadCsv, loadJudge, loadKv, loadLines, loadSvg, setLastLoad, type LoadReport } from "../../w28zatizeni/text";
import { wingLoads } from "../../w28zatizeni/wing";
import { ensureLeaves } from "../asm-status";
import { flush, runOf } from "../run-doc";
import { startRunDoc } from "../runs";
import { asmHooks, coded, say, sayKv, sayProof, type OpHandler } from "./util";

export const wingLoadOp: OpHandler<"wingload"> = async (op, ctx) => {
  const { cmd } = op;
  const run = runOf(ctx);
  const doc = run.doc;
  const g = doc?.kind === "assembly" && doc.generator?.kind === "airframe" ? doc.generator : null;
  if (!g) throw new Error(tr("zatížení: otevřený dokument není drak; nejdřív ho postav, třeba: drak ukázka; nosníky"));
  const craft = parseCraft(String(g.params.text ?? ""));
  craft.name = doc.name || craft.name;
  checkCraft(craft);
  const w = weigh(await ensureLeaves(ctx.ws, ctx.host.kernel, doc, asmHooks(ctx)), (k) => ctx.ws.asm.cache.get(k));
  await breathe();
  const r = await wingLoads(craft, w, cmd.set);
  const rep: LoadReport = { r, ...(cmd.part === undefined ? {} : { spar: sparCut(r, cmd.part === "worst" ? undefined : cmd.part) }) };
  setLastLoad(rep);
  sayKv(ctx, loadKv(rep), ...loadLines(rep));
  sayProof(ctx, "wingload", loadKv(rep));
  const v = loadJudge(r);
  const why = v.text.replace(/^[^:]+: /, "");
  if (v.state === "bad") coded(ctx, "wingload.fail", { args: [why] });
  else if (v.state === "warn") coded(ctx, "wingload.warn", { args: [why] });
  const save = async (label: string, ext: string, mime: string, text: string) => {
    const f = await ctx.host.files.write({ name: `${craft.name}_${tr("zatížení")}.${ext}`, mime, data: new TextEncoder().encode(text), doc: craft.name, format: ext });
    ctx.report.ok(ctx.line, `${label}: ${f.name}`, doc?.name);
    ctx.log?.body.push({ line: ctx.line, text: `✓ ${label}: ${f.name}` });
  };
  if (cmd.table) await save(tr("Tabulka zatížení"), "csv", "text/csv;charset=utf-8", loadCsv(r));
  if (cmd.picture) await save(tr("Obrázek zatížení"), "svg", "image/svg+xml", loadSvg(r, 760));
  if (rep.spar) {
    await flush(ctx);
    run.currentBody = null;
    const d = sparDoc(r, rep.spar);
    const st = await startRunDoc(ctx, d, { origin: "new" });
    say(ctx, tr("✓ díl „{0}“ pro výpočet pevnosti je otevřený; zadání pevnosti je o pár řádků výš", d.name));
    st.report();
  }
};
