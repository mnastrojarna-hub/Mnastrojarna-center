/**
 * Vlna 24, kolo 11 (xe) – RES10-XD-SPOJITE: výchozí spojitá kontrola kolizí pohybové studie šnekového soukolí končila
 * „spojitě jen částečně“ s ⚠ clash.uncertain – pevná mez zjemnění (hloubka 6, 64 mezipoloh) nestačila: zuby mají vůli setin mm
 * a mez posunu z opsané koule je u šneku mnohem větší než skutečný posun bodů.
 * Oprava (motion-clearance.ts, pair-gap.ts, pair-mesh.ts):
 *  - mez posunu z bodů obálky (vrcholy sítí hrubé fáze + mez odchylky, jinak rohy kvádru) – maximum posunu bodu přes vrcholy
 *    konvexního obalu, nikdy víc než mez z koule;
 *  - automatické zjemnění (studie bez pevné meze): úsek se dělí rovnou na tolik dílů, kolik mez posunu potřebuje
 *    (δ / (d₀ + d₁)), do hloubky 20 / 20000 mezipoloh / 40 s; úsek, kterému mez posunu nemůže stačit, hned poctivě ⚠;
 *  - rychlejší vzdálenost sítí (ořez rovinou trojúhelníku, start z dvojice trojúhelníků předchozího dotazu – výsledek stejný).
 * Testy se skutečným jádrem (engine + runReport, jako CLI) a čisté testy mezí.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReport } from "../engine/run-protocol";
import { setLang } from "../i18n";
import { realHost } from "../w22/real-host";
import { clearPairGapCache } from "../pair-gap";
import { buildPairMesh, meshDistance, triTri2, type DistHint, type PairMesh } from "../pair-mesh";
import { moveBound, pointHull, pointsBound, refineAuto, type SweepInfo } from "../motion-clearance";
import { clearanceCodes, sweepLabel } from "../clearance-report";
import { applyClearanceCmd, parseClearanceText } from "../agent-clearance";
import { asmTokens, AsmCursor } from "../agent-asm";
import { emptyDoc, type CadDoc, type MotionStudy, type Vec3 } from "../types";
import "../ext/index";
import "../feat/index";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const WORM = "Šnek m2 q8 z4";
const PAIR = "soukolí šnek m 2 q 8 z1 4 z2 28 uložení";
/** kritérium řádku: výchozí spojitá kontrola 12 kroků do 60 s */
const LIMIT_MS = 60_000;
const lineMs = (rep: Awaited<ReturnType<typeof runReport>>, line: number) => (rep.timing ?? []).find((t) => t.line === line)?.ms;
const motionLine = (rep: Awaited<ReturnType<typeof runReport>>) => rep.entries.filter((e) => /motion steps=12 /.test(e.text)).pop()?.text ?? "";

/* ───────── čisté meze (bez jádra) ───────── */

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
/** natočení o úhel `a` kolem jednotkové osy `u` (Rodrigues), po řádcích */
function rot(u: Vec3, a: number): number[] {
  const [x, y, z] = u;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const C = 1 - c;
  return [c + x * x * C, x * y * C - z * s, x * z * C + y * s, y * x * C + z * s, c + y * y * C, y * z * C - x * s, z * x * C - y * s, z * y * C + x * s, c + z * z * C];
}
const ap = (R: number[], p: Vec3, t: Vec3 = [0, 0, 0]): Vec3 => [R[0] * p[0] + R[1] * p[1] + R[2] * p[2] + t[0], R[3] * p[0] + R[4] * p[1] + R[5] * p[2] + t[1], R[6] * p[0] + R[7] * p[1] + R[8] * p[2] + t[2]];
const unit = (v: Vec3): Vec3 => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** trubka osy Z (vnější Ø ro, vnitřní ri), n úseků – uzavřená síť */
function tubeMesh(ro: number, ri: number, h: number, n: number): PairMesh {
  const v: number[] = [];
  const t: number[] = [];
  const ring = (r: number, z: number) => {
    const s = v.length / 3;
    for (let k = 0; k < n; k++) v.push(r * Math.cos((2 * Math.PI * k) / n), r * Math.sin((2 * Math.PI * k) / n), z);
    return s;
  };
  const [o0, o1, i0, i1] = [ring(ro, 0), ring(ro, h), ring(ri, 0), ring(ri, h)];
  for (let k = 0; k < n; k++) {
    const k1 = (k + 1) % n;
    t.push(o0 + k, o0 + k1, o1 + k1, o0 + k, o1 + k1, o1 + k);
    t.push(i0 + k, i1 + k1, i0 + k1, i0 + k, i1 + k, i1 + k1);
    t.push(o0 + k, i0 + k1, o0 + k1, o0 + k, i0 + k, i0 + k1);
    t.push(o1 + k, o1 + k1, i1 + k1, o1 + k, i1 + k1, i1 + k);
  }
  return buildPairMesh(v, t, 1e-9);
}
function bruteDistance(A: PairMesh, B: PairMesh, m: number[]): number {
  const P = new Float64Array(18);
  const moved = new Float64Array(B.pos.length);
  for (let k = 0; k < B.pos.length; k += 3) {
    const x = B.pos[k];
    const y = B.pos[k + 1];
    const z = B.pos[k + 2];
    moved[k] = m[0] * x + m[1] * y + m[2] * z + m[9];
    moved[k + 1] = m[3] * x + m[4] * y + m[5] * z + m[10];
    moved[k + 2] = m[6] * x + m[7] * y + m[8] * z + m[11];
  }
  let best = Infinity;
  for (let ta = 0; ta < A.triangles; ta++) {
    for (let k = 0; k < 3; k++) {
      const va = A.tri[ta * 3 + k] * 3;
      P[k * 3] = A.pos[va];
      P[k * 3 + 1] = A.pos[va + 1];
      P[k * 3 + 2] = A.pos[va + 2];
    }
    for (let tb = 0; tb < B.triangles; tb++) {
      for (let k = 0; k < 3; k++) {
        const vb = B.tri[tb * 3 + k] * 3;
        P[9 + k * 3] = moved[vb];
        P[10 + k * 3] = moved[vb + 1];
        P[11 + k * 3] = moved[vb + 2];
      }
      best = Math.min(best, triTri2(P));
    }
  }
  return Math.sqrt(best);
}

