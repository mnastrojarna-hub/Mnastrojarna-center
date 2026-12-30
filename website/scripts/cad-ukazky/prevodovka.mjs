// Vlna 27 (UK27-05): dvoustupňová převodovka se šikmými zuby, i = 9. Osy hřídelů podél Y ve výšce dělicí roviny z = 0.
// 1. stupeň m 1,5 z 21/63 β 15° a 66 · 2. stupeň m 2 z 19/57 β 12° a 78 (posunutí profilu podle DIN 3992 z příkazu soukolí).
import { cara, cisla, hranol, Kniha, kvadr, R, rotace, valec } from "./lib.mjs";
import { hridel } from "./hridel.mjs";

const XA = 0, XB = 66, XC = 144;
export const LOZ = { A: { x: XA, d: 20, D: 47, B: 14, n: "6204" }, B: { x: XB, d: 25, D: 52, B: 15, n: "6205" }, C: { x: XC, d: 35, D: 72, B: 17, n: "6207" } };
const C = { skrin: "#5D7FA3", viko: "#7E9DBD", hridel: "#C3CAD3", pastorek: "#E0803A", kolo: "#E9BE4B", lozisko: "#AEB6C0", tesneni: "#2F3437", pero: "#D6478A", vicko: "#3F5F82", sroub: "#3C4248", ostatni: "#C9974B" };
const k = new Kniha();
const um = []; // { dil, sk, pos, rot }
let cis = 0;
const dil = (n, r, o = {}) => k.dil(n, r, { cislo: `960-01-${String(++cis).padStart(2, "0")}`, ...o });
const vloz = (dil, sk, pos = [0, 0, 0], rot = null) => um.push({ dil, sk, pos, rot });
const osaY = [-90, 0, 0]; // osa dílu Z → +Y sestavy, směr −Y dílu míří nahoru

const VRUBY = (pts) => `čára ${pts.map(([z, r]) => `${R(r)} ${R(z)}`).join(" ")} uzavřít`;
const rotacni = (pts) => rotace(VRUBY(pts), 0, 0);
/** drážka pro těsné pero v horní straně hřídele (směr −Y dílu): střed z0, délka l, šířka b, dno ve výšce h */
const pero = (z0, l, b, h) => [kvadr(-b / 2, -h - 12, z0 - l / 2 + b / 2, b / 2, -h, z0 + l / 2 - b / 2, "odebrat"), ...[-1, 1].map((s) => `válec ${b} 12 v 0 ${R(-h - 12)} ${R(z0 + s * (l / 2 - b / 2))} osa Y odebrat`)];

