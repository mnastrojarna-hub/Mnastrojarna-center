/** `odkaz práva …` (SO28-05): seznam odeslaných odkazů a změna práv příjemce – stejně v textovém okně, v CLI i přes agenta. */
import { cadLocale, tr } from "../i18n";
import { groupShareCode } from "../share";
import type { OpCtx } from "../engine/ops/registry";
import { rightsText, type Right } from "./rights";
import { changeRights, findSent, sentLinks, type SentLink } from "./sent-links";

type Out = { ctx: OpCtx; print: (lines: string[]) => void; ok: (text: string) => void };
const words = (l: SentLink): string => (l.priv ? rightsText(l.rights ?? []) : tr("vše (odkaz bez omezení)"));
const measure = (ctx: OpCtx, l: SentLink) => void ctx.report.measure(ctx.line, "link", `act=rights code=${l.code} limited=${l.priv ? 1 : 0} rights=${l.priv ? (l.rights ?? []).join(",") || "view" : "all"}`, { doc: l.name });

export async function rightsCmd({ ctx, print, ok }: Out, cmd: { target?: string; rights?: Right[] }): Promise<void> {
  if (!cmd.rights) {
    const list = sentLinks();
    print([
      tr("Odeslané odkazy z tohoto počítače: {0}", list.length),
      ...list.map((l) => `  ${groupShareCode(l.code)} · „${l.name}“ · ${l.exp ? tr("platí do {0}", new Date(l.exp).toLocaleDateString(cadLocale())) : tr("bez omezení")} · ${tr("příjemce smí: {0}", words(l))}`),
    ]);
    list.slice(0, 20).forEach((l) => measure(ctx, l));
    return;
  }
  const l = findSent(cmd.target);
  if (!l) throw new Error(cmd.target ? tr("odkaz práva: odkaz „{0}“ z tohoto počítače neodešel – práva mění jen ten, kdo ho vytvořil", cmd.target) : tr("odkaz práva: žádný omezený odkaz z tohoto počítače – vytvoří ho „sdílet jen prohlížení“"));
  const next = await changeRights(l, cmd.rights);
  const text = tr("odkaz „{0}“ ({1}): příjemce teď smí {2}; otevřená okna to převezmou do minuty", l.name, groupShareCode(l.code), rightsText(next.rights ?? []));
  print([`✓ ${text}`]);
  ok(text);
  measure(ctx, next);
}
