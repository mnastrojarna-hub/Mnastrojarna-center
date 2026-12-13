/**
 * Vlna 25, A18b – příkaz `text`: neznámé slovo za nápisem (překlep volby „hlubka“, „vyka“) se dřív tiše přeskočilo
 * a prvek dostal výchozí hloubku / výšku. Teď ✗ s radou nejbližšího klíče; model se nezmění.
 */
import { tr } from "../i18n";
import { typoOf } from "../agent-human";

/** slova voleb příkazu text (cs/en/de, bez diakritiky) – jen pro radu „myslíte …?“ */
const TEXT_KEYS = ["vyska", "height", "hohe", "hoehe", "hloubka", "depth", "tiefe", "uhel", "angle", "winkel", "gravirovat", "engrave", "gravieren", "vyriznout", "cut", "schneiden"];

/** `rest` = slova za nápisem, která parseOpts nepřečetl jako volby; jiné než rovina XY/XZ/YZ = ✗ */
export function textOddWords(rest: string[], fold: (s: string) => string, planes: Record<string, unknown>, head = "text"): void {
  const odd = rest.filter((w) => !planes[fold(w)]);
  if (!odd.length) return;
  const hint = typoOf(odd[0], TEXT_KEYS);
  throw new Error(
    tr("{0}: neznámé slovo „{1}“{2} – text \"ABC\" výška 10 hloubka 1 v X Y [Z] [XY|XZ|YZ] [úhel N] [gravírovat]", head, odd.join(" "), hint ? tr(" (myslíte „{0}“?)", hint) : ""),
  );
}
