/** `těleso N`: další prvky pracují se zvoleným tělesem dílu (více těles). */
import { bodiesAt, bodyRef } from "../../bodies";
import { tr } from "../../i18n";
import { runOf } from "../run-doc";
import { coded, say, type OpHandler } from "./util";

export const bodyOp: OpHandler<"body"> = async (op, ctx) => {
  const r = runOf(ctx);
  const bs = bodiesAt(r.doc);
  // RPL-05_telesa: `těleso 2` = „Těleso 2“, jinak 2. těleso dílu (po `rozdělit … jako Horní`) – výpis s čísly
  const name = bodyRef(bs.names, op.name);
  if (!name) throw new Error(tr("těleso „{0}“ v dílu není – tělesa: {1}", op.name, bs.names.map((n, i) => `${i + 1} „${n}“`).join(", ")));
  if (name !== op.name) coded(ctx, "body.by-number", { args: [op.name.replace(/^Těleso /, ""), name] });
  r.currentBody = name;
  say(ctx, tr("✓ další prvky pracují s tělesem „{0}“", name));
};
