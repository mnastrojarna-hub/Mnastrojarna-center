/** Přehled sady B. node b-sheet.mjs <výstup.html> [skupiny,…] [px] [dark] */
import fs from "node:fs";
import { encode, toSvg, LIGHT, DARK } from "./b-style.mjs";
import { SET } from "./b-set.mjs";
const [, , out, only, px = "48", mode] = process.argv;
const groups = new Map(); let n = 0, bytes = 0;
for (const [id, [g, label, fn]] of Object.entries(SET)) { if (only && only !== "all" && !only.split(";").includes(g)) continue; let c; try { c = encode(fn()); } catch (e) { console.error(id, e.message); continue; } bytes += c.length; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(`<figure>${toSvg(c, +px, "u" + n++)}<figcaption>${label}${process.env.IDS ? `<br><i>${id}</i>` : ""}</figcaption></figure>`); }
fs.writeFileSync(out, `<!doctype html><meta charset=utf-8><style>*{box-sizing:border-box}body{margin:0;padding:18px 22px;width:1400px;font:13px/1.25 Roboto,Arial,sans-serif;${mode === "dark" ? DARK + ";background:#1E2329;color:#E7EBF0" : LIGHT + ";background:#fff;color:#272425"}}h1{font-size:26px;margin:0 0 4px}h2{font-size:18px;margin:16px 0 6px;border-bottom:1px solid #8886;padding-bottom:3px}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(${+px + 62}px,1fr));gap:10px 6px}figure{margin:0;text-align:center}svg{overflow:visible}i{opacity:.6;font-size:11px}</style>${only && only !== "all" ? "" : `<h1>MNCAD – sada ikon B (Ilustrace), ${n} funkcí</h1>`}${[...groups].map(([g, l]) => `<h2>${g} (${l.length})</h2><div class=g>${l.join("")}</div>`).join("")}`);
console.log(n, "ikon", Math.round(bytes / 1024), "kB", [...groups.keys()].join(";"));
