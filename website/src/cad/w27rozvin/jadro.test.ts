/** RZ27-01, 02, 03, 05 – jádro rozvinů proti nezávislému výpočtu (vzorce a hustá číselná integrace), zpětné stočení, konvergence, mezní případy */
import { describe, expect, it } from "vitest";
import type { Vec2, Vec3 } from "../types";
import { develop, verify, type Development } from "./develop";
import { curvePoints, d2, polyArea, polyLen2, polyLen3, v3 } from "./geom";
import { defaults, SHAPES, type ShapeId } from "./spec";

const D = (shape: ShapeId, o: Record<string, unknown> = {}): Development => develop({ ...defaults(shape), t: 1, k: 0.5, ref: "mid", ...o });
const side = (dv: Development, i: number, s: "a" | "b") => polyLen2(dv.parts[i].piece.flat.map((x) => x[s]));
const rad = (g: number) => (g * Math.PI) / 180;
/** číselná integrace délky prostorové křivky (nezávislá na jádru, jemnější dělení, Richardson) */
function arcLen(f: (t: number) => Vec3, a: number, b: number, n = 20000): number {
  const L = (m: number) => {
    let s = 0;
    let p = f(a);
    for (let i = 1; i <= m; i++) {
      const q = f(a + ((b - a) * i) / m);
      s += Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      p = q;
    }
    return s;
  };
  return (4 * L(2 * n) - L(n)) / 3;
}
const back = (dv: Development, tol = 0.02) => {
  const c = verify(dv);
  expect(c.roll, "zpětné stočení").toBeLessThan(tol);
  expect(c.edges, "délky hran").toBeLessThan(tol);
  expect(c.area, "plocha").toBeLessThan(1e-5);
};

