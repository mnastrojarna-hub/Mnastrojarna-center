// Vlna 27 (UK27-01): postupový nástroj „Držák snímače“ – 16 kroků. Všechny díly jsou modelované v poloze ZAVŘENO v souřadnicích
// nástroje (z = 0 je rovina střižnice, pás leží v z 0…1,5), takže se do sestavy vkládají bez posunu nebo jen o krok.
import { cara, hranol, hrnek, hrnekDutina, Kniha, kvadr, obd, obrys, odsad, P as Pt, profilYZ, R, rotace, valec } from "./lib.mjs";
import * as v from "./vylisek.mjs";
const { t, P, xs, xg, B, KALIB, TAH1, TAH2, LEMY, KOLIKY, YO, NASTRIH, nastrihR, vuleStrih, YSL, YP, YZa, W1, W2, ram, ZS } = v;

/** výšky desek (zavřeno) */
export const Z = { dole: -90, opera: -45, ram: -33, pas: t, stir0: t, stir1: t + 25, kot0: 32.5, kot1: 57.5, oper: 69.5, hore: 109.5 };
export const ZDVIH = 60; // zdvih nástroje v ukázce
export const STIRANI = 22; // posuv stírací desky vůči razníkům
export const ZVED = 10; // zvednutí pásu
const X0 = -30, X1 = 812, DX = P * 17; // základová deska, délka střižných desek
export const BARVY = {
  deska: "#8E9AAA", opera: "#59636F", kotevni: "#B9C0C9", ram: "#A9B4C0", vodici: "#4E9F8B", strih: "#E03930", tah: "#F2902B", lem: "#8B5CC7", zavit: "#5B3FA0", razeni: "#D6478A",
  ohyb: "#2F74D0", klin: "#6BA539", pas: "#E9BE4B", hledacek: "#17A2B8", zved: "#2BB5A0", sloupek: "#DDE2E8", pouzdro: "#C9974B", pruzina: "#3A7BD5", sroub: "#3C4248", ostatni: "#7C8793", skluz: "#C7CED6",
};
const N1 = "1.2379", N2 = "1.2842", N0 = "1.0577";
const k = new Kniha();
let cis = 0;
const cislo = () => `950-01-${String(++cis).padStart(2, "0")}`;
/** nazev → { skupina, x, y, z, rot }[] */
const umisteni = [];
const vloz = (sk, dil, x = 0, y = 0, z = 0, rot = null) => umisteni.push({ sk, dil, x, y, z, rot });
const dil = (nazev, radky, o = {}) => k.dil(nazev, radky, { cislo: cislo(), ...o });

// ---------- otvory v deskách (tvoří se podle toho, co deskou prochází) ----------
const otv = { opD: [], zakl: [], kot: [], opH: [], hor: [], stir: [], ramD: [] };
const kruh = (sez, d, x, y, z0, z1) => otv[sez].push(["o", d, x, y, z0, z1]);
const okno = (sez, pts, z0, z1, r = 0) => otv[sez].push(["p", pts, z0, z1, r]);
/** závit od dna kapsy / zdola desky: z = ústí, dolu = true ústí na spodní ploše */
const zavitP = (sez, m, x, y, z, h, dolu = false) => otv[sez].push(["zp", m, x, y, z, h, dolu]);
const zavitD = (sez, m, x, y, h) => otv[sez].push(["z", m, x, y, h]);
/** otvory desky → řádky; stejné kruhové díry jedním prvkem */
function vyrez(sez, horni) {
  const r = [], kr = new Map(), za = new Map();
  for (const o of otv[sez]) {
    if (o[0] === "o") {
      const kl = [o[1], o[4], o[5]].map((q) => R(q)).join("|");
      kr.set(kl, [...(kr.get(kl) ?? []), o]);
    } else if (o[0] === "z") {
      const kl = `${o[1]}|${o[4]}`;
      za.set(kl, [...(za.get(kl) ?? []), o]);
    }
  }
  for (const l of kr.values()) {
    const [, d, , , z0, z1] = l[0];
    // kapsa zdola se vrtá zdola: příkaz díra materiál nad zadaným bodem vždy odebere až k povrchu
    const zdola = z1 < horni - 0.01;
    r.push(`díra ${R(d)} hloubka ${R(z1 - z0)} dno ploché ${l.map((o) => `v ${R(o[2])} ${R(o[3])} ${R(zdola ? z0 : z1)}`).join(" ")}${zdola ? " směr 0 0 1" : ""}`);
  }
  for (const l of za.values()) r.push(`díra závit ${l[0][1]} hloubka ${l[0][4]} ${l.map((o) => `v ${R(o[2])} ${R(o[3])} ${R(horni)}`).join(" ")}`);
  const okna = new Map();
  for (const o of otv[sez]) if (o[0] === "p") okna.set([o[2], o[3]].map((q) => R(q)).join("|"), [...(okna.get([o[2], o[3]].map((q) => R(q)).join("|")) ?? []), o]);
  const meze = (o) => [0, 1].flatMap((q) => [Math.min(...o[1].map((b) => b[q])), Math.max(...o[1].map((b) => b[q]))]);
  const kryje = (a, b) => { const [p, q] = [meze(a), meze(b)]; return p[0] <= q[1] + 0.01 && q[0] <= p[1] + 0.01 && p[2] <= q[3] + 0.01 && q[2] <= p[3] + 0.01; };
  for (const l of okna.values()) {
    const vrstvy = []; // překrývající se okna nesmí být v jedné skice
    for (const o of l) (vrstvy.find((v) => !v.some((b) => kryje(o, b))) ?? vrstvy[vrstvy.push([]) - 1]).push(o);
    for (const v of vrstvy) r.push(hranol(v.map((o) => cara(o[1], o[4])).join("; "), v[0][2], v[0][3], "odebrat"));
  }
  // závit ode dna kapsy až po kapse: dřív by vrták začínal uvnitř materiálu (hole.start-inside)
  for (const o of otv[sez]) if (o[0] === "zp") r.push(`díra závit ${o[1]} hloubka ${o[5]} v ${R(o[2])} ${R(o[3])} ${R(o[4])}${o[6] ? " směr 0 0 1" : ""}`);
  for (const o of otv[sez]) if (o[0] === "d") r.push(`skica XY odsazení ${R(Z.stir0 - 1)}: drážka 10.1 4.6 v ${R(o[1])} ${R(o[2])}`, `vysunout ${R(Z.stir1 - Z.stir0 + 2)} odebrat`);
  return r;
}
const SKRZ = 1; // přesah řezu