// ---------- hřídele a kola ----------
dil("Vstupní hřídel s pastorkem z21", [
  rotacni([[-56, 0], [-56, 9], [-55, 10], [-40, 10], [-40, 12.5], [40, 12.5], [40, 10], [69, 10], [69, 9], [107, 9], [108, 8], [108, 0]]),
  "kolo šikmé m 1.5 z 21 beta 15 pravé x 0.3677 k 0.0209 vůle 0.03 b 24 sražení 0.8 v 0 0 -28 operace přidat",
  pero(88, 32, 6, 5.5), "díra 3.15 hloubka 8 v 0 0 108",
], { material: "1.7131", barva: C.pastorek });
vloz("Vstupní hřídel s pastorkem z21", "A", [XA, 0, 0], osaY);
dil("Předlohová hřídel s pastorkem z19", [
  rotacni([[-57, 0], [-57, 11.5], [-56, 12.5], [-28.5, 12.5], [-28.5, 14.5], [-28, 15], [-5, 15], [-5, 17], [1, 17], [1, 15.5], [40, 15.5], [40, 12.5], [56, 12.5], [57, 11.5], [57, 0]]),
  "kolo šikmé m 2 z 19 beta 12 pravé x 0.2718 k 0.0021 vůle 0.04 b 33 sražení 1 v 0 0 2 operace přidat",
  pero(-17, 18, 8, 11),
], { material: "1.7131", barva: C.pastorek });
vloz("Předlohová hřídel s pastorkem z19", "B", [XB, 0, 0], osaY);
const kolo = (n, m, z, beta, x, kk, jn, b, d, sir, t2, nat, odl) => dil(n, [`kolo šikmé m ${m} z ${z} beta ${beta} levé x ${x} k ${kk} vůle ${jn} b ${b} díra ${d} sražení 0.8 ${odl} natočení ${R(nat, 6)}`, kvadr(-sir / 2, -(d / 2 + t2), -1, sir / 2, 0, b + 1, "odebrat"), "srazit 0.6 hrany kruhové horní".replace("srazit", "#srazit")], { material: "1.7131", barva: C.kolo });
kolo("Kolo 1. stupně z63", 1.5, 63, 15, 0.1717, 0.0209, 0.03, 22, 30, 8, 3.3, 180 - 180 / 63, "stojina 10 díry 6 14 66");
vloz("Kolo 1. stupně z63", "B", [XB, -28, 0], osaY);
kolo("Kolo 2. stupně z57", 2, 57, 12, -0.1187, 0.0021, 0.04, 32, 42, 12, 3.3, 180 - 180 / 57, "stojina 14 díry 6 16 86");
vloz("Kolo 2. stupně z57", "C", [XC, 2, 0], osaY);
for (const l of hridel()) if (l.startsWith("nový díl")) k.poradi.push(`\n${hridel().join("\n")}`), k.dily.set("Výstupní hřídel převodovky", { cislo: "960-01-05" }), cis++;
vloz("Výstupní hřídel převodovky", "C", [XC, 62, 0], [0, 0, -90]);
vloz("Pero A 8×7×18", "B", [XB, -17, 11], [0, 0, 90]);
vloz("Pero A 12×8×28", "C", [XC, 19, 16], [0, 0, 90]);
vloz("Pero A 6×6×32", "A", [XA, 88, 5.5], [0, 0, 90]);
dil("Rozpěrný kroužek 25/33×11,5", ["trubka 33 25.1 11.5"], { material: "1.0503", barva: C.ostatni });
vloz("Rozpěrný kroužek 25/33×11,5", "B", [XB, -40, 0], osaY);
dil("Rozpěrný kroužek 35/44×5,9", ["trubka 44 35.1 5.9"], { material: "1.0503", barva: C.ostatni });
vloz("Rozpěrný kroužek 35/44×5,9", "C", [XC, 34.1, 0], osaY);
dil("Pojistný kroužek 35 DIN 471", ["trubka 41 33 1.5", kvadr(-4, 0, -1, 4, 30, 3, "odebrat"), ...[1, -1].flatMap((s) => [`válec 5.5 1.5 v ${s * 6.5} 18.6 0`, `válec 2.5 4 v ${s * 6.5} 18.6 -1 odebrat`])], { material: "1.1231", barva: C.sroub });
vloz("Pojistný kroužek 35 DIN 471", "C", [XC, 57.05, 0], osaY);
for (const [j, l] of Object.entries(LOZ)) {
  vloz(`Ložisko ${l.n}-2RS`, j, [l.x, 40, 0], osaY);
  vloz(`Ložisko ${l.n}-2RS`, j, [l.x, -40, 0], [90, 0, 0]);
}

// ---------- víčka ložisek (vsazená, drží je drážka v dělené skříni) ----------
const RIM = [58, 62];
function vicko(j, bore) {
  const { D, B, d } = LOZ[j], z0 = 40 + B, R0 = D / 2 - 0.02, Rr = D / 2 + 3.9;
  const tes = bore ? { 20: [35, 7], 35: [50, 8] }[d] : null;
  const vnitrni = bore ? [[66, tes[0] / 2], [66 - tes[1], tes[0] / 2], [66 - tes[1], d / 2 + 1], [z0, d / 2 + 1]] : [[66, 0], [62.6, 0], [62.6, D / 2 - 7], [z0, D / 2 - 7]];
  const n = `${bore ? "Průchozí" : "Slepé"} víčko ložiska Ø${D}`;
  dil(n, [rotacni([[z0, R0], [RIM[0] + 0.05, R0], [RIM[0] + 0.05, Rr], [RIM[1] - 0.05, Rr], [RIM[1] - 0.05, R0], [65, R0], [66, R0 - 1], ...vnitrni])], { material: "EN-GJL-250", barva: C.vicko });
  if (bore) {
    const t = `Hřídelový těsnicí kroužek ${d}×${tes[0]}×${tes[1]}`;
    if (!k.dily.has(t)) dil(t, [rotacni([[0, d / 2 + 0.05], [0, tes[0] / 2 - 0.02], [tes[1], tes[0] / 2 - 0.02], [tes[1], tes[0] / 2 - 2], [2, tes[0] / 2 - 2], [2, d / 2 + 2.5], [4, d / 2 + 2], [3, d / 2 + 0.05]])], { material: "NBR", barva: C.tesneni });
  }
  return n;
}
const V = { A0: vicko("A", false), A1: vicko("A", true), B0: vicko("B", false), C0: vicko("C", false), C1: vicko("C", true) };
vloz(V.A1, "skrin", [XA, 0, 0], osaY); vloz(V.A0, "skrin", [XA, 0, 0], [90, 0, 0]);
vloz(V.B0, "skrin", [XB, 0, 0], osaY); vloz(V.B0, "skrin", [XB, 0, 0], [90, 0, 0]);
vloz(V.C0, "skrin", [XC, 0, 0], osaY); vloz(V.C1, "skrin", [XC, 0, 0], [90, 0, 0]);
vloz("Hřídelový těsnicí kroužek 20×35×7", "skrin", [XA, 59, 0], osaY);
vloz("Hřídelový těsnicí kroužek 35×50×8", "skrin", [XC, -58, 0], [90, 0, 0]);