describe("RZ27-01 přesné rozviny", () => {
  it("válec: šířka = π·(vnitřní Ø + 2·K·t), výška beze změny; vnější, střední i vnitřní rozměr", () => {
    for (const [ref, dn] of [["outer", 200 - 3 * 2 + 2 * 0.44 * 3], ["mid", 200 - 3 + 2 * 0.44 * 3], ["inner", 200 + 2 * 0.44 * 3]] as const) {
      const dv = D("valec", { d: 200, h: 300, t: 3, k: 0.44, ref });
      expect(dv.parts[0].w).toBeCloseTo(Math.PI * dn, 4);
      expect(dv.parts[0].h).toBeCloseTo(300, 6);
      expect(dv.exact).toBe(true);
      expect(dv.parts[0].area).toBeCloseTo(Math.PI * dn * 300, 1);
      back(dv);
    }
  });
  it("šikmo seříznutý válec: horní hrana = obvod elipsy, výšky podle kosinu", () => {
    const dv = D("valec", { d: 200, h: 300, cut: 35, cut2: -10 });
    const el = arcLen((t) => [100 * Math.cos(t), 100 * Math.sin(t), 100 * Math.cos(t) * Math.tan(rad(35))], 0, 2 * Math.PI);
    expect(Math.abs(side(dv, 0, "b") - el)).toBeLessThan(0.003);
    // plocha pláště šikmo seříznutého válce = 2πr·h
    expect(dv.parts[0].area).toBeCloseTo(2 * Math.PI * 100 * 300, 0);
    const L = dv.parts[0].lines;
    expect(L.length).toBe(13);
    // šev navržen na nejkratší straně (180°), čára 6 na nejdelší
    expect(L[0].len).toBeCloseTo(300 - 100 * (Math.tan(rad(35)) + Math.tan(rad(10))), 4);
    expect(L[6].len).toBeCloseTo(300 + 100 * (Math.tan(rad(35)) + Math.tan(rad(10))), 4);
    back(dv);
  });
  it("komolý kužel: výseč R = s·D/(D−d), úhel = 360·(D−d)/(2s); obrys jsou skutečné oblouky", () => {
    const dv = D("kuzel", { d1: 400, d2: 200, h: 300 });
    const s = Math.hypot(100, 300);
    const R = (s * 400) / 200;
    const p = dv.parts[0];
    // vnější oblouk: délka = π·400, tětiva = 2R·sin(φ/2)
    expect(Math.abs(side(dv, 0, "a") - Math.PI * 400)).toBeLessThan(0.002);
    expect(Math.abs(side(dv, 0, "b") - Math.PI * 200)).toBeLessThan(0.002);
    const phi = (2 * Math.PI * 100) / s;
    expect(p.w).toBeCloseTo(phi < Math.PI ? 2 * R * Math.sin(phi / 2) : 2 * R, 2);
    expect(p.area).toBeCloseTo((Math.PI * (200 + 100) * s), -1);
    // obrys = 2 oblouky (po nejvýš půlkružnici) + 2 úsečky, ne lomená čára
    expect(p.cut.bulges.filter((b) => b !== 0).length).toBeLessThanOrEqual(6);
    back(dv);
  });
  it("kužel s nulovým vrškem, nulovým spodkem a velmi tupý kužel", () => {
    for (const o of [{ d1: 400, d2: 0, h: 300 }, { d1: 0, d2: 400, h: 300 }, { d1: 1000, d2: 0, h: 5 }, { d1: 1000, d2: 990, h: 4 }]) {
      const dv = D("kuzel", { ...o, sheetW: 5000, sheetH: 5000 });
      const s = Math.hypot((o.d1 - o.d2) / 2, o.h);
      expect(Math.abs(dv.parts[0].area / (Math.PI * ((o.d1 + o.d2) / 2) * s) - 1)).toBeLessThan(1e-5);
      back(dv);
    }
  });
  it("kužel: neutrální osa posune poloměry o vzdálenost kolmo na plech", () => {
    const dv = D("kuzel", { d1: 400, d2: 200, h: 300, t: 4, k: 0.4, ref: "outer" });
    const s = Math.hypot(100, 300);
    const shift = (4 - 0.4 * 4) * (300 / s);
    expect(Math.abs(side(dv, 0, "a") - 2 * Math.PI * (200 - shift))).toBeLessThan(0.002);
    expect(dv.parts[0].lines[0].len).toBeCloseTo(s, 6);
  });
  it("trychtýř: hrdlo a kužel mají na spoji stejně dlouhou hranu", () => {
    const dv = D("trychtyr", { d1: 300, d2: 60, h: 200, h2: 80, t: 1.5, ref: "outer" });
    expect(dv.parts.length).toBe(2);
    expect(Math.abs(side(dv, 0, "b") - side(dv, 1, "a"))).toBeLessThan(1e-3);
    expect(dv.parts[1].piece.sides).toMatchObject({ a: "joint", b: "rim" });
    back(dv);
  });
  it("výstředný kužel: vršek mimo spodek; délky povrchových přímek a hran podle vzorce", () => {
    const o = { d1: 400, d2: 200, h: 300, e: 350 };
    const dv = D("vystredny", o);
    const pc = dv.parts[0].piece;
    // přímka v úhlu θ má délku √((e + (r2−r1)·cosθ)² + ((r2−r1)·sinθ)² + h²)
    let n = 0;
    pc.strip.forEach((r, i) => {
      const th = Math.atan2(r.a[1], r.a[0]);
      if (Math.abs(Math.atan2(r.b[1], r.b[0] - o.e) - th) > 1e-9) return;
      n++;
      const L = Math.hypot(o.e - 100 * Math.cos(th), 100 * Math.sin(th), o.h);
      expect(Math.abs(d2(pc.flat[i].a, pc.flat[i].b) - L)).toBeLessThan(1e-6);
    });
    expect(n).toBeGreaterThan(1000);
    expect(Math.abs(side(dv, 0, "a") - Math.PI * 400)).toBeLessThan(0.003);
    expect(Math.abs(side(dv, 0, "b") - Math.PI * 200)).toBeLessThan(0.003);
    // plocha: hustá integrace |P_θ × P_s|
    let A = 0;
    const N = 20000;
    for (let i = 0; i < N; i++) {
      const t = (2 * Math.PI * (i + 0.5)) / N;
      const g: Vec3 = [o.e - 100 * Math.cos(t), -100 * Math.sin(t), o.h];
      const tn: Vec3 = [-Math.sin(t), Math.cos(t), 0];
      A += (v3.len(v3.cross(tn, g)) * 150 * 2 * Math.PI) / N;
    }
    expect(Math.abs(dv.parts[0].area / A - 1)).toBeLessThan(1e-5);
    back(dv);
  });
  it("výstředný kužel do špičky", () => {
    const dv = D("vystredny", { d1: 400, d2: 0, h: 300, e: 500, ref: "outer", t: 2 });
    expect(dv.exact).toBe(true);
    back(dv);
  });
});

