/** UI26-02, styl B: soubor, sdílení, program, strom prvků, obecná tlačítka. [skupina, funkce, kresba] */
import { kit } from "./b-kit.mjs";
import { folder, mini, eye, lock } from "./b-asm.mjs";
import { floppy, page, fmt } from "./b-2d.mjs";
const F = "Soubor a sdílení", P = "Program a nápověda", T = "Strom prvků", G = "Obecná tlačítka", X = "Formáty exportu";
const mk = (fn) => () => { const k = kit(); fn(k); return k; };
const waves = (k, x, y, w = 3) => { k.A("ref", w, x, y, 9, -50, 50); k.A("ref", w, x, y, 16, -50, 50); k.A("ref", w, x, y, 9, 130, 230); k.A("ref", w, x, y, 16, 130, 230); k.D(x, y, 4.5, "cut"); };
const nodes = (k) => { k.L("ink", 3, [[36, 9], [12, 24], [36, 39]]); k.disk("ref", "flat", 36, 9, 7); k.disk("ref", "flat", 11, 24, 7); k.disk("ref", "flat", 36, 39, 7); };
const qr = (k, x, y, s) => { k.R("paper", "flat", x - 2 * s, y - 2 * s, 15 * s, 15 * s); for (const [a, b] of [[0, 0], [7, 0], [0, 7]]) { k.S("ink", 1.3 * s, `M${x + (a + 0.6) * s} ${y + (b + 0.6) * s}h${2.8 * s}v${2.8 * s}h${-2.8 * s}Z`); } for (const [a, b] of [[5, 1], [5, 4], [1, 5], [7, 5], [9, 5], [5, 7], [7, 8], [9, 7], [6, 10], [9, 10], [4.8, 9.5]]) k.N("ink", "flat", `M${x + a * s} ${y + b * s}h${1.6 * s}v${1.6 * s}h${-1.6 * s}Z`); };
const cog = (k, x, y, r, role = "base", sh = "right") => { for (let i = 0; i < 8; i++) k.L("ink", r * 0.62, [k.at(x, y, r, i * 45), k.at(x, y, r * 1.38, i * 45)]); for (let i = 0; i < 8; i++) k.L(role === "base" ? "base" : "ref", r * 0.62 - 2.6, [k.at(x, y, r * 0.9, i * 45), k.at(x, y, r * 1.38, i * 45)]); k.disk(role, sh, x, y, r); k.disk("paper", "flat", x, y, r * 0.42); };

