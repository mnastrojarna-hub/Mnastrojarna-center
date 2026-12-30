// Vlna 27 (UK27-01): sestaví skript MCADu pro postupový nástroj. node nastroj-skript.mjs <dily|sestava> <výstup.txt> [regulární výraz dílů]
import fs from "node:fs";
import { kniha, umisteni, BARVY, vylisekNaSkluzu, Z, ZDVIH } from "./nastroj.mjs";
import { pas, vylisek } from "./vylisek.mjs";
import { cisla, R } from "./lib.mjs";

const NORM = {
  "Pružina zvedáku velká": ["pružina d2 D13 L45 n9", BARVY.pruzina],
  "Pružina zvedáku malá": ["pružina d1 D6 L40 n16", BARVY.pruzina],
  "Pružina šoupátka": ["pružina d1 D7 L34 n12", BARVY.pruzina],
  "Stírací pružina": ["pružina d4 D20 L105 n10", BARVY.pruzina],
};
const povel = (n) => {
  if (NORM[n]) return [NORM[n][0], NORM[n][1], n];
  let m = /^Šroub (M\d+)×(\d+) ISO 4762$/.exec(n);
  if (m) return [`ISO 4762 ${m[1]}x${m[2]}`, BARVY.sroub];
  m = /^Kolík Ø(\d+)×(\d+) ISO 8734$/.exec(n);
  if (m) return [`kolík ${m[1]}x${m[2]} ISO 8734`, "#C5CBD3"];
  m = /^Vodicí (sloupek Z01|sloupek|pouzdro) Ø(\d+)×(\d+)$/.exec(n);
  if (m) return [`vodicí ${m[1]} ${m[2]}x${m[3]}`, m[1] === "pouzdro" ? BARVY.pouzdro : BARVY.sloupek];
  throw new Error(`neznámá normálie ${n}`);
};
export function dily(re) {
  const r = [];
  if (!re || re.test("Pás")) r.push(`nový díl "Pás s výlisky"`, ...pas(), "materiál DC04", `barva ${BARVY.pas}`);
  if (!re || re.test("Držák")) r.push(`nový díl "Držák snímače"`, ...vylisek(), "materiál DC04", "barva #F0A53A");
  for (const p of kniha.poradi) if (!re || re.test(/nový díl "(.*)"/.exec(p)[1])) r.push(p.trim(), ...(process.argv[5] ? ["stav"] : []));
  for (const n of new Set(umisteni.map((u) => u.dil))) {
    if (kniha.dily.has(n) || (re && !re.test(n))) continue;
    const [cmd, barva, jmeno] = povel(n);
    r.push(`normálie ${cmd}`, `barva ${barva}`);
    if (jmeno) r.push(`název "${jmeno}"`);
  }
  return r;
}
const poloha = (u) => `v ${R(u.x)} ${R(u.y)} ${R(u.z)}${u.rot ? ` otočení ${u.rot.join(" ")}` : ""}`;
export const PODSESTAVY = { spodek: "Spodek nástroje", vrch: "Vrchní část nástroje", vodici: "Stírací část", pas: "Pás se zvedáky", soupatko: "Boční střih" };
/**
 * Uložený stav ukázky = OTEVŘENO (horní úvrať): pás leží na zvedácích a je na něm vidět všech 16 kroků. Díly jsou modelované
 * v poloze zavřeno, posuv skupin z ní: vrch +60, stírací deska +38, pás +10, šoupátko −9 v Y, matka −396°, závitníky +2124° a 4,13 mm.
 */