describe("RES10-XD-SPOJITE – meze bez jádra", () => {
  it("mez posunu z bodů obálky: ≥ skutečný posun bodů (i oblouk při otáčení), ≤ mez z opsané koule, otáčení kolem osy přesně", () => {
    const r = rng(11);
    for (let it = 0; it < 200; it++) {
      const n = 5 + Math.floor(r() * 60);
      const pts: number[] = [];
      for (let i = 0; i < n * 3; i++) pts.push((r() - 0.5) * (10 + 40 * r()));
      const h = pointHull(pts, 0);
      const axis = unit([r() - 0.5, r() - 0.5, r() - 0.5]);
      const R0 = rot(unit([r() - 0.5, r() - 0.5, r() - 0.5]), r() * 3);
      const th = r() * 1.5;
      const R1 = (() => {
        const D = rot(axis, th);
        return [0, 1, 2].flatMap((i) => [0, 1, 2].map((k) => D[i * 3] * R0[k] + D[i * 3 + 1] * R0[3 + k] + D[i * 3 + 2] * R0[6 + k]));
      })();
      const t0: Vec3 = [(r() - 0.5) * 20, (r() - 0.5) * 20, (r() - 0.5) * 20];
      const t1: Vec3 = [t0[0] + (r() - 0.5) * 8, t0[1] + (r() - 0.5) * 8, t0[2] + (r() - 0.5) * 8];
      const b = pointsBound({ R: R0, t: t0 }, { R: R1, t: t1 }, h);
      // skutečný posun (tětiva) každého bodu – mez ji musí pokrýt (oblouk ≥ tětiva)
      let chord = 0;
      for (let i = 0; i < n; i++) {
        const p: Vec3 = [pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]];
        const a = ap(R0, p, t0);
        const c = ap(R1, p, t1);
        chord = Math.max(chord, Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]));
      }
      expect(b).toBeGreaterThanOrEqual(chord * (1 - 1e-9));
      // opsaná koule kolem těžiště bodů
      const c: Vec3 = [0, 1, 2].map((k) => pts.filter((_, i) => i % 3 === k).reduce((s, v) => s + v, 0) / n) as Vec3;
      let rad = 0;
      for (let i = 0; i < n; i++) rad = Math.max(rad, Math.hypot(pts[i * 3] - c[0], pts[i * 3 + 1] - c[1], pts[i * 3 + 2] - c[2]));
      expect(b).toBeLessThanOrEqual(moveBound({ R: R0, t: t0 }, { R: R1, t: t1 }, { c, r: rad }) * (1 + 1e-9) + 1e-9);
    }
    // čisté otáčení kolem osy Z o θ: bod ve vzdálenosti ρ od osy urazí oblouk θ·ρ – mez přesně tolik (koule by dala víc)
    const pts = [30, 0, 0, 0, 10, 5, -5, -5, 2];
    const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const b = pointsBound({ R: I, t: [0, 0, 0] }, { R: rot([0, 0, 1], 0.5), t: [0, 0, 0] }, pointHull(pts, 0));
    expect(b).toBeCloseTo(0.5 * 30, 9);
    // mez odchylky obálky (pad) se přičte s natočením: 2 sin(θ/2) · pad × poměr oblouku = θ · pad
    const bp = pointsBound({ R: I, t: [0, 0, 0] }, { R: rot([0, 0, 1], 0.5), t: [0, 0, 0] }, pointHull(pts, 0.1));
    expect(bp).toBeCloseTo(0.5 * 30 + 0.5 * 0.1, 9);
  });

  it("vzdálenost sítí se startem z předchozí dvojice trojúhelníků = bez startu = hrubá síla (posloupnost poloh jako zjemnění)", () => {
    const A = tubeMesh(10, 6, 8, 24);
    const B = tubeMesh(4, 2, 12, 16);
    const hint: DistHint = { ta: -1, tb: -1 };
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * 2 * Math.PI;
      const R = rot(unit([0.3, 1, 0.2]), a);
      const m = [...R, 14 + 3 * Math.cos(a), 2 * Math.sin(a), 1 + i * 0.05];
      const d0 = meshDistance(A, B, m);
      const d1 = meshDistance(A, B, m, -1, hint);
      expect(d1).toBe(d0);
      expect(d0).toBeCloseTo(bruteDistance(A, B, m), 9);
    }
  });
});

