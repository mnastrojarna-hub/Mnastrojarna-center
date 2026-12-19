/**
 * Vlna 25 kolo 14 (stopa r24v): napojení dvou úrovní (turn-levels.ts) na kontrolu tahu háku Stop
 * (w25r24x/turn-check.ts `assertionCheck`, w25r24y/turn-gate.ts `claimCheck`).
 *
 *  - blok = tvrzení vysoké jistoty (vrací se citace – volající z nich dělá ✗ a `kit.answer-claim` jako dřív);
 *  - podezření = věty nižší jistoty: NEBLOKUJÍ, zařadí se do fronty hlášení jako `r24.suspect` (věta, zakázka, jazyk)
 *    a do výpisu přibude řádek ℹ.
 */
import { tr } from "../i18n";
import type { JobFacts } from "../w25r24x/turn-facts";
import type { Truth } from "../w25r24y/turn-claims";
import { queueSuspects, R24_SUSPECT } from "./suspect-report";
import { factLevels, structLevels, type Levels } from "./turn-levels";
import { assertionLevelsY as assertionLevelsO } from "../w25r24y16/turn-y16"; // kolo 16b (r24y): nad vrstvou kola 15 (w25r24o/turn-o.ts) // kolo 15 (r24x): činnost mimo MNCAD i na HOTOVO, tvrzení navíc, zápory

type TurnIn = { env: Record<string, string | undefined>; version: string; dir: string; answer: string; before: string; none: boolean };

const parts = (i: TurnIn): { where: "before" | "answer"; text: string }[] =>
  [
    { where: "before" as const, text: i.before },
    ...(i.none ? [{ where: "answer" as const, text: i.answer }] : []),
  ].filter((x) => x.text.trim());

/** nahlásí podezření (neblokuje) a připíše řádek ℹ */
async function report(i: TurnIn, sus: { where: "before" | "answer"; s: string[] }[], lines: string[]): Promise<void> {
  const total = sus.reduce((a, x) => a + x.s.length, 0);
  if (!total) return;
  let queued = 0;
  let off = false;
  for (const x of sus) {
    if (!x.s.length) continue;
    const r = await queueSuspects({ env: i.env, version: i.version, dir: i.dir, sentences: x.s, where: x.where });
    if (r === null) off = true;
    else queued += r.queued;
  }
  lines.push(
    off
      ? tr("ℹ {0}: {1} vět(a) tahu možná tvrdí hotovo / odesláno / ověřeno (nižší jistota, neblokuje) – automatické hlášení je vypnuté, nahlaste ručně: mncad report \"{0}\"", R24_SUSPECT, total)
      : tr("ℹ {0}: {1} vět(a) tahu možná tvrdí hotovo / odesláno / ověřeno (nižší jistota, neblokuje) – zařazeno k týdennímu ladění detektoru: {2} nových hlášení", R24_SUSPECT, total, queued),
  );
}

/** volná tvrzení a čísla / materiál po úrovních; vrací citace k bloku */
export async function levelCheck(i: TurnIn, hotovo: boolean, facts: JobFacts | null, lines: string[]): Promise<{ claims: string[]; nums: string[] }> {
  const claims: string[] = [];
  const nums: string[] = [];
  const sus: { where: "before" | "answer"; s: string[] }[] = [];
  for (const p of parts(i)) {
    const a: Levels = assertionLevelsO(p.text, hotovo);
    const f = factLevels(p.text, facts);
    claims.push(...a.block);
    nums.push(...f.block);
    sus.push({ where: p.where, s: [...new Set([...a.suspect, ...f.suspect])] });
  }
  await report(i, sus, lines);
  return { claims: [...new Set(claims)], nums: [...new Set(nums)] };
}

/** strukturní tvrzení stavu / shody / původu po úrovních; vrací citace k bloku */
export async function structCheck(i: TurnIn, truth: Truth | null, lines: string[]): Promise<string[]> {
  const bad: string[] = [];
  const sus: { where: "before" | "answer"; s: string[] }[] = [];
  for (const p of parts(i)) {
    const l = structLevels(p.text, truth);
    bad.push(...l.block);
    sus.push({ where: p.where, s: l.suspect });
  }
  await report(i, sus, lines);
  return [...new Set(bad)];
}
