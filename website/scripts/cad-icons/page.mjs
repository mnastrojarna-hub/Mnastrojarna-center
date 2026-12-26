/** UI26-01: náhledová stránka tří stylů. Použití: node scripts/cad-icons/page.mjs <cesta/index.html> [inventura.json] */
import fs from "node:fs";
import path from "node:path";
import { ICONS } from "./scenes.mjs";
import { STYLES } from "./styles.mjs";

const out = process.argv[2];
if (!out) { console.error("použití: node page.mjs <výstup.html> [inventura.json]"); process.exit(2); }
const inv = process.argv[3] ? JSON.parse(fs.readFileSync(process.argv[3], "utf8")) : null;
const RECOMMENDED = "A";
let n = 0;
const svg = (st, id, px) => st.fn(id, px <= 24, px, `u${n++}`);
const SIZES = [20, 24, 32, 48];
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);

const grid = (st, mode) => `<div class="pane ${mode}"><p class="cap">${mode === "light" ? "Světlý režim" : "Tmavý režim"}</p><table><thead><tr><th scope="col">Funkce</th>${SIZES.map((s) => `<th scope="col">${s} px</th>`).join("")}</tr></thead><tbody>${ICONS.map((i) => `<tr><th scope="row">${i.label}</th>${SIZES.map((s) => `<td>${svg(st, i.id, s)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
const strip = (st, mode) => `<div class="pane ${mode}"><p class="cap">Lišta – ${mode === "light" ? "světlá" : "tmavá"}</p><div class="bar">${ICONS.slice(0, 5).map((i) => `<span class="big">${svg(st, i.id, 32)}<span>${i.label}</span></span>`).join("")}<span class="small">${ICONS.slice(5, 8).map((i) => `<span>${svg(st, i.id, 20)}${i.label}</span>`).join("")}</span><span class="small">${ICONS.slice(8, 11).map((i) => `<span>${svg(st, i.id, 20)}${i.label}</span>`).join("")}</span></div></div>`;
const blind = (mode) => `<div class="pane ${mode}">${STYLES.map((st) => `<div class="row"><b>${st.id}</b>${ICONS.map((i) => svg(st, i.id, 20)).join("")}</div><div class="row"><b></b>${ICONS.map((i) => svg(st, i.id, 24)).join("")}</div>`).join("")}</div>`;

const html = `<!doctype html><html lang="cs"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MNCAD ikony – tři styly k výběru</title>
<style>
*{box-sizing:border-box}body{margin:0;font:15px/1.5 Roboto,"Segoe UI",Arial,sans-serif;color:#272425;background:#f3f5f8}
main{max-width:1180px;margin:0 auto;padding:36px 20px 64px}h1{font-size:30px;line-height:1.2;margin:0 0 6px}h2{font-size:22px;margin:44px 0 4px}p{margin:0 0 12px;max-width:72ch}
.rec{display:inline-block;margin-left:10px;padding:2px 9px;border-radius:99px;background:#E03930;color:#fff;font-size:13px;font-weight:600;vertical-align:3px}
.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,430px),1fr));gap:14px;margin-top:12px}
.pane{border-radius:12px;padding:14px 16px;overflow-x:auto;border:1px solid var(--line)}
.light{--i-ink:#272425;--i-ref:#2563EB;--i-bg:#fff;--b-1:#fff;--b-2:#DDE3EA;--b-3:#B9C2CD;--b-4:#6C7683;--b-paper:#fff;--b-plane:#D9E8FF;--line:#d9dfe6;background:#fff;color:#272425}
.dark{--i-ink:#F1F4F7;--i-ref:#78AEFF;--i-bg:#1E2329;--b-1:#8E9AA8;--b-2:#66717F;--b-3:#48525E;--b-4:#20262D;--b-paper:#4B5563;--b-plane:#234575;--line:#333b45;background:#1E2329;color:#E7EBF0}
.cap{font-size:13px;font-weight:600;margin:0 0 8px;opacity:.75}table{border-collapse:collapse;width:100%}th,td{padding:7px 8px;border-top:1px solid var(--line);text-align:center;vertical-align:middle}thead th{border:0;font-size:13px;font-weight:500}th:first-child{text-align:left;font-weight:500;white-space:nowrap}svg{display:inline-block;vertical-align:middle;flex:none}
.bar{display:flex;gap:4px;align-items:flex-start}.big{display:flex;flex-direction:column;align-items:center;gap:4px;width:70px;font-size:12.5px;padding:6px 2px}.small{display:flex;flex-direction:column;gap:5px;font-size:12.5px;padding:4px 8px;border-left:1px solid var(--line)}.small>span{display:flex;gap:7px;align-items:center;white-space:nowrap}
.row{display:flex;gap:16px;align-items:center;min-height:34px}.row b{width:14px}
dl{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;margin:0}dt{font-weight:600;text-align:right;font-variant-numeric:tabular-nums}dd{margin:0}
</style><main>
<h1>Ikony MNCADu: tři styly k výběru</h1>
<p>Dvanáct vzorových funkcí ve třech stylech. Zelená je přidaný materiál, červená odebraný, modrá reference a měření, šedá základní těleso. Každá ikona má dvě předlohy: pro 20 a 24 px zjednodušenou, pro 32 a 48 px s detaily.</p>
<p><b>Doporučení: varianta ${RECOMMENDED} (${STYLES.find((s) => s.id === RECOMMENDED).name}).</b> Jako jediná opravdu vypadá jako 3D těleso, drží se zadání (základ šedý, výsledek barevný) a funkce je poznat i ve 20 px. Celá sada 400 ikon by měla po kompresi asi 200 kB, tedy pod limitem 300 kB. Varianta B je kontrastnější a o čtvrtinu menší, ale obrys v husté liště působí těžce. Varianta C je nejvýraznější, v dlouhé liště však barevné plochy unavují a kresba je o pětinu menší.</p>
<h2>Zkouška bez popisku: 20 a 24 px</h2><p>Pořadí: ${ICONS.map((i) => i.label.toLowerCase()).join(", ")}.</p>
<div class="two">${blind("light")}${blind("dark")}</div>
${STYLES.map((st) => `<section><h2>${st.id} – ${st.name}${st.id === RECOMMENDED ? '<span class="rec">doporučeno</span>' : ""}</h2><p>${st.note}</p><div class="two">${strip(st, "light")}${strip(st, "dark")}</div><div class="two">${grid(st, "light")}${grid(st, "dark")}</div></section>`).join("")}
${inv ? `<h2>Inventura tlačítek</h2><p>${esc(inv.note)}</p><div class="pane light"><table><thead><tr><th scope="col">Oblast</th><th scope="col">Tlačítek</th><th scope="col">Různých ikon</th></tr></thead><tbody>${inv.rows.map((r) => `<tr><th scope="row">${esc(r.area)}</th><td>${r.buttons}</td><td>${r.icons}</td></tr>`).join("")}<tr><th scope="row"><b>Celkem</b></th><td><b>${inv.total}</b></td><td><b>${inv.icons}</b></td></tr></tbody></table></div>` : ""}
</main></html>`;
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, html);
console.log(out, Math.round(html.length / 1024) + " kB");