// ---------- spodní vložky ----------
export const CEPY = [7, 9, 11, 12, 14, 16]; // kroky se zvedacími čepy pod základnou dílu
/** čepy leží vedle hrnku; v kroku 16 na straně nosiče, ať nestojí v propadu odpadu */
const cepX = (i) => (i === 16 ? -14.5 : 14.5);
const zakVl = (i, x0, x1) => [kvadr(x0, -60, Z.ram, x1, 60, 0)];
/** drážka pro ohnutá ramena: strana s (+1 zadní, −1 přední) */
const drazka90 = (s, dno = -24, yv = 50) => {
  const m = (y, z) => [y * s, z];
  const c = [YO, -1.5], r = 1.48, a = Math.SQRT1_2;
  return obrys([{ l: [m(YO, 1), m(YO, c[1] + r)] }, { o: [m(YO, c[1] + r), m(YO + r * a, c[1] + r * a), m(YO + r, c[1])] }, { l: [m(YO + r, c[1]), m(YO + r, dno)] }, { l: [m(YO + r, dno), m(yv, dno)] }, { l: [m(yv, dno), m(yv, 1)] }, { l: [m(yv, 1), m(YO, 1)] }]);
};
const drazka45 = (s) => {
  const m = (y, z) => [y * s, z];
  const c = [YO, -1.5], r = 1.48, a = Math.PI / 4, b = Math.PI / 8;
  const p = [YO + r * Math.sin(a), c[1] + r * Math.cos(a)], q = [p[0] + 9 * Math.SQRT1_2, p[1] - 9 * Math.SQRT1_2];
  return obrys([{ l: [m(YO, 1), m(YO, c[1] + r)] }, { o: [m(YO, c[1] + r), m(YO + r * Math.sin(b), c[1] + r * Math.cos(b)), m(...p)] }, { l: [m(...p), m(...q)] }, { l: [m(...q), m(q[0], -24)] }, { l: [m(q[0], -24), m(50, -24)] }, { l: [m(50, -24), m(50, 1)] }, { l: [m(50, 1), m(YO, 1)] }]);
};
const kapsaHrnku = () => rotace(hrnekDutina(hrnek(KALIB, 0.15)), 0, 0, "odebrat");
/** v kroku 1 uprostřed: po stranách jsou vodicí zvedáky */
const VSROUB = (i) => (i === 1 ? [[0, 55], [0, -55]] : [[20, 55], [20, -55]]); // šrouby vložek M6 zespodu

function spolecneVlozka(i, r, x0, x1) {
  if (i >= 7) r.push(kapsaHrnku());
  if (CEPY.includes(i)) r.push(`díra 6.1 skrz v ${cepX(i)} 5 0 v ${cepX(i)} -5 0`);
  if (i >= 9) r.push(`díra 6 hloubka ${i === 9 ? 9 : 2.5} dno ploché ${LEMY.map(([x, y]) => `v ${R(x)} ${R(y)} 0`).join(" ")}`);
  if (i >= 10) r.push(`díra ${i === 10 ? 4.08 : 4.6} hloubka 1.5 dno ploché ${KOLIKY.map(([x, y]) => `v ${R(x)} ${R(y)} 0`).join(" ")}`);
  if (i >= 2 && i < 16) r.push(`díra 7 skrz v ${P / 2} 0 0`);
  r.push(`díra závit M6 hloubka 22 hloubka-závitu 18 ${VSROUB(i).map(([x, y]) => `v ${x} ${y} ${Z.ram}`).join(" ")} směr 0 0 1`);
  for (const [x, y] of VSROUB(i)) {
    kruh("opD", 6.6, xs(i) + x, y, Z.opera - SKRZ, Z.ram + SKRZ);
    kruh("zakl", 6.6, xs(i) + x, y, Z.dole - SKRZ, Z.opera + SKRZ);
    kruh("zakl", 11, xs(i) + x, y, Z.dole - SKRZ, -60 - 6);
    vloz("spodek", "Šroub M6×50 ISO 4762", xs(i) + x, y, -66, [180, 0, 0]);
  }
}
const vlozka = (i, nazev, r, { x0 = -18, x1 = 28, barva, material = N1 } = {}) => {
  const zak = zakVl(i, x0, x1);
  const s = [];
  spolecneVlozka(i, s, x0, x1);
  dil(nazev, [zak, r, s, ], { material, barva });
  vloz("spodek", nazev, xs(i));
};
/** průstřih: tvar + vůle do hloubky 6, pod ním odlehčení; propad opěrnou a základovou deskou */
function prustrih(pts, x, r = 0) {
  const g = pts.map(([a, b]) => [a + x, b]);
  okno("opD", odsad(g, 1), Z.opera - SKRZ, Z.ram + SKRZ);
  okno("zakl", odsad(g, 2), Z.dole - SKRZ, Z.opera + SKRZ);
  return null;
}
const strizTvar = (pts, r = 0) => [hranol(cara(odsad(pts, vuleStrih), r), -6, SKRZ, "odebrat"), hranol(cara(odsad(pts, vuleStrih + 0.4)), Z.ram - SKRZ, -6, "odebrat")];
/** střižné pouzdro: vnější D, díra d, čelo v z = zh */
const pouzdra = new Map();
function pouzdro(sk, D, d, zh, x, y, barva = BARVY.strih) {
  const nazev = `Střižné pouzdro Ø${R(D)}/${R(d, 2)}`;
  if (!pouzdra.has(nazev)) {
    pouzdra.set(nazev, dil(nazev, [`válec ${D} ${R(zh - Z.ram)} v 0 0 ${Z.ram}`, `válec ${R(d)} 6 v 0 0 ${R(zh - 5)} odebrat`, `válec ${R(d + 0.8)} 60 v 0 0 ${R(zh - 5 - 60)} odebrat`], { material: "1.3343", barva }));
  }
  vloz(sk, nazev, x, y);
}
const propad = (d, x, y) => {
  kruh("opD", d + 1.5, x, y, Z.opera - SKRZ, Z.ram + SKRZ);
  kruh("zakl", d + 3, x, y, Z.dole - SKRZ, Z.opera + SKRZ);
};

// krok 1: hledáčková díra, podlouhlá díra a konce ramen (dřív než T výřez, ať se dva střihy nepotkají v jednom zdvihu)
const KONEC = { zad: obd(-W2 - 3.2, YZa, W2 + 3.2, B / 2 + 2), pred: obd(-W1 - 1.2, -(B / 2 + 2), W1 + 1.2, -YP) };
const VODZV = [-28, 25.5]; // vodicí zvedáky vedle výstřihů
vlozka(1, "Střižnice děrování", [`díra 16 skrz v ${P / 2} 0 0`, strizTvarDrazka(), ...["zad", "pred"].map((s) => strizTvar(KONEC[s])), ...VODZV.flatMap((x) => [1, -1].map((s) => `díra 16.2 skrz v ${x} ${R(s * 47.2)} 0`))], { x0: -38, x1: 36, barva: BARVY.strih });
function strizTvarDrazka() {
  const w = 2 * vuleStrih;
  return [`skica XY: drážka ${R(10 + w)} ${R(4.5 + w)} v 0 ${R(YSL)}`, `vysunout 6 odebrat obráceně`, `skica XY odsazení ${Z.ram - 1}: drážka ${R(10.8 + w)} ${R(5.3 + w)} v 0 ${R(YSL)}`, `vysunout ${R(-6 - Z.ram + 1)} odebrat`];
}
pouzdro("spodek", 16, v.DH + 2 * vuleStrih, 0, xg(1), 0);
propad(v.DH, xg(1), 0);
for (const s of ["zad", "pred"]) prustrih(KONEC[s], xs(1));
okno("opD", obd(xs(1) - 6.5, YSL - 3.8, xs(1) + 6.5, YSL + 3.8), Z.opera - SKRZ, Z.ram + SKRZ);
okno("zakl", obd(xs(1) - 7.5, YSL - 4.8, xs(1) + 7.5, YSL + 4.8), Z.dole - SKRZ, Z.opera + SKRZ);

