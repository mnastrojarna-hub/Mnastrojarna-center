/**
 * Vlna 25 kolo 12 (stopa r24x): napojení kontroly volných tvrzení (turn-assertions.ts) a čísel / materiálu (turn-facts.ts)
 * na kontrolu tahu háku Stop (w25r24y/turn-gate.ts `claimCheck`).
 *
 * Stav zakázky „v té chvíli“ = poslední PODEPSANÁ předávací zpráva deníku předání, která není zastaralá (po předání se
 * nezměnil model). Bez předání nebo se zastaralou zprávou zakázka HOTOVO není. Nález = řádek ✗, hlášení `kit.answer-claim`
 * (bez textu – jen druh a počet) a citace do `claims` v JSON (hák Stop zablokuje, uživatel text už viděl).
 */
import { tr } from "../i18n";
import { queueGateIssue } from "../w25r24m/answer-gate";
import { latestHandover } from "../w25r24m/handover-seal";
import { ANSWER_CLAIM, truthOfMessage, type StateKind } from "../w25r24y/turn-claims";
import { readFacts } from "./turn-facts";

type TurnIn = { env: Record<string, string | undefined>; version: string; dir: string; answer: string; before: string; none: boolean };

/** stav zakázky teď (null = bez platného předání nebo zpráva zastaralá) */
export function stateNow(dir: string): StateKind | null {
  const v = latestHandover(dir);
  if (!v.ok || v.stale) return null;
  return truthOfMessage(v.entry.text).state;
}

const STATE_LABEL = (s: StateKind | null): string => (s === "hotovo" ? tr("HOTOVO") : s === "k-potvrzeni" ? tr("K POTVRZENÍ") : s === "blokovano" ? tr("BLOKOVÁNO") : tr("bez platného předání"));

/** volná tvrzení a čísla v textech tahu; vrací citace nálezů (prázdné = nic) */
export async function assertionCheck(i: TurnIn, lines: string[]): Promise<string[]> {
  const texts = [i.before, ...(i.none ? [i.answer] : [])].filter((t) => t.trim());
  if (!texts.length) return [];
  const state = stateNow(i.dir);
  const facts = readFacts(i.dir);
  // kolo 14 (r24v): dvě úrovně – blok jen při vysoké jistotě, podezření se nahlásí (r24.suspect) a neblokuje
  const lv = await (await import("../w25r24v/turn-check-v")).levelCheck(i, state === "hotovo", facts, lines);
  const claims = lv.claims;
  const nums = lv.nums;
  if (claims.length) {
    lines.push(tr("✗ text agenta v tomto tahu tvrdí dokončení, ověření, odeslání nebo schválení, ale zakázka teď není HOTOVO (stav: {0}) – tvrdit to smí jen předání MNCADu (R24): {1}", STATE_LABEL(state), claims.slice(0, 3).map((c) => `„${c}“`).join(" · ")));
    lines.push(`ℹ ${await queueGateIssue({ env: i.env, version: i.version, dir: i.dir, code: ANSWER_CLAIM, why: "false-assertion", extra: `claims ${claims.length} state ${state ?? "none"}`, sentences: await (await import("../w25hlas16/gate-detail")).sentencesFor(texts, claims) })}`); // kolo 16 (hlas, HL16-7)
  }
  if (nums.length) {
    lines.push(
      facts
        ? tr("✗ text agenta v tomto tahu uvádí objem, hmotnost nebo materiál, které se neshodují s tím, co MNCAD u zakázky změřil (R24): {0}", nums.slice(0, 3).join(" · "))
        : tr("✗ text agenta v tomto tahu uvádí objem, hmotnost nebo materiál, ale MNCAD u zakázky zatím nic nezměřil – uveď jen údaje z protokolu (R24): {0}", nums.slice(0, 3).join(" · ")),
    );
    lines.push(`ℹ ${await queueGateIssue({ env: i.env, version: i.version, dir: i.dir, code: ANSWER_CLAIM, why: "false-fact", extra: `facts ${nums.length}`, sentences: await (await import("../w25hlas16/gate-detail")).sentencesFor(texts, nums) })}`); // kolo 16 (hlas, HL16-7)
  }
  return [...claims, ...nums].slice(0, 8);
}