const OTACKY = 396 / 360, PREVOD = 59 / 11;
/** poloha skupin při otevření nástroje o u mm (0 = dolní úvrať, 60 = otevřeno) – stejné zákony jako klíče motorů níže */
export const stavPri = (u) => ({ spodek: [0, 0, 0], vrch: [0, 0, u], vodici: [0, 0, Math.max(0, u - 22)], pas: [0, 0, Math.min(10, Math.max(0, u - 22))], soupatko: [0, -Math.min(9, u * Math.tan(Math.PI / 6)), 0] });
export const OTEVRENO = stavPri(ZDVIH);
const posun = (u, d, rot = u.rot) => poloha({ ...u, x: u.x + d[0], y: u.y + d[1], z: u.z + d[2], rot });
export function sestava(otevreni = ZDVIH) {
  const r = [], S = stavPri(otevreni), podil = Math.min(1, otevreni / 22);
  for (const [sk, n] of Object.entries(PODSESTAVY)) {
    r.push(`nová sestava "${n}"`);
    if (sk === "pas") r.push(`vložit "Pás s výlisky" v 0 0 0 ukotvit`, `sestava komponenta #1 číslo "950-02-00"`);
    const zde = umisteni.filter((u) => u.sk === sk);
    for (const u of zde) r.push(`vložit "${u.dil}" ${poloha(u)} ukotvit`);
    r.push(...cisla(zde.map((u) => kniha.dily.get(u.dil)), sk === "pas" ? 2 : 1));
  }
  r.push(`nová sestava "Postupový nástroj – Držák snímače"`);
  for (const [sk, n] of Object.entries(PODSESTAVY)) r.push(`vložit "${n}" v ${S[sk].join(" ")}${sk === "spodek" ? " ukotvit" : ""}`);
  r.push(...Object.keys(PODSESTAVY).map((_, i) => `sestava komponenta #${i + 1} číslo "950-${i + 1}0-00"`));
  let q = 0, n = Object.keys(PODSESTAVY).length;
  const cisloVrchu = [];
  for (const u of umisteni) {
    if (u.sk !== "zavit") continue;
    const tap = u.dil.startsWith("Závitník"), ot = podil * (tap ? OTACKY * PREVOD : -OTACKY);
    cisloVrchu.push(...cisla([kniha.dily.get(u.dil)], ++n));
    r.push(`vložit "${u.dil}" ${posun(u, [0, 0, S.vodici[2] + (tap ? ot * 0.7 : 0)], [0, 0, (u.rot?.[2] ?? 0) + (ot % 1) * 360].map((q) => R(q, 6)))}${tap ? ` jako "Závitník ${++q}"` : ""}`);
  }
  // pružina stojí na skupině, na které sedí spodním koncem
  for (const u of umisteni) if (u.sk === "pruziny") r.push(`vložit "${u.dil}" ${posun(u, u.dil === "Stírací pružina" ? S.vodici : S.spodek)}`);
  const vy = vylisekNaSkluzu;
  r.push(`vložit "Držák snímače" v ${vy.x} ${vy.y} ${vy.z} otočení ${vy.rot.join(" ")}`);
  n += umisteni.filter((u) => u.sk === "pruziny").length;
  r.push(...cisloVrchu, `sestava komponenta #${++n} číslo "950-03-00"`);
  return r;
}

/**
 * Vazby a pohyb: jeden celý zdvih od otevřeného nástroje do dolní úvrati a zpět, otevření U → čas t (60 mm za 1 s). Boční střih se vrátí na 15,6 mm (klín), stírací deska se zvedne po 22 mm (vodicí šrouby),
 * pás se zvedne o 10 mm, závitníky vyjedou ze závitů prvních 22 mm zdvihu (vřeteno 4chodé, stoupání 20 → 1,1 otáčky matky).
 */
