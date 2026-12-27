// Vlna 27 (UK27): společné pomůcky generátorů ukázkových modelů. Generátor vrací text příkazů MNCADu; tvary staví jen jádro MNCADu.
export const R = (v, k = 4) => String(Math.round(v * 10 ** k) / 10 ** k + 0);
export const P = (...pts) => pts.map((p) => p.map((v) => R(v)).join(" ")).join(" ");

/** jeden díl = blok textu; druh: vyráběný (číslo, materiál) */
export class Kniha {
  constructor() {
    this.dily = new Map();
    this.poradi = [];
  }
  dil(nazev, radky, { cislo, material, barva, norm } = {}) {
    if (this.dily.has(nazev)) throw new Error(`díl „${nazev}“ je dvakrát`);
    this.dily.set(nazev, { nazev, cislo, material, barva, norm });
    this.poradi.push(`\n# ── ${nazev}\nnový díl "${nazev}"\n${radky.flat(9).filter(Boolean).join("\n")}${material ? `\nmateriál ${material}` : ""}${barva ? `\nbarva ${barva}` : ""}`);
    return nazev;
  }
  /** normálie z knihovny: označení → název záložky */
  normalie(oznaceni, nazev, barva) {
    this.dily.set(nazev, { nazev, norm: true });
    this.poradi.push(`normálie ${oznaceni}${barva ? `\nbarva ${barva}` : ""}`);
    return nazev;
  }
  text() {
    return this.poradi.join("\n");
  }
}

/** čísla výkresů vyráběných komponent v pořadí vložení (bez čísla = normálie nebo nakupovaný díl) */
export const cisla = (dily, od = 1) => dily.flatMap((d, i) => (d?.cislo ? [`sestava komponenta #${i + od} číslo "${d.cislo}"`] : []));

// ---------- profily ----------
/** obdélník x0..x1 × y0..y1 jako body */
export const obd = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** odsazení pravoúhlého mnohoúhelníku (proti směru hodinových ručiček) o d ven */
export function odsad(pts, d) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [p, q] = [pts[i], pts[(i + 1) % pts.length]];
    a += p[0] * q[1] - q[0] * p[1];
  }
  const s = a > 0 ? 1 : -1;
  return pts.map((p, i) => {
    const o = pts[(i + pts.length - 1) % pts.length], n = pts[(i + 1) % pts.length];
    const e = (u, v) => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]); return [(v[0] - u[0]) / l, (v[1] - u[1]) / l]; };
    const [t1, t2] = [e(o, p), e(p, n)];
    const n1 = [t1[1] * s, -t1[0] * s], n2 = [t2[1] * s, -t2[0] * s];
    const k = 1 + n1[0] * n2[0] + n1[1] * n2[1];
    return [p[0] + ((n1[0] + n2[0]) * d) / k, p[1] + ((n1[1] + n2[1]) * d) / k];
  });
}
/** uzavřená čára; rohy zaoblené r (číslo = všechny, funkce i → r) */
export function cara(pts, r = 0) {
  const f = typeof r === "function" ? r : () => r;
  return `čára ${pts.map((p, i) => `${R(p[0])} ${R(p[1])}${f(i, p) ? ` r ${R(f(i, p))}` : ""}`).join(" ")} uzavřít`;
}
/** deska / hranol z profilu XY mezi z0 a z1 */
export const hranol = (entity, z0, z1, op = "") => [`skica XY odsazení ${R(z0)}: ${entity}`, `vysunout ${R(z1 - z0)}${op ? ` ${op}` : ""}`];
export const kvadr = (x0, y0, z0, x1, y1, z1, op = "") => `kvádr ${R(x1 - x0)} ${R(y1 - y0)} ${R(z1 - z0)} v ${R(x0)} ${R(y0)} ${R(z0)}${op ? ` ${op}` : ""}`;
export const valec = (d, x, y, z0, z1, op = "") => `válec ${R(d)} ${R(z1 - z0)} v ${R(x)} ${R(y)} ${R(z0)}${op ? ` ${op}` : ""}`;

/** obrys z úseček a oblouků třemi body: [{l:[a,b]},{o:[a,m,b]}] → entity skici */
export const obrys = (segs) =>
  segs
    .filter((s) => (s.l ? Math.hypot(s.l[0][0] - s.l[1][0], s.l[0][1] - s.l[1][1]) > 1e-6 : true))
    .map((s) => (s.l ? `úsečka ${P(...s.l)}` : `oblouk ${P(...s.o)}`))
    .join("; ");

/** rotace profilu r–z kolem svislé osy v bodě x, y */
export const rotace = (entity, x, y, op = "") => [`skica počátek ${R(x)} ${R(y)} 0 normála 0 -1 0 osax 1 0 0: ${entity}`, `rotovat 360${op ? ` ${op}` : ""}`];
/** tělo z profilu y–z vysunuté od x0 do x1 */
export const profilYZ = (entity, x0, x1, op = "") => [`skica počátek ${R(x0)} 0 0 normála 1 0 0 osax 0 1 0: ${entity}`, `vysunout ${R(x1 - x0)}${op ? ` ${op}` : ""}`];

// ---------- plech: řez výtažku a ohýbané rameno ----------
/**
 * Řez taženého hrnku (dno dolů, horní plocha plechu z = t, spodní z = 0): rd = poloměr tažnice (spodní plocha), rp = poloměr
 * tažníku (vnitřní), rs = poloměr tažníku, h = hloubka dna (horní plocha dna je v z = t − h). Vrací body spodní a horní křivky.
 */
