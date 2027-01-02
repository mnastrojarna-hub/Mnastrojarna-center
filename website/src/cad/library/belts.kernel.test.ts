/**
 * Řemeny a řemenice skutečným jádrem: každá rodina × každý profil = jedno platné těleso a objem shodný s ručním výpočtem z rozměrů
 * průřezu (plocha × délka čáry, po které běží těžiště průřezu – Pappus), u ozubených pás + celý počet zubů.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { KernelClient } from "../kernel-client";
import { realKernel } from "../w26drobnosti/real-run";
import { PULLEYS } from "./pulleys";
import { vPulley } from "./gears";
import { familyById, makeStandard, withDefaults, type Values } from "./index";
import { POLYV, V_BANDED, V_CLASSIC, V_COGGED, V_HEX, V_NARROW, V_VARIO } from "./belt-tables";
import { TIMING } from "./belt-timing-tables";

let k: KernelClient;
beforeAll(async () => { k = await realKernel(); }, 120_000);
const TAU = 2 * Math.PI;

async function volume(id: string, v: Partial<Values>): Promise<number> {
  const f = familyById(id)!;
  const r = await k.build(makeStandard(f, withDefaults(f, v)));
  const m = r.metrics as { volume: number; solids?: number; valid?: boolean };
  expect(r.status.filter((s) => !s.ok), `${id} ${JSON.stringify(v)}`).toEqual([]);
  expect([m.solids, m.valid], `${id} ${JSON.stringify(v)}`).toEqual([1, true]);
  return m.volume;
}
const near = (got: number, want: number, tol: number, what: string) => expect(Math.abs(got / want - 1), `${what}: ${got} × ${want}`).toBeLessThan(tol);
/** lichoběžník: plocha a hloubka těžiště pod širší hranou */
const trap = (b: number, u: number, h: number) => ({ A: ((b + u) / 2) * h, y: (h * (b + 2 * u)) / (3 * (b + u)) });
const dOf = (dmin: number) => Math.max(dmin, 10);

describe("klínové řemeny: objem = průřez × délka v těžišti", () => {
  for (const [id, tab] of [["belt-classic", V_CLASSIC], ["belt-narrow", V_NARROW], ["belt-cogged", V_COGGED], ["belt-link", { A: V_CLASSIC.A, D: V_CLASSIC.D }]] as const)
    it(id, async () => {
      for (const [profile, p] of Object.entries(tab)) {
        const d = dOf(p.dmin);
        const L = Math.round(8 * d);
        const t = trap(p.b, p.u, p.h);
        // těžiště z vnější délky: La = L + dl (katalog), dráha těžiště o 2π·y kratší
        const want = t.A * (L + p.dl - TAU * t.y);
        const got = await volume(id, { profile, L, lk: p.bd ? "Lw" : "La", d1: d, d2: 1.6 * d });
        if (id !== "belt-cogged") near(got, want, 0.005, `${id} ${profile}`);
        else {
          // vroubek = půlkruh o poloměru čtvrtiny výšky, šířka v jeho těžišti 4r/3π nade dnem
          const r = p.h / 4;
          const n = Math.round(L / p.h);
          const w = p.u + ((p.b - p.u) * ((4 * r) / (3 * Math.PI))) / p.h;
          near(got, want - n * ((Math.PI * r * r) / 2) * w, 0.01, `${id} ${profile}`);
        }
      }
    }, 300_000);
  it("převody délek: Li a La dají stejný řemen jako Lw (do 2 mm délky)", async () => {
    const a = await volume("belt-classic", { profile: "B", L: 1524, lk: "Li" });
    near(await volume("belt-classic", { profile: "B", L: 1564, lk: "Lw" }), a, 1e-9, "B Li/Lw");
    near(await volume("belt-classic", { profile: "B", L: 1593, lk: "La" }), a, 1e-9, "B La/Lw");
  }, 60_000);
  it("rovná metráž: průřez × délka", async () => {
    const p = V_NARROW.SPA;
    near(await volume("belt-narrow", { profile: "SPA", L: 1000, open: true }), trap(p.b, p.u, p.h).A * 1000, 1e-6, "SPA metráž");
  }, 60_000);
  it("oboustranné, násobné a variátorové", async () => {
    for (const [profile, p] of Object.entries(V_HEX)) near(await volume("belt-hex", { profile, L: 9 * p.dmin }), 2 * trap(p.b, p.b - p.h * Math.tan(Math.PI / 9), p.h / 2).A * 9 * p.dmin, 1e-4, `hex ${profile}`);
    for (const [profile, g] of Object.entries(V_BANDED)) {
      const p = V_NARROW[g.base] ?? V_CLASSIC[g.base];
      const [n, L, t, T] = [profile === "SPA" ? 5 : 2, 9 * p.dmin, trap(p.b, p.u, p.h), g.H - p.h];
      const top = p.dl / TAU; // horní hrana klínů nad výpočtovou čarou
      const want = n * t.A * (L + TAU * (top - t.y)) + ((n - 1) * g.e + p.b) * T * (L + TAU * (top + T / 2));
      near(await volume("belt-banded", { profile, n, L, lk: p.bd ? "Lw" : "La" }), want, 0.005, `násobný ${profile}`);
    }
    for (const [profile, p] of Object.entries(V_VARIO)) {
      const t = trap(p.b, p.b - 2 * p.h * Math.tan((p.a * Math.PI) / 360), p.h);
      near(await volume("belt-vario", { profile, L: 9 * p.dmin }), t.A * (9 * p.dmin + TAU * (p.h / 4 - t.y)), 1e-4, `variátor ${profile}`);
    }
  }, 200_000);
});

