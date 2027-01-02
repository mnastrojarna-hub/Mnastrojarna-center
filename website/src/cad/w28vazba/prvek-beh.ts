/** ZV28-09: konec běhu – k prvku, který se nepostavil nebo těleso nezasáhl, příčina, místo a rada ověřená stavbou. */
import type { Entry } from "../engine/protocol-types";
import type { OpCtx } from "../engine/ops/registry";
import { isCancelled } from "../kernel-client";
import type { CadDoc, Feature } from "../types";
import { noteBug } from "../w28hlaseni/quiet";
import { canAdvise, featureAdvice, featureAdviceKv, featureAdviceLines } from "./prvek";

/** nejvýš tři prvky a deset sekund na běh: další chyby bývají následek první */
const MAX = 3;
const BUDGET = 10_000;

const nameIn = (e: Entry): string | null => /[„“"]([^“”"]+)[“”"]/.exec(e.text)?.[1] ?? null;

export async function featureAdvices(ctx: OpCtx, docs: readonly CadDoc[]): Promise<void> {
  const t0 = Date.now();
  const seen = new Set<string>();
  let n = 0;
  for (const e of [...ctx.report.entries]) {
    if (n >= MAX || Date.now() - t0 > BUDGET) return;
    if ((e.code !== "feature.failed" && e.code !== "feature.warning") || !e.doc) continue;
    const d = docs.find((x) => x.name === e.doc && x.kind !== "assembly" && x.kind !== "draft");
    const name = nameIn(e);
    const f: Feature | undefined = d?.features.find((x) => x.name === name);
    if (!d || !f || seen.has(f.id) || !canAdvise(f, { error: e.text })) continue;
    seen.add(f.id);
    n++;
    try {
      const a = await featureAdvice(d, f, ctx.host.kernel, { ms: Math.max(1000, BUDGET - (Date.now() - t0)) });
      if (!a) continue;
      e.data = { ...((e.data as object | undefined) ?? {}), advice: a, ...(a.edges?.length ? { items: a.edges.map((x) => ({ at: x.at })) } : a.at ? { at: a.at } : {}) };
      const lines = featureAdviceLines(a);
      if (ctx.log) ctx.log.push(e.line ?? 0, "featurefix", lines, d.name, featureAdviceKv(a));
      else ctx.report.measure(e.line ?? 0, "featurefix", featureAdviceKv(a), { doc: d.name, detail: lines.join("\n") });
    } catch (x) {
      if (isCancelled(x)) throw x;
      noteBug(x, "prvek-beh.advice"); // rada je navíc: chyba prvku už v protokolu je
    }
  }
}