describe("RZ27-02 přechody a trubky", () => {
  it("čtverec na kruh (menší, větší, výstředný, obdélník): hrany mají délku obvodu a každý trojúhelník se dotýká obou profilů", () => {
    for (const o of [{ a: 300, b: 300, d: 200 }, { a: 150, b: 150, d: 300 }, { a: 300, b: 180, d: 200, e: 220, ey: -90 }, { a: 300, b: 300, d: 300 }, { a: 300, b: 300, d: 250, r: 40 }]) {
      // neutrální plocha = vnitřní strana (K = 0) má ostré rohy → obvod přesně podle vzorce
      const dv = D("ctverec", { h: 250, k: 0, ref: "inner", ...o });
      const per = 2 * (o.a + o.b) - 8 * (o.r ?? 0) + 2 * Math.PI * (o.r ?? 0);
      expect(Math.abs(side(dv, 0, "a") - per), JSON.stringify(o)).toBeLessThan(0.003);
      expect(Math.abs(side(dv, 0, "b") - Math.PI * o.d)).toBeLessThan(0.003);
      back(dv);
    }
  });
  it("čtverec na kruh: skutečné délky čar rohu jako v klempířské konstrukci", () => {
    const dv = D("ctverec", { a: 300, b: 300, d: 200, h: 250, k: 0, ref: "inner" });
    // střed strany → nejbližší bod kruhu
    expect(dv.parts[0].lines.length).toBeGreaterThanOrEqual(20);
    expect(d2(dv.parts[0].piece.flat[0].a, dv.parts[0].piece.flat[0].b)).toBeCloseTo(Math.hypot(50, 250), 3);
    // plocha: 4 trojúhelníky stran + 4 rohové kužely (integrace)
    const tri = 4 * (300 * Math.hypot(50, 250)) / 2;
    let cone = 0;
    const N = 20000;
    for (let i = 0; i < N; i++) {
      const t = ((Math.PI / 2) * (i + 0.5)) / N;
      const g: Vec3 = [150 - 100 * Math.cos(t), 150 - 100 * Math.sin(t), -250];
      cone += (v3.len(v3.cross([-Math.sin(t), Math.cos(t), 0], g)) * 100 * (Math.PI / 2)) / N / 2;
    }
    expect(Math.abs(dv.parts[0].area / (tri + 4 * cone) - 1)).toBeLessThan(1e-5);
    // součet ohybů kolem dokola = 2π násobený sklonem: kontrola, že všechny ohyby jdou stejným směrem
    expect(dv.parts[0].lines.every((l) => l.kind === "bend" && l.angle > 0)).toBe(true);
  });
  it("neutrální plocha přechodu je od zadané všude přesně o zadanou vzdálenost", () => {
    const dv = D("ctverec", { a: 300, b: 200, d: 180, h: 200, e: 60, t: 3, k: 0.4, ref: "outer" });
    const st = dv.parts[0].piece.strip;
    // rovina strany x = +150: přímka zadaného spodku, dotyk kruhu v bodě (e + 90)
    const g = [60 + 90 - 150, 200];
    const l = Math.hypot(g[0], g[1]);
    const n: Vec3 = [g[1] / l, 0, -g[0] / l];
    const on = Math.max(...st.map((r) => v3.dot(n, r.a)));
    expect(on - 150 * n[0]).toBeCloseTo(-(3 - 1.2), 6);
  });
  it("obecný přechod: obdélník na natočený obdélník, šestiúhelník na elipsu, šikmý vršek", () => {
    for (const o of [{ p1: "rect", p2: "rect", rot2: 45 }, { p1: "poly", n1: 6, a: 300, p2: "ellipse", a2: 260, b2: 120 }, { p1: "rect", p2: "circle", cut: 25, h: 300 }, { p1: "circle", a: 250, p2: "circle", a2: 250, cut: 40, h: 300, e: 80 }]) back(D("prechod", o));
  });
  it("koleno: sousední segmenty mají na řezu stejně dlouhou hranu = obvod elipsy; délka kolena", () => {
    const o = { d: 200, ang: 90, rs: 300, seg: 5, t: 1 };
    const dv = D("koleno", o);
    expect(dv.parts.length).toBe(5);
    const g = rad(90) / 8;
    const el = arcLen((t) => [100 * Math.cos(t), 100 * Math.sin(t), 100 * Math.cos(t) * Math.tan(g)], 0, 2 * Math.PI);
    for (let i = 0; i < 4; i++) {
      expect(Math.abs(side(dv, i, "b") - el)).toBeLessThan(0.003);
      expect(Math.abs(side(dv, i + 1, "a") - el)).toBeLessThan(0.003);
    }
    // hrany v prostoru leží na sobě
    const e0 = dv.parts[0].piece.strip.map((r) => r.b);
    const e1 = dv.parts[1].piece.strip.map((r) => r.a);
    for (let i = 0; i < e0.length; i += 60) expect(Math.min(...e1.map((q) => v3.dist(q, e0[i])))).toBeLessThan(1e-6);
    // konec kolena: osa v bodě (R, 0, R) od středu ohybu
    const end = dv.parts[4].piece.strip.map((r) => r.b);
    const c = end.reduce((s, q) => v3.add(s, v3.mul(q, 1 / end.length)), [0, 0, 0] as Vec3);
    expect(c[0]).toBeCloseTo(300, 0);
    expect(c[2]).toBeCloseTo(300, 0);
    back(dv);
  });
  it("odbočka: hrana odbočky a otvor v hlavní trubce jsou stejně dlouhé (kolmá, šikmá, mimo osu, stejný průměr)", () => {
    for (const o of [{}, { ang: 45, h: 420, l: 900 }, { e: 40 }, { d1: 200, d2: 200, l: 500 }, { d1: 200, d2: 200, ang: 60, h: 400, l: 700 }]) {
      const dv = D("odbocka", o);
      const p = { d1: 250, d2: 150, ang: 90, e: 0, ...o };
      const [R, r, al] = [p.d1 / 2, p.d2 / 2, rad(p.ang)];
      const f = (t: number): Vec3 => {
        const y = p.e + r * Math.sin(t);
        const z = Math.sqrt(Math.max(0, R * R - y * y));
        // bod na odbočce: x = r·cos t·sin α + s·cos α, z = −r·cos t·cos α + s·sin α
        const s = (z + r * Math.cos(t) * Math.cos(al)) / Math.sin(al);
        return [r * Math.cos(t) * Math.sin(al) + s * Math.cos(al), y, z];
      };
      const L = [0, 1, 2, 3].reduce((s, k) => s + arcLen(f, (k * Math.PI) / 2, ((k + 1) * Math.PI) / 2, 8000), 0);
      const hole = polyLen2(dv.parts[0].piece.holes[0].p2);
      expect(Math.abs(side(dv, 1, "a") - L), JSON.stringify(o)).toBeLessThan(0.02);
      expect(Math.abs(hole - side(dv, 1, "a"))).toBeLessThan(0.02);
      // obrys otvoru pro výrobu (oblouky) drží délku i plochu
      expect(Math.abs(polyLen2(curvePoints(dv.parts[0].holes[0])) - L)).toBeLessThan(0.3);
      back(dv);
    }
  });
  it("kalhotový kus: obě nohy stejné, řez v rovině souměrnosti, obvody sedí", () => {
    const dv = D("kalhoty", { d1: 300, d2: 180, a: 360, h: 350 });
    expect(dv.parts[0].count).toBe(2);
    const st = dv.parts[0].piece.strip;
    expect(Math.min(...st.map((r) => r.a[0]))).toBeGreaterThan(-1e-9);
    expect(Math.abs(side(dv, 0, "b") - Math.PI * 180)).toBeLessThan(0.003);
    // polovina vstupu: část spodní hrany v z = 0
    const low = st.map((r) => r.a).filter((q) => q[2] < 1e-9);
    expect(polyLen3(low.filter((q) => q[1] >= -1e-9).sort((p, q) => q[0] - p[0]))).toBeCloseTo((Math.PI * 300) / 4, 1);
    back(dv);
  });
});

