// Vlna 27 (UK27-01): výlisek „Držák snímače“ a pás postupového nástroje – jeden zdroj rozměrů pro pás, výlisek i nástroj.
import { cara, hranol, hrnek, hrnekPlech, kvadr, obd, R, rameno, rotace, profilYZ, valec } from "./lib.mjs";

export const t = 1.5; // DC04
export const P = 46; // rozteč (krok)
export const N = 16; // počet kroků
export const B = 84; // šířka pásu
export const RI = 1.5; // vnitřní poloměr ohybu
export const K = 0.44; // součinitel neutrální osy
export const vuleStrih = 0.06 * t; // vůle razník–střižnice na stranu
/** střed kroku i (1…16), výlisek po oddělení je v kroku 17 */
export const xs = (i) => P * i;
/** střed můstku (hledáčkové díry) za krokem i */
export const xg = (i) => P * i + P / 2;

export const ZX = 18; // polovina základny v ose X (podávání)
export const ZY = 18; // polovina základny v ose Y vedle ramen
export const YO = 19; // začátek ohybu ramen
export const L1 = 15; // rovná část předního ramene
export const L2 = 10; // rovná část zadního ramene
export const L3 = 5; // rovná část patky
export const W1 = 12; // polovina šířky předního ramene
export const W2 = 10; // polovina šířky zadního ramene
export const obl = (uhel) => (RI + K * t) * (uhel * Math.PI) / 180; // rozvinutá délka ohybu
export const YP = YO + obl(90) + L1; // rozvinutý konec předního ramene
export const YZa = YO + obl(90) + L2 + obl(90) + L3; // rozvinutý konec zadního ramene
export const YSL = YO + obl(90) + L2 / 2; // střed podlouhlé díry v rozvinutém stavu
export const M = 6; // polovina šířky můstku (středového nosiče)
export const DH = 6; // hledáčková díra
export const DD = 8; // díra ve dně výtažku
export const DP = 2; // předděr lemu
export const DJ = 3.7; // jádro pro tvářený závit M4
export const DL = 5.2; // vnější průměr lemu
export const HL = 2.6; // výška lemu od horní plochy
export const LEMY = [[-11, -13.6107], [11, 13.6107]]; // osová vzdálenost od středu 17,5 mm = převod závitovací jednotky
export const KOLIKY = [[11, -13.6], [-11, 13.6]]; // vylisované středicí kolíky Ø4
export const DS = 6.5; // boční díra
export const ZS = -9.5; // výška boční díry

export const TAH1 = { t, rs: 9, rp: 4, rd: 3, ra: 13.5, h: 7 };
export const TAH2 = { t, rs: 7, rp: 2.5, rd: 2.5, ra: 11, h: 8 };
export const KALIB = { t, rs: 7, rp: 1.5, rd: 1.5, ra: 10, h: 8 };
export const vytazek = (i) => (i < 4 ? null : hrnek(i === 4 ? TAH1 : i === 5 ? TAH2 : KALIB));

/** stav ramen v kroku i: kroky želvy */
export function predni(i) {
  const u = i < 12 ? 0 : i === 12 ? 45 : 90;
  return u ? [["d", u], ["r", L1 + obl(90) - obl(u)]] : [["r", L1 + obl(90)]];
}
export function zadni(i) {
  const u = i < 12 ? 0 : i === 12 ? 45 : 90;
  const pat = i < 11 ? [["r", obl(90) + L3]] : [["n", 90], ["r", L3]];
  return u ? [["d", u], ["r", L2 + obl(90) - obl(u)], ...pat] : [["r", L2 + obl(90)], ...pat];
}
export const ram = (i, zad) => rameno({ y0: YO, t, ri: RI, s: zad ? 1 : -1 }, zad ? zadni(i) : predni(i));

/** T-výřez mezi díly (kroky 2): horní (+Y) a dolní (−Y) strana, vztažený ke středu můstku */
export const NASTRIH = {
  zad: [[-(P / 2 - ZX), M], [P / 2 - ZX, M], [P / 2 - ZX, ZY], [P / 2 - W2, ZY], [P / 2 - W2, B / 2 + 2], [-(P / 2 - W2), B / 2 + 2], [-(P / 2 - W2), ZY], [-(P / 2 - ZX), ZY]],
  pred: [[-(P / 2 - ZX), -M], [-(P / 2 - ZX), -ZY], [-(P / 2 - W1), -ZY], [-(P / 2 - W1), -(B / 2 + 2)], [P / 2 - W1, -(B / 2 + 2)], [P / 2 - W1, -ZY], [P / 2 - ZX, -ZY], [P / 2 - ZX, -M]],
};
/** vnitřní rohy výřezu (na dílu vnější) */
export const nastrihR = (i, p) => (Math.abs(Math.abs(p[1]) - ZY) < 1e-6 && Math.abs(p[0]) < P / 2 - ZX + 0.1 ? 1.5 : Math.abs(p[1]) === M ? 1.5 : 0);

