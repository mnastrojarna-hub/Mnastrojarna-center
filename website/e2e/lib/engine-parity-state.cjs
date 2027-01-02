// Vlna 25 kolo 14 (stab): stavové řádky za protokolem `window.mcad.run` v paritě korpusu (e2e cad-engine-parity).
//
// Zlaté snímky korpusu jsou OBSAH protokolu konzole (`formatConsole`, smyčka před vlnou 25). Od vlny 25 `window.mcad.run`
// (runReport → `withHeader`) připojí za obsah hlavičku stavu – řádek J (verdikty), řádek P (další krok), nejvýš 6 řádků
// `? kód rada → kapitola` – a za ni patičku automatického hlášení v prohlížeči bez příjmu (`ℹ ve frontě neodeslaných
// hlášení: N (automated browser)`). Node (parity.test.ts) volá runScript bez hlavičky, proto je zlaté snímky nemají
// a e2e padalo na 01-part-basic, 02-json-doc, 44-help-search.
//
// Řešení: stavový blok se z KONCE výstupu běhu oddělí, obsah se porovná se zlatým snímkem beze změny (nic se nemaskuje
// uvnitř obsahu) a blok se zkontroluje zvlášť – přesně jeden řádek J podle gramatiky návodu (agent-guide „J job=…“),
// přesně jeden P hned za ním, `?` jen za P (nejvýš 6) a patička hlášení jen jako poslední. Rozbitý / chybějící blok = FAIL.
'use strict';

const J_LINE = /^J job=\S+ verified=[01] open=\d+ missing=\d+ cmd=(ok|fail|stop) solid=(valid|invalid|unchecked|none) origin=(native|imported|undetermined) export=(ok|fail|unchecked|none) link=(verified|broken|unverified|none) rev=\S+( physics=\w+)?( dims=mismatch)?( brief=changed:\d+)?$/;
const P_LINE = /^P \S.*$/;
const ADVICE_LINE = /^\? [a-z0-9]+(?:[.-][a-z0-9]+)* \S.* → \S.*$/;
/** patička automatického hlášení v prohlížeči bez příjmu (cs / en / de, auto-report.ts) */
const QUEUE_LINE = /^ℹ (ve frontě neodeslaných hlášení|unsent reports in queue|nicht gesendete Meldungen in der Warteschlange): \d+( \([^)]*\))?$/;
/**
 * všechny řádky patičky hlášení (`AutoOutcome.lines`, auto-report.ts – cs / en / de): fronta, odesláno, selhání, první
 * oznámení, stav hlášení, kit.report-disabled a v přísném běhu `NEHLÁŠENO: n` (kolo 14: 58b-drawing-export-findings)
 */
const FOOTER_LINE = new RegExp(
  [
    QUEUE_LINE.source,
    /^ℹ (odesláno hlášení|report sent|Meldung gesendet): \d+$/.source,
    /^ℹ (automatické hlášení selhalo|automatic report failed|automatische Meldung fehlgeschlagen): .+$/.source,
    /^ℹ MCAD (odeslal|sent|hat) .+$/.source,
    /^(automatické hlášení|automatic reporting|automatische Meldung): .+ · .+$/.source,
    /^⚠ kit\.report-disabled: .+$/.source,
    /^(NEHLÁŠENO|UNREPORTED|NICHT GEMELDET): \d+ – .+$/.source,
  ].join('|'),
);
const FOOTER_MAX = 6;
const ADVICE_MAX = 6;

/**
 * Výstup jednoho běhu → { content, state, problems }. `state` = oddělené řádky od konce (J, P, ?, patička), `problems` =
 * porušení tvaru bloku (prázdné = v pořádku). Řádky J/P/? uprostřed obsahu (např. vypsaná nápověda) se neoddělují.
 */
function splitState(out) {
  const lines = String(out).replace(/\r\n/g, '\n').replace(/\s+$/, '').split('\n');
  let k = lines.length;
  while (k > 0 && FOOTER_LINE.test(lines[k - 1])) k--;
  const queue = lines.slice(k);
  let a = k;
  while (a > 0 && ADVICE_LINE.test(lines[a - 1])) a--;
  const advice = lines.slice(a, k);
  const problems = [];
  if (queue.length > FOOTER_MAX) problems.push(`patička hlášení ${queue.length} řádků > ${FOOTER_MAX}`);
  if (queue.filter((l) => QUEUE_LINE.test(l)).length > 1) problems.push('řádek fronty hlášení víckrát');
  if (advice.length > ADVICE_MAX) problems.push(`řádků rady ? ${advice.length} > ${ADVICE_MAX}`);
  const p = a - 1;
  const j = a - 2;
  if (p < 0 || !P_LINE.test(lines[p])) problems.push(`chybí řádek P před radou (je: ${JSON.stringify(lines[p] ?? '')})`);
  if (j < 0 || !J_LINE.test(lines[j])) problems.push(`chybí řádek J podle gramatiky (je: ${JSON.stringify(lines[j] ?? '')})`);
  const start = problems.length ? k : j;
  const content = lines.slice(0, start);
  if (content.some((l) => J_LINE.test(l))) problems.push('řádek J uvnitř obsahu (hlavička víckrát)');
  return { content: content.join('\n'), state: lines.slice(start), problems };
}

module.exports = { splitState, J_LINE, P_LINE, ADVICE_LINE, QUEUE_LINE, FOOTER_LINE, ADVICE_MAX, FOOTER_MAX };
