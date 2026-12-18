/**
 * Vlna 25 kolo 16b (A21, stopa a21n – ověření kola 15, kap. 3): VĚTA SE SLOVEM ZMĚNY, ALE BEZ ROZPOZNANÉ HODNOTY, NESMÍ
 * DÁT HOTOVO.
 *
 * „Make the plate three quarters as wide.“ a „Bohrung 20 % kleiner.“ dřív prošly s nezměněným modelem jako HOTOVO: věta
 * měla slovo změny, ale žádný vzor z ní nepřečetl hodnotu – kontrola tedy porovnala model s původním zadáním. Pojistky
 * kol 11–15 hlídají věty s nepřečteným rozměrem (brief-unread.ts) a věty bez čísla (brief-cue.ts, brief-vague.ts); „%“
 * a slova „wide / kleiner / bigger“ jimi propadla. Teď obecně: část věty (zadání i doplňku), ve které obecný parser
 * (change-grammar.ts) pozná slovo změny a předmět (díra, deska, rozměr), ale ne hodnotu, a ze které nic nepřečetl ani
 * žádný dřívější vzor, je otevřený bod K POTVRZENÍ s doslovnou citací věty (R23). Nikdy NESHODA (nejasná věta neblokuje).
 * Čisté funkce; napojení jedním řádkem v w25gui/brief-op.ts.
 */
import { tr } from "../i18n";
import type { BriefVerdict } from "../w25gui/brief-check";
import { briefNormalize } from "../w25a21d/brief-normalize";
import { briefChanges } from "../w25a21/brief-change";
import { setChanges } from "../w25a21f/brief-set";
import { moveChanges } from "../w25a21g/brief-general";
import { holeDrops } from "../w25a21h/brief-drop";
import { parseSentence } from "./change-grammar";

const SENT = /(?<=[.!?])\s+(?=\S)|\n+/u;

/** věty zadání s otevřenou změnou (slovo změny bez hodnoty), které nepřečetl žádný vzor */
export function openChangeSentences(briefs: readonly string[]): string[] {
  const out: string[] = [];
  briefs.forEach((t, i) => {
    for (const s0 of t.split(SENT)) {
      const s = s0.trim();
      const p = s ? parseSentence(s) : null;
      if (!p || !p.open.length) continue;
      // dřívější vzor z věty něco přečetl (změna z → na, „X bude N“, posun, vypuštění) – nejasnost hlídá on
      const n = briefNormalize(s, briefs.slice(0, i)).text;
      if (p.changes.length === 0 && (briefChanges(n).length || setChanges(n).length || moveChanges(n).length || holeDrops(n).length)) continue;
      if (!out.includes(s)) out.push(s);
    }
  });
  return out;
}

/** otevřené body K POTVRZENÍ do verdiktu A21 – věta, kterou už cituje jiný otevřený bod, jen jednou */
export function openChangeVerdict(v: BriefVerdict, briefs: readonly string[]): void {
  for (const s of openChangeSentences(briefs)) {
    if (v.open.some((o) => o.includes(s))) continue;
    v.open.push(tr("K POTVRZENÍ (A21): věta zadání má slovo změny, ale MNCAD z ní nepozná hodnotu – „{0}“; o kolik / na kolik se má rozměr změnit, potvrď u uživatele (R23), nebo zadání zapiš s hodnotou", s));
    v.pending += 1;
  }
}
