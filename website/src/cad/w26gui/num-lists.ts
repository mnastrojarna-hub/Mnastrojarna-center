/**
 * Noční oprava 24. 12. (stopa gui, M26-04): pole, která vzorec dřív neuměla, protože nečtou jedno číslo.
 *
 *  - funkční rozměry Chytrých kót: seznam hodnot „26,5; 74,175“ – každá položka smí být vzorec (`53/2; 2*37`),
 *  - číslo plochy v řezu: „3“, „F3“ i vzorec (`2+1`, `F(2+1)`),
 *  - číselná pole formuláře hlášení CADu (celé číslo v mezích).
 * Chyba se vrací jako text hlášky – volající ji ukáže u pole a zadání v poli nechá (nic se tiše nezahodí; dřív seznam
 * funkčních rozměrů neplatnou položku mlčky vypustil).
 */
import { tr } from "../i18n";
import { evalNumText, fmtNum, plainNumber, type NumEval } from "../w25gui18/num-expr";

export type ListEval = { ok: true; list: number[] } | { ok: false; error: string };

const positive = (v: number) => (v > 0 ? null : tr("Funkční rozměr musí být kladný (zadáno {0}).", fmtNum(v)));

/**
 * Seznam funkčních rozměrů. Položky odděluje středník (čárka je desetinná); bez středníku je text jedna položka, a když
 * jako vzorec nedává smysl, čísla oddělená mezerou („26,5 74,175“ – dřívější zápis). Prázdný text = prázdný seznam.
 */
export function parseFunctionalList(text: string, scope: Record<string, number> = {}): ListEval {
  const t = text.trim();
  if (!t) return { ok: true, list: [] };
  let parts = t.split(";").map((p) => p.trim()).filter(Boolean);
  if (parts.length === 1 && plainNumber(parts[0]) === null && !evalNumText(parts[0], scope).ok) {
    const bySpace = t.split(/\s+/).filter(Boolean);
    if (bySpace.length > 1 && bySpace.every((p) => plainNumber(p) !== null)) parts = bySpace;
  }
  const list: number[] = [];
  for (const p of parts) {
    const r = evalNumText(p, scope, { check: positive });
    if (!r.ok) return { ok: false, error: parts.length > 1 ? tr("Položka „{0}“: {1}", p, r.error) : r.error };
    list.push(Math.round(r.value * 1e6) / 1e6);
  }
  return { ok: true, list };
}

/** Číslo plochy 1…`count`: „3“, „F3“, „f3“ i vzorec („2+1“, „F(2+1)“). Mimo rozsah / necelé = hláška s rozsahem. */
export function faceNoOf(text: string, count: number, scope: Record<string, number> = {}): NumEval {
  const range = tr("Zadejte číslo plochy 1–{0}.", count);
  const t = text.trim().replace(/^F\s*(?=[\d(+-])/i, "");
  if (!t) return { ok: false, error: range };
  const r = evalNumText(t, scope);
  if (!r.ok) return r;
  const n = Math.round(r.value * 1e9) / 1e9;
  if (!Number.isInteger(n) || n < 1 || n > count) return { ok: false, error: range };
  return { ok: true, value: n };
}

/** Celé číslo formuláře hlášení v mezích `min`…`max` (číslo kroku, doba v ms) – číslo i vzorec. */
export function issueNumber(text: string, min: number, max: number): NumEval {
  return evalNumText(text, {}, { integer: true, min, max });
}
