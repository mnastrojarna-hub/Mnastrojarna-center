/**
 * Vlna 25 kolo 10 (stopa r24z): část kontroly háku Stop (`mncad odpoved --stop`) nad CELÝM tahem agenta.
 *
 *  - V9-2: hák předá texty asistenta dřív v tahu (od poslední skutečné zprávy uživatele, ne výsledků nástrojů) v `--before F`;
 *    projdou detektorem žádostí (w25r24z/agent-text.ts) – nález = hlášení `kit.answer-request` a `requests` v JSON (hák
 *    zablokuje, uživatel ten text už viděl);
 *  - V9-1: v zakázce bez předání projde detektorem i poslední odpověď;
 *  - V9-1 / V9-5: `--final` = pojistka háku Stop (pokusy vyčerpány) – hlášení `kit.stop-without-handover` (bez předání)
 *    nebo `kit.answer-mismatch` · fuse (odpověď se zprávou nesouhlasí) se zařadí do fronty a HNED odešle.
 *
 * Hlášení nenesou text odpovědi (jen druh a počty) – jako ostatní hlášení kontroly předání (w25r24m/answer-gate.ts).
 */
import { tr } from "../i18n";
import { ANSWER_MISMATCH, queueGateIssue } from "../w25r24m/answer-gate";
import { agentRequests } from "./agent-text";

export const ANSWER_REQUEST = "kit.answer-request";
export const STOP_WITHOUT_HANDOVER = "kit.stop-without-handover";

export type TurnInput = { env: Record<string, string | undefined>; version: string; dir: string; answer: string; before: string; none: boolean; final: boolean };
export type TurnResult = { lines: string[]; json: { requests?: string[]; requestsWhere?: "before" | "answer" | "both"; reported?: string; /** kolo 11 (r24y): nepravdivá tvrzení stavu / shody / původu */ claims?: string[] } };

export async function turnCheck(i: TurnInput): Promise<TurnResult> {
  const lines: string[] = [];
  const json: TurnResult["json"] = {};
  // kolo 11 (r24y): průběžný text smí popisovat vlastní činnost (1. osoba, průběh) – detektor místa „turn“
  const fromBefore = i.before.trim() ? agentRequests(i.before, "turn") : [];
  const fromAnswer = i.none && i.answer.trim() ? agentRequests(i.answer, "turn") : [];
  const requests = [...new Set([...fromBefore, ...fromAnswer])];
  if (requests.length) {
    json.requests = requests.slice(0, 8);
    json.requestsWhere = fromBefore.length && fromAnswer.length ? "both" : fromBefore.length ? "before" : "answer";
    lines.push(tr("✗ text agenta v tomto tahu žádá uživatele o kontrolu nebo přenáší odpovědnost (R24): {0}", requests.slice(0, 3).join(" · ")));
    lines.push(`ℹ ${await queueGateIssue({ env: i.env, version: i.version, dir: i.dir, code: ANSWER_REQUEST, why: i.none ? "no-handover" : "earlier-text", extra: `hits ${requests.length} where ${json.requestsWhere}` })}`);
  }
  // kolo 11 (r24y, V10 1b): tvrzení stavu / shody / původu v textech tahu proti podepsanému deníku předání
  const claims = await (await import("../w25r24y/turn-gate")).claimCheck(i, lines);
  if (claims.length) json.claims = claims;
  if (i.final) {
    // kolo 11 (r24y, V10 1d): každé vypálení pojistky = nové hlášení (jinak by fronta stejný druh jen započítala)
    const fire = (await import("../w25r24y/turn-gate")).fireId();
    const line = i.none
      ? await queueGateIssue({ env: i.env, version: i.version, dir: i.dir, code: STOP_WITHOUT_HANDOVER, why: "fuse", extra: `requests ${requests.length} fire ${fire}` })
      : await queueGateIssue({ env: i.env, version: i.version, dir: i.dir, code: ANSWER_MISMATCH, why: "fuse", extra: `fire ${fire}` });
    json.reported = line;
    lines.push(`ℹ ${line}`);
  }
  return { lines, json };
}