export function hrnek({ t, rs, rp, rd, ra, h }, d = 0) {
  const cA = [ra, -rd], cB = [rs - rp, t - h + rp];
  const v = [cB[0] - cA[0], cB[1] - cA[1]], D = Math.hypot(...v), s = rd + rp + t;
  const th = Math.acos(Math.min(1, s / D)), u = Math.atan2(v[1], v[0]);
  const n = [u + th, u - th]
    .map((a) => [Math.cos(a), Math.sin(a)])
    .find((q) => cA[1] + rd * q[1] >= cB[1] - (rp + t) * q[1] - 1e-9 && q[0] < 0);
  if (!n) throw new Error("hrnek: stěnu nejde sestrojit");
  const na = Math.atan2(n[1], n[0]);
  /** křivka v odstupu o od spodní plochy směrem k ose (o = 0 spodní, o = t horní; záporné = vně) */
  const kr = (o) => {
    const ro = rd + o, ri = rp + t - o;
    const A0 = [ra, -rd + ro], A2 = [cA[0] + ro * n[0], cA[1] + ro * n[1]];
    const am = (Math.PI / 2 + (na < 0 ? na + 2 * Math.PI : na)) / 2;
    const A1 = [cA[0] + ro * Math.cos(am), cA[1] + ro * Math.sin(am)];
    const B0 = [cB[0] - ri * n[0], cB[1] - ri * n[1]], B2 = [cB[0], cB[1] - ri];
    const b0 = Math.atan2(-n[1], -n[0]), bm = (b0 - Math.PI / 2) / 2;
    const B1 = [cB[0] + ri * Math.cos(bm), cB[1] + ri * Math.sin(bm)];
    return { A0, A1, A2, B0, B1, B2 };
  };
  return { spodni: kr(-d), horni: kr(t + d), kr, uhel: 90 - Math.abs(180 - (na < 0 ? na + 2 * Math.PI : na) * (180 / Math.PI)) };
}
/** plný řez stěny hrnku (prstenec) + dno s dírou rDira */
export function hrnekPlech(H, rDira = 0) {
  const a = H.spodni, b = H.horni;
  return obrys([
    { l: [[rDira, a.B2[1]], a.B2] }, { o: [a.B2, a.B1, a.B0] }, { l: [a.B0, a.A2] }, { o: [a.A2, a.A1, a.A0] }, { l: [a.A0, b.A0] },
    { o: [b.A0, b.A1, b.A2] }, { l: [b.A2, b.B0] }, { o: [b.B0, b.B1, b.B2] }, { l: [b.B2, [rDira, b.B2[1]]] }, { l: [[rDira, b.B2[1]], [rDira, a.B2[1]]] },
  ]);
}
/** dutina pro hrnek (spodní křivka s vůlí d) až po rovinu z = zh */
export function hrnekDutina(H, zh = 1) {
  const a = H.spodni;
  return obrys([{ l: [[0, a.B2[1]], a.B2] }, { o: [a.B2, a.B1, a.B0] }, { l: [a.B0, a.A2] }, { o: [a.A2, a.A1, a.A0] }, { l: [a.A0, [a.A0[0], zh]] }, { l: [[a.A0[0], zh], [0, zh]] }, { l: [[0, zh], [0, a.B2[1]]] }]);
}

/** želva po spodní ploše plechu: kroky ["r", délka] rovně · ["d"|"n", úhel°] ohyb dolů / nahoru; vrací uzavřený obrys tloušťky t */
export function rameno({ y0, z0 = 0, t, ri, s = 1, smer = 0 }, kroky) {
  let p = [y0, z0], a = (smer * Math.PI) / 180;
  const sp = [], ho = [], body = [];
  const no = (q) => [-Math.sin(q), Math.cos(q)];
  const kon = (q, o) => [q[0] + no(a)[0] * o, q[1] + no(a)[1] * o];
  const zac = [p, kon(p, t)];
  for (const [k, v] of kroky) {
    const q0 = p, h0 = kon(p, t);
    if (k === "r") {
      p = [p[0] + Math.cos(a) * v, p[1] + Math.sin(a) * v];
      sp.push({ l: [q0, p] });
      ho.push({ l: [h0, kon(p, t)] });
      body.push({ stred: [(q0[0] + p[0]) / 2, (q0[1] + p[1]) / 2], smer: a, od: q0, do: p });
    } else {
      if (!v) continue;
      const w = (v * Math.PI) / 180, dolu = k === "d";
      const c = kon(p, dolu ? -ri : t + ri), ru = dolu ? ri : ri + t, rh = dolu ? ri + t : ri, zn = dolu ? 1 : -1;
      const bod = (r, q) => [c[0] + zn * no(q)[0] * r, c[1] + zn * no(q)[1] * r];
      const a1 = a - zn * w, am = a - (zn * w) / 2;
      sp.push({ o: [q0, bod(ru, am), bod(ru, a1)] });
      ho.push({ o: [h0, bod(rh, am), bod(rh, a1)] });
      a = a1;
      p = bod(ru, a);
    }
  }
  const zr = (q) => [q[0] * s, q[1]];
  const obr = (l) => l.map((x) => (x.l ? { l: x.l.map(zr) } : { o: x.o.map(zr) }));
  const otoc = (l) => [...l].reverse().map((x) => (x.l ? { l: [x.l[1], x.l[0]] } : { o: [x.o[2], x.o[1], x.o[0]] }));
  const S = obr(sp), H = obr(ho);
  return { entity: obrys([...S, { l: [zr(p), zr(kon(p, t))] }, ...otoc(H), { l: [zr(zac[1]), zr(zac[0])] }]), spodni: S, horni: H, konec: [zr(p), zr(kon(p, t))], useky: body.map((b) => ({ ...b, stred: zr(b.stred), n: [no(b.smer)[0] * s, no(b.smer)[1]] })) };
}
