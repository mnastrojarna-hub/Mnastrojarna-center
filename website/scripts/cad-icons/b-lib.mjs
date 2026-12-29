/** UI26-02: náhledy rodin knihovny normálií – `lib-<id rodiny>`. Šrouby a kolíky z boku, matice a kroužky shora, profily jako kus tyče. */
import { kit } from "./b-kit.mjs";
import { gearD, spring } from "./b-3d.mjs";
const G = "Knihovna normálií";
const mk = (fn, ...a) => () => { const k = kit(...a); fn(k); return k; };
const { cos, sin, PI } = Math;
const ngon = (n, x, y, r, ph = 0, ry = r) => Array.from({ length: n }, (_, i) => [x + r * cos((2 * PI * i) / n + ph), y + ry * sin((2 * PI * i) / n + ph)]);
/** závit na dříku */
const thr = (k, x0, x1, y0, y1, st = 4.5) => { for (let y = y0 + 3; y < y1 - 1; y += st) k.S("cut", 1.7, `M${x0} ${y}L${x1} ${y + 2.4}`); };
const shank = (k, w, y0, y1, ty = y0, tip = 2) => { const a = 24 - w / 2, b = 24 + w / 2; k.poly("base", "top", [[a, y0], [b, y0], [b, y1 - tip], [b - tip, y1], [a + tip, y1], [a, y1 - tip]]); thr(k, a, b, ty, y1 - tip); };
const cross = (k, x, y, r) => k.S("ink", 3, `M${x - r} ${y}H${x + r}M${x} ${y - r}V${y + r}`);
const hexHead = (k, y, h, w = 28) => { const a = 24 - w / 2; k.R("base", "right", a, y, w, h, 1.5); k.R("base", "top", a + w * 0.25, y, w * 0.5, h); };
/** průřez [x,y] protažený šikmo dozadu */
const bar = (k, sec, dx = 11, dy = -10, holes = [], role = "base") => {
  const area = sec.reduce((s, p, i) => { const q = sec[(i + 1) % sec.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  const q = sec.map((p, i) => { const b = sec[(i + 1) % sec.length], s = area > 0 ? 1 : -1; const n = [(b[1] - p[1]) * s, (p[0] - b[0]) * s]; return { p, b, n, d: ((p[0] + b[0]) / 2) * dx + ((p[1] + b[1]) / 2) * dy }; }).filter((e) => e.n[0] * dx + e.n[1] * dy > 1e-6).sort((a, b) => b.d - a.d);
  for (const e of q) k.poly(role, -e.n[1] > Math.abs(e.n[0]) * 0.6 ? "top" : "right", [e.p, e.b, [e.b[0] + dx, e.b[1] + dy], [e.p[0] + dx, e.p[1] + dy]]);
  k.poly("ref", "flat", sec);
  for (const h of holes) k.poly("ink", "flat", h);
};
const I = (w, h, tf, tw, x = 5, y = 45) => { const m = x + w / 2; return [[x, y - h], [x + w, y - h], [x + w, y - h + tf], [m + tw / 2, y - h + tf], [m + tw / 2, y - tf], [x + w, y - tf], [x + w, y], [x, y], [x, y - tf], [m - tw / 2, y - tf], [m - tw / 2, y - h + tf], [x, y - h + tf]]; };
const box4 = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const ring = (k, R, r, role = "base", sh = "top") => { k.disk(role, sh, 24, 24, R); k.disk("dark", "flat", 24, 24, r); };
/** řez ložiskem: dva kroužky a valivá tělesa */
const pin = (k, w, y0, y1, role = "ref", tip = 3) => { const a = 24 - w / 2, b = 24 + w / 2; k.poly(role, "flat", [[a + tip, y0], [b - tip, y0], [b, y0 + tip], [b, y1 - tip], [b - tip, y1], [a + tip, y1], [a, y1 - tip], [a, y0 + tip]]); };
const nutTop = (k, r = 8.5) => { k.poly("base", "top", ngon(6, 24, 24, 21)); k.disk("dark", "flat", 24, 24, r); k.A("cut", 2, 24, 24, r + 2.5, 20, 290); };
const E = (id, l, fn, ...a) => [["lib-" + id], [G, l, mk(fn, ...a)]];
export const BLIB = Object.fromEntries([
  E("iso4762", "Šroub s válcovou hlavou", (k) => { k.R("base", "right", 13, 3, 22, 12, 2); k.S("ink", 1.4, "M17 5V13M21 5V13M24 5V13M27 5V13M31 5V13"); shank(k, 11, 15, 45, 21); }),
  E("iso4017", "Šestihranný šroub, závit po hlavu", (k) => { hexHead(k, 3, 9); shank(k, 11, 12, 45); }),
  E("iso4014", "Šestihranný šroub, částečný závit", (k) => { hexHead(k, 3, 9); shank(k, 11, 12, 45, 29); }),
  E("iso7380", "Šroub s půlkulatou hlavou", (k) => { k.F("base", "right", "M11 15C11 1 37 1 37 15Z"); shank(k, 11, 15, 45); k.poly("dark", "flat", ngon(6, 24, 9.5, 3.6)); }),
  E("iso10642", "Šroub se zápustnou hlavou, imbus", (k) => { k.poly("base", "right", [[9, 4], [39, 4], [29.5, 16], [18.5, 16]]); shank(k, 11, 16, 45); k.poly("dark", "flat", [[19, 4], [29, 4], [27, 10], [21, 10]]); }),
  E("iso4026", "Stavěcí šroub s plochým koncem", (k) => { shank(k, 18, 6, 42, 10, 1); k.poly("dark", "flat", box4(19.5, 6, 9, 8)); k.L("ref", 3.4, [[15, 43], [33, 43]]); }),
  E("iso4029", "Stavěcí šroub s důlkem", (k) => { shank(k, 18, 6, 42, 10, 3); k.poly("dark", "flat", box4(19.5, 6, 9, 8)); k.poly("ref", "flat", [[18, 42], [24, 35], [30, 42]]); }),
  E("iso4032", "Šestihranná matice", (k) => nutTop(k)),
  E("iso4035", "Šestihranná matice nízká", (k) => { hexHead(k, 32, 9, 40); k.poly("base", "top", ngon(6, 24, 16, 20, 0, 12)); k.C("cut", 2, 24, 16, 9.5, undefined, 5.6); k.F("dark", "flat", "M16.5 16A7.5 4.2 0 1 0 31.5 16A7.5 4.2 0 1 0 16.500 16Z"); }),
  E("iso7089", "Podložka plochá", (k) => ring(k, 16, 8.5)),
  E("din9021", "Podložka velká", (k) => ring(k, 22, 7)),
  E("din975", "Závitová tyč", (k) => { shank(k, 12, 2, 46, 2, 1); }),
  E("iso7045", "Šroub s půlkulatou hlavou, kříž", (k) => { k.disk("base", "top", 14, 14, 11.5); cross(k, 14, 14, 5.5); k.F("base", "right", "M26 13C26 3 46 3 46 13Z"); k.R("base", "top", 32, 13, 8, 31); thr(k, 32, 40, 14, 43); }),
  E("iso7046", "Šroub se zápustnou hlavou, kříž", (k) => { k.disk("base", "top", 14, 14, 11.5); cross(k, 14, 14, 5.5); k.poly("base", "right", [[26, 5], [46, 5], [40, 14], [32, 14]]); k.R("base", "top", 32, 14, 8, 30); thr(k, 32, 40, 15, 43); }),
  E("din985", "Pojistná matice s nylonem", (k) => { k.poly("base", "top", ngon(6, 24, 24, 21)); k.disk("ref", "flat", 24, 24, 14); k.disk("dark", "flat", 24, 24, 8); }),
  E("din6923", "Matice s přírubou", (k) => { k.disk("base", "right", 24, 24, 22); k.poly("base", "top", ngon(6, 24, 24, 16)); k.disk("dark", "flat", 24, 24, 7); }),
  E("din315", "Křídlová matice", (k) => { k.F("base", "right", "M17 30L4 12C2 6 9 3 13 8L21 22Z"); k.F("base", "right", "M31 30L44 12C46 6 39 3 35 8L27 22Z"); k.R("base", "top", 14, 22, 20, 18, 3); k.S("cut", 1.7, "M20 23V39M24 23V39M28 23V39"); }),
  E("din127", "Pružná podložka", (k) => { ring(k, 19, 11); k.poly("paper", "flat", [[30, 4], [36, 7], [31, 18], [27, 14]]); }),
  E("din6798", "Vějířová podložka", (k) => { k.F("base", "top", gearD(24, 24, 17, 16)); k.disk("dark", "flat", 24, 24, 9); }),
  E("din7349", "Podložka silná", (k) => { k.cylZ("base", 0, 0, 0, 11, 14); k.holeZ("base", 0, 0, 11, 7, 7); }, 31),
  E("din938", "Závrtný šroub b1 = 1d", (k) => { k.R("base", "top", 18, 3, 12, 42, 2); thr(k, 18, 30, 3, 21); thr(k, 18, 30, 34, 45); }),
  E("din939", "Závrtný šroub b1 = 1,25d", (k) => { k.R("base", "top", 18, 3, 12, 42, 2); thr(k, 18, 30, 3, 17); thr(k, 18, 30, 27, 45); }),
  E("din580", "Šroub s okem", (k) => { k.disk("base", "top", 24, 15, 12.5); k.disk("paper", "flat", 24, 15, 6.5); k.R("base", "right", 14, 27, 20, 4, 1); shank(k, 9, 31, 46); }),
  E("din660", "Nýt s půlkulatou hlavou", (k) => { k.F("base", "right", "M11 17C11 1 37 1 37 17Z"); k.R("base", "top", 18, 17, 12, 27, 1); }),
  E("din7981", "Samořezný šroub", (k) => { k.F("base", "right", "M11 14C11 1 37 1 37 14Z"); k.poly("base", "top", [[18, 14], [30, 14], [29, 36], [24, 46], [19, 36]]); thr(k, 16, 32, 15, 38, 6); }),
  E("iso8734", "Válcový kolík kalený", (k) => { pin(k, 14, 4, 44, "ref", 2); k.S("white", 2, "M21 9V39"); }),
  E("iso2338", "Válcový kolík nekalený", (k) => { k.R("base", "top", 17, 4, 14, 40, 5); k.S("grey", 1.8, "M27 10V38"); }),
  E("iso8752", "Pružný kolík", (k) => { k.cylZ("base", 0, 0, 0, 30, 9); k.holeZ("base", 0, 0, 30, 5.5, 8); k.L("ink", 3.4, [[24, 18], [24, 45]]); }, 40),
  E("din6885", "Těsné pero", (k) => { k.box("ref", -15, -4.5, 0, 15, 4.5, 9); }, 31),
  E("din471", "Pojistný kroužek pro hřídel", (k) => { k.C("ink", 9, 24, 25, 15); k.C("ref", 6, 24, 25, 15); k.poly("paper", "flat", [[18, 2], [30, 2], [27, 16], [21, 16]]); k.D(16, 8, 5); k.D(32, 8, 5); }),
  E("din472", "Pojistný kroužek pro díru", (k) => { k.C("ink", 9, 24, 24, 18); k.C("ref", 6, 24, 24, 18); k.poly("paper", "flat", [[19, 1], [29, 1], [28, 14], [20, 14]]); k.D(16, 14, 5); k.D(32, 14, 5); }),
  E("oring", "O-kroužek", (k) => { k.C("ink", 9, 24, 24, 17); k.C("dark", 6, 24, 24, 17); k.C("ink", 6, 24, 24, 17); k.A("white", 1.8, 24, 24, 18, 110, 160); }),
  E("spring", "Tlačná pružina", (k) => { spring(k, 24, 5, 43, 12, 5, 4); k.L("ink", 3, [[9, 3], [39, 3]]); k.L("ink", 3, [[9, 45], [39, 45]]); }),
  E("iso2339", "Kuželový kolík", (k) => k.poly("ref", "flat", [[15, 4], [33, 4], [29, 44], [19, 44]])),
  E("din1473", "Rýhovaný kolík po celé délce", (k) => { pin(k, 15, 3, 45); k.S("white", 2.2, "M20 8V40M24 8V40M28 8V40"); }),
  E("din1474", "Rýhovaný kolík na polovině", (k) => { pin(k, 15, 3, 45); k.S("white", 2.2, "M20 26V40M24 26V40M28 26V40"); }),
  E("din6888", "Úsečové pero (Woodruff)", (k) => k.F("ref", "flat", "M4 16H44A20 20 0 0 1 4 16Z")),
  E("din1444", "Čep s hlavou", (k) => { k.R("base", "right", 12, 3, 24, 8, 1.5); pin(k, 15, 11, 45, "ref", 2); k.disk("dark", "flat", 24, 37, 3); }),
  E("din1443", "Čep bez hlavy", (k) => { pin(k, 16, 3, 45); k.disk("dark", "flat", 24, 11, 3); k.disk("dark", "flat", 24, 37, 3); }),
  E("iso1234", "Závlačka", (k) => { for (const [r, w] of [["ink", 7], ["ref", 4]]) k.S(r, w, "M17 18V44M23 18V40M17 18C6 4 34 4 23 18"); }),
  E("springExt", "Tažná pružina s očky", (k) => { spring(k, 24, 12, 36, 10, 5, 3.2); k.C("add", 3.2, 24, 7, 5); k.C("add", 3.2, 24, 41, 5); }),
  E("springTorsion", "Zkrutná pružina", (k) => { for (const [r, w] of [["ink", 7], ["add", 4]]) { k.C(r, w, 24, 27, 11); k.L(r, w, [[35, 27], [35, 4]]); k.L(r, w, [[24, 38], [46, 38]]); } }),
  E("din2093", "Talířová pružina", (k) => { k.poly("add", "flat", [[3, 36], [16, 14], [32, 14], [45, 36], [38, 36], [29, 20], [19, 20], [10, 36]]); k.S("grey", 1.8, "M24 6V44", "5 3"); }),
  E("gasstrut", "Plynová vzpěra", (k) => { k.R("ref", "flat", 15, 21, 18, 21, 2); k.R("base", "top", 21.5, 6, 5, 15); k.disk("base", "right", 24, 5, 4); k.disk("base", "right", 24, 44, 3.6); }),
  E("bearing6", "Kuličkové ložisko", (k) => { k.disk("base", "right", 24, 24, 22); k.disk("base", "top", 24, 24, 16.5); for (const [x, y] of ngon(8, 24, 24, 14)) k.D(x, y, 3.6); k.disk("base", "right", 24, 24, 10); k.disk("dark", "flat", 24, 24, 6); }),
  E("bearingTapered", "Kuželíkové ložisko", (k) => { k.poly("base", "right", [[4, 4], [44, 4], [44, 15], [4, 10]]); k.poly("ref", "flat", [[8, 11], [40, 15.5], [40, 27], [8, 18]]); k.poly("base", "top", [[4, 20], [44, 29], [44, 36], [4, 36]]); k.S("grey", 1.8, "M3 43H45", "6 3"); }),
  E("bearingThrust", "Axiální ložisko", (k) => { k.R("base", "right", 4, 6, 40, 10, 2); k.R("base", "right", 4, 32, 40, 10, 2); for (const x of [10, 19.5, 28.5, 38]) k.D(x, 24, 5.6); }),
  E("bearingNeedle", "Jehlové ložisko", (k) => { k.R("base", "right", 4, 5, 40, 38, 3); for (let i = 0; i < 5; i++) k.R("ref", "flat", 8 + i * 6.8, 11, 4.8, 26, 2); }),
  E("ucp", "Ložiskové těleso stojaté", (k) => { k.F("base", "right", "M2 44V36H9C9 4 39 4 39 36H46V44Z"); k.disk("base", "top", 24, 25, 11); k.disk("ref", "flat", 24, 25, 7.5); k.disk("dark", "flat", 24, 25, 4); }),
  E("bushing", "Kluzné pouzdro", (k) => { k.cylZ("yel", 0, 0, 0, 24, 11); k.holeZ("base", 0, 0, 24, 7, 9); }, 38),
  E("gear", "Kolo s přímými zuby", (k) => { k.F("add", "flat", gearD(24, 24, 17, 14)); k.disk("base", "top", 24, 24, 6); }),
  E("gearInternal", "Kolo s vnitřním ozubením", (k) => { k.disk("add", "flat", 24, 24, 22); k.F("paper", "flat", gearD(24, 24, 12.5, 14)); }),
  E("rack", "Ozubený hřeben", (k) => k.F("add", "flat", "M2 42V26L6 26L9 14H14L17 26H20L23 14H28L31 26H34L37 14H42L46 28V42Z")),
  E("sprocket", "Řetězové kolo", (k) => { k.F("add", "flat", gearD(24, 24, 16, 9, 0.34)); for (const [x, y] of ngon(9, 24, 24, 20, 0.35)) k.disk("yel", "flat", x, y, 2.6); k.disk("base", "top", 24, 24, 6); }),
  E("htd", "Ozubená řemenice", (k) => { k.R("base", "right", 4, 7, 6, 34, 1); k.R("base", "right", 38, 7, 6, 34, 1); k.R("add", "flat", 10, 11, 28, 26); k.S("white", 2.4, "M11 17H37M11 24H37M11 31H37"); }),
  E("vpulley", "Klínová řemenice", (k) => { k.poly("add", "flat", [[8, 4], [16, 4], [21, 13], [27, 13], [32, 4], [40, 4], [40, 44], [32, 44], [27, 35], [21, 35], [16, 44], [8, 44]]); k.S("grey", 1.8, "M3 24H45", "6 3"); k.poly("yel", "flat", [[17.5, 5], [30.5, 5], [27, 11.5], [21, 11.5]]); }),
  E("gearHelical", "Kolo se šikmými zuby", (k) => { k.R("add", "flat", 6, 10, 36, 28, 2); k.S("white", 2.4, "M9 36L17 12M16 36L24 12M23 36L31 12M30 36L38 12"); k.S("grey", 1.8, "M24 3V9M24 39V45"); }),
  E("gearBevel", "Kuželové kolo", (k) => { k.poly("add", "flat", [[16, 8], [32, 8], [45, 34], [3, 34]]); k.S("white", 2.2, "M19 10L10 32M23 10L20 32M26 10L30 32M30 10L39 32"); k.R("base", "right", 16, 34, 16, 8); }),
  E("worm", "Šnek", (k) => { k.R("base", "right", 19, 2, 10, 44); k.R("add", "flat", 11, 9, 26, 30, 2); k.S("white", 3, "M12 20L36 12M12 28L36 20M12 36L36 28"); }),
  E("wormWheel", "Šnekové kolo", (k) => { k.F("add", "flat", gearD(27, 24, 15, 13)); k.disk("base", "top", 27, 24, 5); k.R("yel", "flat", 1, 8, 9, 32, 2); k.S("ink", 1.8, "M1 18L10 14M1 26L10 22M1 34L10 30"); }),
  E("ipe", "Nosník IPE", (k) => bar(k, I(18, 32, 4, 4, 8))),
  E("hea", "Nosník HEA", (k) => bar(k, I(30, 26, 4, 4, 4))),
  E("heb", "Nosník HEB", (k) => bar(k, I(30, 30, 7, 7, 4))),
  E("upn", "Profil U", (k) => bar(k, [[6, 14], [28, 14], [28, 19], [12, 19], [12, 39], [28, 39], [28, 44], [6, 44]])),
  E("angle", "Úhelník L", (k) => bar(k, [[5, 14], [11, 14], [11, 38], [34, 38], [34, 44], [5, 44]])),
  E("hollow", "Uzavřený profil", (k) => bar(k, box4(5, 17, 27, 27), 11, -10, [box4(10, 22, 17, 17)])),
  E("chs", "Trubka kruhová", (k) => { k.cylZ("base", 0, 0, 0, 30, 9); k.holeZ("base", 0, 0, 30, 6.8, 9); }, 40),
  E("flat", "Plochá tyč", (k) => bar(k, box4(4, 32, 30, 8))),
  E("round", "Kulatina", (k) => { k.cylZ("base", 0, 0, 0, 30, 9); }, 40),
  E("square", "Čtvercová tyč", (k) => bar(k, box4(7, 20, 22, 22))),
  E("hexbar", "Šestihranná tyč", (k) => bar(k, ngon(6, 19, 29, 14.5))),
  E("tslot", "Hliníkový profil s T-drážkou", (k) => { k.R("base", "right", 4, 4, 40, 40, 2); for (const a of [0, 90, 180, 270]) { const t = ([x, y]) => { const r = (a * PI) / 180; return [24 + x * cos(r) - y * sin(r), 24 + x * sin(r) + y * cos(r)]; }; k.poly("dark", "flat", [[-4, -20], [4, -20], [4, -15], [9, -15], [5, -9], [-5, -9], [-9, -15], [-4, -15]].map(t)); } k.disk("ref", "flat", 24, 24, 4); }),
  E("tnut", "T-matice do drážky", (k) => { k.poly("ref", "flat", [[16, 8], [32, 8], [32, 19], [44, 19], [44, 27], [34, 38], [14, 38], [4, 27], [4, 19], [16, 19]]); k.R("dark", "flat", 20, 8, 8, 30); k.S("cut", 1.8, "M20 14H28M20 20H28M20 26H28M20 32H28"); }),
  E("alubracket", "Úhelník pro profily", (k) => { k.F("ref", "flat", "M5 4H13V29L19 35H44V43H5Z"); k.poly("ref", "tint", [[13, 16], [13, 29], [19, 35], [32, 35]]); k.disk("dark", "flat", 9, 13, 2.4); k.disk("dark", "flat", 35, 39, 2.4); }),
  E("hgr", "Kolejnice HGR", (k) => { bar(k, [[8, 22], [26, 22], [26, 27], [23, 31], [27, 36], [27, 44], [7, 44], [7, 36], [11, 31], [8, 27]], 13, -14); k.F("dark", "flat", "M21 15A4 2.4 0 1 0 29 15A4 2.4 0 1 0 21 15Z"); }),
  E("hgh", "Vozík HGH (úzký)", (k) => { k.poly("base", "right", [[17, 26], [31, 26], [31, 32], [28, 36], [32, 45], [16, 45], [20, 36], [17, 32]]); k.F("ref", "flat", "M10 6H38V40H33V24H15V40H10Z"); k.S("white", 2, "M16 7V13M32 7V13"); }),
  E("hgw", "Vozík HGW (přírubový)", (k) => { k.poly("base", "right", [[17, 26], [31, 26], [31, 32], [28, 36], [32, 45], [16, 45], [20, 36], [17, 32]]); k.F("ref", "flat", "M2 8H46V18H38V40H33V24H15V40H10V18H2Z"); k.S("white", 2, "M6 9V17M42 9V17"); }),
  E("sfu", "Kuličkový šroub s maticí", (k) => { k.R("base", "top", 19, 2, 10, 44, 1); thr(k, 19, 29, 0, 46, 5); k.R("ref", "flat", 6, 14, 36, 7, 1); k.R("ref", "flat", 12, 21, 24, 16, 1); }),
  E("shaftW", "Vodicí tyč kalená", (k) => { k.R("ref", "flat", 18, 2, 12, 44, 2); k.S("white", 2, "M22 6V42"); k.R("cut", "flat", 14, 8, 20, 4, 1); k.R("cut", "flat", 14, 36, 20, 4, 1); }),
  E("shf", "Domeček tyče SHF", (k) => { k.F("base", "right", "M2 24C2 16 10 17 12 13C17 2 31 2 36 13C38 17 46 16 46 24S38 31 36 35C31 46 17 46 12 35C10 31 2 32 2 24Z"); k.disk("ref", "flat", 24, 24, 8); k.disk("dark", "flat", 7.5, 24, 2.4); k.disk("dark", "flat", 40.5, 24, 2.4); }),
  E("lm", "Lineární pouzdro LM", (k) => { k.cylZ("ref", 0, 0, 0, 28, 11); k.holeZ("base", 0, 0, 28, 6.5, 9); k.S("white", 2, "M10.500 30C16 37 32 37 37.500 30"); }, 40),
  E("scuu", "Těleso pouzdra SC", (k) => { k.R("base", "right", 4, 8, 40, 34, 2); k.disk("ref", "flat", 24, 26, 12); k.disk("dark", "flat", 24, 26, 7); k.S("cut", 2, "M9 9V16M39 9V16"); }),
  E("cyl15552", "Pneumatický válec ISO 15552", (k) => { k.R("base", "right", 11, 15, 26, 6, 1); k.R("base", "right", 11, 39, 26, 6, 1); k.R("ref", "flat", 13, 21, 22, 18); k.S("white", 1.8, "M18 22V38M30 22V38"); k.R("base", "top", 21, 2, 6, 13); k.S("cut", 1.6, "M21 5L27 7"); }),
  E("cyl6432", "Miniválec ISO 6432", (k) => { k.R("ref", "flat", 15, 16, 18, 22, 5); k.R("base", "right", 19, 11, 10, 5); k.R("base", "top", 21.5, 1, 5, 10); k.disk("base", "right", 24, 42, 4.5); k.disk("dark", "flat", 24, 42, 1.6); }),
  E("pushfit", "Nástrčné šroubení", (k) => { k.R("ref", "flat", 13, 3, 22, 13, 4); hexHead(k, 16, 10, 30); shank(k, 14, 26, 45); }),
  E("pipeR", "Závitová trubka", (k) => { k.R("base", "top", 12, 2, 24, 44); k.poly("base", "right", [[12, 2], [36, 2], [35, 14], [13, 14]]); thr(k, 12, 36, 1, 15, 3.6); k.poly("base", "right", [[13, 34], [35, 34], [36, 46], [12, 46]]); thr(k, 12, 36, 33, 47, 3.6); }),
  E("flangePN16", "Příruba PN16", (k) => { k.disk("base", "right", 24, 24, 22); k.disk("base", "top", 24, 24, 12.5); k.disk("dark", "flat", 24, 24, 8); for (const [x, y] of ngon(4, 24, 24, 17.3, PI / 4)) k.disk("ref", "flat", x, y, 2.8); }),
  E("hosebarb", "Hadicový nátrubek", (k) => { k.poly("ref", "flat", [[19, 2], [29, 2], [32, 9], [29, 9], [32, 16], [29, 16], [32, 23], [16, 23], [19, 16], [16, 16], [19, 9], [16, 9]]); hexHead(k, 23, 8, 28); shank(k, 14, 31, 46); }),
  E("mGuidePillar", "Vodicí sloupek s límcem", (k) => { k.R("base", "right", 11, 38, 26, 7, 1); k.R("ref", "flat", 15, 24, 18, 14); pin(k, 14, 3, 24); }),
  E("mGuideBush", "Vodicí pouzdro s límcem", (k) => { k.R("ref", "flat", 6, 5, 36, 8, 1); k.R("ref", "flat", 10, 13, 28, 30); k.R("dark", "flat", 18, 5, 12, 38); }),
  E("mEjector", "Vyhazovač válcový", (k) => { k.R("base", "right", 15, 40, 18, 5, 1); k.R("ref", "flat", 21, 9, 6, 31); k.V("add", 2.4, [36, 26], [36, 6], 8); }),
  E("mReturnPin", "Vratný kolík", (k) => { k.R("base", "right", 13, 40, 22, 5, 1); k.R("ref", "flat", 18, 4, 12, 36); k.V("cut", 2.4, [40, 8], [40, 30], 8); }),
  E("mLocatingRing", "Středicí kroužek", (k) => { ring(k, 22, 8, "ref", "flat"); for (const [x, y] of ngon(4, 24, 24, 15, PI / 4)) k.disk("dark", "flat", x, y, 2.6); }),
  E("mSprueBush", "Vtoková vložka", (k) => { k.poly("base", "right", [[8, 6], [40, 6], [40, 16], [32, 16], [32, 44], [16, 44], [16, 16], [8, 16]]); k.poly("cut", "flat", [[18, 6], [30, 6], [25.5, 14], [28, 44], [20, 44], [22.500, 14]]); }),
  E("mSupportPillar", "Opěrný sloupek", (k) => { k.R("base", "right", 4, 2, 40, 6); k.R("base", "right", 4, 40, 40, 6); k.R("ref", "flat", 14, 8, 20, 32); k.S("cut", 2, "M24 38V31", "2 2"); }),
  E("mStopButton", "Dosedka", (k) => { k.cylZ("ref", 0, 0, 0, 7, 14); k.holeZ("base", 0, 0, 7, 4, 5); }, 29),
  E("mPillarZ01", "Sloupek bez límce", (k) => { k.R("ref", "flat", 14, 26, 20, 19); pin(k, 15, 3, 26); }),
  E("mBushZ11", "Pouzdro bez límce", (k) => { k.R("ref", "flat", 9, 5, 30, 38, 1); k.R("dark", "flat", 17, 5, 14, 38); }),
  E("mEjectorSleeve", "Vyhazovací trubka", (k) => { k.R("base", "right", 12, 39, 24, 6, 1); k.R("ref", "flat", 17, 10, 14, 29); k.R("dark", "flat", 21, 10, 6, 35); k.R("yel", "flat", 22, 3, 4, 42); }),
  E("mFlatEjector", "Plochý vyhazovač", (k) => { k.R("base", "right", 14, 40, 20, 5, 1); k.R("base", "top", 18, 26, 12, 14); k.R("ref", "flat", 21, 3, 6, 23); k.R("ref", "flat", 36, 8, 4, 14); k.S("grey", 1.6, "M29 14H34", "2 2"); }),
  E("mAngledPin", "Šikmý čep", (k) => { k.poly("ref", "flat", [[18, 9], [27, 5], [42, 38], [38, 44], [33, 42]]); k.poly("base", "right", [[13, 6], [29, 0.8], [31.500, 6], [15.500, 12]]); k.S("grey", 1.8, "M12 14V44", "4 3"); }),
  E("mCoolingPlug", "Temperační spojka", (k) => { k.F("ref", "flat", "M18 2H30V8L27 11L30 14V20H18V14L21 11L18 8Z"); hexHead(k, 20, 9, 28); shank(k, 14, 29, 45); k.S("ref", 2.4, "M40 6V24"); }),
  E("mDateStamp", "Datumovka", (k) => { k.disk("base", "right", 24, 24, 22); k.disk("base", "top", 24, 24, 11); for (const [x, y] of ngon(12, 24, 24, 16.5)) k.C("ink", 2.2, x, y, 0.5); k.arrow("cut", [24, 31], [24, 16], 4, 10, 7); }),
].map(([[id], v]) => [id, v]));