export function pohyb(krok = 72) {
  const [D, V, S, P, B] = ["spodek", "vrch", "vodici", "pas", "soupatko"].map((k) => PODSESTAVY[k]);
  const t = (u) => R(1 + u / ZDVIH, 4), t2 = (u) => R(1 - u / ZDVIH, 4);
  const v = (druh, a, pa, b, pb, konec = "") => `sestava vazba ${druh} "${a}" ${pa} "${b}" ${pb}${konec}`;
  const zaklad = `"Základová deska"`;
  // body [otevření, posuv] od dolní úvrati nahoru; cesta dolů je zrcadlová
  const klice = (kde, z, body, smer = 1) => `pohyb motor ${kde} klíče ${[...body.slice(1).reverse().map(([u, d]) => [t2(u), d]), ...body.map(([u, d]) => [t(u), d])].map(([c, d]) => `${c}:${R(z + smer * d)}`).join(" ")}`;
  const H = Z.hore - Z.dole, HS = Z.stir1 - Z.dole;
  const SOUP = -82; // šoupátko: vzdálenost přední plochy od boku základové desky (vazba měří po normále, proto záporně)
  const mat = "Maticové kolo m0,5 z59";
  return [
    v("souosost", V, `Ø30@"Vodicí pouzdro Ø30×80"`, D, `Ø30@"Vodicí sloupek Ø30×195"`, ` název "Vedení stojánku"`),
    v("rovnoběžně", V, `+X@"Horní upínací deska"`, D, `+X@${zaklad}`, ` název "Natočení vrchu"`),
    v("vzdálenost", V, `+Z@"Horní upínací deska"`, D, `-Z@${zaklad}`, ` název "ZDVIH"`),
    v("souosost", S, `Ø20@"Vodicí pouzdro stírací desky Ø20/26"`, V, `Ø20@"Vodicí sloupek Z01 Ø20×80"`, ` název "Vedení stírací desky"`),
    v("rovnoběžně", S, `+X@"Stírací a vodicí deska"`, D, `+X@${zaklad}`, ` název "Natočení stírací desky"`),
    v("vzdálenost", S, `+Z@"Stírací a vodicí deska"`, D, `-Z@${zaklad}`, ` název "STÍRÁNÍ"`),
    v("vzdálenost", P, `+Z@"Pás s výlisky"`, D, `-Z@${zaklad}`, ` název "ZVEDÁNÍ PÁSU"`),
    v("vzdálenost", P, `-X@"Pás s výlisky"`, D, `-X@${zaklad}`, ` název "Pás – podél"`),
    v("vzdálenost", P, `+Y@"Pás s výlisky"`, D, `+Y@${zaklad}`, ` název "Pás – napříč"`),
    v("vzdálenost", B, `-Y@"Šoupátko bočního střihu"`, D, `-Y@${zaklad}`, ` název "KLÍN"`),
    v("vzdálenost", B, `+Z@"Šoupátko bočního střihu"`, D, `-Z@${zaklad}`, ` název "Šoupátko – výška"`),
    v("vzdálenost", B, `+X@"Šoupátko bočního střihu"`, D, `+X@${zaklad}`, ` název "Šoupátko – podél"`),
    v("závěs", mat, "Ø20", S, `Ø20@"Těleso závitovací jednotky"`, ` název "Uložení matky"`),
    ...[1, 2].flatMap((q) => [
      `sestava vazba šroub "Závitník ${q}" Ø4 "${S}" ${q === 1 ? "F11" : "F15"}@"Víko závitovací jednotky" stoupání 0.7 název "Závitník ${q} – stoupání"`,
      `sestava vazba ozubení "${mat}" Ø20 "Závitník ${q}" Ø4 zuby 59 11 název "Převod na závitník ${q}"`,
    ]),
    // hotový kus leží na skluzu (dno skluzu, zadní hrana, bok)
    ...[["F24", "F7", "leží na dně"], ["F8", "F11", "podél"], ["F32", "F12", "napříč"]].map(([a, b, n]) => v("vzdálenost", "Držák snímače", a, D, `${b}@"Skluz výlisků"`, ` název "Výlisek – ${n}"`)),
    ...pruziny(),
    "pohyb kinematika",
    "pohyb kroky 2 čas 2", // motory se zadávají postupně, každý řádek studii přepočítá
    klice(`lineární vazba "STÍRÁNÍ"`, -HS, [[0, 0], [22, 0], [60, 38]], -1), // stírací deska dřív než zdvih: vrch sám by dojel jen na dosed pružin
    klice(`lineární vazba "ZDVIH"`, -H, [[0, 0], [60, 60]], -1),
    klice(`lineární vazba "ZVEDÁNÍ PÁSU"`, Z.dole - 8, [[0, 0], [22, 0], [32, 10], [60, 10]], -1),
    klice(`lineární vazba "KLÍN"`, SOUP, [[0, 0], [15.588, 9], [60, 9]]),
    klice(`rotační vazba "Uložení matky"`, 0, [[0, 396], [22, 0], [60, 0]]),
    `pohyb kroky ${krok} čas 2`,
    ...kriteria(),
  ];
}
/** co má vyjít: vrch 60, stírací část 38, pás 10 a boční střih 9 mm – bez kritéria je pohyb „neověřený“ (KT28-13) */
export function kriteria() {
  const o = [["vrch", 60], ["vodici", 38], ["pas", 10], ["soupatko", 9]];
  return [...o.map(([k, v]) => `pohyb kritérium "${PODSESTAVY[k]}" zdvih ${v} ±0,1`), "pohyb ověřit"];
}
const pruziny = () => {
  const c = (d, D, n) => R((81500 * d ** 4) / (8 * D ** 3 * n), 2);
  const p = (n, a, b, d, D, L, z) => `sestava pružina "${n}" mezi "${PODSESTAVY[a]}" "${PODSESTAVY[b]}" volná ${L} blok ${(z + 2) * d} tuhost ${c(d, D, z)} vedená ano`;
  return [p("Stírací pružina", "vodici", "vrch", 4, 20, 105, 10), p("Pružina zvedáku velká", "spodek", "pas", 2, 13, 45, 9), p("Pružina zvedáku malá", "spodek", "pas", 1, 6, 40, 16), p("Pružina šoupátka", "spodek", "soupatko", 1, 7, 34, 12)];
};
/** list 1: řez nástrojem v ose pásu, půdorys, pás 1:1, kusovník a pozice */
export function vykres() {
  return [
    "výkres A0 na šířku měřítko 1:2 pohledy přední,horní,pravý řez XZ odsazení 0 místo přední",
    `výkres model "Pás s výlisky" pohled horní měřítko 1:1`,
    "výkres přehled ano", // celek pro prohlížení; výkresy vyráběných dílů v ukázce nejsou
    "výkres kusovník ano",
    "výkres kusovník podsestavy", // 102 různých dílů v jednom řezu by pozice zahltily; díly podsestav vypíše kusovník sestavy
    "výkres balónky ano",
    `výkres razítko číslo="950-00-00" kreslil="MCAD" datum="26. 12. 2026"`,
  ];
}
if (process.argv[2] === "pohyb") fs.writeFileSync(process.argv[3], [...sestava(), ...pohyb(), "sestava vazby", "sestava volnosti"].join("\n") + "\n");
if (process.argv[2] === "stav") fs.writeFileSync(process.argv[3], [...sestava(Number(process.argv[4])), ...pruziny(), "kolize", "kolize seznam vše"].join("\n") + "\n");
if (process.argv[2] === "dily") fs.writeFileSync(process.argv[3], dily(process.argv[4] ? new RegExp(process.argv[4]) : null).join("\n") + "\n");
if (process.argv[2] === "sestava") fs.writeFileSync(process.argv[3], [...dily(), ...sestava()].join("\n") + "\n");
