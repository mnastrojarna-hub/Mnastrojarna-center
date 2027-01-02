/** ZV28-08: zápis příkazu `ukázat chybu [N]` (bez kreslení – načítá se s rozborem textu). */
import { tr } from "../i18n";

export type ShowCmd = { no?: number };
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const VERB = new Set(["ukazat", "ukaz", "show", "zeigen", "zeige"]);
const NOUN = new Set(["chybu", "chyby", "error", "errors", "fehler"]);

/** null = jiný příkaz */
export function parseShowLine(line: string): ShowCmd | null {
  const w = line.trim().split(/\s+/);
  const usage = () => new Error(tr("ukázat chybu [číslo místa], např. ukázat chybu 2"));
  if (w.length === 1 && VERB.has(fold(w[0]))) throw usage(); // nedopsaný příkaz: ukázat zápis, ne „neznámý příkaz“
  if (w.length < 2 || !VERB.has(fold(w[0])) || !NOUN.has(fold(w[1]))) return null;
  if (w.length === 2) return {};
  const no = Number(w[2]);
  if (w.length > 3 || !Number.isInteger(no) || no < 1) throw usage();
  return { no };
}
export const SHOW_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  { cmd: "ukázat chybu [2]", en: "show error [2]", de: "zeigen fehler [2]", desc: tr("místa chyb a upozornění běhu: souřadnice v modelu nebo na listu a obrázek s červeným kroužkem; s číslem jen to jedno místo") },
];