describe("RZ27-03, 05 koule a váza", () => {
  it("koule ze svislých dílků: odchylka = R·tan²(π/2n), s počtem dílků klesá čtyřikrát na zdvojení", () => {
    let last = Infinity;
    for (const n of [4, 8, 16, 32]) {
      const dv = D("koule", { d: 300, n });
      const f = Math.PI / n;
      expect(dv.exact).toBe(false);
      expect(dv.dev).toBeCloseTo((150 * (1 - Math.cos(f))) / (1 + Math.cos(f)), 1);
      expect(dv.dev).toBeLessThan(last / 3.5);
      last = dv.dev;
      expect(dv.parts[0].count).toBe(n);
      back(dv, 0.05);
      // skutečné body dílku v prostoru: nikde dál od koule, než program tvrdí
      let worst = 0;
      for (const r of dv.parts[0].piece.strip) for (const q of [r.a, r.b, v3.lerp(r.a, r.b, 0.5)]) worst = Math.max(worst, Math.abs(Math.hypot(q[0], q[1], q[2] - 150) - 150));
      expect(worst).toBeLessThan(dv.dev + 0.01);
      expect(worst).toBeGreaterThan(dv.dev * 0.9);
    }
  });
  it("koule z pásů: odchylka = průhyb tětivy, konverguje čtvercem", () => {
    const dev = [6, 12, 24].map((n) => {
      const dv = D("koule", { d: 300, method: "band", n });
      expect(dv.parts.length).toBe(n);
      return dv.dev;
    });
    expect(dev[0]).toBeCloseTo(150 * (1 - Math.cos(Math.PI / 12)), 1);
    expect(dev[1]).toBeCloseTo(150 * (1 - Math.cos(Math.PI / 24)), 1);
    expect(dev[1] / dev[2]).toBeGreaterThan(3.7);
  });
  it("polokoule: otvor = průměr; přístřih √2·d, pásy bez zbytkového úzkého pásku", () => {
    const h = D("koule", { d: 300, method: "spin", c2: 300, t: 0.05 });
    const R = 150; // zadané rozměry jsou ve zkoušce na střed tloušťky
    expect(Math.max(h.parts[0].w, h.parts[0].h)).toBeCloseTo(2 * Math.SQRT2 * R, 1);
    expect(() => D("koule", { d: 300, c2: 301 })).toThrow(/větší než průměr/);
    expect(() => D("koule", { d: 300, c1: 300, c2: 300 })).toThrow(/nezbylo/);
    const v = D("vaza", { points: "0 120; 80 200; 180 140; 240 90; 280 130", curve: "smooth", method: "band", n: 8 });
    expect(v.parts.length).toBe(8);
    const w = v.parts.map((p) => Math.hypot(...p.piece.strip[0].a.map((x, k) => x - p.piece.strip[0].b[k])));
    expect(Math.min(...w)).toBeGreaterThan(8);
  });
  it("počet dílků podle povolené odchylky: navržený počet stačí, o jeden méně ne", () => {
    for (const method of ["gore", "band"]) {
      const dv = D("koule", { d: 300, method, n: 0, tol: 1 });
      expect(dv.dev).toBeLessThanOrEqual(1);
      expect(D("koule", { d: 300, method, n: dv.built.n! - 1 }).dev).toBeGreaterThan(1);
    }
  });
  it("kruhový přístřih: stejná plocha – polokoule D = √2·d, váleček s dnem D = √(d² + 4·d·h)", () => {
    const k = D("koule", { d: 300, c2: 299.9999, method: "spin" });
    expect(k.parts[0].w).toBeCloseTo(Math.SQRT2 * 300, 0);
    const v = D("vaza", { points: "0 100; 60 100", curve: "line", method: "spin" });
    expect(v.parts[0].w).toBeCloseTo(Math.sqrt(100 ** 2 + 4 * 100 * 60), 3);
    const cela = D("koule", { d: 300, method: "spin" });
    expect(cela.parts[0].count).toBe(2);
    expect(cela.exact).toBe(false);
    expect(cela.built.strain!.min).toBeLessThan(-0.25);
  });
  it("váza z pěti průměrů: rovné spojení = přesné kužele, plynulé = zadané průměry drží a odchylka je vypsaná", () => {
    const pts = "0 120; 80 200; 180 140; 240 90; 280 130";
    const rovne = D("vaza", { points: pts, curve: "line", method: "band" });
    expect(rovne.parts.length).toBe(4);
    expect(rovne.exact).toBe(true);
    for (let i = 0; i < 3; i++) expect(Math.abs(side(rovne, i, "b") - side(rovne, i + 1, "a"))).toBeLessThan(1e-3);
    expect(Math.abs(side(rovne, 1, "a") - Math.PI * 200)).toBeLessThan(0.01);
    back(rovne);
    const hladce = D("vaza", { points: pts, curve: "smooth", method: "band", n: 0, tol: 0.5 });
    expect(hladce.exact).toBe(false);
    expect(hladce.dev).toBeLessThanOrEqual(0.5);
    expect(hladce.dev).toBeGreaterThan(0.1);
    // největší průměr plynulé vázy je přesně zadaný (nic nepřestřelí)
    expect(2 * Math.max(...hladce.built.target!.map((q) => q[0]))).toBeCloseTo(200, 3);
    const dilky = D("vaza", { points: pts, method: "gore", n: 12 });
    expect(dilky.parts[0].count).toBe(12);
    // šířka dílku v nejširším místě: 2·R·k·tan(π/12)
    const f = Math.PI / 12;
    expect(dilky.parts[0].w).toBeCloseTo(2 * 100 * ((2 * Math.cos(f)) / (1 + Math.cos(f))) * Math.tan(f), 1);
  });
});

