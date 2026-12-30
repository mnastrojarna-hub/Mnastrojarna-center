/** `aktualizovat výstupy [vše|čísla]` (BD28-18): nabídka po změně modelu, tolerancí nebo výkresu a provedení vybraných řádků. */
import type { OutputsCmd } from "../agent-outputs";
import { coded, say, sayKv, type OpCtx } from "../engine/ops/util";
import { runOf } from "../engine/run-doc";
import { tr } from "../i18n";
import { applyLinks } from "./apply";
import { linkPlan, rowText, type LinkRow } from "./plan";

const MARK: Record<LinkRow["act"], string> = { auto: "⚠", ask: "?", revision: "⚠", show: "ℹ" };
const n = (l: readonly LinkRow[], a: LinkRow["act"]) => l.filter((x) => x.act === a).length;
const kv = (l: readonly LinkRow[], done?: number, failed?: number) => `outdated=${l.length} conflict=${n(l, "ask")} revision=${n(l, "revision")}${done === undefined ? "" : ` updated=${done} failed=${failed}`}`;

function offer(l: readonly LinkRow[]): string[] {
  const out = l.map((r, i) => `  ${i + 1}. ${MARK[r.act]} ${rowText(r)}`);
  if (l.some((r) => r.act !== "ask" && r.act !== "revision")) out.push(tr("Provést: aktualizovat výstupy vše (bez rozporů a vydaných výkresů), nebo jen vybrané: aktualizovat výstupy 1 3"));
  const ask = l.findIndex((r) => r.act === "ask");
  if (ask >= 0) out.push(tr("Rozpor rozhodne člověk: aktualizovat výstupy {0}=model, nebo {0}=výkres", ask + 1));
  const rev = l.findIndex((r) => r.act === "revision");
  if (rev >= 0) out.push(tr("Vydaný výkres se nepřepíše; výběrem řádku {0} vznikne nová revize a soubor vedle vydaného", rev + 1));
  return out;
}

export async function linksOp(ctx: OpCtx, cmd: Extract<OutputsCmd, { kind: "links" }>): Promise<void> {
  if (runOf(ctx).doc.kind === "draft") throw new Error(tr("aktualizovat výstupy: 2D výkres nemá model, ze kterého by se aktualizoval"));
  if (!cmd.picks) {
    const { rows } = await linkPlan(ctx);
    return sayKv(ctx, kv(rows), [rows.length ? tr("Neodpovídá nynějšímu modelu ({0}) – nic se zatím nezměnilo:", rows.length) : tr("✓ výkresy, údaje u ploch i soubory odpovídají modelu"), ...offer(rows)].join("\n"));
  }
  const d = await applyLinks(ctx, cmd.picks);
  for (const b of d.bad) coded(ctx, "outputs.update-failed", { args: [b] });
  if (d.files.length) say(ctx, tr("Soubory ({0}) přepíše aplikace hned po tomto příkazu, průběh ukazuje pruh souborů.", d.files.length));
  sayKv(ctx, kv(d.left, d.ok.length, d.bad.length), [tr("Aktualizováno ({0}):", d.ok.length), ...d.ok.map((x) => `  ✓ ${x}`), ...(d.left.length ? [tr("Zbývá ({0}):", d.left.length), ...offer(d.left)] : [tr("✓ výkresy, údaje u ploch i soubory odpovídají modelu")])].join("\n"));
}
