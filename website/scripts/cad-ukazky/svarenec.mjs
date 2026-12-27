// Vlna 27 (UK27-02): svařenec – ložiskový stojan. Osa ložisek podél Y ve výšce 190, svary jsou skutečná tělesa housenek.
import { cara, kvadr, obrys, R } from "./lib.mjs";
const ZO = 190, RT = 65; // osa a poloměr trubky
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
  for (const s of [1, -1]) r.push(`válec 40 26 v ${150 * s} 0 20 nové těleso "Návarek ${s > 0 ? "P" : "L"}"`);
  for (const s of [1, -1]) {
    const x0 = s > 0 ? 79 : -91;
    r.push(...yz([[-26, 32], [-14, 20], [14, 20], [26, 32], [26, 150], [-26, 150]], x0, x0 + 12, s > 0 ? "Žebro vnitřní P" : "Žebro vnitřní L"));
  }
  for (const s of [1, -1]) r.push(...yz([[38 * s, 32], [50 * s, 20], [100 * s, 20], [100 * s, 32], [50 * s, 112], [38 * s, 112]], -6, 6, s > 0 ? "Výztuha zadní" : "Výztuha přední"));
  return r;
}
export function svary() {
  const r = [];
  // svary bočnic: vnější i vnitřní strana patky, obvod trubky
  for (const s of [1, -1]) r.push(`svar koutový a5 hrana u 60 ${38 * s} 20 metoda 135`, `svar koutový a5 hrana u 60 ${26 * s} 20 metoda 135`);
  for (const s of [1, -1]) for (const z of [1, -1]) r.push(`svar koutový a6 hrana u 0 ${38 * s} ${ZO + z * RT} metoda 135`);
  // návarky pro závěsná oka
  for (const s of [1, -1]) r.push(`svar koutový a4 hrana u ${150 * s} 20 20 kolem metoda 135`);
  // výztuhy: k desce a k bočnici z obou stran
  for (const s of [1, -1]) for (const x of [6, -6]) r.push(`svar koutový a4 hrana u ${x} ${75 * s} 20 metoda 135`, `svar koutový a4 hrana u ${x} ${38 * s} 70 metoda 135`);
  // vnitřní žebra: k desce a k bočnicím zvenku
  for (const s of [1, -1]) r.push(`svar koutový a4 hrana u ${91 * s} 0 20 metoda 135`, ...[1, -1].map((q) => `svar koutový a4 hrana u ${91 * s} ${26 * q} 90 metoda 135`));
  return r;
}
export function obrabeni() {
  return [
    'těleso "Těleso ložisek"',
    ...[1, -1].flatMap((s) => [`válec 100 23 v 0 ${s > 0 ? 27 : -50} ${ZO} osa Y odebrat`]),
    ...[1, -1].map((s) => `díra závit M8 hloubka 18 ${[30, 90, 150, 210, 270, 330].map((a) => `v ${R(57.5 * Math.cos((a * Math.PI) / 180))} ${50 * s} ${R(ZO + 57.5 * Math.sin((a * Math.PI) / 180))}`).join(" ")} směr 0 ${-s} 0`),
    `díra závit M10x1 hloubka 25 v 0 0 ${ZO + RT}`,
    ...[1, -1].flatMap((s) => [`těleso "Návarek ${s > 0 ? "P" : "L"}"`, `díra závit M16 hloubka 32 v ${150 * s} 0 46`]),
  ];
}
/** výkres svařence: řez, zadní pohled, tabulka děr; značky svarů kreslí MNCAD ze svarů modelu */
export const vykres = () => [
  "výkres auto A2", "výkres pohledy levý,přední,horní,zadní,iso", "výkres dokótovat", "výkres smazat a47",
  "výkres kóta průměr pohled horní střed -150 0 r 20 úhel 225", "výkres kóta průměr pohled horní střed 150 0 r 20 úhel -45", "výkres upravit a28 pomocná=ano", "výkres upravit a52 odsazení=10", "výkres upravit a53 odsazení=10",
  'výkres razítko číslo="970-01-00" kreslil="MNCAD" datum="26. 12. 2026"',
];
