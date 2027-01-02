/** `otevřít "soubor"` (EN open, DE öffnen): dokument ze vstupních souborů hostitele v nové záložce (engine/open-file.ts). */
import { tr } from "../../i18n";
import { readDocument } from "../open-file";
import { flush, runOf } from "../run-doc";
import { startRunDoc } from "../runs";
import { freshenRunDoc } from "../spring-fresh";
import { acceptLine, loadsModel } from "../accept";
import { recordOwn } from "../../w25replay/replay-record";
import { modelRev } from "../result-key";
import { rememberFile } from "../../w28audit/file-names";
import { coded, say, type OpHandler } from "./util";

export const openOp: OpHandler<"open"> = async (op, ctx) => {
  const res = await readDocument(ctx.host, op.name, op.as);
  if (/\.(mn?cad|json)$/i.test(res.file)) recordOwn(ctx.report.entries, ctx.line, { name: res.doc.name, rev: modelRev(res.doc) });
  rememberFile(ctx.ws, res.file, res.doc.name);
  await flush(ctx);
  runOf(ctx).currentBody = null;
  // opakovaný běh: záložka téhož dokumentu otevřeného dřívějším během (ne `nový díl` téhož názvu – engine/runs.ts)
  const st = await startRunDoc(ctx, res.doc, { origin: "open" });
  const text = st.reused ? tr("✓ otevřeno „{0}“ – dokument „{1}“ ve znovu použité záložce z dřívějšího běhu", res.file, res.doc.name) : tr("✓ otevřeno „{0}“ – dokument „{1}“ v nové záložce", res.file, res.doc.name);
  // dokument s prvky se teprve postaví: otevření je přijetí (ℹ), výsledek dá ověřovací stavba na tomto řádku (22i)
  say(ctx, loadsModel(res.doc) ? acceptLine(text) : text);
  if (res.note) say(ctx, `  ${res.note}`);
  st.report();
  // soubor z disku = text „loaded“ (vlna 23, D1 – engine/open-file.ts): porušení pravidel textu ⚠ drawing.notes-loaded, ne ✗
  for (const f of (await import("../../drawing-agent")).ingestFindings(res.doc)) coded(ctx, f.code, { args: f.args, ...(f.text ? { text: f.text } : {}) });
  await freshenRunDoc(ctx, op.line); // pružiny: délka z dosedacích ploch, ⚠ spring.stale (vlna 22, bod 7)
};