describe("RES10-XD-SPOJITE – automatické zjemnění v textu, hlášení a nastavení", () => {
  const sweep = (limits: SweepInfo["limits"]): SweepInfo => ({ mode: "partial", poses: 13, refined: 900, bounded: 40, swept: 0, contacts: 0, covered: 0, unproven: 3, unprovenContact: 0, unprovenAt: [4], maxStep: 0, maxTurn: 7.5, between: "solver", ...(limits ? { limits } : {}) });
  const res = (s: SweepInfo) => ({ steps: [{ i: 0, t: 0, motors: [0] }], collisionsChecked: true, sweep: s });
  const doc = { ...emptyDoc("S"), kind: "assembly", components: [] } as unknown as CadDoc;
  const unc = (s: SweepInfo) => clearanceCodes(res(s) as never, doc).find((c) => c.code === "clash.uncertain")!.text;

  it("⚠ clash.uncertain: pevná mez radí vyšší mez, automatické – časový limit, nebo díly téměř v dotyku", () => {
    expect(unc(sweep({ depth: 6, budget: 64 }))).toMatch(/nebo vyšší mez zjemnění \(nyní hloubka 6, mezipolohy 64\): pohyb vůle zjemnit hloubka N mezipolohy M/);
    const t = unc(sweep({ depth: 20, budget: 20000, auto: true, time: 40 }));
    expect(t).toMatch(/automatické zjemnění skončilo na časovém limitu 40 s – pevná mez bez časového limitu: pohyb vůle zjemnit hloubka N mezipolohy M/);
    expect(sweepLabel(res(sweep({ depth: 20, budget: 20000, auto: true, time: 40 })) as never)).toMatch(/časový limit zjemnění 40 s/);
    expect(unc(sweep({ depth: 20, budget: 20000, auto: true }))).toMatch(/díly jsou mezi polohami téměř v dotyku – mez posunu průnik nevyloučí ani v automatickém zjemnění \(hloubka až 20, mezipolohy až 20000\)/);
  });

  it("pohyb vůle zjemnit auto: smaže pevnou mez (studie zpět automaticky); auto spolu s pevnou mezí = chyba", async () => {
    const parse = (t: string) => parseClearanceText(new AsmCursor(asmTokens(t).slice(1)));
    expect(parse("pohyb vůle zjemnit auto")).toEqual({ k: "set", refine: true, auto: true });
    expect(parse("motion clearance refine auto")).toEqual({ k: "set", refine: true, auto: true });
    expect(parse("bewegung spiel verfeinern automatisch")).toEqual({ k: "set", refine: true, auto: true });
    expect(() => parse("pohyb vůle zjemnit auto hloubka 8")).toThrow(/buď auto, nebo pevná mez/);
    const study: MotionStudy = { motors: [], duration: 1, steps: 12, collisions: true, clearance: { depth: 10, budget: 500 } };
    const d = { ...emptyDoc("S"), kind: "assembly", components: [], motion: study } as unknown as CadDoc;
    expect(refineAuto(study.clearance)).toBe(false);
    await applyClearanceCmd(d, parse("pohyb vůle zjemnit auto")!, study, { runLog: async () => ({}) as never, lines: () => [], cached: () => null, log: [] });
    expect(study.clearance?.depth).toBeUndefined();
    expect(study.clearance?.budget).toBeUndefined();
    expect(refineAuto(study.clearance)).toBe(true);
    // neplatná uložená mez (mimo rozsah) se nepočítá – automaticky
    expect(refineAuto({ depth: 0.5, budget: 3 })).toBe(true);
    expect(refineAuto({ budget: 64 })).toBe(false);
  });
});

/* ───────── skutečné jádro ───────── */