describe("Poly-V, ploché, kruhové", () => {
  it("všechny profily Poly-V", async () => {
    for (const [profile, p] of Object.entries(POLYV)) {
      const [n, L] = [6, 10 * p.dmin];
      const cut = p.rt * (1 / Math.sin(Math.PI / 9) - 1) * Math.tan(Math.PI / 9);
      const b = p.e - 2 * cut;
      const t = trap(b, Math.max(0.04, b - 2 * p.hr * Math.tan(Math.PI / 9)), p.hr);
      const T = p.H - p.hr;
      near(await volume("belt-polyv", { profile, n, L }), n * p.e * T * (L + TAU * (T / 2 + 0.02 * p.e)) + n * t.A * (L + TAU * (0.02 * p.e - t.y)), 1e-3, `Poly-V ${profile}`);
    }
  }, 120_000);
  it("plochý: Li je vnitřní; kruhový a čtvercový: délka v ose", async () => {
    near(await volume("belt-flat", { b: 50, t: 3, L: 1500 }), 50 * 3 * (1500 + 3 * Math.PI), 1e-5, "plochý");
    near(await volume("belt-flat", { b: 50, t: 3, L: 1500, open: true }), 50 * 3 * 1500, 1e-9, "plochý rovný");
    for (const d of [2, 6, 20]) near(await volume("belt-round", { d, L: 60 * d }), ((Math.PI * d * d) / 4) * 60 * d, 1e-4, `kruh ${d}`);
    near(await volume("belt-round", { d: 8, L: 900, shape: "square" }), 64 * 900, 1e-4, "čtverec");
  }, 120_000);
});

/** plocha zubu nad rovnou patou: numericky z definice tvaru (lichoběžník · kruhová úseč · oblouky boků o poloměru šířky) */
function toothArea(t: (typeof TIMING)[string]): number {
  if (t.kind === "trap") return ((t.root + t.tip!) / 2) * t.h;
  const N = 4000;
  let A = 0;
  const h = t.kind === "arc" ? t.h - 0.01 * t.p : t.h; // oblouk končí setinu rozteče nade dnem drážky
  const R = (h * h + (t.root * t.root) / 4) / (2 * h);
  for (let i = 0; i < N; i++) {
    const y = ((i + 0.5) * h) / N;
    A += ((t.kind === "arc" ? 2 * Math.sqrt(Math.max(0, R * R - (y - (h - R)) ** 2)) : 2 * Math.sqrt(t.root ** 2 - y * y) - t.root) * h) / N;
  }
  return A;
}
describe("ozubené řemeny: pás + počet zubů", () => {
  it("všechny profily jednostranné; počet zubů × rozteč = délka", async () => {
    for (const [profile, t] of Object.entries(TIMING)) {
      const n = 4 * t.zmin + 1;
      const w = t.w[0];
      const back = t.H - t.h;
      const want = (back * (n * t.p + TAU * (back / 2 - t.pld)) + n * toothArea(t)) * w;
      // na opásání je pata zubu oblouk – úseče u malých řemenic přidají do 1,5 %
      near(await volume("belt-timing", { profile, L: n * t.p, w, z1: t.zmin, z2: t.zmin + 10 }), want, 0.015, profile);
      near(await volume("belt-timing", { profile, L: n * t.p, w, open: true }), (back * n * t.p + n * toothArea(t)) * w, 1e-3, `${profile} rovný`);
    }
  }, 500_000);
  it("oboustranné: celková tloušťka souměrná kolem roztečné čáry", async () => {
    for (const profile of ["T5", "T10", "XL", "L", "H", "5M", "8M", "S8M"]) {
      const t = TIMING[profile];
      const n = 4 * t.zmin;
      near(await volume("belt-timing", { profile, L: n * t.p, w: 10, double: true }), (2 * t.pld * n * t.p + 2 * n * toothArea(t)) * 10, 0.03, `D ${profile}`);
    }
  }, 200_000);
});

describe("řemenice", () => {
  it("klínové všech profilů, Poly-V, plochá, kruhová, ozubené všech profilů", async () => {
    const opts = (f: typeof vPulley) => (f.params.find((p) => p.key === "profile") as { options: { v: string }[] } | undefined)?.options.map((o) => o.v) ?? [];
    for (const profile of opts(vPulley)) expect(await volume("vpulley", { profile, dp: 250, grooves: 3 })).toBeGreaterThan(0);
    for (const f of PULLEYS) for (const profile of opts(f).length ? opts(f) : [""]) expect(await volume(f.id, { ...(profile ? { profile } : {}), ...(f.id === "tpulley" ? { z: 24 } : f.id === "polypulley" ? { de: 200 } : {}) })).toBeGreaterThan(0);
  }, 500_000);
});
