// Vlna 25 kolo 14 (stab, bod 3): zlaté snímky parity pro cestu `runReport` (window.mncad.run, CLI, HTTP).
//
// Zlaté snímky korpusu (`__corpus__/golden`) jsou protokol `runScript` (Node, parity.test.ts). Prohlížeč od vlny 25 volá
// `window.mncad.run` → `runReport`, který na KONCI každého běhu sestaví souhrny dokumentů (řádky D): zastaralý výsledek
// kolizí sestavy se pro konečný stav přepočítá (engine/run-summary.ts, ℹ clash.rechecked – záměr: D, Σ i --strict
// odpovídají odevzdávané sestavě) a uloží. Další běh pak v řádku `Kolize:` ukáže tuto novější kontrolu (např. po `zpět`
// „1 – skutečné 1 … NEPLATÍ“ místo platné starší „žádný průnik“). Je to zamýšlené chování cesty runReport, ne chyba
// prohlížeče – v Node dá runReport přesně totéž (w25stab/parity-report.test.ts).
//
// Pro skripty, kde se to projeví, je zlatý snímek cesty runReport v `__corpus__/golden-report/<název>.txt` (zapisuje ho
// Node: REPORT_UPDATE=1). Smí se od `golden` lišit JEN řádky `Kolize:` (hlídá `reportDeltaOk` v testu Node); e2e porovná
// prohlížeč s ním PŘESNĚ stejně jako ostatní skripty se `golden`.
'use strict';

const fs = require('fs');
const path = require('path');
const P = require('./engine-parity.cjs');

const REPORT_GOLDEN_DIR = path.join(P.CORPUS_DIR, 'golden-report');
/** jediný řádek, kterým se smí lišit cesta runReport od runScript: stav kolizí sestavy */
const RECHECK_LINE = /^Kolize: /;

const reportGoldenPath = (name) => path.join(REPORT_GOLDEN_DIR, name + '.txt');
const readReportGolden = (name) => (fs.existsSync(reportGoldenPath(name)) ? fs.readFileSync(reportGoldenPath(name), 'utf8').replace(/\s+$/, '') : null);
function writeReportGolden(name, text) {
  fs.mkdirSync(REPORT_GOLDEN_DIR, { recursive: true });
  fs.writeFileSync(reportGoldenPath(name), text.replace(/\s+$/, '') + '\n');
}
const listReportGoldens = () => (fs.existsSync(REPORT_GOLDEN_DIR) ? fs.readdirSync(REPORT_GOLDEN_DIR).filter((f) => f.endsWith('.txt')).map((f) => f.replace(/\.txt$/, '')).sort() : []);

/**
 * `golden` (runScript) × `report` (runReport): liší se aspoň jedním řádkem a každý blok rozdílu má stejně řádků `-` a `+`,
 * všechny `Kolize: …` → { ok, changed, text }.
 */
function reportDeltaOk(golden, report) {
  const d = P.diffLines(golden, report);
  const bad = [];
  let changed = 0;
  for (let k = 0; k < d.length; ) {
    if (d[k].op === '=') {
      k++;
      continue;
    }
    const block = [];
    while (k < d.length && d[k].op !== '=') block.push(d[k++]);
    const minus = block.filter((x) => x.op === '-');
    const plus = block.filter((x) => x.op === '+');
    if (minus.length === plus.length && minus.every((x) => RECHECK_LINE.test(x.a)) && plus.every((x) => RECHECK_LINE.test(x.b))) changed += minus.length;
    else bad.push(...block.map((x) => (x.op === '-' ? `  - ${x.a}` : `  + ${x.b}`)));
  }
  return { ok: bad.length === 0 && changed > 0, changed, text: bad.slice(0, 12).join('\n') };
}

module.exports = { REPORT_GOLDEN_DIR, RECHECK_LINE, readReportGolden, writeReportGolden, listReportGoldens, reportDeltaOk };