// ---------- skříň ----------
const xz = (pts, y0, y1, op = "") => [`skica XZ odsazení ${R(-y0)}: ${cara(pts, op.r ?? 0)}`, `vysunout ${R(y1 - y0)} obráceně${op.op ? ` ${op.op}` : ""}`];
const FL = { x0: -60, x1: 246, y: 66 };
const SED = [[31.75, 54], [100, 54], [-44, 54], [202, 54]]; // šrouby u ložisek
const KRAJ = [[-52, 0], [238, 28], [238, -28]];
const KOL = [[-52, 30], [238, 50]];
const lozeni = (r) => {
  for (const l of Object.values(LOZ)) {
    r.push(`válec ${l.D} 140 v ${l.x} -70 0 osa Y odebrat`);
    for (const y of [RIM[0], -RIM[1]]) r.push(`válec ${l.D + 8} ${RIM[1] - RIM[0]} v ${l.x} ${y} 0 osa Y odebrat`);
  }
};
const boss = (l, z) => [`válec ${l.D + 28} 128 v ${l.x} -64 0 osa Y`];
{
  const r = [
    hranol(cara([[-40, -46], [226, -46], [226, 46], [-40, 46]], 14), -84, 0),
    hranol(cara([[FL.x0, -FL.y], [FL.x1, -FL.y], [FL.x1, FL.y], [FL.x0, FL.y]], 16), -14, 0),
    hranol(cara([[-52, -66], [238, -66], [238, 66], [-52, 66]], 12), -98, -82),
    ...[46, -64].map((y) => hranol(cara([[-54, y], [212, y], [212, y + 18], [-54, y + 18]], 6), -34, 0)),
    ...Object.values(LOZ).map((l) => boss(l)),
    ...[XA, XB, XC].flatMap((x) => [45, -62].map((y) => kvadr(x - 5, y, -90, x + 5, y + 17, -20))),
    kvadr(-100, -100, 0, 300, 100, 120, "odebrat"),
    hranol(cara([[-30, -37], [216, -37], [216, 37], [-30, 37]], 8), -76, 1, "odebrat"),
  ];
  lozeni(r);
  r.push(`díra závit M8 hloubka 30 hloubka-závitu 24 ${SED.flatMap(([x, y]) => [[x, y], [x, -y]]).map(([x, y]) => `v ${x} ${y} 0`).join(" ")}`);
  r.push(`díra závit M8 hloubka 22 hloubka-závitu 14 ${KRAJ.map(([x, y]) => `v ${x} ${y} 0`).join(" ")}`);
  r.push(`díra 8 hloubka 14 dno ploché ${KOL.map(([x, y]) => `v ${x} ${y} 0`).join(" ")}`);
  r.push(`díra 13 skrz ${[[-38, 54], [-38, -54], [224, 54], [224, -54]].map(([x, y]) => `v ${x} ${y} -82`).join(" ")} zahloubení 26 1`);
  r.push(`díra závit M14x1.5 hloubka 14 dno ploché v 226 0 -68 směr -1 0 0`, `díra závit M20x1.5 hloubka 14 dno ploché v 226 0 -40 směr -1 0 0`);
  dil("Spodní díl skříně", r, { material: "EN-GJL-250", barva: C.skrin });
  vloz("Spodní díl skříně", "skrin");
}
{
  const OB = [[-40, -16], [226, -16], [226, 44], [192, 84], [58, 84], [-2, 58], [-40, 24]];
  const VN = [[-30, -16], [216, -16], [216, 40], [188, 74], [60, 74], [2, 49], [-30, 20]];
  const r = [
    xz(OB, -46, 46, { r: 9 }), "zaoblit 5 hrany -Y", "zaoblit 5 hrany +Y",
    hranol(cara([[FL.x0, -FL.y], [FL.x1, -FL.y], [FL.x1, FL.y], [FL.x0, FL.y]], 16), 0, 14),
    ...[46, -64].map((y) => hranol(cara([[-54, y], [212, y], [212, y + 18], [-54, y + 18]], 6), 0, 34)),
    ...Object.values(LOZ).map((l) => boss(l)),
    kvadr(-100, -100, -120, 300, 100, 0, "odebrat"),
    xz(VN, -37, 37, { r: 5, op: "odebrat" }),
  ];
  lozeni(r);
  r.push(`díra 9 skrz ${SED.flatMap(([x, y]) => [[x, y], [x, -y]]).map(([x, y]) => `v ${x} ${y} 34`).join(" ")}`, `díra 9 skrz ${KRAJ.map(([x, y]) => `v ${x} ${y} 14`).join(" ")}`);
  r.push(`díra 8 skrz ${KOL.map(([x, y]) => `v ${x} ${y} 14`).join(" ")}`);
  r.push(hranol(cara([[106, -26], [144, -26], [144, 26], [106, 26]], 6), 70, 90, "odebrat"));
  r.push(`díra závit M6 skrz ${MV().map(([x, y]) => `v ${x} ${y} 84`).join(" ")}`);
  r.push(`díra závit M12 skrz v 76 0 84 v 174 0 84`);
  dil("Horní díl skříně", r, { material: "EN-GJL-250", barva: C.viko });
  vloz("Horní díl skříně", "viko");
}
function MV() { return [[99, -33], [125, -33], [151, -33], [99, 33], [125, 33], [151, 33]]; }
dil("Těsnění montážního víka", [hranol(cara([[92, -40], [158, -40], [158, 40], [92, 40]], 6), 84, 85), hranol(cara([[106, -26], [144, -26], [144, 26], [106, 26]], 6), 83, 86, "odebrat"), `díra 6.6 skrz ${MV().map(([x, y]) => `v ${x} ${y} 85`).join(" ")}`], { material: "NBR", barva: C.tesneni });
dil("Montážní víko", [hranol(cara([[92, -40], [158, -40], [158, 40], [92, 40]], 6), 85, 91), "srazit 0.8 hrany horní", `díra 6.6 skrz ${MV().map(([x, y]) => `v ${x} ${y} 91`).join(" ")}`, "díra závit M12 skrz v 125 0 91"], { material: "1.0577", barva: C.vicko });
vloz("Těsnění montážního víka", "viko"); vloz("Montážní víko", "viko");
for (const [x, y] of MV()) vloz("Šroub M6×16 ISO 4762", "viko", [x, y, 91]);
dil("Odvzdušňovací zátka M12", ["válec 12 9 v 0 0 -9", "válec 20 3", "válec 24 12 v 0 0 3", "srazit 1.5 hrany horní", "válec 3 40 v 0 -20 8 osa Y odebrat", "válec 3 40 v -20 0 8 osa X odebrat"], { material: "1.0503", barva: C.ostatni });
vloz("Odvzdušňovací zátka M12", "viko", [125, 0, 91]);
dil("Vypouštěcí zátka M14×1,5", ["válec 14 11 v 0 0 -11", "válec 22 2.5", "skica XY odsazení 2.5: mnohoúhelník 6 9.8", "vysunout 8", "srazit 0.8 hrany horní"], { material: "1.0503", barva: C.sroub });
vloz("Vypouštěcí zátka M14×1,5", "skrin", [226, 0, -68], [0, 90, 0]);
dil("Olejoznak M20×1,5", ["válec 20 11 v 0 0 -11", "skica XY: mnohoúhelník 6 15.6", "vysunout 5", "válec 24 3 v 0 0 5", "válec 15 4 v 0 0 6 odebrat"], { material: "CW614N", barva: C.ostatni });
vloz("Olejoznak M20×1,5", "skrin", [226, 0, -40], [0, 90, 0]);
for (const [x, y] of SED) for (const s of [1, -1]) vloz("Šroub M8×55 ISO 4762", "viko", [x, s * y, 34]);
for (const [x, y] of KRAJ) vloz("Šroub M8×25 ISO 4762", "viko", [x, y, 14]);
for (const [x, y] of KOL) vloz("Kolík Ø8×28 ISO 8734", "skrin", [x, y, -14]);
vloz("Šroub s okem M12", "viko", [76, 0, 84 - 14.35], [0, 0, 90]); vloz("Šroub s okem M12", "viko", [174, 0, 84 - 14.35], [0, 0, 90]);
export { k as kniha, um as umisteni, C as BARVY };