export const BSYS = {
  new: [F, "Nový díl", () => { const k = kit(29, 1.1, 21); k.blk("ref", 9, -5, 6); k.badge("plus", "add"); return k; }],
  new2d: [F, "Nový 2D výkres", mk((k) => { page(k); k.S("ref", 2.800, "M9 34L18 18L28 32"); k.C("ref", 2.600, 34, 25, 5); k.badge("plus", "add"); })],
  draft2d: [F, "2D kreslení", () => { const k = kit(); k.R("paper", "flat", 3, 5, 42, 38, 2); k.S("ref", 2.6, "M10 35V22L20 12H36V35Z"); k.C("cut", 2.4, 28, 24, 5); return k; }],
  part: [F, "Díl", () => { const k = kit(29); k.blk("ref", 10.500, -6, 1); k.box("ref", -10.500, -10.500, 1, 0, 10.500, 10); return k; }],
  cube: [G, "Těleso", () => { const k = kit(27); k.blk("base", 10.500, -6, 7); return k; }],
  example: [F, "Ukázkový díl", () => { const k = kit(31, 1.1, 21); k.blk("base", 9, -5, 5); k.poly("yel", "flat", [[36, 2], [39, 9], [46.500, 9.500], [41, 14.500], [43, 22], [36, 18], [29, 22], [31, 14.500], [25.500, 9.500], [33, 9]]); return k; }],
  open: [F, "Otevřít", mk((k) => { folder(k); })],
  import: [F, "Importovat", mk((k) => { folder(k, 3, 14, 42, 30); k.arrow("add", [24, 1], [24, 29], 7, 18, 12); })],
  insertOpen: [F, "Vložit otevřený díl", mk((k) => { k.F("paper", "top", "M3 40V8H18L21 2H37L40 8H45V40Z"); mini(k, "ref", 24, 25, 6); k.arrow("add", [24, 27], [24, 47], 6, 16, 9); })],
  save: [F, "Uložit", mk((k) => { floppy(k); })],
  saveAs: [F, "Uložit jako", mk((k) => { floppy(k, 2, 5, 35); k.pen(27, 33, 1.050); })],
  fileRefresh: [F, "Aktualizovat soubor podle modelu a výkresu", mk((k) => { k.sheet(3, 3, 26, 34, 8); k.disk("paper", "flat", 33, 32, 14); k.A("add", 4.5, 33, 32, 9.5, -60, 80); k.A("add", 4.5, 33, 32, 9.5, 120, 260); k.N("add", "flat", "M41 39.5L31 45.5L30.5 35.5Z"); k.N("add", "flat", "M25 24.500L35 18.500L35.500 28.500Z"); })],
  savePart: [F, "Uložit díl z komponenty", mk((k) => { floppy(k, 2, 2, 31); mini(k, "add", 36, 37, 6); })],
  rfq: [F, "Poptat výrobu", () => { const k = kit(); k.R("paper", "flat", 3, 14, 34, 26, 2); k.L("ink", 2, [[4, 15], [20, 29], [36, 15]]); k.poly("base", "right", [[22, 45], [22, 30], [29, 25], [29, 30], [36, 25], [36, 30], [43, 25], [45, 25], [45, 45]]); k.R("yel", "flat", 26, 35, 5, 5); k.R("yel", "flat", 35, 35, 5, 5); return k; }],
  export: [F, "Export", () => { const k = kit(29, 1.1, 17); k.box("base", -7.500, -7.500, -5, 7.500, 7.500, 9); k.arrow("add", [16, 27], [47, 27], 7.500, 20, 12.500); return k; }],
  "export-project": [F, "Celý projekt do ZIPu", mk((k) => { folder(k, 1, 6, 34, 34); k.arrow("add", [15, 31], [47, 31], 7.500, 18, 13); })],
  exportScript: [F, "Export textového skriptu", mk((k) => { k.sheet(5, 2, 32, 42, 9); k.T("ink", ">", 12, 14, 8, 2.400); k.S("ink", 2.400, "M17 21H30M9 28H26M9 35H22"); k.arrow("add", [26, 34], [47, 34], 6, 16, 10); })],
  share: [F, "Sdílet odkazem", mk(nodes)],
  shareOpen: [F, "Otevřít sdílený dokument (odkaz, QR)", mk((k) => { qr(k, 8, 8, 2.900); k.arrow("add", [47, 36], [27, 36], 6, 16, 10); })],
  shareQr: [F, "QR kód", mk((k) => { qr(k, 8.500, 8.500, 3.100); })],
  liveStart: [F, "Založit živou relaci", mk((k) => { waves(k, 24, 19); k.badge("plus", "add"); })],
  liveJoin: [F, "Připojit se k živé relaci", mk((k) => { waves(k, 24, 19); k.arrow("add", [24, 47], [24, 27], 5, 14, 9); })],
  // vlna 26 (C1): sestava, která se příště otevře bleskem (z počítače nebo z cloudu)
  asmCache: [F, "Rychlé znovuotevření sestavy", mk((k) => { k.F("ref", "top", "M14 26A9 9 0 0 1 13 8A12 12 0 0 1 35 6A10 10 0 0 1 36 26Z"); mini(k, "base", 15, 36, 6.5); k.poly("yel", "flat", [[35, 16], [24, 33], [31, 33], [27, 47], [42, 28], [34, 28], [40, 16]]); })],
  // vlna 27: velký díl se kreslí, drobné (čárkovaně) se při otáčení vynechají
  asmLight: [F, "Odlehčit zobrazení velké sestavy", mk((k) => { mini(k, "ref", 18, 31, 8.5); for (const [x, y] of [[33, 4], [37, 17], [34, 30]]) k.S("ink", 2, `M${x} ${y}h9v9h-9Z`, "3 2.5"); k.W("add", 4, 18, 33, 15, 200, 320, 10, 11); })],
  // --- program ---
  settings: [P, "Nastavení", mk((k) => { cog(k, 24, 24, 13.500); })],
  account: [P, "Můj účet", mk((k) => { k.F("ref", "top", "M5 45C5 33 13 27 24 27C35 27 43 33 43 45Z"); k.disk("paper", "flat", 24, 14, 10.5); })],
  options: [P, "Možnosti", mk((k) => { for (const [y, x] of [[10, 32], [24, 15], [38, 28]]) { k.L("ink", 3, [[4, y], [44, y]]); k.disk("ref", "flat", x, y, 5.500); } })],
  commandSearch: [P, "Paleta příkazů (hledání)", mk((k) => { k.R("paper", "flat", 3, 5, 42, 13, 3); k.C("ink", 2.400, 11, 10.500, 3.200); k.L("ink", 2.600, [[13.500, 13], [16, 15.500]]); k.S("ref", 2.600, "M20 11.500H36"); k.S("ink", 2.600, "M7 26H41M7 34H41M7 42H30"); })],
  terminal: [P, "Textové příkazy", mk((k) => { k.R("dark", "flat", 3, 6, 42, 36, 4); k.S("add", 3.600, "M10 15L18 22L10 29"); k.S("white", 3.400, "M22 31H36"); })],
  home: [P, "Úvodní obrazovka", mk((k) => { k.poly("cut", "flat", [[24, 4], [46, 24], [2, 24]]); k.R("base", "top", 8, 24, 32, 20); k.R("ref", "flat", 19, 29, 10, 15); })],
  web: [P, "Web", mk((k) => { k.disk("ref", "top", 24, 24, 20); k.S("ink", 1.800, "M4 24H44M24 4C14 14 14 34 24 44M24 4C34 14 34 34 24 44M8 13C16 18 32 18 40 13M8 35C16 30 32 30 40 35"); })],
  docs: [P, "Dokumentace a návod", mk((k) => { k.F("ref", "flat", "M24 10C18 5 9 5 3 7V40C9 38 18 38 24 43C30 38 39 38 45 40V7C39 5 30 5 24 10Z"); k.F("paper", "flat", "M24 12C19 8 12 7.500 7 8.500V36C13 35.500 19 36 24 40C29 36 35 35.500 41 36V8.500C36 7.500 29 8 24 12Z"); k.S("ink", 1.800, "M24 12V40M11 16H19M11 22H19M11 28H19M29 16H37M29 22H37M29 28H37"); })],
  assistant: [P, "MNCAD pro AI asistenty", () => { const k = kit(31, 1.1, 24); k.F("ref", "flat", "M7 3H41A4 4 0 0 1 45 7V33A4 4 0 0 1 41 37H23L12 46V37H7A4 4 0 0 1 3 33V7A4 4 0 0 1 7 3Z"); k.R("paper", "flat", 7, 7, 34, 26, 2); k.blk("add", 6.500, -2.500, 6); return k; }],
  pdfBook: [P, "Příručka PDF", mk((k) => { k.sheet(9, 2, 30, 42, 8); k.S("ink", 2, "M14 12H26M14 18H33"); k.R("cut", "flat", 4, 24, 40, 17, 3); k.T("white", "PDF", 24, 28, 9.500, 2.300); })],
  help: [P, "Klávesové zkratky a ovládání", mk((k) => { k.R("base", "top", 2, 11, 44, 27, 3); for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) k.R("base", "right", 5.500 + i * 6.400, 15 + r * 7, 4.600, 4.600); k.R("ref", "flat", 12, 30, 24, 4.600); })],
  question: [P, "Nápověda", mk((k) => { k.disk("ref", "flat", 24, 24, 20); k.T("white", "?", 24, 12, 23, 5); })],
  report: [P, "Nahlásit chybu", mk((k) => { k.F("cut", "flat", "M4 6H44V34H26L15 44V34H4Z"); k.S("white", 5, "M24 12V21M24 28V28.100"); })],
  diag: [P, "Zkopírovat diagnostiku", mk((k) => { k.R("wood", "flat", 6, 6, 36, 39, 3); k.R("paper", "flat", 11, 12, 26, 28); k.R("base", "right", 16, 2, 16, 9, 2); k.S("cut", 2.800, "M13 28H19L22 19L27 34L30 28H35"); })],
  about: [P, "O aplikaci", mk((k) => { k.poly("cut", "flat", [[24, 3], [43, 10], [40, 32], [24, 45], [8, 32], [5, 10]]); k.S("white", 5, "M24 22V33M24 13.500V13.600"); })],
  // --- strom ---
  tree: [T, "Strom prvků", mk((k) => { k.S("ink", 2.400, "M10 12V39H22M10 25H22"); k.R("ref", "flat", 4, 4, 13, 10, 2); k.R("add", "flat", 22, 20, 20, 10, 2); k.R("yel", "flat", 22, 34, 20, 10, 2); })],
  rollHere: [T, "Vrátit před prvek", mk((k) => { rows(k, 1); })],
  rollAfter: [T, "Vrátit za prvek", mk((k) => { rows(k, 2); })],
  rollEnd: [T, "Posuvník na konec", mk((k) => { rows(k, 3); })],
  edit: [G, "Upravit", mk((k) => { k.pen(9, 41, 1.750); k.S("ink", 2.400, "M4 45H26"); })],
  rename: [T, "Přejmenovat", mk((k) => { k.R("paper", "flat", 2, 12, 44, 24, 3); k.T("ref", "AB", 14, 17, 14, 3.200); k.S("ink", 2.600, "M31 8V40M27 7C30 7 31 8 31 10C31 8 32 7 35 7M27 41C30 41 31 40 31 38C31 40 32 41 35 41"); })],
  suppress: [T, "Potlačit / zapnout prvek", () => { const k = kit(27); k.wire("grey", 2.200, -10.500, -10.500, -6, 10.500, 10.500, 7, false); k.C("cut", 3.600, 24, 25, 12); k.L("cut", 3.600, [[15.500, 33.500], [32.500, 16.500]]); return k; }],
  up: [G, "Nahoru", mk((k) => { k.arrow("ref", [24, 45], [24, 3], 13, 34, 21); })],
  down: [G, "Dolů", mk((k) => { k.arrow("ref", [24, 3], [24, 45], 13, 34, 21); })],
  // --- obecné ---
  check: [G, "Potvrdit", mk((k) => { k.S("ink", 11, "M7 26L19 38L42 10"); k.S("add", 7.500, "M7 26L19 38L42 10"); })],
  x: [G, "Zrušit / zavřít", mk((k) => { k.S("ink", 11, "M10 10L38 38M38 10L10 38"); k.S("cut", 7.500, "M10 10L38 38M38 10L10 38"); })],
  undo: [G, "Zpět", mk((k) => { bigArc(k, false); })],
  redo: [G, "Vpřed", mk((k) => { bigArc(k, true); })],
  repeat: [G, "Opakovat příkaz", mk((k) => { k.W("ref", 4.600, 24, 24, 16, 160, 20, 13); k.W("ref", 4.600, 24, 24, 16, -20, -160, 13); })],
  trash: [G, "Smazat", mk((k) => { k.F("cut", "flat", "M9 13H39L36 45H12Z"); k.S("white", 2.800, "M18 20L19 38M24 20V38M30 20L29 38"); k.R("base", "right", 5, 7, 38, 7, 2); k.S("ink", 2.600, "M18 7V3H30V7"); })],
  lock: [G, "Zamknout", mk((k) => { lock(k, 24, 20, false, 1.700); })],
  duplicate: [T, "Duplikovat", mk((k) => { k.R("base", "right", 4, 4, 27, 27, 3); k.R("add", "top", 16, 16, 28, 28, 3); k.S("ink", 3, "M30 23V37M23 30H37"); })],
  table: [G, "Seznam", mk((k) => { k.R("paper", "flat", 3, 5, 42, 38, 2); k.N("ref", "flat", "M4 6H44V14H4Z"); k.S("ink", 1.800, "M3 14.500H45M3 24H45M3 33.500H45M17 14.500V43M31 14.500V43"); })],
  "pick-face": [G, "Vybrat plochu klikem", () => { const k = kit(); k.poly("ref", "flat", [[3, 24], [24, 10], [45, 24], [24, 38]]); k.cur(24, 22, 1.250); return k; }],
  "pick-edge": [G, "Vybrat hranu klikem", mk((k) => { k.poly("base", "top", [[3, 24], [24, 10], [45, 24], [24, 38]]); k.L("ink", 8, [[3, 24], [24, 38]]); k.L("ref", 5, [[3, 24], [24, 38]]); k.cur(24, 20, 1.150); })],
  "pick-point": [G, "Vybrat bod klikem", mk((k) => { k.poly("base", "top", [[3, 18], [24, 4], [45, 18], [24, 32]]); k.D(24, 32, 5.500); k.cur(28, 28, 1); })],
  "pick-body": [G, "Vybrat celé těleso", () => { const k = kit(27); k.blk("ref", 10.500, -6, 7); k.cur(26, 22, 1.150); return k; }],
  outputs: [G, "Přehled výstupů a exportů", mk((k) => { for (const y of [4, 18, 32]) { k.R("paper", "flat", 3, y, 26, 11, 2); k.S("ink", 2.400, `M8 ${y + 5.500}H23`); } k.arrow("add", [26, 24], [46, 24], 7, 18, 11); })],
  "pick-list": [G, "Vybrat ze seznamu", mk((k) => { for (const [i, y] of [6, 19, 32].entries()) { k.R(i === 1 ? "ref" : "paper", "flat", 3, y, 36, 11, 2); k.S(i === 1 ? "white" : "ink", 2.400, `M9 ${y + 5.500}H30`); } k.cur(28, 24, 1.100); })],
  "pick-current": [G, "Použít aktuální výběr", mk((k) => { k.cur(4, 4, 1.500); k.badge("check", "add", 34, 34, 11); })],
  clear: [G, "Vymazat", mk((k) => { k.poly("cut", "top", [[17, 41], [4, 28], [26, 6], [44, 24], [27, 41]]); k.poly("paper", "flat", [[17, 41], [4, 28], [13, 19], [31, 37], [27, 41]]); k.S("ink", 2.400, "M8 45H42"); })],
  recent: [G, "Naposledy použité", mk((k) => { k.disk("paper", "flat", 24, 25, 19); k.S("ink", 3.400, "M24 13V25L33 31"); k.S("cut", 2.600, "M24 8V9M41 25H40M24 42V41M7 25H8"); })],
  favorite: [G, "Oblíbené", mk((k) => { k.poly("yel", "flat", [[24, 3], [30, 17], [45, 18], [34, 28], [38, 43], [24, 35], [10, 43], [14, 28], [3, 18], [18, 17]]); })],
  soon: [G, "Připravuje se", mk((k) => { k.poly("yel", "flat", [[8, 4], [40, 4], [24, 24]]); k.poly("yel", "flat", [[8, 44], [40, 44], [24, 24]]); k.S("ink", 3.600, "M6 4H42M6 44H42"); })],
  dwgInsert: [F, "Vložit výkres DWG / DXF", mk((k) => { fmt(k, "DWG", "add"); k.arrow("ref", [47, 11], [27, 11], 5, 13, 9); })],
  dwgOpen: [F, "Otevřít DXF / DWG", mk((k) => { folder(k); k.R("ref", "flat", 9, 25, 32, 14, 2); k.T("white", "DWG", 25, 28, 8, 2); })],
  dwgExport: [F, "Uložit jako DWG / DXF", mk((k) => { fmt(k, "DWG", "ref"); k.arrow("add", [25, 11], [47, 11], 5, 13, 9); })],
  dwgOptions: [F, "Možnosti DWG / DXF", mk((k) => { fmt(k, "DWG", "ref"); cog(k, 38, 11, 6); })],
  ...Object.fromEntries([["step", "STEP", "ref"], ["iges", "IGES", "ref"], ["brep", "BREP", "ref"], ["stl", "STL", "add"], ["3mf", "3MF", "add"], ["obj", "OBJ", "dark"], ["glb", "GLB", "dark"], ["wrl", "WRL", "dark"], ["dxf", "DXF", "cut"], ["dwg", "DWG", "cut"], ["pdf", "PDF", "cut"]].map(([id, t, r]) => ["fmt-" + id, [X, `Formát ${t}`, mk((k) => { fmt(k, t, r); })]])),
};
function rows(k, at) { for (let i = 0; i < 3; i++) k.R(i < at ? "add" : "base", i < at ? "flat" : "right", 14, 3 + i * 15, 30, 9, 2); const y = [0, 14.500, 29.500, 45.500][at] ?? 45; k.L("ink", 4.600, [[4, y], [44, y]]); k.L("cut", 2.600, [[4, y], [44, y]]); k.poly("cut", "flat", [[2, y - 6], [10, y], [2, y + 6]].map(([a, b]) => [a, Math.min(47, b)])); }
function bigArc(k, fwd) { const m = (x) => (fwd ? 48 - x : x); k.S("ink", 10, `M${m(14)} 18H${m(30)}A10 10 0 0 ${fwd ? 0 : 1} ${m(30)} 38H${m(16)}`); k.S("ref", 6.500, `M${m(14)} 18H${m(30)}A10 10 0 0 ${fwd ? 0 : 1} ${m(30)} 38H${m(16)}`); k.poly("ref", "flat", [[m(3), 18], [m(18), 6], [m(18), 30]]); }
