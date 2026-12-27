/**
 * Kolo 17 (asm, S17-01): díl změněný po vložení do sestavy – kolize, výpis vazeb a export modelu sestavy počítají s kopií
 * dílu z vložení. Dřív to řekl jen `stav` / kusovník / výkres; „kolize: žádný průnik“ a „věrná kopie modelu“ nad starou
 * kopií pak vypadaly jako hotový výsledek (J verified=1). Teď každý z těchto příkazů sám ⚠ asm.stale-copy (otevřený bod,
 * J open ≥ 1) s příkazem obnovy. Kopie se automaticky neobnovuje: obnova přečísluje plochy vazeb a přepíše úpravy kopie
 * v sestavě – rozhodne uživatel (`sestava obnovit`).
 *
 * Jedno místo pro všechny cesty agenta (konzole, CLI, window.mncad, HTTP): volá ho run.ts před provedením operace.
 */
import { staleCopies, staleCopyText, type StaleCopy } from "../asm-refresh";
import { asmDocOf } from "../derived-part";
import type { Workspace } from "../engine/workspace";
import type { AgentOp } from "../agent";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import { emptyPartNames } from "./empty-part";
import type { OpCtx } from "../engine/ops/registry";
import { runOf } from "../engine/run-doc";
import { coded } from "../engine/ops/util";

/** zastaralé kopie dílů i podsestav proti otevřeným záložkám (vlna 27, MG27-05: podsestava ze souboru i vnořená) */
export const staleIn = (d: CadDoc, ws: Pick<Workspace, "findPart" | "listDocs">): StaleCopy[] => staleCopies(d, (n, w) => ws.findPart(n, w), asmOfWs(ws));
export const asmOfWs = (ws: Pick<Workspace, "listDocs">) => (n: string) => asmDocOf(ws.listDocs().map((x) => x.doc), n);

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
  emptyGuard(op, ctx, d);
  const what = staleGuardWhat(op);
  if (!what) return;
  ctx.line = op.line;
  for (const s of staleIn(d, ctx.ws)) {
    if (!s.stale.includes("geometry") && op.k !== "out") continue; // kolize a vazby závisí jen na geometrii
    coded(ctx, "asm.stale-copy", { text: what(staleCopyText(s)) });
  }
}

/**
 * Volba `sestava obnovit samo ano` (vlna 27, MG27-05): při přechodu na sestavu převezme změny otevřených dílů a podsestav.
 * Kopie upravené i v sestavě a kopie bez otisku (neví se, která strana je novější) nechá být – ty dál hlásí ⚠ s příkazem.
 */
export async function autoRefresh(op: AgentOp, ctx: OpCtx, run: (op: AgentOp) => Promise<unknown>): Promise<void> {
  const r = runOf(ctx);
  const d = r.doc;
  if (d.kind !== "assembly" || !d.autoRefresh || ctx.ws.asm.stack.length) {
    r.autoSeen = undefined;
    return;
  }
  if (r.autoSeen === d.name || (op.k === "asm" && op.cmd.k === "refresh")) return;
  r.autoSeen = d.name;
  const comps = staleIn(d, ctx.ws).filter((x) => !x.local.length && !x.legacy).map((x) => `#${x.index + 1}`);
  if (!comps.length) return;
  ctx.line = op.line;
  await run({ k: "asm", cmd: { k: "refresh", comps, metaOnly: false }, line: op.line } as AgentOp);
}

/** S17-07: kusovník a kolize sestavy s prázdnou komponentou (díl bez tělesa) = ⚠ asm.empty-part na řádku příkazu */
function emptyGuard(op: AgentOp, ctx: OpCtx, d: CadDoc): void {
  const bom = op.k === "asm" && op.cmd.k === "bom";
  if (!bom && op.k !== "clash") return;
  const names = emptyPartNames(d);
  if (!names.length) return;
  ctx.line = op.line;
  for (const n of names) coded(ctx, "asm.empty-part", { args: [n], text: bom ? tr("díl „{0}“ nemá těleso (žádný prvek) – v kusovníku je bez objemu a hmotnosti; postav díl a pak sestava obnovit \"{0}\", nebo komponentu odeber", n) : tr("díl „{0}“ nemá těleso (žádný prvek) – kolize s ním nepočítá", n) });
}
