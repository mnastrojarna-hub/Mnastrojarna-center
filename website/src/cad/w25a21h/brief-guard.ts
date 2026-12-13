/**
 * Vlna 25 kolo 11 (A21, stopa a21h): dvě pojistky verdiktu A21 v `předat` (napojení jedním řádkem v w25gui/brief-op.ts).
 *
 *  1) NEPŘEČTENÁ VĚTA ZADÁNÍ (brief-unread.ts): věta s rozměrem, kterou kontrola nepřiřadila k žádnému údaji ani nevyřadila
 *     jako nepodstatnou → K POTVRZENÍ s výpisem věty (R23). Neznámá formulace tak nikdy neskončí tiše HOTOVO.
 *  2) PŘEPIS ZADÁNÍ (ověření kola 10): druhé a další `zadání` v téže zakázce, které mění hodnoty proti dřívějšímu, dřív dalo
 *     jen ⚠ `kit.brief-changed` a HOTOVO – agent si tak mohl zadání přizpůsobit modelu. Teď K POTVRZENÍ s otevřeným bodem
 *     „změnu zadání potvrdí zákazník“. Pokyn změny uvnitř JEDNOHO zadání (T05 „zvětšit z Ø40 na Ø42“) zůstává HOTOVO.
 */
import { tr } from "../i18n";
import type { BriefVerdict } from "../w25gui/brief-check";
import type { BriefChangeLog } from "../w25a21g/brief-diff";
import { unreadSentences } from "./brief-unread";

const fmt = (n: number) => String(Math.round(n * 1e4) / 1e4).replace(".", ",");

export function guardVerdict(v: BriefVerdict, i: { briefs: readonly string[]; realized: readonly number[]; log: BriefChangeLog | null }): void {
  if (!i.briefs.length) return;
  for (const u of unreadSentences(i.briefs, i.realized)) {
    v.open.push(tr("K POTVRZENÍ (A21): věta zadání nepřečtena – „{0}“: rozměr {1} MNCAD nepřiřadil k žádnému údaji modelu; potvrď význam u uživatele (R23), nebo zadání zapiš tak, aby šlo přečíst", u.text, u.nums.map(fmt).join(", ")));
    v.pending += 1;
  }
  for (const l of i.log?.later ?? []) {
    v.open.push(tr("K POTVRZENÍ (A21): zadání č. {0} přepsalo dřívější zadání ({1}) – změnu zadání potvrdí zákazník; agent ji sám potvrdit nesmí", l.n, l.items.join("; ")));
    v.pending += 1;
  }
}