describe("šev, dělení, tabule", () => {
  it("obrys ke stříhání (úsečky a oblouky) drží plochu a rozměr rozvinu", () => {
    for (const s of SHAPES)
      for (const p of D(s).parts) {
        const cut = curvePoints(p.cut);
        const holes = p.holes.reduce((a, h) => a + Math.abs(polyArea(curvePoints(h))), 0);
        // chyba plochy nejvýš obvod × přesnost obrysu 0,01 mm
        expect(Math.abs(Math.abs(polyArea(cut)) - holes - p.area), `${s} ${p.name}`).toBeLessThan(0.01 * polyLen2(cut));
      }
  });
  it("přeplátování přidá šířku jednou, zámek třikrát; čára švu zůstane", () => {
    const w = Math.PI * 200;
    expect(D("valec", { d: 200, seam: "lap", seamW: 12 }).parts[0].w).toBeCloseTo(w + 12, 3);
    const z = D("valec", { d: 200, seam: "lock", seamW: 8 });
    expect(z.parts[0].w).toBeCloseTo(w + 24, 3);
    expect(z.parts[0].seams.length).toBe(3);
    // plocha rozvinu tvaru přídavek nepočítá, plocha plechu ano
    expect(z.parts[0].area).toBeCloseTo(w * 300, 0);
    expect(z.area).toBeCloseTo((w + 24) * 300, 0);
    const g = D("koule", { n: 8, seam: "lap", seamW: 10 });
    expect(Math.abs(polyArea(g.parts[0].poly)) - g.parts[0].area).toBeGreaterThan(400 * 9);
  });
  it("tvar větší než tabule: upozornění s návrhem dělení, který opravdu stačí", () => {
    const dv = D("valec", { d: 1000, h: 900 });
    expect(dv.parts[0].fits).toBe(false);
    const k = Number(/na (\d+) kus/.exec(dv.warnings[0])![1]);
    expect(k).toBe(2);
    const po = D("valec", { d: 1000, h: 900, parts: k });
    expect(po.warnings).toEqual([]);
    expect(D("ctverec", { a: 900, b: 900, d: 700, h: 700 }).warnings[0]).toMatch(/kusů/);
    expect(D("valec", { d: 1000, h: 5000 }).warnings[0]).toMatch(/větší tabuli/);
  });
  it("dělený přechod: kusy dají dohromady celý obvod a sousední švy jsou stejně dlouhé", () => {
    const cely = D("ctverec", { a: 300, b: 200, d: 180, e: 40 });
    const dv = D("ctverec", { a: 300, b: 200, d: 180, e: 40, parts: 4 });
    expect(dv.parts.length).toBe(4);
    expect(dv.parts.reduce((s, _, i) => s + side(dv, i, "b"), 0)).toBeCloseTo(side(cely, 0, "b"), 2);
    for (let i = 0; i < 4; i++) {
      const e = dv.parts[i].piece.flat;
      const n = dv.parts[(i + 1) % 4].piece.flat;
      expect(d2(e[e.length - 1].a, e[e.length - 1].b)).toBeCloseTo(d2(n[0].a, n[0].b), 6);
    }
    back(dv);
  });
  it("šev podle úhlu", () => {
    const dv = D("vystredny", { d1: 400, d2: 200, h: 300, e: 100, seamPos: "angle", seamAngle: 90 });
    const r = dv.parts[0].piece.strip[0];
    expect(r.a[0]).toBeCloseTo(0, 3);
    expect(r.a[1]).toBeCloseTo(200, 3);
  });
});