/** podlouhlá díra (krok 1) – leží v rovné části zadního ramene, s ohybem se s ním otáčí */
function drazkaRamene(i, x, zu) {
  const { od: s0, smer: a } = zu.useky[0];
  const zbytek = i < 12 ? YSL - YO : L2 / 2 + obl(90) - obl(i === 12 ? 45 : 90);
  const [cy, cz] = [s0[0] + Math.cos(a) * zbytek, s0[1] + Math.sin(a) * zbytek];
  const n = [-Math.sin(a), Math.cos(a)];
  return [`skica počátek ${R(x)} ${R(cy)} ${R(cz)} normála 0 ${R(n[0], 6)} ${R(n[1], 6)} osax 1 0 0: drážka 10 4.5`, `vysunout 6 symetricky odebrat`];
}

/** geometrie dílu v kroku i na místě x (bez plochého přístřihu, ten je společný); jen = výlisek samostatně */
export function krok(i, x, r = []) {
  const c = vytazek(i);
  if (c) {
    r.push(valec(2 * c.spodni.A0[0], x, 0, -1, t + 1, "odebrat"));
    r.push(rotace(hrnekPlech(c, i >= 7 ? DD / 2 : 0), x, 0));
  }
  if (i >= 7)
    for (const [dx, dy] of LEMY) {
      if (i === 7) r.push(`díra ${DP} skrz v ${R(x + dx)} ${R(dy)} ${t}`);
      else {
        r.push(valec(DL, x + dx, dy, -0.5, t + 0.5, "odebrat"));
        const [a, b, z] = [DJ / 2, DL / 2, t - HL];
        r.push(rotace(`úsečka ${R(b)} ${t} ${R(a + 0.5)} ${t}; oblouk ${R(a + 0.5)} ${t} ${R(a + 0.1464)} ${R(t - 0.1464)} ${R(a)} ${R(t - 0.5)}; úsečka ${R(a)} ${R(t - 0.5)} ${R(a)} ${R(z)}; úsečka ${R(a)} ${R(z)} ${R(b)} ${R(z)}; úsečka ${R(b)} ${R(z)} ${R(b)} ${t}`, x + dx, dy));
        if (i >= 9) r.push(`závit M4 délka ${R(HL)} v ${R(x + dx)} ${R(dy)} ${R(z)} vnitřní`);
      }
    }
  if (i >= 10) {
    for (const [dx, dy] of KOLIKY) r.push(valec(4, x + dx, dy, -0.7, 0.3), valec(4, x + dx, dy, 0.8, 2.5, "odebrat"));
    r.push(`text "MN27" výška 3.2 hloubka 0.25 v ${R(x)} -14.6 ${t} gravírovat`);
  }
  // ramena
  const zu = ram(i, true);
  if (i >= 11) r.push(profilYZ(zu.entity, x - W2, x + W2));
  if (i >= 12) r.push(profilYZ(ram(i, false).entity, x - W1, x + W1));
  r.push(drazkaRamene(i, x, zu));
  if (i >= 15) r.push(`díra ${DS} hloubka 6 dno ploché v ${R(x)} ${R(-(YO + RI + t) - 1)} ${ZS} směr 0 1 0`);
  return r;
}

/** plochý obrys jednoho dílu; ploché = jak daleko sahají ramena (před ohybem celá) */
export function pristrih(i) {
  const yz = i >= 11 ? YO : YZa, yp = i >= 12 ? YO : YP;
  return [[-ZX, -ZY], [-W1, -ZY], [-W1, -yp], [W1, -yp], [W1, -ZY], [ZX, -ZY], [ZX, ZY], [W2, ZY], [W2, yz], [-W2, yz], [-W2, ZY], [-ZX, ZY]];
}
const prR = (i, p) => (Math.abs(p[0]) === ZX ? 1.5 : Math.abs(p[1]) === ZY ? 0 : Math.abs(p[1]) > YO + 0.1 ? 1.5 : 0);

/**
 * Pás s výlisky: celý plochý přístřih je JEDNA skica (obrys + všechny díry), stejné tvary dalších kroků jsou pole s roztečí
 * nástroje – model se tak přepočítá v sekundách a úprava kroku je jedno číslo.
 */