// krok 2: nástřih obrysu (T výřez); vložka sahá i pod volný krok 3
{
  const r = [];
  for (const s of ["zad", "pred"]) {
    r.push(strizTvar(NASTRIH[s].map(([x, y]) => [x + P / 2, y]), (i) => nastrihR(i, NASTRIH[s][i])));
    prustrih(NASTRIH[s], xg(2));
  }
  r.push(`díra 7 skrz v ${P + P / 2} 0 0`);
  r.push(`díra závit M6 hloubka 22 hloubka-závitu 18 v ${P + 20} 55 ${Z.ram} v ${P + 20} -55 ${Z.ram} směr 0 0 1`);
  for (const y of [55, -55]) {
    kruh("opD", 6.6, xs(3) + 20, y, Z.opera - SKRZ, Z.ram + SKRZ);
    kruh("zakl", 6.6, xs(3) + 20, y, Z.dole - SKRZ, Z.opera + SKRZ);
    kruh("zakl", 11, xs(3) + 20, y, Z.dole - SKRZ, -66);
    vloz("spodek", "Šroub M6×50 ISO 4762", xs(3) + 20, y, -66, [180, 0, 0]);
  }
  vlozka(2, "Střižnice nástřihu", r, { x0: -10, x1: P + 26, barva: BARVY.strih });
}
// kroky 4–6: tažení ve dvou tazích a kalibrace
const TAHY = [[4, TAH1, "Tažnice 1. tahu", "Tažník 1. tahu", 38], [5, TAH2, "Tažnice 2. tahu", "Tažník 2. tahu", 34], [6, KALIB, "Tažnice kalibrační", "Tažník kalibrační", 34]];
for (const [i, T, nm, nt, D] of TAHY) {
  const H = hrnek(T, 0.15), otvor = T.rs + t + 0.15;
  vlozka(i, `Vložka tažení krok ${i}`, [`díra ${D} hloubka 25 dno ploché v 0 0 0`, `díra ${R(2 * otvor + 0.6)} skrz v 0 0 0`], { barva: BARVY.ram, material: N2 });
  // tažnice: prstenec s poloměrem rd posunutým o 0,15 (vůle 1,1 t)
  const a = H.spodni;
  dil(nm, [`válec ${D} 25 v 0 0 -25`, rotace(obrys([{ l: [[0, -26], [otvor, -26]] }, { l: [[otvor, -26], [otvor, a.A2[1]]] }, ...(Math.abs(a.A2[0] - otvor) > 1e-6 ? [{ l: [[otvor, a.A2[1]], a.A2] }] : []), { o: [a.A2, a.A1, a.A0] }, { l: [a.A0, [a.A0[0], 1]] }, { l: [[a.A0[0], 1], [0, 1]] }, { l: [[0, 1], [0, -26]] }]), 0, 0, "odebrat")], { material: N1, barva: BARVY.tah });
  vloz("spodek", nm, xs(i));
  // vyhazovač v tažnici: zvedá výtažek s pásem
  const zd = t - T.h - t;
  dil(`Vyhazovač krok ${i}`, [`válec ${R(2 * otvor - 0.4)} ${R(zd - Z.opera - 2)} v 0 0 ${R(Z.opera + 2)}`, `srazit 0.5 hrany horní`, `válec ${R(2 * otvor + 5)} 2 v 0 0 ${Z.opera}`], { material: N2, barva: BARVY.zved });
  vloz("pas", `Vyhazovač krok ${i}`, xs(i));
  kruh("opD", 2 * otvor + 6, xs(i), 0, Z.opera - SKRZ, Z.ram + SKRZ);
  kruh("zakl", 20, xs(i), 0, -75, Z.opera + SKRZ);
  vloz("pruziny", "Pružina zvedáku velká", xs(i), 0, -75);
  // tažník
  const h = hrnek(T, 0.02).horni, z0 = h.B2[1];
  dil(nt, [rotace(obrys([{ l: [[0, z0], h.B2] }, { o: [h.B2, h.B1, h.B0] }, ...(Math.abs(h.B0[0] - (T.rs - 0.02)) > 1e-4 ? [{ l: [h.B0, [T.rs - 0.02, (i === 4 ? -1.2 : h.B0[1]) + 0]] }] : []), { l: [[T.rs - 0.02, i === 4 ? -1.2 : h.B0[1]], [T.rs - 0.02, Z.kot1]] }, { l: [[T.rs - 0.02, Z.kot1], [0, Z.kot1]] }, { l: [[0, Z.kot1], [0, z0]] }]), 0, 0), `válec ${R(2 * T.rs + 6)} 5 v 0 0 ${Z.kot1 - 5}`, `válec 3 ${R(Z.kot1 - z0 + 2)} v 0 0 ${R(z0 - 1)} odebrat`], { material: "1.3343", barva: BARVY.tah });
  vloz("vrch", nt, xs(i));
  kruh("kot", 2 * T.rs, xs(i), 0, Z.kot0 - SKRZ, Z.kot1 + SKRZ);
  kruh("kot", 2 * T.rs + 6.2, xs(i), 0, Z.kot1 - 5, Z.kot1 + SKRZ);
  // přidržovač = leštěná vložka stírací desky
  const np = i === 6 ? "Přidržovač kalibrace" : `Přidržovač ${i - 3}. tahu`;
  dil(np, [`válec 38 25 v 0 0 ${Z.stir0}`, `válec 42 5 v 0 0 ${Z.stir1 - 5}`, `válec ${R(2 * T.rs + 0.1)} 40 v 0 0 -5 odebrat`], { material: N1, barva: BARVY.tah });
  vloz("vodici", np, xs(i));
  kruh("stir", 38, xs(i), 0, Z.stir0 - SKRZ, Z.stir1 + SKRZ);
  kruh("stir", 42.2, xs(i), 0, Z.stir1 - 5, Z.stir1 + SKRZ);
}
// krok 7: děrování dna a předděrování lemů
{
  const zd = t - KALIB.h - t;
  vlozka(7, "Vložka děrování dna", [`díra 14 skrz v 0 0 0`, `díra 9 skrz ${LEMY.map(([x, y]) => `v ${R(x)} ${R(y)} 0`).join(" ")}`], { barva: BARVY.ram, material: N2 });
  pouzdro("spodek", 14, v.DD + 2 * vuleStrih, zd, xs(7), 0);
  propad(v.DD, xs(7), 0);
  for (const [x, y] of LEMY) {
    pouzdro("spodek", 9, v.DP + 2 * vuleStrih, 0, xs(7) + x, y);
    propad(v.DP + 1.5, xs(7) + x, y);
  }
}
// krok 8: protažení lemů
vlozka(8, "Vložka lemování", [`díra 9 skrz ${LEMY.map(([x, y]) => `v ${R(x)} ${R(y)} 0`).join(" ")}`], { barva: BARVY.ram, material: N2 });
for (const [x, y] of LEMY) pouzdro("spodek", 9, v.DL + 0.1, 0, xs(8) + x, y, BARVY.lem);
// kroky 9–10
vlozka(9, "Vložka závitování", [], { barva: BARVY.zavit, material: N2 });
vlozka(10, "Raznice", [], { barva: BARVY.razeni });
// krok 11: ohyb patky nahoru – pevná ohybnice
vlozka(11, "Vložka ohybu patky", [kvadr(-13.02, 35.4, Z.ram - 1, 13.02, 48.02, 1, "odebrat")], { barva: BARVY.ram, material: N2 });
dil("Ohybnice patky", [kvadr(-13, 35.42, Z.ram, 13, 48, 7), "zaoblit 2.5 hrany horní -Y"], { material: N1, barva: BARVY.ohyb });
vloz("spodek", "Ohybnice patky", xs(11));
// kroky 12–16
const drazky = (f) => [profilYZ(f(1), -19, 30, "odebrat"), profilYZ(f(-1), -19, 30, "odebrat")];
vlozka(12, "Ohybnice 45°", drazky(drazka45), { barva: BARVY.ohyb });
vlozka(13, "Ohybnice 90°", [profilYZ(drazka90(1, -14.5), -19, 30, "odebrat"), profilYZ(drazka90(-1), -19, 30, "odebrat")], { barva: BARVY.ohyb });
vlozka(14, "Vložka prázdného kroku", drazky(drazka90), { barva: BARVY.ram, material: N2 });
{
  // krok 15: boční střih – pouzdro v jádru, propad odpadu dolů, otvor pro šoupátko
  const D = 12;
  vlozka(15, "Vložka bočního střihu", [drazky(drazka90), `válec ${D} 8 v 0 -21 ${ZS} osa Y odebrat`, valec(9, 0, -11, Z.ram - 1, -5.5, "odebrat"), kvadr(-15.1, -61, -26.02, 15.1, -49, 1, "odebrat"), kvadr(-15.1, -61, -26.02, 15.1, -23.9, -23, "odebrat")], { barva: BARVY.klin });
  dil(`Střižné pouzdro boční Ø${D}/${R(v.DS + 2 * vuleStrih, 2)}`, [`válec ${D} 7.4 v 0 -20.4 ${ZS} osa Y`, `válec ${R(v.DS + 2 * vuleStrih)} 4 v 0 -21 ${ZS} osa Y odebrat`, `válec ${R(v.DS + 1)} 10 v 0 -17.5 ${ZS} osa Y odebrat`], { material: "1.3343", barva: BARVY.strih });
  vloz("spodek", `Střižné pouzdro boční Ø${D}/${R(v.DS + 2 * vuleStrih, 2)}`, xs(15));
  propad(9, xs(15), -11);
}
const USTRIH = obd(-(P / 2 - v.ZX), -(v.M + 1), P / 2 - v.ZX, v.M + 1);
vlozka(16, "Střižnice oddělení", [drazky(drazka90), strizTvar(USTRIH.map(([x, y]) => [x + P / 2, y]))], { barva: BARVY.strih });
prustrih(USTRIH, xg(16));

