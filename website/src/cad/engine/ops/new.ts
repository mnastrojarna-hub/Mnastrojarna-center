/**
 * `nový díl [název] [znovu|nový]` / `nová sestava [název] [znovu|nový]`: nový dokument v nové záložce (bez názvu číslovaný
 * výchozí název); opakovaný běh téhož skriptu použije záložku stejného názvu z dřívějšího běhu (engine/runs.ts).
 */
import { emptyAssembly } from "../../assembly";
import { tr } from "../../i18n";
import { newPartDoc } from "../../settings";
import { flush, runOf } from "../run-doc";
import { startRunDoc } from "../runs";
import { coded, say, type OpHandler } from "./util";
import { docNameIssue } from "../../drawing-notes-rules";
import { scopedText } from "../codes";

export const newOp: OpHandler<"new"> = async (op, ctx) => {
  await flush(ctx);
  runOf(ctx).currentBody = null;
  // bez zadaného názvu („nový díl“) dostane dokument číslovaný výchozí název, aby se záložky nejmenovaly stejně
  const dflt = op.assembly ? tr("Nová sestava") : tr("Nový díl");
  const name = op.name === dflt ? ctx.ws.freshName(dflt) : op.name;
  const what = op.assembly ? tr("nová sestava") : tr("nový díl");
  // název zadaný textovou cestou = text agenta (vlna 23, D5 – tiskne se v razítku)
  // nový díl má výchozí materiál z Nastavení (B46 / SETG-019 – stejně jako tlačítko Nový díl; v CLI výchozí ocel nebo `nastavení materiál …`)
  const doc = { ...(op.assembly ? emptyAssembly(name) : newPartDoc(name)), ...(name !== dflt && op.name !== dflt ? { nameBy: "agent" as const } : {}) };
  // pojmenovaný dokument: záložka stejného názvu z dřívějšího běhu se použije znovu (ℹ doc.reused – nikdy tiše)
  const st = await startRunDoc(ctx, doc, { origin: "new", ...(op.reuse ? { mode: op.reuse } : {}), fresh: op.name === dflt });
  const ni = op.name !== dflt ? docNameIssue(name) : null;
  const text = st.reused ? tr("✓ {0} „{1}“ – znovu použitá záložka z dřívějšího běhu", what, name) : tr("✓ {0} „{1}“ – nová záložka", what, name);
  // název porušuje pravidlo (D5): dokument vznikne (další řádky skriptu s ním pracují), ale řádek nemá ✓ – jen ℹ a ✗
  say(ctx, ni ? text.replace(/^✓/, "ℹ") : text);
  if (name !== op.name) ctx.report.code("name.renamed-auto", { line: ctx.line, doc: name, args: [name] }); // výchozí název očíslován (5.2 č. 15, ℹ jen do protokolu)
  st.report();
  // D5: název dílu je údaj razítka – krátce, bez vět, bez údajů razítka a pokynů (✗; dokument vznikne, export ho odmítne)
  if (ni) coded(ctx, ni.code, { text: scopedText(ni.code, tr("název dílu"), ni.text) });
  // vlna 25 kolo 10 (r24z, V9-3): název jde do předávací zprávy – žádost o kontrolu v něm = ✗ při zadání (a nahlášení)
  if (op.name !== dflt) (await import("../../w25r24z/handover-agent-text")).flagAgentText(ctx, "name", name, true);
};
