/**
 * Vlna 25 kolo 17a (stopa zbytky, nalezeno testem bodu 1 v DE): `předat` četl otevřené body stavu výstupu z textu brány
 * jen česky / anglicky (/PRACOVNÍ – …:/, /WORKING…:/). V němčině („ARBEITSSTAND – offene Punkte (2): …“) se body
 * nenašly → brána předání neviděla otevřené body listu, přísný běh sice zastavil (⚠ drawing.output-working), ale STEP
 * se zapsal (STOP se souborem). Vzor se teď skládá z téhož klíče, kterým text vzniká (drawing-outgate.ts stateText),
 * v jazyce běhu; česká a anglická podoba platí dál (text z dřívějšího běhu / jiného jazyka).
 */
import { tr } from "../i18n";

const CS = "PRACOVNÍ – otevřené body ({0}): {1}";
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** vzor „<PRACOVNÍ> – <otevřené body> (N): <body>“ z šablony klíče (zachytí seznam bodů) */
function patternOf(tpl: string): RegExp | null {
  const i = tpl.indexOf("{0}");
  const j = tpl.indexOf("{1}");
  if (i < 0 || j < i) return null;
  return new RegExp(`${esc(tpl.slice(0, i))}\\d+${esc(tpl.slice(i + 3, j))}(.*)$`, "s");
}

/** seznam otevřených bodů z textu stavu výstupu PRACOVNÍ (v libovolném jazyce rozhraní), jinak null */
export function workingOpenList(text: string): string[] | null {
  const pats = [patternOf(tr(CS, "{0}", "{1}")), patternOf(CS), /WORKING[^:]*:\s*(.*)$/s].filter((p): p is RegExp => !!p);
  for (const p of pats) {
    const m = p.exec(text);
    if (m) return m[1]!.trim().split(/\s(?=\d+\) )/).map((x) => x.replace(/^\d+\)\s*/, "").trim()).filter(Boolean);
  }
  return null;
}