// ---------- zvedáky pásu ----------
// vodicí zvedák s drážkou pro hranu pásu (kroky 1–2), čepy pod základnou dílu dál
dil("Vodicí zvedák Ø16", [`válec 16 ${R(6.5 - Z.opera - 2)} v 0 0 ${Z.opera + 2}`, `válec 20 2 v 0 0 ${Z.opera}`, `trubka 18 10 1.8 v 0 0 -0.15 odebrat`, "srazit 1 hrany horní kruhové"], { material: N2, barva: BARVY.zved });
for (const x of VODZV.map((q) => xs(1) + q))
  for (const s of [1, -1]) {
    vloz("pas", "Vodicí zvedák Ø16", x, s * 47.2);
    kruh("opD", 21, x, s * 47.2, Z.opera - SKRZ, Z.ram + SKRZ);
    kruh("zakl", 17, x, s * 47.2, -75, Z.opera + SKRZ);
    kruh("stir", 17, x, s * 47.2, Z.stir0 - SKRZ, 8);
    vloz("pruziny", "Pružina zvedáku velká", x, s * 47.2, -75);
  }
dil("Zvedací čep Ø6", [`válec 6 ${R(0 - Z.opera - 2)} v 0 0 ${Z.opera + 2}`, `válec 10 2 v 0 0 ${Z.opera}`], { material: N2, barva: BARVY.zved });
for (const i of CEPY)
  for (const y of [5, -5]) {
    vloz("pas", "Zvedací čep Ø6", xs(i) + cepX(i), y);
    kruh("opD", 11, xs(i) + cepX(i), y, Z.opera - SKRZ, Z.ram + SKRZ);
  }
for (const i of CEPY) {
  // jedna pružina pod dvojicí čepů přes můstek – čepy sdílejí společnou kapsu
  kruh("zakl", 8, xs(i) + cepX(i), 5, -70, Z.opera + SKRZ);
  kruh("zakl", 8, xs(i) + cepX(i), -5, -70, Z.opera + SKRZ);
  for (const y of [5, -5]) vloz("pruziny", "Pružina zvedáku malá", xs(i) + cepX(i), y, -70);
}

