// Vlna 27 (UK27-02): svařenec – ložiskový stojan. Osa ložisek podél Y ve výšce 190, svary jsou skutečná tělesa housenek.
import { cara, kvadr, obrys, R } from "./lib.mjs";
const ZO = 190, RT = 65; // osa a poloměr trubky
const XN = 153; // návarky pro závěsná oka: svar kolem čela bočnice se k nim ještě vejde
const yz = (pts, x0, x1, jm) => [`skica počátek ${x0} 0 0 normála 1 0 0 osax 0 1 0: ${cara(pts)}`, `vysunout ${x1 - x0} nové těleso "${jm}"`];
/** bočnice: patka ±130, boky tečné k oblouku R90 kolem trubky */
function bocnice() {
  const A = [130, 45], RO = 88, d = Math.hypot(A[0], ZO - A[1]);
  const u = Math.atan2(A[1] - ZO, A[0]) + Math.acos(RO / d);
  const T = [RO * Math.cos(u), ZO + RO * Math.sin(u)];
  const m = ([x, z]) => [-x, z];
  return obrys([{ l: [[-130, 20], [130, 20]] }, { l: [[130, 20], A] }, { l: [A, T] }, { o: [T, [0, ZO + RO], m(T)] }, { l: [m(T), m(A)] }, { l: [m(A), [-130, 20]] }]);
}
export function svarenec() {
  const r = [
    `nový díl "Ložiskový stojan – svařenec"`,
    "materiál S355J2", "barva #7FA7D1",
    kvadr(-180, -110, 0, 180, 110, 20) + ' název "Základová deska"', "zaoblit 15 hrany svislé",
    "díra 22 skrz v -150 -82 20 v 150 -82 20 v -150 82 20 v 150 82 20 zahloubení 36 2",
  ];
  for (const [jm, y] of [["Bočnice přední", -38], ["Bočnice zadní", 26]])
    r.push(`skica XZ odsazení ${-y}: ${bocnice()}; kružnice ${2 * RT} v 0 ${ZO}`, `vysunout 12 obráceně nové těleso "${jm}"`);
  r.push(`skica XZ odsazení 50: kružnice ${2 * RT} v 0 ${ZO}; kružnice 86 v 0 ${ZO}`, 'vysunout 100 obráceně nové těleso "Těleso ložisek"');
  for (const s of [1, -1]) r.push(`válec 40 26 v ${XN * s} 0 20 nové těleso "Návarek ${s > 0 ? "P" : "L"}"`);
  for (const s of [1, -1]) {
    const x0 = s > 0 ? 79 : -91;
    r.push(...yz([[-26, 32], [-14, 20], [14, 20], [26, 32], [26, 150], [-26, 150]], x0, x0 + 12, s > 0 ? "Žebro vnitřní P" : "Žebro vnitřní L"));
  }
  for (const s of [1, -1]) r.push(...yz([[38 * s, 32], [50 * s, 20], [100 * s, 20], [100 * s, 32], [50 * s, 104], [38 * s, 104]], -6, 6, s > 0 ? "Výztuha zadní" : "Výztuha přední"));
  return r;
}
export function svary() {
  const r = [];
  // housenky buď obíhají rohy dílu, nebo končí přesně na hraně zkosení pro průchod svaru (nic nevisí přes hranu)
  const h = (...p) => p.map((q) => q.map((v) => R(v)).join(" ")).join("; ");
  // patky bočnic: kolem celé paty
  for (const s of [1, -1]) r.push(`svar koutový a5 hrana u 60 ${38 * s} 20 kolem metoda 135`);
  // obvod trubky na vnější straně bočnic
  for (const s of [1, -1]) r.push(`svar koutový a6 hrana u ${h([0, 38 * s, ZO + RT], [0, 38 * s, ZO - RT])} metoda 135`);
  // návarky pro závěsná oka
  for (const s of [1, -1]) r.push(`svar koutový a4 hrana u ${XN * s} 20 20 kolem metoda 135`);
  // výztuhy: k desce i k bočnici po obou stranách, svar oběhne čelo i horní konec
  for (const s of [1, -1]) r.push(`svar koutový a4 hrana u ${h([6, 75 * s, 20], [0, 100 * s, 20], [-6, 75 * s, 20])} metoda 135`, `svar koutový a4 hrana u ${h([6, 38 * s, 68], [0, 38 * s, 104], [-6, 38 * s, 68])} metoda 135`);
  // vnitřní žebra: k desce z obou stran, k bočnicím s oběhem horního konce
  for (const s of [1, -1]) r.push(`svar koutový a4 hrana u ${h([91 * s, 0, 20], [79 * s, 0, 20])} metoda 135`, ...[1, -1].map((q) => `svar koutový a4 hrana u ${h([91 * s, 26 * q, 90], [85 * s, 26 * q, 150], [79 * s, 26 * q, 90])} metoda 135`));
  return r;
}
export function obrabeni() {
  return [
    'těleso "Těleso ložisek"',
    ...[1, -1].flatMap((s) => [`válec 100 23 v 0 ${s > 0 ? 27 : -50} ${ZO} osa Y odebrat`]),
    ...[1, -1].map((s) => `díra závit M8 hloubka 18 ${[30, 90, 150, 210, 270, 330].map((a) => `v ${R(57.5 * Math.cos((a * Math.PI) / 180))} ${50 * s} ${R(ZO + 57.5 * Math.sin((a * Math.PI) / 180))}`).join(" ")} směr 0 ${-s} 0`),
    `díra závit M10x1 hloubka 25 v 0 0 ${ZO + RT}`,
    ...[1, -1].flatMap((s) => [`těleso "Návarek ${s > 0 ? "P" : "L"}"`, `díra závit M16 hloubka 32 v ${XN * s} 0 46`]),
  ];
}
/** výkres svařence: řez, zadní pohled, tabulka děr; značky svarů kreslí MNCAD ze svarů modelu */
export const vykres = () => [
  "výkres auto A2", "výkres pohledy levý,přední,horní,zadní,iso", "výkres dokótovat",
  "výkres smazat a48", // 2× Ø40 v nárysu patří do půdorysu, kde jsou návarky vidět jako kružnice
  `výkres kóta průměr pohled horní střed ${-XN} 0 r 20 úhel 225`, `výkres kóta průměr pohled horní střed ${XN} 0 r 20 úhel -45`,
  "výkres upravit a28 pomocná=ano", "výkres upravit a18 odsazení=6",
  "výkres upravit a28 odsazení=32", "výkres upravit a22 odsazení=40", "výkres upravit a35 odsazení=82", "výkres upravit a34 odsazení=34", // pod značky svarů
  'výkres razítko číslo="970-01-00" kreslil="MNCAD" datum="26. 12. 2026"',
];
