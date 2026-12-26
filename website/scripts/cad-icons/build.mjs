/** UI26-02: z kreseb (b-*.mjs) vyrobí src/components/cad/icons-b.data.ts. `--check` jen porovná (test hlídá shodu). */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { COLORS, LINES, encode } from "./b-style.mjs";
import { SET } from "./b-set.mjs";
const out = fileURLToPath(new URL("../../src/components/cad/icons-b.data.ts", import.meta.url));
export const text = () => {
  const j = JSON.stringify;
  return `// VYGENEROVÁNO: node scripts/cad-icons/build.mjs – neupravovat ručně, kresby jsou v scripts/cad-icons/b-*.mjs\nexport const B_COLORS: Record<string, string> = ${j(COLORS)};\nexport const B_LINES: Record<string, string> = ${j(LINES)};\nexport const ICONS_B: Record<string, string> = {\n${Object.entries(SET).map(([id, [, , fn]]) => `${j(id)}:${j(encode(fn()))},`).join("\n")}\n};\n`;
};
/** [jméno, skupina, funkce, kresba] pro test a přehled */
export const table = () => Object.entries(SET).map(([id, [g, label, fn]]) => [id, g, label, encode(fn())]);
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const t = text();
  if (process.argv.includes("--check")) { if (fs.readFileSync(out, "utf8") !== t) { console.error("icons-b.data.ts není z aktuálních kreseb – spusťte node scripts/cad-icons/build.mjs"); process.exit(1); } }
  else { fs.writeFileSync(out, t); console.log(Object.keys(SET).length, "ikon", t.length, "B"); }
}
