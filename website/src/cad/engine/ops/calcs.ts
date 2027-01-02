/** `výpočty …` (AU28-15): úlohy výpočtů uložené s modelem – seznam, nový výpočet na současném modelu, smazání */
import { tr } from "../../i18n";
import { movedFaces } from "../../w28ulohy/faces";
import { calcCurrent, calcLine, calcOpOf } from "../../w28ulohy/tasks";
import { kv } from "../kv";
import { runOf } from "../run-doc";
import { coded, sayKv, type OpHandler } from "./util";

export const calcsOp: OpHandler<"calcs"> = async (op, ctx) => {
  const { cmd } = op;
  const r = runOf(ctx);
  const all = r.doc.calcs ?? [];
  const list = cmd.id ? all.filter((t) => t.id === cmd.id) : all;
  if (cmd.id && !list.length) throw new Error(tr("výpočty: úloha {0} v dokumentu není – {1}", cmd.id, all.map((t) => t.id).join(", ") || tr("žádná uložená")));
  if (cmd.do === "delete") {
    const { calcs: _all, ...rest } = r.doc;
    void _all;
    const keep = all.filter((t) => !list.includes(t));
    r.doc = keep.length ? { ...rest, calcs: keep } : rest;
    r.changed = true;
    return sayKv(ctx, kv([["deleted", list.length], ["left", keep.length]]), `✓ ${tr("smazané úlohy výpočtu: {0}", list.map((t) => t.id).join(", ") || "0")}`);
  }
  if (cmd.do === "list" || !list.length) {
    const old = list.filter((t) => !calcCurrent(r.doc, t));
    sayKv(ctx, kv([["tasks", list.length], ["stale", old.length]]), list.length ? tr("Uložené úlohy výpočtu: {0}", list.length) : tr("V dokumentu není uložená žádná úloha výpočtu."));
    for (const t of list) sayKv(ctx, kv([["task", t.id], ["calc", t.op.k], ["state", old.includes(t) ? "stale" : "current"], ["at", t.at]]), `  ${calcLine(r.doc, t)}`);
    if (old.length) coded(ctx, "calc.stale", { args: [old.map((t) => t.id).join(", ")] });
    return;
  }
  const { runEngineOp } = await import("./registry");
  const line = ctx.line;
  for (const t of list) {
    const moved = t.faces ? movedFaces(t.faces, (await ctx.host.kernel.topology(r.doc))?.faces ?? []) : [];
    if (moved.length) throw new Error(tr("výpočty: {0} počítá s plochami {1}, které se po změně modelu přečíslovaly – zadej výpočet znovu s dnešními čísly (měřit plocha vše)", t.id, moved.join(", ")));
    if (!calcCurrent(r.doc, t) && JSON.stringify(t.op.cmd).includes('"by":"n"')) coded(ctx, "calc.openings", { args: [t.id] });
    await runEngineOp(calcOpOf(t, line), ctx);
    ctx.kind = "calcs";
  }
};