// ---------- razníky ----------
const razniky = new Map();
/** kruhový razník: pracovní Ø d od špičky zs do zp, dřík D s hlavou */
function raznik(sk, nazev, { d, zs, zp = Z.stir1 + 1, D, hrot = 0, kratky = false }, x, y, barva = BARVY.strih, vod = 0.02) {
  if (!razniky.has(nazev)) {
    razniky.set(nazev, dil(nazev, [hrot ? `kužel ${R(d * 0.45)} ${R(d)} ${hrot} v 0 0 ${R(zs)}` : null, `válec ${R(d)} ${R(zp - zs - hrot)} v 0 0 ${R(zs + hrot)}`, `válec ${D} ${R(Z.kot1 - zp)} v 0 0 ${R(zp)}`, `válec ${D + 3} 5 v 0 0 ${Z.kot1 - 5}`], { material: "1.3343", barva }));
  }
  vloz(sk, nazev, x, y);
  kruh("kot", D, x, y, Z.kot0 - SKRZ, Z.kot1 + SKRZ);
  kruh("kot", D + 3.2, x, y, Z.kot1 - 5, Z.kot1 + SKRZ);
  if (kratky) {
    kruh("stir", d + 2 * vod, x, y, Z.stir0 - SKRZ, zp + 0.01);
    kruh("stir", D + 0.1, x, y, zp, Z.stir1 + SKRZ);
  } else kruh("stir", d + 2 * vod, x, y, Z.stir0 - SKRZ, Z.stir1 + SKRZ);
}
raznik("vrch", "Razník hledáčkové díry Ø6", { d: v.DH, zs: -t, D: 9 }, xg(1), 0);
raznik("vrch", "Razník dna Ø8", { d: v.DD, zs: t - KALIB.h - t - t, D: 11 }, xs(7), 0);
for (const [x, y] of LEMY) {
  raznik("vrch", "Razník předděru Ø2", { d: v.DP, zs: -t, zp: 7, D: 5, kratky: true }, xs(7) + x, y);
  raznik("vrch", "Lemovník Ø3,7", { d: v.DJ - 0.02, zs: -6, zp: 7, D: 7, hrot: 4, kratky: true }, xs(8) + x, y, BARVY.lem);
}
for (const [x, y] of KOLIKY) raznik("vrch", "Razník kolíku Ø4", { d: 3.98, zs: 0.8, zp: 9, D: 5, kratky: true }, xs(10) + x, y, BARVY.razeni);
/** tvarový razník: obrys, spodek, šrouby M6 shora přes opěrnou desku */
function tvarovy(sk, nazev, radky, pts, x, srouby, barva, material = N1, vodic = 0.05, r = 0) {
  dil(nazev, [radky, `díra závit M6 hloubka 16 ${srouby.map(([a, b]) => `v ${R(a)} ${R(b)} ${Z.kot1}`).join(" ")}`], { material, barva });
  vloz(sk, nazev, x);
  okno("kot", pts.map(([a, b]) => [a + x, b]), Z.kot0 - SKRZ, Z.kot1 + SKRZ, r);
  if (vodic) okno("stir", odsad(pts.map(([a, b]) => [a + x, b]), vodic), Z.stir0 - SKRZ, Z.stir1 + SKRZ, r);
  for (const [a, b] of srouby) {
    kruh("opH", 6.6, x + a, b, Z.kot1 - SKRZ, Z.oper + SKRZ);
    kruh("opH", 11, x + a, b, 63, Z.oper + SKRZ);
    vloz("vrch", "Šroub M6×20 ISO 4762", x + a, b, 63);
  }
}
const pr = (pts, z0, r = 0) => hranol(cara(pts, r), z0, Z.kot1);
{
  const w = [`skica XY odsazení ${R(-t)}: drážka 10 4.5 v 0 ${R(YSL)}`, `vysunout ${R(Z.stir1 + 1 + t)}`, kvadr(-7, YSL - 5, Z.stir1 + 1, 7, YSL + 5, Z.kot1)];
  dil("Razník podlouhlé díry 10×4,5", [w, `díra závit M6 hloubka 16 v 0 ${R(YSL)} ${Z.kot1}`], { material: N1, barva: BARVY.strih });
  vloz("vrch", "Razník podlouhlé díry 10×4,5", xs(1));
  okno("kot", obd(xs(1) - 7, YSL - 5, xs(1) + 7, YSL + 5), Z.kot0 - SKRZ, Z.kot1 + SKRZ);
  otv.stir.push(["d", xs(1), YSL]);
  kruh("opH", 6.6, xs(1), YSL, Z.kot1 - SKRZ, Z.oper + SKRZ);
  kruh("opH", 11, xs(1), YSL, 63, Z.oper + SKRZ);
  vloz("vrch", "Šroub M6×20 ISO 4762", xs(1), YSL, 63);
}
tvarovy("vrch", "Razník nástřihu zadní", pr(NASTRIH.zad, -t, (i) => nastrihR(i, NASTRIH.zad[i])), NASTRIH.zad, xg(2), [[0, 24], [0, 38]], BARVY.strih, N1, 0.05, (i) => nastrihR(i, NASTRIH.zad[i]));
tvarovy("vrch", "Razník nástřihu přední", pr(NASTRIH.pred, -t, (i) => nastrihR(i, NASTRIH.pred[i])), NASTRIH.pred, xg(2), [[0, -24], [0, -38]], BARVY.strih, N1, 0.05, (i) => nastrihR(i, NASTRIH.pred[i]));
{
  // úzké razníky konců ramen: nad stírací deskou zesílené
  for (const [n, s, y0, y1, w] of [["zadní", "zad", YZa, 52, W2 + 3.2], ["přední", "pred", YP, 50, W1 + 1.2]]) {
    const z = s === "zad" ? 1 : -1, br = (a, b) => (z > 0 ? [a, b] : [-b, -a]);
    const [a0, a1] = br(y0, B / 2 + 2), [b0, b1] = br(y0, y1);
    const T = obd(-w, b0, w, b1);
    dil(`Razník konce ramene ${n}`, [kvadr(-w, a0, -t, w, a1, Z.stir1 + 1), kvadr(-w, b0, Z.stir1 + 1, w, b1, Z.kot1), `díra závit M6 hloubka 16 v -7 ${R((b0 + b1) / 2)} ${Z.kot1} v 7 ${R((b0 + b1) / 2)} ${Z.kot1}`], { material: N1, barva: BARVY.strih });
    vloz("vrch", `Razník konce ramene ${n}`, xs(1));
    okno("kot", T.map(([p, q]) => [p + xs(1), q]), Z.kot0 - SKRZ, Z.kot1 + SKRZ);
    okno("stir", odsad(obd(xs(1) - w, a0, xs(1) + w, a1), 0.05), Z.stir0 - SKRZ, Z.stir1 + SKRZ);
    for (const q of [-7, 7]) {
      kruh("opH", 6.6, xs(1) + q, (b0 + b1) / 2, Z.kot1 - SKRZ, Z.oper + SKRZ);
      kruh("opH", 11, xs(1) + q, (b0 + b1) / 2, 63, Z.oper + SKRZ);
      vloz("vrch", "Šroub M6×20 ISO 4762", xs(1) + q, (b0 + b1) / 2, 63);
    }
  }
}
// ražení textu
{
  const T = obd(-8, -18.5, 6.5, -7.5);
  tvarovy("vrch", "Raznice textu", [pr(T, t + 0.01), `text "MN27" výška 3.2 hloubka 0.2 v 0 -14.6 ${R(t - 0.19)}`], T, xs(10), [[-0.75, -13]], BARVY.razeni);
}
// ohybník patky = kalená vložka stírací desky, nad ohybnicí kapsa
{
  const T = obd(-12, 20, 12, 33.87);
  dil("Ohybník patky", [kvadr(-12, 20, Z.stir0, 12, 33.87, Z.stir1), "zaoblit 1.5 hrany spodní +Y", kvadr(-12, 20, Z.stir1 - 5, 12, 38, Z.stir1)], { material: N1, barva: BARVY.ohyb });
  vloz("vodici", "Ohybník patky", xs(11));
  okno("stir", T.map(([a, b]) => [a + xs(11), b]), Z.stir0 - SKRZ, Z.stir1 + SKRZ);
  okno("stir", obd(xs(11) - 12.05, 33, xs(11) + 12.05, 38.05), Z.stir1 - 5, Z.stir1 + SKRZ);
  okno("stir", obd(xs(11) - 14, 33.87, xs(11) + 14, 49), Z.stir0 - SKRZ, 11);
  for (const i of [12, 13]) okno("stir", obd(xs(i) - 12, 30, xs(i) + 12, 49), Z.stir0 - SKRZ, 11);
}
// ohybníky 45° a 90°
{
  const u = 0.02;
  for (const [n, zad, w] of [["zadní", true, W2 + 1.5], ["přední", false, W1 + 1.5]]) {
    const s = zad ? 1 : -1;
    const f = ram(12, zad).horni.filter((q) => q.l)[0].l;
    const d = [f[1][0] - f[0][0], f[1][1] - f[0][1]], L = Math.hypot(...d), e = [d[0] / L, d[1] / L], nn = [-e[1] * s, e[0] * s];
    const A = [f[0][0] + nn[0] * u, f[0][1] + nn[1] * u], le = zad ? L - 0.6 : L + 2;
    const E = [A[0] + e[0] * le, A[1] + e[1] * le];
    const yk = [A[0], E[0]].sort((a, b) => a - b);
    const pf = obrys([{ l: [A, E] }, { l: [E, [E[0], Z.kot1]] }, { l: [[E[0], Z.kot1], [A[0], Z.kot1]] }, { l: [[A[0], Z.kot1], A] }]);
    tvarovy("vrch", `Ohybník 45° ${n}`, profilYZ(pf, -w, w), obd(-w, yk[0], w, yk[1]), xs(12), [[-6, (yk[0] + yk[1]) / 2], [6, (yk[0] + yk[1]) / 2]], BARVY.ohyb, N1, 0.1);
    const zs = zad ? -12.98 : -19, y0 = YO + v.RI + t + 0.02, T = zad ? obd(-w, y0, w, 49.9) : obd(-w, -49.9, w, -y0);
    tvarovy("vrch", `Ohybník 90° ${n}`, [pr(T, zs), `zaoblit ${zad ? 1.6 : 3} hrany spodní ${zad ? "-Y" : "+Y"}`], T, xs(13), [[-6, s * 36], [6, s * 36]], BARVY.ohyb, N1, 0.1);
  }
}
tvarovy("vrch", "Razník oddělení", pr(USTRIH, -t), USTRIH, xg(16), [[0, 0]], BARVY.strih);