describe("nesmyslný vstup = srozumitelná česká chyba", () => {
  const bad: [ShapeId, Record<string, unknown>, RegExp][] = [
    ["valec", { d: -5 }, /Průměr musí být/],
    ["valec", { d: "abc" }, /není číslo/],
    ["valec", { h: 50, cut: 60 }, /řezy se protnou/],
    ["valec", { d: 4, t: 5, ref: "outer" }, /moc tlustý/],
    ["kuzel", { d1: 0, d2: 0 }, /nulový dole i nahoře/],
    ["kuzel", { h: 0 }, /Výška musí být/],
    ["trychtyr", { d1: 50, d2: 60 }, /užší/],
    ["ctverec", { r: 200 }, /Zaoblení rohů/],
    ["prechod", { cut: 70, h: 90 }, /pod spodek/],
    ["koleno", { rs: 80 }, /Poloměr osy/],
    ["koleno", { seg: 2, ang: 170, rs: 300 }, /přidejte segment/],
    ["koleno", { seg: 2.5 }, /celé číslo/],
    ["odbocka", { d1: 100, d2: 150 }, /přečnívá/],
    ["odbocka", { e: 80 }, /přečnívá/],
    ["odbocka", { h: 100 }, /krátká/],
    ["odbocka", { l: 140 }, /nevejde/],
    ["odbocka", { parts: 6 }, /rozřízl otvor/],
    ["kalhoty", { a: 100 }, /překrývají/],
    ["koule", { c1: 301 }, /Otvor/],
    ["koule", { n: 2 }, /aspoň 3/],
    ["koule", { n: 0, tol: 0.01, d: 5000 }, /víc než 200/],
    ["vaza", { points: "0 100" }, /aspoň dva řádky/],
    ["vaza", { points: "0 100; 50 x" }, /nerozumím/],
    ["vaza", { points: "0 100; 80 50; 60 90" }, /výšky musí/],
    ["vaza", { points: "0 100; 50 0; 90 100" }, /nulový průměr/],
    ["vaza", { points: "0 100; 50 -10" }, /záporný/],
  ];
  it.each(bad)("%s %o", (s, o, re) => {
    expect(() => D(s, o)).toThrow(re);
  });
  it("neznámý tvar a volba", () => {
    expect(() => develop({ shape: "krychle" })).toThrow(/Neznámý tvar/);
    expect(() => D("valec", { ref: "nekde" })).toThrow(/neznámá volba/);
  });
});

it("rychlost: všechny výchozí tvary dohromady do 3 s, jeden do 1 s", () => {
  const t0 = performance.now();
  for (const s of ["valec", "kuzel", "trychtyr", "vystredny", "ctverec", "prechod", "koleno", "odbocka", "kalhoty", "koule", "vaza"] as const) {
    const t = performance.now();
    expect(develop(defaults(s)).parts.length).toBeGreaterThan(0);
    expect(performance.now() - t, s).toBeLessThan(1000);
  }
  expect(performance.now() - t0).toBeLessThan(3000);
});
void ({} as Vec2);
