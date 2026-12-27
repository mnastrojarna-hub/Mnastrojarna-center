/**
 * MG27-11: text v uvozovkách je vždy text. Obecný rozbor voleb (`parseOpts`) uvozovky nezná, takže `text "L" … YZ` četl
 * „L“ jako volbu délka, zahodil ho a na díl vytlačil název roviny; `kvádr … název "D"` končilo chybou.
 *
 * Před rozborem se proto nápis příkazu `text` a hodnoty voleb `název` / `jako` nahradí zástupcem, který není číslo ani
 * klíčové slovo, a v hotových příkazech, chybách a varováních se vrátí. Ostatní slova v uvozovkách (rovina "XY",
 * osa "Osa 1") si dál čte jejich příkaz sám.
 */
import type { AgentOp } from "../agent";

const RE = /"([^"]*)"|„([^“]*)“|'([^']*)'|(\S+)/g;
const MARK = "\u0002";
const ONE = new RegExp(`${MARK}(\\d+)${MARK}`, "g");
/** příkazy, které celý zbytek řádku čtou jako název nebo mají vlastní čtení uvozovek */
const OWN = new Set(["new", "name", "insert", "library", "drawing", "motion"]);

export interface QuotedLine {
  line: string;
  restore: (s: string) => string;
  /** vrátí texty do hotového příkazu (na místě) */
  restoreOp: (op: AgentOp) => void;
}

export const isQuotedMark = (t: string) => t.startsWith(MARK);

export function maskQuoted(line: string, canon: (w: string) => string): QuotedLine | null {
  const lit: string[] = [];
  let head: string | null = null;
  let prev = "";
  const out = line.replace(RE, (whole, a?: string, b?: string, c?: string, bare?: string) => {
    if (bare !== undefined) {
      prev = canon(bare.replace(/:$/, ""));
      head ??= prev;
      return whole;
    }
    const label = head === "text" && !lit.length;
    const take = head !== null && !OWN.has(head) && (label || prev === "name" || prev === "as") && (a ?? b ?? c)!.trim() !== "";
    prev = "";
    return take ? `"${MARK}${lit.push((a ?? b ?? c)!) - 1}${MARK}"` : whole;
  });
  if (!lit.length) return null;
  const restore = (s: string) => (s.includes(MARK) ? s.replace(ONE, (_, i) => lit[Number(i)]) : s);
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return restore(v);
    if (Array.isArray(v)) v.forEach((x, i) => { v[i] = walk(x); });
    else if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) for (const k of Object.keys(v)) (v as Record<string, unknown>)[k] = walk((v as Record<string, unknown>)[k]);
    return v;
  };
  return { line: out, restore, restoreOp: (op) => void walk(op) };
}