// ---------- hledáčky (odpružená vodicí deska) ----------
dil("Hledáček Ø6", [`kužel 2 5.96 4 v 0 0 -8`, `válec 5.96 22 v 0 0 -4`, `válec 10 4 v 0 0 14`], { material: "1.3343", barva: BARVY.hledacek });
dil("Zátka hledáčku M12", [`válec 11.9 8 v 0 0 18.2`, `skica XY odsazení 26.2: mnohoúhelník 6 6.93`, `vysunout 5 odebrat obráceně`], { material: "1.0503", barva: BARVY.sroub });
export const HLED = [2, 7, 10, 11, 13, 14, 15];
for (const i of HLED) {
  vloz("vodici", "Hledáček Ø6", xg(i));
  vloz("vodici", "Zátka hledáčku M12", xg(i));
  kruh("stir", 6.02, xg(i), 0, Z.stir0 - SKRZ, Z.stir1 + SKRZ);
  kruh("stir", 12, xg(i), 0, 14, Z.stir1 + SKRZ);
}

// ---------- závitovací jednotka (krok 9): zdvih lisu → vřeteno se strmým závitem → kolo z59 (uložené čepy Ø20 v tělese a víku) → pastorky z11 → závitníky ----------
{
  const x = xs(9), HZ = [21, 24];
  // natočení pastorku: zub do mezery kola na spojnici os (fáze kola + fáze pastorku = půl rozteče); u lichých zubů stejné pro oba
  const FI = (Math.atan2(LEMY[1][1], LEMY[1][0]) * 180) / Math.PI, ROH = (((FI + 180) * 11) / 360 - 0.5 + (FI * 59) / 360) % 1 * (360 / 11);
  const h = obd(-HZ[0], -HZ[1], HZ[0], HZ[1]);
  dil("Těleso závitovací jednotky", [hranol(cara(h, 3), Z.stir0, 48), valec(34, 0, 0, 30, 49, "odebrat"), valec(20.02, 0, 0, 22, 31, "odebrat"), valec(15, 0, 0, 0, 23, "odebrat"), `díra 9 skrz ${LEMY.map(([a, b]) => `v ${R(a)} ${R(b)} 49`).join(" ")}`, `díra závit M4 hloubka 12 v 17 -20 48 v -17 20 48`], { material: "EN AW-7075", barva: BARVY.zavit });
  dil("Víko závitovací jednotky", [hranol(cara(h, 3), 48, 52), valec(20.02, 0, 0, 47, 53, "odebrat"), `díra 7.2 skrz ${LEMY.map(([a, b]) => `v ${R(a)} ${R(b)} 52`).join(" ")}`, `díra 4.5 skrz v 17 -20 52 v -17 20 52`], { material: "EN AW-7075", barva: "#A98BDD" });
  dil("Maticové kolo m0,5 z59", [`kolo čelní m 0.5 z 59 x -0.4 b 8 díra 12.9 v 0 0 30`, `trubka 20 12.9 7.9 v 0 0 22.1`, `trubka 24 12.9 9.9 v 0 0 38`, `trubka 20 12.9 4.1 v 0 0 47.9`], { material: "CW614N", barva: BARVY.pouzdro });
  dil("Závitník M4 s pastorkem z11", [`kolo čelní m 0.5 z 11 x 0.4 b 13 v 0 0 28.5 natočení ${R(ROH)}`, `válec 7 13 v 0 0 41.5`, `válec 4.5 22.5 v 0 0 6`, `válec 4 8.5 v 0 0 -2.5`, `kužel 2.8 4 2 v 0 0 -4.5`], { material: "1.3343", barva: BARVY.pouzdro });
  dil("Vřeteno se strmým závitem 12×20", [`kolo šnek m 1.5915 z1 4 q 6 l 39 v 0 0 18 osa Z`, `válec 12 29 v 0 0 57`, `válec 20 6 v 0 0 ${R(Z.oper + 12)}`], { material: "1.7131", barva: BARVY.zavit });
  vloz("vodici", "Těleso závitovací jednotky", x);
  vloz("vodici", "Víko závitovací jednotky", x);
  vloz("zavit", "Maticové kolo m0,5 z59", x);
  for (const [a, b] of LEMY) vloz("zavit", "Závitník M4 s pastorkem z11", x + a, b);
  vloz("vrch", "Vřeteno se strmým závitem 12×20", x);
  for (const [a, b] of [[17, -20], [-17, 20]]) vloz("vodici", "Šroub M4×10 ISO 4762", x + a, b, 52);
  const o = (d) => odsad(h.map(([p, q]) => [p + x, q]), d);
  okno("stir", o(0), Z.stir0 - SKRZ, Z.stir1 + SKRZ, 3);
  okno("kot", o(1), Z.kot0 - SKRZ, Z.kot1 + SKRZ, 3);
  kruh("opH", 12.2, x, 0, Z.kot1 - SKRZ, Z.oper + SKRZ);
  kruh("hor", 12, x, 0, Z.oper - SKRZ, Z.hore + SKRZ);
  kruh("hor", 20.2, x, 0, Z.oper + 12, Z.hore + SKRZ);
}