export function pas() {
  const r = [], id = (n) => `pole ${n} rozteč ${P}`;
  // obrys: vstupní část pásu a od kroku 3 vystřižené díly spojené středovým nosičem
  const strana = (zad) => {
    const s = zad ? 1 : -1, W = zad ? W2 : W1, o = [];
    const z = (x, y, q = 0) => o.push([x, s * y, q]);
    z(-40, B / 2);
    // konce ramen se střihají v kroku 1, T výřez v kroku 2
    const k = zad ? YZa : YP, h = W + (zad ? 3.2 : 1.2);
    z(xs(1) - h, B / 2); z(xs(1) - h, k); z(xs(1) + h, k); z(xs(1) + h, B / 2);
    z(xs(2) - h, B / 2); z(xs(2) - h, k); z(xs(2) + W, k); z(xs(2) + W, ZY);    z(xs(2) + ZX, ZY, 1.5); z(xs(2) + ZX, M, 1.5);
    for (let i = 3; i <= N; i++) {
      const konec = zad ? (i >= 11 ? YO : YZa) : i >= 12 ? YO : YP, q = konec > YO ? 1.5 : 0;
      z(xs(i) - ZX, M, 1.5); z(xs(i) - ZX, ZY, 1.5); z(xs(i) - W, ZY); z(xs(i) - W, konec, q); z(xs(i) + W, konec, q); z(xs(i) + W, ZY); z(xs(i) + ZX, ZY, 1.5);
      if (i < N) z(xs(i) + ZX, M, 1.5);
    }
    return o;
  };
  const kontura = [...strana(false), ...strana(true).reverse()];
  const ent = [cara(kontura.map(([x, y]) => [x, y]), (i) => kontura[i][2])];
  const kruz = (d, x, y) => ent.push(`kružnice ${R(d)} v ${R(x)} ${R(y)}`);
  for (let i = 1; i < N; i++) kruz(DH, xg(i), 0);
  for (let i = 1; i <= 11; i++) ent.push(`drážka 10 4.5 v ${xs(i)} ${R(YSL)}`);
  for (let i = 4; i <= N; i++) kruz(2 * vytazek(i).spodni.A0[0], xs(i), 0);
  for (let i = 7; i <= N; i++) for (const [dx, dy] of LEMY) kruz(i === 7 ? DP : DL, xs(i) + dx, dy);
  r.push(`skica XY: ${ent.join("; ")}`, `vysunout ${t} název "Přístřih pásu"`);
  // tažení
  for (const i of [4, 5, 6, 7]) r.push(rotace(hrnekPlech(vytazek(i), i >= 7 ? DD / 2 : 0), xs(i), 0));
  r.push(id(10));
  // lemy a závity
  const [a, b, z] = [DJ / 2, DL / 2, t - HL];
  for (const [dx, dy] of LEMY) r.push(rotace(`úsečka ${R(b)} ${t} ${R(a + 0.5)} ${t}; oblouk ${R(a + 0.5)} ${t} ${R(a + 0.1464)} ${R(t - 0.1464)} ${R(a)} ${R(t - 0.5)}; úsečka ${R(a)} ${R(t - 0.5)} ${R(a)} ${R(z)}; úsečka ${R(a)} ${R(z)} ${R(b)} ${R(z)}; úsečka ${R(b)} ${R(z)} ${R(b)} ${t}`, xs(8) + dx, dy), id(9));
  for (let i = 9; i <= N; i++) for (const [dx, dy] of LEMY) r.push(`závit M4 délka ${R(HL)} v ${R(xs(i) + dx)} ${R(dy)} ${R(z)} vnitřní`);
  // ražení: středicí kolíky a text
  const kol = [];
  for (let i = 10; i <= N; i++) for (const [dx, dy] of KOLIKY) kol.push(`kružnice 4 v ${xs(i) + dx} ${dy}`);
  r.push(`skica XY odsazení -0.7: ${kol.join("; ")}`, "vysunout 1", `skica XY odsazení 0.8: ${kol.join("; ")}`, "vysunout 2 odebrat");
  r.push(`text "MN27" výška 3.2 hloubka 0.25 v ${xs(10)} -14.6 ${t} gravírovat`, id(7));
  // ohyby
  r.push(profilYZ(ram(11, true).entity, xs(11) - W2, xs(11) + W2));
  for (const i of [12, 13]) {
    const zu = ram(i, true);
    r.push(profilYZ(zu.entity, xs(i) - W2, xs(i) + W2));
    if (i === 13) r.push(id(4));
    r.push(drazkaRamene(i, xs(i), zu));
    if (i === 13) r.push(id(4));
    r.push(profilYZ(ram(i, false).entity, xs(i) - W1, xs(i) + W1));
    if (i === 13) r.push(id(4));
  }
  r.push(`díra ${DS} hloubka 6 dno ploché v ${xs(15)} ${R(-(YO + RI + t) - 1)} ${ZS} v ${xs(16)} ${R(-(YO + RI + t) - 1)} ${ZS} směr 0 1 0`);
  return r.flat(9);
}
export function vylisek() {
  const r = [hranol(cara(pristrih(17), prR), 0, t)];
  krok(17, 0, r);
  return r.flat(9);
}
