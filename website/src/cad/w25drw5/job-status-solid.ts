/**
 * Vlna 25 kolo 14 (drw5, bod 8 – vlastní test MCP `stav`): `zakázka stav` (nástroj MCP `stav`) počítal verdikty
 * z rozpracovaného protokolu běhu, kde souhrn dokumentu (řádek D) ještě není – řádek `= … solid=none` tak tvrdil „žádné
 * těleso“, zatímco hlavička J téže odpovědi měla `solid=valid`. Tady se do mezistavu doplní souhrn aktivního dokumentu
 * ze stavby (tatáž stavba a kontrola platnosti jako `stav` / řádek D), takže řádek zakázky i J mluví o tomtéž tělese.
 */
import { docSummaryOf } from "../engine/kv";
import { buildDoc, docKeyOf, runOf } from "../engine/run-doc";
import { withValidity } from "../engine/validity-store";
import type { OpCtx } from "../engine/ops/util";
import type { RunReport } from "../engine/protocol-types";
import { quiet } from "../w28hlaseni/quiet";

type Part = Pick<RunReport, "docs">;

/** mezistav běhu s doplněným souhrnem aktivního dílu (když v něm ještě není) */
export async function withActiveDoc<T extends Part>(fin: T, ctx: OpCtx): Promise<T> {
  const r = runOf(ctx);
  if ((r.doc.kind ?? "part") !== "part" || !r.doc.features.length || fin.docs.some((d) => d.name === r.doc.name)) return fin;
  const res = await buildDoc(ctx).catch((bug0) => quiet(bug0, "job-status-solid.res", null));
  if (!res) return fin;
  const shown = withValidity(ctx.ws, docKeyOf(ctx), r.doc, res);
  return { ...fin, docs: [...fin.docs, docSummaryOf(r.doc, shown)] };
}
