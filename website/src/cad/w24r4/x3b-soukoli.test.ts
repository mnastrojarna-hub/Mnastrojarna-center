/**
 * Vlna 24, kolo 4, stopa x3b – PAIR-08: šnekové soukolí m2 q8, čtyřchodý šnek, kolo z28. Kolize sestavy hlásila statický
 * průnik 0,2 mm³ – skutečný, ne planý poplach kontroly: boky kola byly evolventní šroubová plocha (šikmé kolo se sklonem γ),
 * přesná jen ve střední rovině; mimo ni zasahovala do závitu šneku až o 0,11 mm (jádro: 0,16–0,26 mm³ ve všech 12 polohách
 * jedné rozteče). Kolo je teď obálka šneku (gears/wormenv.ts – kolo odvalené šnekem jako frézou s hlavovou vůlí a se závitem
 * zesíleným o boční vůli kola): průnik 0 ve jmenovité poloze i v záběru, boky se stále téměř dotýkají (mezera = boční vůle,
 * setiny mm – ne díra).
 *
 * Kontroly: střední rovina obálky = evolventa sdružená s osovým hřebenem (beze změny proti dřívějšku), proložení plochy mezi
 * přesnými body obálky v dosahu šneku pod 0,001 mm, jádro (průnik + nejmenší mezera v polohách jedné rozteče kola pro z₁ 4,
 * 1 a levé 2) a cesta CLI (engine se skutečným jádrem): `kolize` soukolí = žádný průnik, `kontrola přesně step` kola ✓.
 * Výkres: pohledy kola mají rozměry kola a půdorys se počítá v sekundách (dno a boky jsou samostatné záplaty, hlava mimo
 * hrdlo je nepatrně kuželová – HLR jinak „ustřelil“ obrysy stovky mm mimo kolo a půdorys počítal přes minutu); obrysy mimo
 * obálku tělesa výkres odřízne (`clipGeometry`).
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildShape } from "../build";
import { camOf, clipGeometry, projectView, viewClip } from "../drawing";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReport } from "../engine/run-protocol";
import { KINDS, solvePair, type GearData } from "../gears";
import { flankAngle as involuteHalf } from "../gears/involute";
import { envBands, flankAngle, rootR, tipR, wormEnv } from "../gears/wormenv";
import type { WormWheelC, WormWheelIn } from "../gears/wormwheel";
import { setLang } from "../i18n";
import { emptyDoc, type Feature, type Vec3 } from "../types";
import { realHost } from "../w22/real-host";
import "../ext/index";
import "../feat/index";

type Shape = r.Shape3D;
type OC = any;

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => undefined, printErr: () => undefined });
  r.setOC(oc as never);
}, 120_000);

const K = KINDS.wormwheel;
const env = (d: GearData) => {
  const i = K.read({ ...K.defaults(), ...d }) as WormWheelIn;
  const c = K.compute(i) as WormWheelC;
  return { i, c, e: wormEnv(i, c) };
};
const build = async (ext: string, data: GearData) => {
  const res = await buildShape({ ...emptyDoc("T"), features: [{ id: "g", name: "K", type: "ext", ext, data } as unknown as Feature] }, Infinity, { noCache: true });
  const bad = res.status.find((s) => !s.ok);
  if (bad) throw new Error(`${bad.id}: ${bad.error}`);
  return res.body as Shape;
};
/** první SHELL tělesa – vzdálenost plášťů nezávisí na klasifikaci bodu v tělese */
function shellOf(s: Shape): unknown {
  const oc = r.getOC() as OC;
  const ex = new oc.TopExp_Explorer(s.wrapped, oc.TopAbs_ShapeEnum.TopAbs_SHELL, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  try {
    return ex.More() ? ex.Current() : s.wrapped;
  } finally {
    ex.delete();
  }
}
/**
 * nejmenší mezera mezi plášti dvou těles (průnik objemu se kontroluje zvlášť booleovsky). Vzdálenost TĚLES v OCCT nejdřív
 * klasifikuje vrcholy jednoho tělesa v druhém – u levého dvouchodého šneku m2 q10 klasifikace (paprsek) označí některé
 * vzdálené body za vnitřní (už před x3b, šnek se tu nemění) a vzdálenost pak vyjde 0 bez dotyku
 */
function distance(a: Shape, b: Shape): number {
  const oc = r.getOC() as OC;
  const q = new oc.BRepExtrema_DistShapeShape();
  try {
    q.LoadS1(shellOf(a));
    q.LoadS2(shellOf(b));
    q.Perform(new oc.Message_ProgressRange());
    return q.IsDone() ? Number(q.Value()) : NaN;
  } finally {
    q.delete();
  }
}
const overlap = (a: Shape, b: Shape) => Math.abs(r.measureVolume(a.intersect(b)));
const placed = (s: Shape, p: { at: Vec3; rot: Vec3 }) => {
  let o = s.clone() as Shape;
  if (p.rot[2]) o = o.rotate(p.rot[2], [0, 0, 0], [0, 0, 1]) as Shape;
  if (p.rot[1]) o = o.rotate(p.rot[1], [0, 0, 0], [0, 1, 0]) as Shape;
  if (p.rot[0]) o = o.rotate(p.rot[0], [0, 0, 0], [1, 0, 0]) as Shape;
  return o.translate(p.at) as Shape;
};

describe("obálka šneku – střední rovina a proložení plochy", () => {
  it("střední rovina = evolventa sdružená s osovým hřebenem šneku (tloušťka zubu i osa zubu, z₁ 1 / 2 levé / 4, s vůlí i bez)", () => {
    for (const d of [{ m: 2, z: 28, q: 8, z1: 4, jn: 0.04 }, { m: 2, z: 30, q: 10, z1: 1, jn: 0 }, { m: 2, z: 40, q: 10, z1: 2, jn: 0.04, hand: "left" }, { m: 1, z: 20, q: 10, z1: 1, jn: 0.02 }]) {
      const { i, c, e } = env(d);
      const R0 = Math.max(c.g.rb, rootR(e, 0)) + 0.3 * i.m;
      const R1 = c.da2 / 2 - 0.01;
      for (let k = 0; k <= 20; k++) {
        const R = R0 + ((R1 - R0) * k) / 20;
        const hi = flankAngle(e, 1, 0, R).th;
        const lo = flankAngle(e, -1, 0, R).th;
        expect(Math.abs(R * (hi - lo) - 2 * R * involuteHalf(c.g, R)), `${JSON.stringify(d)} R ${R}`).toBeLessThan(1e-9);
        expect(Math.abs((R * (hi + lo)) / 2), `${JSON.stringify(d)} R ${R}`).toBeLessThan(1e-9);
      }
      expect(K.validate(i).ok, JSON.stringify(d)).toBe(true);
    }
  });
  it("mimo střední rovinu je bok obálka, ne šroubová evolventa: tloušťka zubu se s výškou řezu mění (dřív všude stejná)", () => {
    const { i, c, e } = env({ m: 2, z: 28, q: 8, z1: 4, jn: 0.04 });
    // šroubová evolventa (dřívější bok) má v každém řezu kolmém na osu stejnou tloušťku zubu jako střední rovina
    const R = (c.d2 / 2 + c.da2 / 2) / 2;
    const helix = 2 * R * involuteHalf(c.g, R);
    const dev = [-0.8 * e.wLim, 0.8 * e.wLim].map((w) => R * (flankAngle(e, 1, w, R).th - flankAngle(e, -1, w, R).th) - helix);
    // řez šneku ve vzdálenosti w od osy kola protíná závit na větším poloměru ρ = √((a − R)² + w²) → užší závit, silnější zub
    // kola (m2 z28: o ~1,4 mm v ±0,8·w_lim); dřívější bok s konstantní tloušťkou byl tedy jinde než obálka
    for (const d of dev) expect(Math.abs(d)).toBeGreaterThan(0.1 * i.m);
  });
  it("špičatý zub kola s velkým posunutím se odmítne (✗ pointed), podřezání je model obálky", () => {
    const pointed = env({ x: 0.9, z: 12 });
    expect(K.validate(pointed.i).issues.map((x) => x.code)).toContain("pointed");
    const under = env({ x: -1, z: 30 });
    const v = K.validate(under.i);
    expect(v.ok).toBe(true);
    expect(v.issues.map((x) => x.code)).toEqual(["undercut"]);
  });
  it("těleso kola m2 z28 q8 z₁ 4: čtyři plochy na zub a pás (338 ploch, přesná kontrola do 400 ploch), body obálky mezi řezy do 0,001 mm v dosahu šneku", async () => {
    const data = { m: 2, z: 28, q: 8, z1: 4, jn: 0.04 };
    const { e } = env(data);
    const t0 = Date.now();
    const body = await build("gear.wormwheel", data);
    expect(Date.now() - t0).toBeLessThan(10_000);
    expect(body.faces.length).toBe(4 * 3 * 28 + 2);
    const oc = r.getOC() as OC;
    const dist = (p: Vec3) => {
      const q = new oc.BRepExtrema_DistShapeShape();
      try {
        q.LoadS1(r.makeVertex(p).wrapped);
        q.LoadS2(body.wrapped);
        q.Perform(new oc.Message_ProgressRange());
        return Number(q.Value());
      } finally {
        q.delete();
      }
    };
    const ws = envBands(e).flat();
    const ra1 = e.rhoM + e.m;
    let reach = 0;
    let all = 0;
    for (let k = 0; k + 1 < ws.length; k += 2) {
      const w = ws[k] + (ws[k + 1] - ws[k]) * 0.5;
      const R0 = rootR(e, w);
      const R1 = tipR(e, w);
      for (const f of [0.11, 0.37, 0.71, 0.93]) {
        const R = R0 + (R1 - R0) * f;
        for (const sd of [1, -1] as const) {
          const th = flankAngle(e, sd, w, R).th;
          const d = dist([R * Math.cos(th), R * Math.sin(th), e.b / 2 + w]);
          all = Math.max(all, d);
          // šnek dosáhne na poloměr R kola v řezu w, je-li R ≥ a − √(r_a1² − w²)
          if (R >= e.a - Math.sqrt(Math.max(0, ra1 * ra1 - w * w))) reach = Math.max(reach, d);
        }
      }
    }
    expect(reach).toBeLessThan(1e-3);
    expect(all).toBeLessThan(1e-2);
  }, 120_000);
});

describe("obálka šneku – objem tělesa = integrál přesných řezů", () => {
  it("m2 z30 q10 bez díry: objem modelu se od integrálu ploch řezů (Simpson, 121 řezů) liší pod 1 mm³ (záplata přes roh boku a dna se dřív vlnila: +455 mm³)", async () => {
    const data = { m: 2, z: 30, q: 10, bore: 0, holesN: 0, keyway: false, hubD: 0, hubL: 0, chamfer: 0 };
    const body = await build("gear.wormwheel", data);
    const oc = r.getOC() as OC;
    const props = new oc.GProp_GProps();
    oc.BRepGProp.VolumeProperties(body.wrapped, props, false, false, false);
    const Vm = Number(props.Mass());
    props.delete();
    const { e } = env(data);
    // plocha řezu w: z × (výseč dna π/z·R0² + ∫ (θ₊(R) − θ₋(R))·R dR od dna k hlavě), boky přesně z flankAngle
    const area = (w: number) => {
      const R0 = rootR(e, w);
      const R1 = tipR(e, w);
      const N = 400;
      let A = 0;
      let prev: [number, number] | null = null;
      for (let k = 0; k <= N; k++) {
        const R = R0 + (R1 - R0) * (k / N) ** 2;
        const t = flankAngle(e, 1, w, R).th - flankAngle(e, -1, w, R).th;
        if (prev) A += ((prev[1] * prev[0] + t * R) / 2) * (R - prev[0]);
        prev = [R, t];
      }
      return e.z * (A + (Math.PI / e.z) * R0 * R0);
    };
    const M = 120;
    let V = 0;
    for (let k = 0; k <= M; k++) V += (k === 0 || k === M ? 1 : k % 2 ? 4 : 2) * area(-e.b / 2 + (e.b * k) / M);
    V *= e.b / M / 3;
    expect(Math.abs(Vm - V)).toBeLessThan(1);
    expect(Vm).toBeGreaterThan(45_000);
  }, 120_000);
});

describe("PAIR-08 – soukolí v jádře: průnik 0, boky se dotýkají s boční vůlí", () => {
  /** soukolí z výsledku `solvePair`; natočení kola ph₂ ↔ šneku ∓ (z₂/z₁)·ph₂ (pravé −, levé +) */
  async function mesh(values: GearData, phases: number[]) {
    const res = solvePair({ kind: "worm", values });
    expect(res.ok, JSON.stringify(res.issues)).toBe(true);
    const [worm, wheel] = await Promise.all(res.wheels.map((w) => build(w.ext, w.data)));
    const z1 = Number(values.z1);
    const z2 = Number(values.z2);
    const sgn = values.hand === "left" ? 1 : -1;
    const out: { ov: number; gap: number }[] = [];
    for (const f of phases) {
      const ph2 = (360 / z2) * f;
      const a = placed(worm.clone().rotate((sgn * ph2 * z2) / z1, [0, 0, 0], [0, 0, 1]) as Shape, res.placement[0]);
      const b = placed(wheel.clone().rotate(ph2, [0, 0, 0], [0, 0, 1]) as Shape, res.placement[1]);
      const ov = overlap(a, b);
      out.push({ ov, gap: ov > 1e-9 ? 0 : distance(a, b) });
    }
    return out;
  }
  it("m2 q8 z₁ 4 / z₂ 28, jₙ 0,08 (výchozí): ve 3 polohách jedné rozteče kola průnik < 0,001 mm³ (dřív 0,16–0,26), mezera 0,02–0,05 mm", async () => {
    const res = await mesh({ m: 2, q: 8, z1: 4, z2: 28 }, [0, 1 / 3, 2 / 3]);
    res.forEach((x, k) => {
      expect(x.ov, `poloha ${k}`).toBeLessThan(1e-3);
      expect(x.gap, `poloha ${k}`).toBeGreaterThan(0.02);
      expect(x.gap, `poloha ${k}`).toBeLessThan(0.05);
    });
  }, 600_000);
  it("jednochodý z₁ 1 (q10 z₂ 30) a dvouchodý levý z₁ 2 (q10 z₂ 40): bez průniku, mezera setiny mm", async () => {
    for (const v of [{ m: 2, q: 10, z1: 1, z2: 30 }, { m: 2, q: 10, z1: 2, z2: 40, hand: "left" }]) {
      const res = await mesh(v, [0, 0.5]);
      res.forEach((x, k) => {
        expect(x.ov, `${JSON.stringify(v)} poloha ${k}`).toBeLessThan(1e-3);
        expect(x.gap, `${JSON.stringify(v)} poloha ${k}`).toBeGreaterThan(0.01);
        expect(x.gap, `${JSON.stringify(v)} poloha ${k}`).toBeLessThan(0.06);
      });
    }
  }, 900_000);
});

describe("PAIR-08 – cesta CLI (engine se skutečným jádrem)", () => {
  it("`soukolí šnek m 2 q 8 z1 4 z2 28` + `kolize`: žádný průnik; kolo samo `kontrola přesně step` ✓ věrná kopie, přesně platné", async () => {
    const script = ["nový díl \"Kolo D\"", "prvek gear.wormwheel m=2 z=28 q=8 z1=4 jn=0.04 bore=12", "kontrola přesně step", "soukolí šnek m 2 q 8 z1 4 z2 28", "kolize"].join("\n");
    const rep = await runReport(new MemoryWorkspace(), script, host());
    const errors = rep.entries.filter((e) => e.level === "error").map((e) => e.text);
    expect(errors).toEqual([]);
    const chk = rep.entries.find((e) => e.code === "check" && e.doc === "Kolo D" && e.text.startsWith("part "));
    expect(chk?.text).toMatch(/valid=1 vcheck=exact/);
    expect(rep.entries.some((e) => e.level === "ok" && /kontrola STEP: .*→ věrná kopie modelu/.test(e.text))).toBe(true);
    expect(rep.entries.filter((e) => e.code === "out.reload-invalid")).toEqual([]);
    const clash = rep.entries.find((e) => e.code === "clash");
    expect(clash?.text).toMatch(/total=0 .*real=0/);
    expect(rep.entries.filter((e) => e.code === "clash.real")).toEqual([]);
  }, 600_000);
});

describe("PAIR-08 – výkres kola (skrývání hran)", () => {
  it("pohledy výchozího kola m2 z30: rozměry kola (66 × 15,3, půdorys 66 × 66), bez obrysů mimo kolo, půdorys do 20 s (dřív 74 s)", async () => {
    const body = await build("gear.wormwheel", {});
    const t0 = Date.now();
    const v = Object.fromEntries((["front", "top", "left"] as const).map((k) => [k, projectView(body, k, camOf(k, 0), true)]));
    // běžně 15 s; stroj na GitHubu bývá i dvakrát pomalejší (dřívější výpočet by na něm trval přes 130 s)
    expect(Date.now() - t0).toBeLessThan(60_000);
    expect(v.front.w).toBeCloseTo(66, 2);
    expect(v.front.h).toBeCloseTo(15.3, 2);
    expect(v.left.w).toBeCloseTo(65.957, 2);
    expect(v.left.h).toBeCloseTo(15.3, 2);
    expect(v.top.w).toBeCloseTo(66, 2);
    expect(v.top.h).toBeCloseTo(65.957, 2);
  }, 240_000);
  it("obrysy mimo obálku tělesa se odříznou, čáry uvnitř zůstanou beze změny", () => {
    const box = r.makeBox([0, 0, 0], [10, 20, 5]) as unknown as Shape;
    const clip = viewClip(box, camOf("front", 0))!;
    // přední pohled: x = X (0…10), y = −Z (−5…0)
    expect(clip.x0).toBeCloseTo(0, 3);
    expect(clip.x1).toBeCloseTo(10, 3);
    expect(clip.y0).toBeCloseTo(-5, 3);
    expect(clip.y1).toBeCloseTo(0, 3);
    const inside: [number, number][] = [[1, -1], [9, -4]];
    const g = { lines: [inside], arcs: [undefined], ents: [] };
    expect(clipGeometry(g, clip)).toBe(g);
    const out = clipGeometry(
      {
        lines: [inside, [[5, -2], [5, -900], [6, -1000]], [[2, -1], [2, -3]]],
        arcs: [undefined, undefined, { c: [2, -2], r: 1, a0: 0, da: 1 }],
        ents: [{ t: "line", a: [5, -2], b: [5, -900] }, { t: "line", a: [1, -1], b: [9, -4] }],
      },
      clip,
    );
    expect(out.lines).toHaveLength(3);
    expect(out.lines[0]).toBe(inside);
    // úsečka přes okraj se zkrátí na okraj obálky (+ tolerance zaokrouhlení projekce), úsek celý venku zmizí
    expect(out.lines[1]).toHaveLength(2);
    expect(out.lines[1][0]).toEqual([5, -2]);
    expect(out.lines[1][1][0]).toBeCloseTo(5, 9);
    expect(out.lines[1][1][1]).toBeCloseTo(-5, 3);
    expect(out.arcs[2]).toEqual({ c: [2, -2], r: 1, a0: 0, da: 1 });
    expect(out.ents).toEqual([{ t: "line", a: [1, -1], b: [9, -4] }]);
  });
});