describe("RES10-XD-SPOJITE – výchozí spojitá kontrola šnekového soukolí (jádro)", () => {
  it("výchozí spojitě 12 kroků: bez ⚠ clash.uncertain, real 0, mezi kroky prokázáno bez průniku, studie pod 60 s", async () => {
    clearPairGapCache();
    const script = [PAIR, `pohyb motor rotační "${WORM}" 0..90 kroky 12 kolize`].join("\n");
    const rep = await runReport(new MemoryWorkspace(), script, host());
    expect(rep.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
    const mo = motionLine(rep);
    expect(mo).toMatch(/clash\.steps=0\/13 .*real=0/);
    expect(mo).toMatch(/clash\.mode=continuous/);
    expect(mo).not.toMatch(/clash\.between=|clash\.unproven=/);
    expect(rep.entries.filter((e) => e.code === "clash.real" || e.code === "clash.uncertain").map((e) => e.text)).toEqual([]);
    const ms = lineMs(rep, 2);
    expect(ms).toBeGreaterThan(0);
    expect(ms!).toBeLessThan(LIMIT_MS);
  }, 900_000);

  it("pevná mez zjemnění jako dřív (hloubka 6, mezipolohy 64): úseky nedokázané – poctivě ⚠ clash.uncertain (výchozí stav před opravou)", async () => {
    const script = [PAIR, "pohyb vůle zjemnit hloubka 6 mezipolohy 64", `pohyb motor rotační "${WORM}" 0..90 kroky 12 kolize`].join("\n");
    const rep = await runReport(new MemoryWorkspace(), script, host());
    expect(rep.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
    const mo = motionLine(rep);
    expect(mo).toMatch(/clash\.steps=0\/13 .*real=0/);
    expect(mo).toMatch(/clash\.mode=partial/);
    const unc = rep.entries.find((e) => e.code === "clash.uncertain");
    expect(unc?.level).toBe("warn");
    expect(unc?.text).toMatch(/nyní hloubka 6, mezipolohy 64/);
  }, 900_000);
});

describe("RES10-XD-SPOJITE – skutečná kolize mezi kroky se dál najde (jádro)", () => {
  it("klika projde kolíkem jen mezi polohami (v krocích volno): výchozí spojitá kontrola ji najde, diskrétní ne", async () => {
    // klika 40 × 10 se otáčí kolem čepu (osa [50; 50]) po 30°; kolík Ø6 stojí pod úhlem 15° (mezi kroky) ve vzdálenosti
    // 37,855 mm od osy: roh kliky (poloměr √(35² + 5²) = 35,355) do něj zajede 0,5 mm, v polohách kroků je volno ~2 mm
    const parts = [
      "nový díl Základ",
      "kvádr 100 100 10",
      "díra 10 skrz v 50 50",
      "nový díl Klika",
      "kvádr 40 10 5",
      "díra 10 skrz v 5 5",
      "nový díl Kolík",
      "válec 6 20",
      "nová sestava Rot",
      'vložit "Základ" ukotvit',
      'vložit "Klika" v 45 45 11',
      'vložit "Kolík" v 86,565 59,798 10,5 ukotvit',
      'sestava vazba souosost "Klika" válcová "Základ" Ø10',
      'sestava vazba vzdálenost "Klika" spodní "Základ" horní hodnota 1',
    ];
    const run = async (extra: string[]) => {
      const rep = await runReport(new MemoryWorkspace(), [...parts, ...extra, 'pohyb motor rotační "Klika" 0..360 kroky 12 kolize'].join("\n"), host());
      expect(rep.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
      return rep;
    };
    const cont = await run([]);
    const mo = motionLine(cont);
    expect(mo).toMatch(/clash\.steps=0\/13 .*real=1 /);
    expect(mo).toMatch(/clash\.between=1\b/);
    expect(mo).toMatch(/clash\.mode=continuous/);
    expect(cont.entries.some((e) => e.code === "clash.uncertain")).toBe(false);
    // poslední úsek (motor otáčí −Z: kolík pod 15° leží mezi 330° a 360°): průnik s objemem, místo u kolíku
    const hit = cont.entries.find((e) => e.code === "clash.real");
    expect(hit?.level).toBe("warn");
    expect(hit?.text).toMatch(/„Klika“ × „Kolík“ mezi kroky 11 a 12 .*průnik [\d,]+ mm³ – v krocích samotných není/);
    // diskrétně (jen polohy kroků) se průchod nenajde – kolize je opravdu jen mezi kroky
    const disc = await run(["pohyb kolize diskrétně"]);
    const md = motionLine(disc);
    expect(md).toMatch(/clash\.steps=0\/13 /);
    expect(md).toMatch(/clash\.mode=discrete/);
    expect(md).not.toMatch(/clash\.between=/);
  }, 600_000);
});
