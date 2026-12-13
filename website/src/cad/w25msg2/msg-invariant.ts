/**
 * Vlna 25 kolo 10 (stopa msg2): invariant předávací zprávy – zpráva si nikdy neodporuje (stav × J × výstupy × otevřené body).
 * Vrací seznam porušení (prázdný = v pořádku). Používají ho testy generátoru náhodných běhů (jádro i čistě datové).
 */
import type { OutFile } from "../engine/protocol-types";
import { parseJ } from "./msg-state";

export function messageInvariant(msg: string, j: string, files: readonly Pick<OutFile, "name" | "path">[]): string[] {
  const bad: string[] = [];
  const f = parseJ(j);
  if (!f) return ["J chybí"];
  const stav = /^Stav: (HOTOVO|K POTVRZENÍ|BLOKOVÁNO)/m.exec(msg)?.[1];
  if (!stav) bad.push("řádek Stav chybí");
  // 1. HOTOVO jen s J verified=1
  if (stav === "HOTOVO" && !f.verified) bad.push(`Stav HOTOVO, ale J verified=0 (${j})`);
  // 2. fatální verdikt J = BLOKOVÁNO
  const fatal = f.cmd === "fail" || f.cmd === "stop" || f.solid === "invalid" || f.export === "fail" || f.link === "broken";
  if (fatal && stav !== "BLOKOVÁNO") bad.push(`J ${j.replace(/^J /, "")} je fatální, ale Stav ${stav}`);
  // 3. počet otevřených bodů zprávy = J open
  const n = /^Otevřené body \((\d+)\):/m.exec(msg)?.[1] ?? (/^Otevřené body: žádné/m.test(msg) ? "0" : null);
  if (n === null) bad.push("řádek Otevřené body chybí");
  else if (Number(n) !== f.open) bad.push(`Otevřené body ${n} × J open=${f.open}`);
  if (stav === "HOTOVO" && n !== "0") bad.push(`Stav HOTOVO s otevřenými body (${n})`);
  // 4. výstupy = zapsané soubory (každý uveden; „žádné“ jen bez souborů)
  const block = /^Výstupy[^\n]*\n((?: {2}[^\n]*\n)*)/m.exec(msg);
  if (!block) bad.push("řádek Výstupy chybí");
  else {
    const head = block[0].split("\n")[0];
    const rows = block[1].split("\n").filter(Boolean);
    if (/^Výstupy: žádné/.test(head) && files.length) bad.push(`Výstupy: žádné, ale zapsáno ${files.length} souborů`);
    for (const x of files) if (!rows.some((r) => r.includes(x.name))) bad.push(`zapsaný soubor ${x.name} ve Výstupech chybí`);
    for (const r of rows) {
      const p = / – (\S+\.(?:step|stp|pdf|mncad|dxf|svg|stl|dwg))\b/i.exec(r)?.[1];
      if (p && !files.some((x) => p.endsWith(x.name))) bad.push(`Výstupy uvádějí ${p}, který běh nezapsal`);
    }
    if (stav === "BLOKOVÁNO" && files.length && !/pracovní, nepředávat/.test(head)) bad.push("BLOKOVÁNO s výstupy bez označení pracovní");
  }
  // 5. řádek J ve zprávě = J běhu
  if (!msg.split("\n").includes(j)) bad.push("řádek J ve zprávě se liší od J běhu");
  return bad;
}