const NORM = (n) => {
  let m = /^Šroub (M\d+)×(\d+) ISO 4762$/.exec(n);
  if (m) return [`ISO 4762 ${m[1]}x${m[2]}`, C.sroub];
  if ((m = /^Kolík Ø(\d+)×(\d+)/.exec(n))) return [`kolík ${m[1]}x${m[2]} ISO 8734`, C.hridel];
  if ((m = /^Ložisko (\d+)/.exec(n))) return [`ložisko ${m[1]}`, C.lozisko];
  if ((m = /^Pero A (\d+)×(\d+)×(\d+)/.exec(n))) return [`pero ${m[1]}x${m[2]}x${m[3]}`, C.pero];
  if ((m = /^Šroub s okem (M\d+)/.exec(n))) return [`šroub s okem ${m[1]}`, C.ostatni];
  throw new Error(n);
};
export function skript(stav = false) {
  const r = [];
  for (const p of k.poradi) r.push(p.trim(), ...(stav ? ["stav"] : []));
  for (const n of new Set(um.map((u) => u.dil))) if (!k.dily.has(n)) r.push(`normálie ${NORM(n)[0]}`, `barva ${NORM(n)[1]}`);
  return r.join("\n").split("\n").filter((l) => !/^#\w/.test(l));
}

export const PODSESTAVY = { skrin: "Spodní skříň s ložisky", viko: "Víko převodovky", A: "Vstupní hřídel", B: "Předlohová hřídel", C: "Výstupní hřídel" };
export function sestava(kroky = 36) {
  const r = [];
  const kde = (u) => (u.dil.startsWith("Ložisko") ? "skrin" : u.sk); // vnější kroužky stojí ve skříni
  for (const [sk, n] of Object.entries(PODSESTAVY)) {
    r.push(`nová sestava "${n}"`);
    const zde = um.filter((u) => kde(u) === sk);
    for (const u of zde) r.push(`vložit "${u.dil}" v ${u.pos.map((v) => R(v)).join(" ")}${u.rot ? ` otočení ${u.rot.join(" ")}` : ""} ukotvit`);
    r.push(...cisla(zde.map((u) => k.dily.get(u.dil))));
  }
  const D = PODSESTAVY.skrin;
  r.push(`nová sestava "Převodovka se šikmými zuby i = 9"`);
  for (const [sk, n] of Object.entries(PODSESTAVY)) r.push(`vložit "${n}" v 0 0 0${sk === "skrin" || sk === "viko" ? " ukotvit" : ""}`);
  const hr = { A: ["Vstupní hřídel s pastorkem z21", 20, 47, "Slepé víčko ložiska Ø47"], B: ["Předlohová hřídel s pastorkem z19", 25, 52, "Slepé víčko ložiska Ø52"], C: ["Výstupní hřídel převodovky", 35, 72, "Slepé víčko ložiska Ø72"] };
  for (const [j, [d, D1, D2, v]] of Object.entries(hr)) r.push(`sestava vazba závěs "${PODSESTAVY[j]}" Ø${D1}@"${d}" "${D}" Ø${R(D2 - 0.04)}@"${v}" název "Uložení – ${PODSESTAVY[j].toLowerCase()}"`);
  r.push(`sestava vazba ozubení "${PODSESTAVY.A}" Ø20@"${hr.A[0]}" "${PODSESTAVY.B}" Ø25@"${hr.B[0]}" zuby 21 63 název "1. stupeň 21 : 63"`);
  r.push(`sestava vazba ozubení "${PODSESTAVY.B}" Ø25@"${hr.B[0]}" "${PODSESTAVY.C}" Ø35@"${hr.C[0]}" zuby 19 57 název "2. stupeň 19 : 57"`);
  r.push("pohyb kinematika", `pohyb motor rotační vazba "Uložení – vstupní hřídel" 0..360`, `pohyb kroky ${kroky} čas 6`, ...kriteria());
  return r;
}
/** co má vyjít za jednu otáčku vstupu: 360°, po 1. stupni 120°, na výstupu 40° (i = 9) */
export const kriteria = () => [...[["A", 360], ["B", 120], ["C", 40]].map(([k, v]) => `pohyb kritérium "${PODSESTAVY[k]}" natočení ${v} ±0,5`), "pohyb ověřit"];
/** list sestavy: půdorys v řezu dělicí rovinou (celé soukolí s ložisky), pohledy zepředu a z boku, kusovník, pozice */
export function vykres() {
  return [
    "výkres A1 na šířku měřítko 1:2 pohledy přední,horní,pravý,iso řez XY odsazení 0",
    "výkres přehled ano", // celek pro prohlížení; výkresy vyráběných dílů v ukázce nejsou
    "výkres kusovník ano",
    "výkres balónky ano",
    `výkres razítko číslo="960-00-00" kreslil="MCAD" datum="26. 12. 2026"`,
  ];
}