// ---------- klínový mechanismus bočního střihu (krok 15) ----------
{
  const x = xs(15), tg = Math.tan(Math.PI / 6);
  const yz = (pts, x0, x1, op) => profilYZ(cara(pts), x0, x1, op);
  dil("Šoupátko bočního střihu", [
    kvadr(-15, -65, -25.98, 15, -24, -3), kvadr(-24, -98, -25.98, 24, -64, -3), yz([[-98, -3], [-98 - 22.98 * tg, -25.98], [-97, -25.98], [-97, -3]], -17, 17), kvadr(-29, -98, -25.98, 29, -64, -20),
    `válec 9 60 v 0 -80 ${ZS} osa Y odebrat`, `válec 12.2 5 v 0 -75 ${ZS} osa Y odebrat`, kvadr(-7, -98, -14, 7, -75, 0, "odebrat"),
    ...[-19.5, 19.5].map((q) => `válec 8.6 21 v ${q} -84 -11.5 osa Y odebrat`)], { material: N2, barva: BARVY.klin });
  dil("Boční střižník Ø6,5", [`válec ${v.DS} 26 v 0 -44.9 ${ZS} osa Y`, `válec 9 31 v 0 -75 ${ZS} osa Y`, `válec 12 5 v 0 -75 ${ZS} osa Y`], { material: "1.3343", barva: BARVY.strih });
  vloz("soupatko", "Šoupátko bočního střihu", x);
  vloz("soupatko", "Boční střižník Ø6,5", x);
  dil("Vedení šoupátka", [kvadr(24.05, -100, -26, 40, -64, 0), kvadr(23, -101, -27, 29.05, -63, -19.98, "odebrat"), `díra 5.5 skrz v 35 -70 0 v 35 -94 0 zahloubení 10 5.5`], { material: N2, barva: "#8BC05B" });
  vloz("spodek", "Vedení šoupátka", x);
  vloz("spodek", "Vedení šoupátka", x, -164, 0, [0, 0, 180]);
  for (const s of [1, -1]) for (const y of [-70, -94]) vloz("spodek", "Šroub M5×25 ISO 4762", x + s * 35, y, -5.5);
  okno("ramD", obd(x - 40, -101, x + 40, -64), -26, SKRZ);
  okno("ramD", obd(x - 15.1, -65, x + 15.1, -59), -26, SKRZ);
  for (const s of [1, -1]) for (const y of [-70, -94]) { zavitP("ramD", "M5", x + s * 35, y, -26, 7); }
  for (const q of [-19.5, 19.5]) vloz("pruziny", "Pružina šoupátka", x + q, -64, -11.5, [90, 0, 0]);
  // klín
  dil("Klín bočního střihu", [yz([[-98, Z.oper + 12], [-131, Z.oper + 12], [-131, -32], [-98.02 - 29 * tg, -32], [-98.02, -3]].map(([a, b]) => [a, b]), -17, 17), `díra závit M8 hloubka 22 v -8 -114 ${Z.oper + 12} v 8 -114 ${Z.oper + 12}`, "srazit 1.5 hrany svislé -Y"], { material: N1, barva: BARVY.klin });
  vloz("vrch", "Klín bočního střihu", x);
  okno("hor", obd(x - 17.02, -131.02, x + 17.02, -97.98), Z.oper - SKRZ, Z.oper + 12);
  for (const q of [-8, 8]) {
    kruh("hor", 9, x + q, -114, Z.oper, Z.hore + SKRZ);
    kruh("hor", 15, x + q, -114, Z.hore - 10, Z.hore + SKRZ);
    vloz("vrch", "Šroub M8×35 ISO 4762", x + q, -114, Z.hore - 10);
  }
  dil("Opěra klínu", [kvadr(-40, -168, Z.opera, 40, -100.02, -26), kvadr(-26, -168, -27, 26, -131.05, 6), "srazit 3 hrany horní -Y", `díra 9 skrz ${[[-32, -112], [32, -112], [-32, -156], [32, -156]].map(([a, b]) => `v ${a} ${b} -26`).join(" ")} zahloubení 15 9`, kvadr(-18, -133, -40, 18, -110, -25.9, "odebrat")], { material: N2, barva: "#5B8C31" });
  vloz("spodek", "Opěra klínu", x);
  for (const [a, b] of [[-32, -112], [32, -112], [-32, -156], [32, -156]]) {
    zavitD("zakl", "M8", x + a, b, 22);
    vloz("spodek", "Šroub M8×25 ISO 4762", x + a, b, -35);
  }
}

