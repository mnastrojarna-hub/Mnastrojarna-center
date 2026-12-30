/** `barvy podle tolerancí [vyp]` v sestavě (BD28-13): pohled přepne barvy dílů na barvy tolerancí; dílů ani STEP se netýká. */
import { say, type OpCtx } from "../engine/ops/util";
import { modelRev } from "../engine/result-key";
import { runOf } from "../engine/run-doc";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import { asmTolParts } from "./paint";
import { tableOf } from "./sig";
import { paintOf } from "./spec";

type Geo = { refind: (d: CadDoc) => Promise<{ doc: CadDoc }> };

export async function asmColors(on: boolean, ctx: OpCtx, geo: Geo): Promise<void> {
  const r = runOf(ctx);
  const { asm: old, ...rest } = r.doc.mbd ?? {};
  const put = (asm?: Record<string, Record<number, string>>) => {
    const mbd = { ...rest, ...(asm ? { asm } : {}) };
    const next: CadDoc = { ...r.doc, mbd };
    if (!Object.keys(mbd).length) delete next.mbd;
    r.doc = next;
    r.changed = true;
  };
  if (!on) {
    if (old) put();
    return void say(ctx, tr("✓ sestava ukazuje zase barvy dílů"));
  }
  const parts = asmTolParts(r.doc);
  if (!parts.size) throw new Error(tr("barvy podle tolerancí: žádný díl sestavy nemá u ploch údaj – tolerance se zadávají v dílu (tolerance plocha F7 H7)"));
  const asm: Record<string, Record<number, string>> = {};
  for (const [key, part] of parts) {
    // beze změny dílu platí obarvení z minula
    const had = old?.[key];
    if (had) asm[key] = had;
    else {
      const d = part.functional!.some((m) => m.face && m.rev && m.rev !== modelRev(part)) ? (await geo.refind(part)).doc : part;
      const t = await ctx.host.kernel.topology({ ...d, activeBody: undefined });
      if (!t) continue;
      const p = paintOf(d, t.faces);
      const by = new Map(tableOf(d).rows.map((x) => [x.id, x.color]));
      const colors = Object.entries(p.paint.faces).flatMap(([i, id]) => (p.facts.has(Number(i)) && by.has(id) ? [[Number(i), by.get(id)!] as const] : []));
      asm[key] = Object.fromEntries(colors);
    }
  }
  put(asm);
  say(ctx, tr("✓ sestava ukazuje barvy tolerancí: dílů s údaji {0}, ostatní jsou šedé (zpět: barvy podle tolerancí vyp)", parts.size));
}

/** po změně dílu se jeho obarvení v zapnutém pohledu dopočítá */
export async function settleAsmColors(ctx: OpCtx, geo: Geo): Promise<void> {
  const d = runOf(ctx).doc;
  const have = d.mbd?.asm;
  if (!have) return;
  const parts = asmTolParts(d);
  if (parts.size && [...parts.keys()].some((k) => !have[k])) await asmColors(true, ctx, geo);
}
