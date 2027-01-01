/** `tisk …` (vlna 28, 3T28-01) – příprava dílu na 3D tisk a soubor pro tisk. Model nemění. */
import { plainName } from "../files";
import { tr } from "../../i18n";
import { printFile } from "../../w28tisk/export";
import { PrintInput } from "../../w28tisk/job";
import { PrintError } from "../../w28tisk/parse";
import { platePicture } from "../../w28tisk/picture";
import { printIn, printPart } from "../../w28tisk/request";
import { inputText, reportPrint } from "../../w28tisk/text";
import { solvePrint } from "../../w28tisk/view";
import { partDoc } from "./dfm";
import { picture, tell } from "./pneu";
import { sayKvAs, type OpHandler } from "./util";

export const printOp: OpHandler<"print"> = async (op, ctx) => {
  const { cmd } = op;
  const doc = partDoc(ctx, cmd.part, tr("tisk"));
  const q = printIn(await printPart(ctx.host.kernel, doc), cmd);
  const r = solvePrint(q);
  await tell(ctx, reportPrint(r), "print", null);
  if (cmd.chart) await picture(ctx, { title: tr("Obrázek podložky"), file: tr("tisk3d") }, platePicture(r));
  if (!cmd.out) return;
  if (!r.at.length) throw inputText(new PrintInput("room"));
  const f = await printFile(q, r, cmd.out);
  if (!f.ok) throw new PrintError(tr("soubor přečtený zpět nesouhlasí s dílem, proto se neuložil"));
  const out = await ctx.host.files.write({ name: `${plainName(doc.name)}_${tr("tisk3d")}.${cmd.out}`, mime: f.mime, data: f.data, doc: doc.name, format: cmd.out });
  const size = [0, 1, 2].map((k) => Number((f.box[1][k] - f.box[0][k]).toFixed(1))).join("x");
  sayKvAs(ctx, doc.name, `print.file=${cmd.out} copies=${f.n} triangles=${f.triangles} closed=${f.open ? "no" : "yes"} v=${(f.volume / 1000).toFixed(4)}cm3 size=${size} check=ok`, tr("{0}: {1} kusů, {2} trojúhelníků, přečteno zpět a souhlasí", out.name, f.n, f.triangles));
  ctx.report.ok(ctx.line, `${tr("Soubor pro tisk")}: ${out.name}`, doc.name);
};
