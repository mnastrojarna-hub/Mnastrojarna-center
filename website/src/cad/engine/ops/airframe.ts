/** `drak …` (vlna 28, LT28-07) – postaví drak letadla z parametrů jako sestavu, změří ho a zkontroluje průniky. */
import { tr } from "../../i18n";
import { breathe } from "../../w28rychlost/breathe";
import { checkCraft } from "../../w28drak/check";
import type { Craft, RealEngine } from "../../w28drak/craft";
import { findEngine, measureEngine, seatEngines } from "../../w28drak/engine-asm";
import { outfit } from "../../w28drak/outfit";
import { parseCraft } from "../../w28drak/parse";
import { buildCraft } from "../../w28drak/solids";
import { airframeKv, airframeLines, judge, setLastReport, type Report } from "../../w28drak/text";
import { weigh } from "../../w28drak/weigh";
import { flattenLeaves } from "../../asm-flatten";
import { ensureLeaves } from "../asm-status";
import { docKeyOf, flush, runOf } from "../run-doc";
import { startRunDoc } from "../runs";
import { checkClashes, clashFindings, ctxOut } from "./clash";
import { asmHooks, coded, say, sayKv, sayProof, type OpHandler } from "./util";

export const airframeOp: OpHandler<"airframe"> = async (op, ctx) => {
  const r = runOf(ctx);
  const { cmd } = op;
  let craft: Craft | undefined;
  let notes: string[] = [];
  const { clash } = cmd;
  if (cmd.op === "build") {
    craft = cmd.craft;
    const seated: string[] = [];
    if (craft.pods.some((p) => p.asm)) {
      await flush(ctx); // sestava motoru mohla vzniknout v tomtéž běhu
      const real = new Map<string, RealEngine>();
      for (const p of craft.pods) if (p.asm && !real.has(p.asm)) {
        const e = findEngine(ctx.ws, p.asm, craft.name);
        real.set(p.asm, measureEngine(e, await ensureLeaves(ctx.ws, ctx.host.kernel, e, asmHooks(ctx)), (k) => ctx.ws.asm.cache.get(k)));
        await breathe();
      }
      seated.push(...seatEngines(craft, (n) => real.get(n)!));
    }
    checkCraft(craft);
    const more = outfit(craft);
    const doc = buildCraft(craft, more);
    notes = [...seated, ...more.notes];
    const count = flattenLeaves(doc).length; // i díly uvnitř podsestav
    await flush(ctx);
    r.currentBody = null;
    const st = await startRunDoc(ctx, doc, { origin: "new" });
    say(ctx, st.reused ? tr("✓ drak „{0}“ – znovu použitá záložka, počet dílů {1}", doc.name, count) : tr("✓ drak „{0}“ – nová sestava, počet dílů {1}", doc.name, count));
    st.report();
  } else {
    const g = r.doc.generator;
    if (r.doc.kind !== "assembly" || g?.kind !== "airframe") throw new Error(tr("drak hmotnost: otevřený dokument není sestava draku; postav ji příkazem drak"));
    craft = parseCraft(String(g.params.text ?? ""));
  }
  const d = r.doc;
  const hooks = asmHooks(ctx);
  const leaves = await ensureLeaves(ctx.ws, ctx.host.kernel, d, hooks);
  await breathe();
  const w = weigh(leaves, (k) => ctx.ws.asm.cache.get(k));
  const rep: Report = { craft, w, clash: null, ...(notes.length ? { notes } : {}) };
  if (clash) {
    await breathe();
    const c = await checkClashes(ctx.ws, ctx.host.kernel, d, docKeyOf(ctx), ctx.line, { pairs: ctx.host.pairs });
    rep.clash = { real: c.counts.real, open: c.counts.undetermined + (c.res.stats?.openCount ?? 0) };
    clashFindings(ctxOut(ctx), d, c.list, c.res);
  }
  setLastReport(rep);
  sayKv(ctx, airframeKv(rep), ...airframeLines(rep));
  sayProof(ctx, "airframe", airframeKv(rep));
  const v = judge(rep);
  const why = v.text.replace(/^[^:]+: /, "");
  if (v.state === "bad") coded(ctx, "airframe.fail", { args: [why] });
  else if (v.state === "warn") coded(ctx, "airframe.warn", { args: [why] });
};
