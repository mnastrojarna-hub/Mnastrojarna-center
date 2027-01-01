/**
 * LT28-07 – profil křídla: řada čtyřmístných profilů ze vzorců (Jacobs, Ward, Pinkerton 1933, NACA Report 460) nebo zadané
 * body. Všude se počítá s horní a dolní čarou nad tětivou 0–1; x roste od náběžné hrany k odtokové.
 */
import { tr } from "../i18n";

export type Foil = { id: string; naca?: string; up: [number, number][]; lo: [number, number][]; /** body, jak je uživatel zadal (strany od náběžné hrany) */ raw?: { up: [number, number][]; lo: [number, number][] } };
/** zadané body profilu zpět v pořadí zápisu */
export const pointsOf = (f: Foil): [number, number][] => { const r = f.raw ?? f; return [...[...r.up].reverse(), ...r.lo.slice(1)]; };

/** hustší body u náběžné hrany, kde je křivost největší */
export const cosSpace = (n: number): number[] => Array.from({ length: n + 1 }, (_, i) => (1 - Math.cos((Math.PI * i) / n)) / 2);

const camber = (m: number, p: number, x: number): [number, number] => {
  if (!m || !p) return [0, 0];
  return x < p ? [(m / (p * p)) * (2 * p * x - x * x), ((2 * m) / (p * p)) * (p - x)] : [(m / (1 - p) ** 2) * (1 - 2 * p + 2 * p * x - x * x), ((2 * m) / (1 - p) ** 2) * (p - x)];
};

/** čtyřmístný profil: 1. číslice = prohnutí v % tětivy, 2. = jeho poloha v desetinách, zbytek = tloušťka v % */
export function naca4(code: string, n = 120): Foil {
  const m = Number(code[0]) / 100;
  const p = Number(code[1]) / 10;
  const t = Number(code.slice(2)) / 100;
  if (!/^\d{4}$/.test(code) || t < 0.04 || t > 0.3 || (m > 0) !== (p > 0)) throw new Error(tr("profil {0}: čekám čtyři číslice, například 2412 nebo 0010 (tloušťka 4 až 30 %)", code));
  const up: [number, number][] = [];
  const lo: [number, number][] = [];
  for (const x of cosSpace(n)) {
    const y = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4);
    const [c, d] = camber(m, p, x);
    const a = Math.atan(d);
    up.push([x - y * Math.sin(a), c + y * Math.cos(a)]);
    lo.push([x + y * Math.sin(a), c - y * Math.cos(a)]);
  }
  return { id: code, naca: code, up, lo };
}

/**
 * Hladká čára zadanými body: kubika se zachovaným průběhem (Fritsch, Carlson 1980) nad odmocninou x, takže náběžná hrana
 * vyjde oblá i z pár bodů. Hustě zadaný profil zůstává, jak je.
 */
function smooth(s: [number, number][]): [number, number][] {
  if (s.length > 60) return s;
  const t = s.map((p) => Math.sqrt(Math.max(0, p[0])));
  const n = s.length - 1;
  const h = Array.from({ length: n }, (_, i) => t[i + 1] - t[i]);
  const d = h.map((v, i) => (s[i + 1][1] - s[i][1]) / v);
  const m = t.map((_, i) => {
    if (!i) return d[0];
    if (i === n) return d[n - 1];
    if (d[i - 1] * d[i] <= 0) return 0;
    const [a, b] = [2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]];
    return (a + b) / (a / d[i - 1] + b / d[i]);
  });
  const xs = [...new Set([...cosSpace(120), ...s.map((p) => p[0])])].filter((x) => x <= s[n][0]).sort((a, b) => a - b);
  let i = 0;
  return xs.map((x) => {
    const q = Math.sqrt(x);
    while (i < n - 1 && t[i + 1] < q) i++;
    const u = (q - t[i]) / h[i];
    const [u2, u3] = [u * u, u * u * u];
    return [x, (2 * u3 - 3 * u2 + 1) * s[i][1] + (u3 - 2 * u2 + u) * h[i] * m[i] + (3 * u2 - 2 * u3) * s[i + 1][1] + (u3 - u2) * h[i] * m[i + 1]];
  });
}