// ---------- vedení, spojení a pružiny ----------
const RY = 76, RYD = 80;
export const VSLOUP = [[20, -142], [20, 142], [762, 142], [752, -142]];
for (const [x, y] of VSLOUP) {
  vloz("spodek", "Vodicí sloupek Ø30×195", x, y, Z.dole);
  vloz("vrch", "Vodicí pouzdro Ø30×80", x, y, Z.hore - 80);
  kruh("zakl", 30, x, y, Z.dole - SKRZ, Z.opera + SKRZ);
  kruh("zakl", 38, x, y, Z.dole - SKRZ, Z.dole + 8);
  kruh("hor", 38, x, y, Z.oper - SKRZ, Z.hore + SKRZ);
  kruh("hor", 46, x, y, Z.hore - 8, Z.hore + SKRZ);
}
for (const x of [26, 756]) for (const y of [RY, -RY]) {
  vloz("vrch", "Vodicí sloupek Z01 Ø20×80", x, y, Z.kot1, [180, 0, 0]);
  kruh("kot", 24, x, y, Z.kot0 - SKRZ, Z.kot1 + SKRZ);
  vloz("vodici", "Vodicí pouzdro stírací desky Ø20/26", x, y);
  kruh("stir", 26, x, y, Z.stir0 - SKRZ, Z.stir1 + SKRZ);
  vloz("spodek", "Vodicí pouzdro rámu Ø20/26", x, y);
  kruh("ramD", 26, x, y, Z.ram - SKRZ, SKRZ);
}
dil("Vodicí pouzdro stírací desky Ø20/26", [`trubka 26 20.02 25 v 0 0 ${Z.stir0}`], { material: "CW614N", barva: BARVY.pouzdro });
dil("Vodicí pouzdro rámu Ø20/26", [`trubka 26 20.02 33 v 0 0 ${Z.ram}`], { material: "CW614N", barva: BARVY.pouzdro });
export const PRUZ = [130, 286, 338, 442, 494, 650];
for (const x of PRUZ) for (const y of [RY, -RY]) {
  vloz("pruziny", "Stírací pružina", x, y, Z.stir1 - 5);
  kruh("stir", 26, x, y, Z.stir1 - 5, Z.stir1 + SKRZ);
  kruh("kot", 26, x, y, Z.kot0 - SKRZ, Z.kot1 + SKRZ);
  kruh("opH", 26, x, y, Z.kot1 - SKRZ, Z.oper + SKRZ);
  kruh("hor", 26, x, y, Z.oper - SKRZ, 100);
}
dil("Vodicí šroub stírací desky", [`válec 12 ${R(100 - Z.stir1)} v 0 0 ${Z.stir1}`, `válec 18 8 v 0 0 100`, `válec 10 12 v 0 0 ${Z.stir1 - 12}`, `závit M10 délka 12 v 0 0 ${Z.stir1 - 12}`, `skica XY odsazení 108: mnohoúhelník 6 9.24`, "vysunout 5 odebrat obráceně"], { material: "1.7225", barva: BARVY.sroub });
for (const x of [182, 390, 598]) for (const y of [RY, -RY]) {
  vloz("vodici", "Vodicí šroub stírací desky", x, y);
  zavitD("stir", "M10", x, y, 14);
  kruh("kot", 12.2, x, y, Z.kot0 - SKRZ, Z.kot1 + SKRZ);
  kruh("opH", 12.2, x, y, Z.kot1 - SKRZ, Z.oper + SKRZ);
  kruh("hor", 12.2, x, y, Z.oper - SKRZ, Z.hore + SKRZ);
  kruh("hor", 18.5, x, y, 78, Z.hore + SKRZ);
}
for (const x of [78, 234, 546, 702]) for (const y of [RY, -RY]) {
  vloz("vrch", "Šroub M12×60 ISO 4762", x, y, 97);
  kruh("hor", 13.5, x, y, Z.oper - SKRZ, Z.hore + SKRZ);
  kruh("hor", 20, x, y, 97, Z.hore + SKRZ);
  kruh("opH", 13.5, x, y, Z.kot1 - SKRZ, Z.oper + SKRZ);
  zavitD("kot", "M12", x, y, 22);
}
for (const [x, y] of [[78, RYD], [234, RYD], [390, RYD], [546, RYD], [702, RYD], [78, -RYD], [234, -RYD], [390, -RYD], [546, -RYD]]) {
  vloz("spodek", "Šroub M10×60 ISO 4762", x, y, -11);
  kruh("ramD", 11, x, y, Z.ram - SKRZ, SKRZ);
  kruh("ramD", 18, x, y, -11, SKRZ);
  kruh("opD", 11, x, y, Z.opera - SKRZ, Z.ram + SKRZ);
  zavitD("zakl", "M10", x, y, 30);
}
for (const [x, y] of [[104, RY], [678, RY], [104, -RY], [574, -RY]]) {
  vloz("vrch", "Kolík Ø10×60 ISO 8734", x, y, 38);
  for (const s of ["kot", "opH"]) kruh(s, 10, x, y, (s === "kot" ? Z.kot0 : Z.kot1) - SKRZ, (s === "kot" ? Z.kot1 : Z.oper) + SKRZ);
  kruh("hor", 10, x, y, Z.oper - SKRZ, Z.hore + SKRZ);
  vloz("spodek", "Kolík Ø10×60 ISO 8734", x, y, -68);
  for (const s of ["ramD", "opD"]) kruh(s, 10, x, y, (s === "ramD" ? Z.ram : Z.opera) - SKRZ, (s === "ramD" ? 0 : Z.ram) + SKRZ);
  kruh("zakl", 10, x, y, Z.dole - SKRZ, Z.opera + SKRZ);
}
// dorazové sloupky (zavřená výška)
dil("Dorazový sloupek spodní", [`válec 40 65 v 0 0 ${Z.opera}`, "srazit 1.5", `díra závit M10 hloubka 20 v 0 0 ${Z.opera} směr 0 0 1`], { material: N2, barva: BARVY.ostatni });
dil("Dorazový sloupek horní", [`válec 40 ${R(Z.oper - 20)} v 0 0 20`, "srazit 1.5", `díra závit M10 hloubka 20 v 0 0 ${Z.oper}`], { material: N2, barva: BARVY.ostatni });
for (const x of [250, 530]) for (const y of [142, -142]) {
  vloz("spodek", "Dorazový sloupek spodní", x, y);
  vloz("vrch", "Dorazový sloupek horní", x, y);
  kruh("zakl", 11, x, y, Z.dole - SKRZ, Z.opera + SKRZ);
  kruh("zakl", 18, x, y, Z.dole - SKRZ, -78);
  vloz("spodek", "Šroub M10×50 ISO 4762", x, y, -78, [180, 0, 0]);
  kruh("hor", 11, x, y, Z.oper - SKRZ, Z.hore + SKRZ);
  kruh("hor", 18, x, y, 98, Z.hore + SKRZ);
  vloz("vrch", "Šroub M10×45 ISO 4762", x, y, 98);
}
// podložné lišty
dil("Podložná lišta", [kvadr(-22, -180, -140, 22, 180, Z.dole), "srazit 2 hrany svislé", `díra 13.5 skrz v 0 -165 -140 v 0 165 -140 směr 0 0 1 zahloubení 20 25`], { material: "1.0577", barva: BARVY.opera });
for (const x of [6, 184, 368, 570, 790]) {
  vloz("spodek", "Podložná lišta", x);
  for (const y of [165, -165]) {
    vloz("spodek", "Šroub M12×50 ISO 4762", x, y, -115, [180, 0, 0]);
    zavitP("zakl", "M12", x, y, Z.dole, 30, true);
  }
}
// vstup pásu
dil("Vstupní stolek", [kvadr(-104, -62, -12, -4, 62, -0.3), kvadr(-30, -62, Z.opera, -4, 62, -12), `díra 9 skrz v -17 -40 -0.3 v -17 40 -0.3 zahloubení 15 9`, "díra závit M6 hloubka 11 v -85 54 -0.3 v -25 54 -0.3 v -83 -54 -0.3 v -23 -54 -0.3"], { material: N0, barva: BARVY.vodici });
dil("Vodicí lišta pásu", [kvadr(-104, 42.15, -0.3, -4, 62, 19), kvadr(-104, 36, 13, -4, 42.2, 19), `díra 6.6 skrz v -85 54 19 v -25 54 19 zahloubení 11 6.5`], { material: N2, barva: "#3C8674" });
vloz("spodek", "Vstupní stolek");
vloz("spodek", "Vodicí lišta pásu");
vloz("spodek", "Vodicí lišta pásu", -108, 0, 0, [0, 0, 180]);
for (const [x, y] of [[-85, 54], [-25, 54], [-83, -54], [-23, -54]]) vloz("spodek", "Šroub M6×20 ISO 4762", x, y, 12.5);
for (const y of [40, -40]) { vloz("spodek", "Šroub M8×60 ISO 4762", -17, y, -9.3); zavitD("zakl", "M8", -17, y, 26); }
// skluz hotových výlisků
{
  const a = -25, x0 = 766, z0 = -21, L = 150, c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180), q = (l, h) => [x0 + l * c - h * s, z0 + l * s + h * c];
  const pl = (h0, h1, y0, y1) => [`skica XZ odsazení ${R(-y0)}: ${cara([q(0, h0), q(L, h0), q(L, h1), q(0, h1)])}`, `vysunout ${R(y1 - y0)} obráceně`];
  dil("Skluz výlisků", [pl(-2, 0, -38, 38), pl(-2, 14, -40, -38), pl(-2, 14, 38, 40), kvadr(786, -30, Z.opera, 806, 30, -36), `díra 6.6 skrz v 796 -20 -33 v 796 20 -33`], { material: "1.4301", barva: BARVY.skluz });
  vloz("spodek", "Skluz výlisků");
}
export const vylisekNaSkluzu = { x: 868, y: 0, z: -48.5, rot: [0, 25, 0] };

// ---------- desky ----------
const YD = 100, YH = 95;
const HR = "srazit 1.5 hrany svislé";
dil("Základová deska", [kvadr(X0, -180, Z.dole, X1, 180, Z.opera), "srazit 5 hrany svislé", vyrez("zakl", Z.opera)], { material: N0, barva: BARVY.deska });
dil("Spodní opěrná deska", [kvadr(0, -YD, Z.opera, DX, YD, Z.ram), HR, vyrez("opD", Z.ram)], { material: N2, barva: BARVY.opera });
dil("Střižný rám", [kvadr(0, -YD, Z.ram, DX, YD, 0), HR, kvadr(xs(1) - 38, -60, Z.ram - 1, DX + 1, 60, 1, "odebrat"), vyrez("ramD", 0)], { material: N0, barva: BARVY.ram });
dil("Stírací a vodicí deska", [kvadr(0, -YH, Z.stir0, DX, YH, Z.stir1), HR, vyrez("stir", Z.stir1)], { material: N2, barva: BARVY.vodici });
dil("Kotevní deska razníků", [kvadr(0, -YH, Z.kot0, DX, YH, Z.kot1), HR, vyrez("kot", Z.kot1)], { material: N0, barva: BARVY.kotevni });
dil("Horní opěrná deska", [kvadr(0, -YH, Z.kot1, DX, YH, Z.oper), HR, vyrez("opH", Z.oper)], { material: N2, barva: BARVY.opera });
for (const [x, y] of [[-10, 0], [792, 0]]) zavitD("hor", "M16", x, y, 30);
dil("Horní upínací deska", [kvadr(X0, -180, Z.oper, X1, 180, Z.hore), "srazit 5 hrany svislé", vyrez("hor", Z.hore), `skica počátek ${(X0 + X1) / 2} -180 ${(Z.oper + Z.hore) / 2} normála 0 -1 0 osax 1 0 0: obdélník 300 24`, "vysunout 1 odebrat obráceně"], { material: N0, barva: BARVY.deska });
for (const [sk, n] of [["spodek", "Základová deska"], ["spodek", "Spodní opěrná deska"], ["spodek", "Střižný rám"], ["vodici", "Stírací a vodicí deska"], ["vrch", "Kotevní deska razníků"], ["vrch", "Horní opěrná deska"], ["vrch", "Horní upínací deska"]]) vloz(sk, n);
export { k as kniha, umisteni, otv };
