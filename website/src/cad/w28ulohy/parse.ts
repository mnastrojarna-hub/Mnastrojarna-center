/** `výpočty` · `výpočty přepočítat [u2 | vše]` · `výpočty smazat u2 | vše` (AU28-15); null = jiný příkaz */
import { tr } from "../i18n";

export type CalcsCmd = { do: "list" | "rerun" | "delete"; /** id úlohy; chybí = všechny */ id?: string };

const HEAD = /^(?:výpočty|vypocty|calculations|berechnungen)(?=\s|$)/i;
const RERUN = /^(?:přepočítat|prepocitat|spočítat|znovu|rerun|recalculate|neu|neuberechnen)$/i;
const DELETE = /^(?:smazat|delete|löschen)$/i;
const LIST = /^(?:seznam|stav|list|status|liste)$/i;
const ALL = /^(?:vše|vse|všechny|all|alle|alles)$/i;

export function parseCalcsLine(line: string): CalcsCmd | null {
  const t = line.trim();
  if (!HEAD.test(t)) return null;
  const w = t.split(/\s+/).slice(1);
  const usage = () => new Error(tr("výpočty: čekám „výpočty“, „výpočty přepočítat u2“, „výpočty přepočítat vše“ nebo „výpočty smazat u2“"));
  if (!w.length || (w.length === 1 && LIST.test(w[0]))) return { do: "list" };
  const what = RERUN.test(w[0]) ? "rerun" : DELETE.test(w[0]) ? "delete" : null;
  if (!what || w.length > 2) throw usage();
  const id = w[1] === undefined || ALL.test(w[1]) ? undefined : /^(?:u)?[1-9]\d*$/i.test(w[1]) ? `u${w[1].replace(/^u/i, "")}` : null;
  if (id === null || (what === "delete" && w[1] === undefined)) throw usage();
  return { do: what, ...(id ? { id } : {}) };
}

export const CALCS_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  {
    cmd: "výpočty",
    en: "calculations",
    de: "berechnungen",
    desc: tr("úlohy výpočtu uložené s modelem (pevnost, teplo, proudění, obvody a další): výsledek a jestli platí pro současný model; každý povedený výpočet se ukládá sám"),
  },
  {
    cmd: "výpočty přepočítat u2 | vše",
    en: "calculations rerun u2 | all",
    de: "berechnungen neu u2 | alle",
    desc: tr("uložené zadání spočítá znovu na současném modelu; přečíslovaná plocha výpočet zastaví"),
  },
  {
    cmd: "výpočty smazat u2 | vše",
    en: "calculations delete u2 | all",
    de: "berechnungen löschen u2 | alle",
    desc: tr("smaže uloženou úlohu výpočtu, model nemění"),
  },
];