/** body profilu v pořadí odtoková hrana → nahoře → náběžná hrana → dole → odtoková hrana, v jakékoli délkové jednotce */
export function foilFromPoints(id: string, pts: [number, number][]): Foil {
  if (pts.length < 9) throw new Error(tr("profil {0}: je potřeba aspoň 9 bodů od odtokové hrany přes náběžnou zpět, zadáno {1}", id, pts.length));
  const xs = pts.map((p) => p[0]);
  const x0 = Math.min(...xs);
  const c = Math.max(...xs) - x0;
  const le = xs.indexOf(x0);
  const z0 = pts[le][1];
  const nn = pts.map(([x, z]) => [(x - x0) / c, (z - z0) / c] as [number, number]);
  let a = nn.slice(0, le + 1).reverse();
  let b = nn.slice(le);
  if (a.length < 4 || b.length < 4) throw new Error(tr("profil {0}: body musí začít na odtokové hraně, jít po horní straně k náběžné a po dolní zpět", id));
  const mono = (s: [number, number][]) => s.every((p, i) => !i || p[0] > s[i - 1][0]);
  if (!mono(a) || !mono(b)) throw new Error(tr("profil {0}: body na jedné straně se vracejí; seřaď je podle obrysu", id));
  const mean = (s: [number, number][]) => s.reduce((v, p, i) => (i ? v + ((p[0] - s[i - 1][0]) * (p[1] + s[i - 1][1])) / 2 : v), 0);
  if (mean(a) < mean(b)) [a, b] = [b, a];
  // ostrou odtokovou hranu nejde vyrobit ani vymodelovat s dutinou: rozevře se na 0,25 % tětivy jako u čtyřmístných profilů
  const open = Math.max(0, 0.0025 - (a[a.length - 1][1] - b[b.length - 1][1])) / 2;
  const wedge = (s: [number, number][], k: number) => smooth(s).map(([x, z]): [number, number] => [x, z + k * x * open]);
  const f: Foil = { id, up: wedge(a, 1), lo: wedge(b, -1), raw: { up: a, lo: b } };
  const [t] = thickness(f);
  if (!(t > 0.03 && t < 0.35)) throw new Error(tr("profil {0}: tloušťka {1} % tětivy je mimo 3 až 35 %; zkontroluj body", id, (t * 100).toFixed(1)));
  return f;
}

export function at(side: [number, number][], x: number): number {
  const s = side;
  if (x <= s[0][0]) return s[0][1];
  let i = 1;
  while (i < s.length - 1 && s[i][0] < x) i++;
  const [a, b] = [s[i - 1], s[i]];
  return a[1] + ((b[1] - a[1]) * (Math.min(x, b[0]) - a[0])) / (b[0] - a[0] || 1);
}

/** největší tloušťka a její poloha (v tětivách) */
export function thickness(f: Foil): [number, number] {
  let best: [number, number] = [0, 0.3];
  for (let i = 1; i < 200; i++) {
    const t = at(f.up, i / 200) - at(f.lo, i / 200);
    if (t > best[0]) best = [t, i / 200];
  }
  return best;
}

/** sklon střední čáry dz/dx (kladný = stoupá dozadu); pro výpočet vztlaku */
export function camberSlope(f: Foil, x: number): number {
  if (f.naca) return camber(Number(f.naca[0]) / 100, Number(f.naca[1]) / 10, x)[1];
  const h = 0.01;
  const a = Math.max(0.002, x - h);
  const b = Math.min(1, x + h);
  const mid = (q: number) => (at(f.up, q) + at(f.lo, q)) / 2;
  return (mid(b) - mid(a)) / (b - a);
}
