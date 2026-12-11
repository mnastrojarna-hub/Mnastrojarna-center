/**
 * `předat` × výstupní složka (vlna 25 kolo 4, hook2): bez Node API (engine běží i v prohlížeči). Hostitel s výstupní
 * složkou (CLI `mncad run`, MCP, serve – cli/job.ts) dodá `host.outScan` (w25hook2/out-ledger.ts); prohlížeč ho nemá
 * a kontrola se přeskočí. Soubor CADu / výkresu bez záznamu MNCADu = otevřený bod (předání BLOKOVÁNO) a ⚠ `bypass.suspected`,
 * které automatické hlášení odešle jako blokaci (auto-report.ts) – v hlášení jen šablona kódu, žádné názvy.
 */
import { tr } from "../i18n";
import { coded, type OpCtx } from "../engine/ops/util";

export function foreignOpenPoints(ctx: OpCtx): string[] {
  let s: { foreign: number; exts: string[]; files: string[] } | undefined;
  try {
    s = ctx.host.outScan?.();
  } catch {
    s = undefined;
  }
  if (!s || !s.foreign) return [];
  coded(ctx, "bypass.suspected", { args: [s.foreign, s.exts.join(", ")] });
  const list = s.files.slice(0, 5).join(", ") + (s.files.length > 5 ? ", …" : "");
  return [tr("výstupní složka: {0} soubor(ů) CAD / výkresu bez záznamu MNCADu ({1}) – vznikly mimo MNCAD; smaž je a vytvoř výstupy v MNCADu, nebo BLOKOVÁNO a nahlas: {2}", s.foreign, s.exts.join(", "), list)];
}
