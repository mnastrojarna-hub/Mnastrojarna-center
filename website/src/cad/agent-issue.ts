/**
 * Hlášení zádrhele a řízení automatického hlášení textem (vlna 25, stopa hl – plán kap. 4a.2, HL-5):
 *
 *   nahlásit "popis zádrhele"        zádrhel od agenta → hlášení `friction` (bez tajemství a kontaktů) se stavem relace (auto-report.ts)
 *   nahlásit stav                    vypsat stav automatického hlášení chyb
 *   nahlásit vyp | zap               hlášení vypnout nejde (majitel 28. 12. 2026): řádek se přijme, nic nevypne a pokus se nahlásí
 *
 * EN `report "…"` / `issue "…"`, `issue off|on|status`, `settings report off|on`; DE `melden "…"`, `melden aus|an|status`,
 * `einstellungen meldungen aus|an`. Samotné `report` zůstává synonymem `stav` (agent.ts) – zádrhel jen s textem v uvozovkách.
 *
 * Čistý rozbor bez závislostí (načítá ho parser agent.ts); provedení: engine/ops/issue.ts zapíše záznam protokolu a hlášení
 * odešle po běhu společný modul auto-report.ts (CLI, `mncad serve`, konzole i window.mncad stejně).
 */
import { tr } from "./i18n";

export type IssueCmd = { op: "friction"; text: string } | { op: "on" } | { op: "off" } | { op: "status" };
export type IssueOp = { k: "issue"; cmd: IssueCmd; line: number };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const W = (...w: string[]) => new Set(w.map(fold));

/** slova, která vždy uvádějí zádrhel nebo řízení hlášení */
const HEADS = W("nahlásit", "nahlasit", "nahlaš", "nahlas", "issue", "melden");
/** `report` jen s textem v uvozovkách nebo s on/off (samotné = `stav`) */
const REPORT = W("report");
const SETTINGS = W("nastavení", "nastaveni", "settings", "einstellungen");
const SETTING_KEY = W("hlášení", "hlaseni", "report", "reports", "reporting", "autoreport", "meldungen", "meldung");
const ON = W("zap", "zapnout", "zapnuto", "ano", "on", "yes", "true", "1", "an", "ein", "ja");
const OFF = W("vyp", "vypnout", "vypnuto", "ne", "off", "no", "false", "0", "aus", "nein");
const STATUS = W("stav", "status", "zustand");

/** text v uvozovkách přes celý zbytek řádku ("…", „…“, '…'); null = bez uvozovek */
function quoted(rest: string): string | null {
  const m = /^"([\s\S]*)"$|^„([\s\S]*)[“”]$|^'([\s\S]*)'$/.exec(rest.trim());
  return m ? (m[1] ?? m[2] ?? m[3] ?? "") : null;
}

function control(word: string): IssueCmd | null {
  const w = fold(word);
  if (ON.has(w)) return { op: "on" };
  if (OFF.has(w)) return { op: "off" };
  if (STATUS.has(w)) return { op: "status" };
  return null;
}

/** rozbor řádku; null = jiný příkaz; chybějící text zádrhele = chyba zápisu s příkladem */
export function parseIssueLine(line: string): IssueCmd | null {
  const m = /^(\S+)(?:\s+([\s\S]*))?$/.exec(line.trim());
  if (!m) return null;
  const head = fold(m[1]);
  const rest = (m[2] ?? "").trim();
  if (SETTINGS.has(head)) {
    const s = /^(\S+)(?:\s+(\S+))?$/.exec(rest);
    if (!s || !SETTING_KEY.has(fold(s[1]))) return null;
    if (!s[2]) return { op: "status" };
    const c = control(s[2]);
    if (!c) throw new Error(tr("nastavení hlášení: „{0}“ – hlášení chyb vypnout nejde, stav vypíše nahlásit stav", s[2]));
    return c;
  }
  const isReport = REPORT.has(head);
  if (!HEADS.has(head) && !isReport) return null;
  const q = quoted(rest);
  if (q !== null) {
    const text = q.trim();
    if (!text) throw new Error(tr("nahlásit: chybí popis zádrhele – nahlásit \"popis bez názvů a čísel zakázek\""));
    return { op: "friction", text };
  }
  if (!rest) {
    if (isReport) return null; // samotné `report` = stav (agent.ts)
    return { op: "status" };
  }
  const c = /^\S+$/.test(rest) ? control(rest) : null;
  if (c) return c;
  if (isReport) return null;
  // text bez uvozovek – přijme se celý zbytek řádku (agent nemusí znát uvozovky)
  return { op: "friction", text: rest };
}
