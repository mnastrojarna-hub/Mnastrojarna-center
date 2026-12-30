/**
 * Díra tak, jak ji píše strojař: `díra 10H7 skrz v 30 30` (uložení hned za průměrem) a `díra 3,2 skrz zahloubení 6 hloubka 4`
 * (hloubka zahloubení slovem). Uložení se zapíše jako tolerance té díry (`funkční "Díra 1" H7`), nic se nepočítá navíc.
 */

const NUM = /^[Øø⌀]?\d+(?:[.,]\d+)?$/;
/** uložení díry ISO 286: velké písmeno a stupeň 5–13; „M8“ za průměrem je závit, ten čte agent-hole.ts */
const FIT = "(?:JS|[D-HJKNPRSTUXZ])(?:[5-9]|1[0-3])";
const ATTACHED = new RegExp(`^([Øø⌀]?\\d+(?:[.,]\\d+)?)(${FIT}|M[67])$`);
const ALONE = new RegExp(`^${FIT}$`);
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const isDepth = (t: string | undefined) => !!t && /^(hloubk[auyo]u?|deep|depth|tiefe?|tief)$/.test(fold(t));
const INTO = new Set(["do", "to", "bis"]);
/** vata mezi „zahloubení“ a průměrem: „zahloubená válcově průměr 6 a do hloubky 4“ */
const isFill = (t: string | undefined) => !!t && /^(valcov(e|a|y|ym)|prumer(u|em)?|o|cylindrical(ly)?|diameter|dia|zylindrisch(e|es)?|durchmesser|ø|⌀)$/.test(fold(t));
const AND = new Set(["a", "and", "und"]);

export function plainHole(input: readonly string[], canon: (t: string) => string): { tokens: string[]; fit?: string } {
  let tokens = input.slice();
  let fit: string | undefined;
  const m = ATTACHED.exec(tokens[0] ?? "");
  if (m) {
    fit = m[2];
    tokens[0] = m[1];
  } else if (NUM.test(tokens[0] ?? "") && ALONE.test(tokens[1] ?? "")) {
    fit = tokens[1];
    tokens = [tokens[0], ...tokens.slice(2)];
  }
  const cb = tokens.findIndex((t) => canon(t) === "counterbore" || /^zahlouben[ayo]u?$/.test(fold(t)));
  if (cb >= 0) {
    let n = cb + 1;
    while (isFill(tokens[n])) n++;
    if (NUM.test(tokens[n] ?? "")) {
      tokens.splice(cb, n - cb, "zahloubení");
      if (AND.has(fold(tokens[cb + 2] ?? "")) && (INTO.has(fold(tokens[cb + 3] ?? "")) || isDepth(tokens[cb + 3]))) tokens.splice(cb + 2, 1);
    }
  }
  if (cb >= 0 && NUM.test(tokens[cb + 1] ?? "")) {
    const at = INTO.has(fold(tokens[cb + 2] ?? "")) ? cb + 3 : cb + 2;
    // jediná hloubka na řádku bez „skrz“ patří díře, ne zahloubení
    const own = tokens.some((t, i) => i !== at && (canon(t) === "through" || canon(t) === "depth"));
    if (own && isDepth(tokens[at]) && NUM.test(tokens[at + 1] ?? "")) tokens.splice(cb + 2, at - cb - 1);
  }
  return fit ? { tokens, fit } : { tokens };
}
