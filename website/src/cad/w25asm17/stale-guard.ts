/**
 * Kolo 17 (asm, S17-01): díl změněný po vložení do sestavy – kolize, výpis vazeb a export modelu sestavy počítají s kopií
 * dílu z vložení. Dřív to řekl jen `stav` / kusovník / výkres; „kolize: žádný průnik“ a „věrná kopie modelu“ nad starou
 * kopií pak vypadaly jako hotový výsledek (J verified=1). Teď každý z těchto příkazů sám ⚠ asm.stale-copy (otevřený bod,
 * J open ≥ 1) s příkazem obnovy. Kopie se automaticky neobnovuje: obnova přečísluje plochy vazeb a přepíše úpravy kopie
 * v sestavě – rozhodne uživatel (`sestava obnovit`).
 *
 * Jedno místo pro všechny cesty agenta (konzole, CLI, window.mncad, HTTP): volá ho run.ts před provedením operace.
 */
import { staleCopies, staleCopyText } from "../asm-refresh";
import type { AgentOp } from "../agent";
import { tr } from "../i18n";
import type { OpCtx } from "../engine/ops/registry";
import { runOf } from "../engine/run-doc";
import { coded } from "../engine/ops/util";

/** co příkaz se sestavou počítá – null = příkaz kopii nepoužívá (nebo ji hlásí sám: kusovník, výkres, stav) */
export function staleGuardWhat(op: AgentOp): ((copy: string) => string) | null {
  if (op.k === "clash") return (x) => tr("kolize se počítá z kopie dílu: {0}", x);
  if (op.k === "asm" && op.cmd.k === "mates") return (x) => tr("vazby se řeší na kopii dílu: {0}", x);
  if (op.k === "out" && op.cmd.kind === "export" && op.cmd.format !== "mncad") {
    const fmt = op.cmd.format.toUpperCase();
    return (x) => tr("{0} sestavy se zapisuje z kopie dílu: {1}", fmt, x);
  }
  return null;
}

/** ⚠ asm.stale-copy na řádku příkazu, který počítá se zastaralou kopií dílu (jednou za komponentu a řádek) */
export function staleGuard(op: AgentOp, ctx: OpCtx): void {
  const d = runOf(ctx).doc;
  if (d.kind !== "assembly" || !d.components?.length) return;
  const what = staleGuardWhat(op);
  if (!what) return;
  ctx.line = op.line;
  for (const s of staleCopies(d, (n, w) => ctx.ws.findPart(n, w))) {
    if (!s.stale.includes("geometry") && op.k !== "out") continue; // kolize a vazby závisí jen na geometrii
    coded(ctx, "asm.stale-copy", { text: what(staleCopyText(s)) });
  }
}
