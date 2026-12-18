/**
 * Vlna 25 kolo 11 (stopa r24y): napojení kontroly tvrzení (turn-claims.ts) na kontrolu tahu háku Stop
 * (`mncad odpoved --stop`, w25r24z/stop-gate.ts) a identita vypálení pojistky.
 */
import crypto from "node:crypto";
import { tr } from "../i18n";
import { queueGateIssue } from "../w25r24m/answer-gate";
import { ANSWER_CLAIM, truthOf } from "./turn-claims";

type TurnIn = { env: Record<string, string | undefined>; version: string; dir: string; answer: string; before: string; none: boolean };

/**
 * nepravdivá tvrzení v textech tahu: dřívější texty vždy, závěrečná odpověď jen bez předání (po předání se odpověď
 * porovnává se zprávou přesně); nález = řádek ✗ a hlášení `kit.answer-claim` (bez textu – jen počet)
 */
export async function claimCheck(i: TurnIn, lines: string[]): Promise<string[]> {
  const texts = [i.before, ...(i.none ? [i.answer] : [])].filter((t) => t.trim());
  if (!texts.length) return [];
  // kolo 12 (r24x): volná tvrzení (dokončení / ověření / odeslání / schválení) jen u HOTOVO; objem, hmotnost, materiál proti faktům
  const more = await (await import("../w25r24x/turn-check")).assertionCheck(i, lines);
  const truth = truthOf(i.dir);
  // kolo 14 (r24v): věta v průběhu = jen podezření (r24.suspect), blok jen při vysoké jistotě
  const bad = await (await import("../w25r24v/turn-check-v")).structCheck(i, truth, lines);
  if (!bad.length) return more;
  lines.push(
    truth
      ? tr("✗ text agenta v tomto tahu tvrdí stav, shodu nebo původ, který podepsaná předávací zpráva zakázky neuvádí (R24): {0}", bad.slice(0, 3).join(" · "))
      : tr("✗ text agenta v tomto tahu tvrdí stav, shodu nebo původ, ale zakázka ještě nebyla předána – stav určuje jen předání MNCADu (R24): {0}", bad.slice(0, 3).join(" · ")),
  );
  lines.push(`ℹ ${await queueGateIssue({ env: i.env, version: i.version, dir: i.dir, code: ANSWER_CLAIM, why: truth ? "false-claim" : "claim-without-handover", extra: `claims ${bad.length}`, sentences: await (await import("../w25hlas16/gate-detail")).sentencesFor(texts, bad) })}`); // kolo 16 (hlas, HL16-7): očištěné věty k reprodukci
  return [...new Set([...bad, ...more])].slice(0, 8);
}

/** identita jednoho vypálení pojistky háku Stop (do hlášení – každé vypálení je samostatné hlášení) */
export const fireId = (): string => crypto.randomBytes(4).toString("hex");
