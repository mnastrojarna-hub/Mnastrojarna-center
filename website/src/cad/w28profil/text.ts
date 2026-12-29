/**
 * OP28-05: výběr křivek a dopojení skici textem – `vysunout 20 křivky e1 e2`, `rotovat osa X křivky e3`, `dopojit`.
 */
import { tr } from "../i18n";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const CURVES = new Set(["krivky", "krivka", "krivek", "curves", "curve", "kurven", "kurve"]);
const JOIN = new Set(["dopojit", "dopojeni", "joinprofile", "profilschließen", "profilschliessen"]);
const ID = /^e\d+[a-z]*$/i;

/** Vyjme `křivky e1 e2, e3` z řádku; ostatní slova vrátí beze změny. */
export function takeCurves(tokens: string[]): { rest: string[]; curves?: string[] } {
  const i = tokens.findIndex((t) => CURVES.has(fold(t)));
  if (i < 0) return { rest: tokens };
  const ids: string[] = [];
  let j = i + 1;
  for (; j < tokens.length; j++) {
    const part = tokens[j].split(",").filter(Boolean);
    if (part.length && !part.every((p) => ID.test(p))) break;
    ids.push(...part);
  }
  if (!ids.length) throw new Error(tr("„{0}“ potřebuje id křivek skici: vysunout 20 křivky e1 e2", tokens[i]));
  return { rest: [...tokens.slice(0, i), ...tokens.slice(j)], curves: [...new Set(ids)] };
}

/** `dopojit [skicu]`, `vazba dopojit` – automatické dopojení neuzavřených míst skici. */
export function isJoinLine(line: string): boolean {
  const t = line.trim().split(/\s+/).map(fold);
  return JOIN.has(t[0]) || (t.length > 1 && JOIN.has(t[1]) && ["vazba", "constraint", "bedingung"].includes(t[0]));
}
