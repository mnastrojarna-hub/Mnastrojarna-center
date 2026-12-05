/**
 * Vlna 24, kolo 4, stopa nq – Q-P1: spojité ověření kolizí naráželo na pevnou mez zjemnění (hloubka 6, rozpočet mezipoloh);
 * hlášení bylo poctivé („spojitě jen částečně … mez zjemnění“), ale mez nešla změnit. Nově:
 *  - mez je v nastavení vůle studie (`depth`, `budget`; text `pohyb vůle zjemnit hloubka N mezipolohy M`, v GUI dvě pole);
 *  - před přesnou vzdáleností předběžný test obálek (kvádrů) v koncích úseku – úseky daleko od kontaktu se dokážou bez jádra;
 *  - na mezi hlášení radí vyšší mez (clash.uncertain, panel), a uvádí použitou hloubku a rozpočet.
 * Falešné jádro (koule, vzdálenost analyticky) – přesně víme, co se mezi kroky děje. Neutrální scénář: rameno po kružnici
 * míjí kuličku s vůlí 0,02 mm (bez kolize), krok 30°.
 */
import { describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { clearanceTracker, type ClearanceEnv, type PoseAt } from "../motion-clearance";
import { clearanceCodes, sweepLabel } from "../clearance-report";
import { clearanceScript, clearanceSettingsText, parseClearanceText } from "../agent-clearance";
import { asmTokens, AsmCursor } from "../agent-asm";
import type { ClrReq, ClrRes } from "../clearance-types";
import type { MotionClashes, MotionResult, MotionStep } from "../motion";
import { emptyDoc, type AsmComponent, type CadDoc, type MotionClearance, type Placement, type Vec3 } from "../types";

setLang("cs");

const pl = (x: number, y = 0, z = 0, rz = 0): Placement => ({ position: [x, y, z], rotation: [0, 0, rz] });
const comp = (id: string, p: Placement): AsmComponent => ({ id, name: id, source: { kind: "part", doc: emptyDoc(id) }, placement: p }) as AsmComponent;
const R = 50;
const at = (deg: number, r = R): Placement => pl(r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180), 0, deg);

/** falešné jádro: koule poloměru 1, nebo krychle 2 × 2 × 2 bez natočení (obálka = těleso); vzdálenost analyticky */
function kernel(shape: "sphere" | "box" = "sphere") {
  const calls = { dist: 0 };
  const placeOf = (req: ClrReq, pose: number, id: string): Placement => (pose > 0 ? req.poses?.[pose - 1]?.[id] : undefined) ?? req.doc.components!.find((c) => c.id === id)!.placement;
  const d = (a: Vec3, b: Vec3) => (shape === "sphere" ? Math.max(0, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) - 2) : Math.hypot(...[0, 1, 2].map((i) => Math.max(0, Math.abs(a[i] - b[i]) - 2))));
  const clearance = async (req: ClrReq): Promise<ClrRes> => ({
    ...(req.local ? { local: Object.fromEntries(req.local.map((id) => [id, { box: [[-1, -1, -1], [1, 1, 1]] as [Vec3, Vec3], c: [0, 0, 0] as Vec3, r: Math.sqrt(3) }])) } : {}),
    dist: (req.dist ?? []).map((q) => {
      calls.dist++;
      const A = placeOf(req, q.pose, q.a).position;
      const B = placeOf(req, q.pose, q.b).position;
      return { d: d(A, B), exact: true, p1: A, p2: B };
    }),
    sweep: (req.sweep ?? []).map(() => ({ d: NaN, exact: false, ok: false })),
  });
  const collide = async (x: CadDoc): Promise<MotionClashes> => {
    const r = await clearance({ doc: x, dist: [{ a: "kulicka", b: "rameno", pose: 0 }] });
    calls.dist--; // kontrola kolizí v kroku se nepočítá mezi dotazy spojité kontroly
    return r.dist![0].d <= 0 ? ([{ a: "kulicka", b: "rameno", volume: 1, cls: "real", why: "no-thread", aPath: ["kulicka"], bPath: ["rameno"] }] as MotionClashes) : [];
  };
  return { clearance, collide, calls };
}

async function study(gapMm: number, clearance: MotionClearance | undefined, o: { prefilter?: boolean; n?: number; shape?: "sphere" | "box" } = {}) {
  const n = o.n ?? 3;
  const box = o.shape === "box";
  const k = kernel(o.shape);
  // kulička na 15° vně kružnice ramene: nejmenší vzdálenost koulí = gapMm (v půlce prvního kroku); u krychlí (bez natočení)
  // kostka vně oblouku (jezdec po oblouku bez natočení – přímá dráha posuvu nejde)
  const pose = (t: number) => ({ rameno: box ? { ...at(90 * t), rotation: [0, 0, 0] as Vec3 } : at(90 * t) });
  const obst = box ? { ...at(15, R + 2 + gapMm), rotation: [0, 0, 0] as Vec3 } : at(15, R + 2 + gapMm);
  const doc: CadDoc = { ...emptyDoc("Rameno"), kind: "assembly", components: [comp("kulicka", obst), comp("rameno", pose(0).rameno)], motion: { motors: [], duration: 1, steps: n, collisions: true, ...(clearance ? { clearance } : {}) } } as CadDoc;
  const env: ClearanceEnv = { clearance: k.clearance, collide: k.collide };
  const motion = doc.motion!;
  const tr = clearanceTracker(doc, motion, env, { collisions: true, steps: n, ...(o.prefilter === false ? { prefilter: false } : {}) })!;
  const steps: MotionStep[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const row: MotionStep = { i, t, motors: [t], place: pose(t), conflicts: [], clashes: [...(await k.collide({ ...doc, components: doc.components!.map((c) => ({ ...c, placement: pose(t)[c.id as "rameno"] ?? c.placement })) }))] };
    const poseAt: PoseAt = (tm) => ({ place: pose(tm), motors: [tm], t: tm });
    await tr.step(row, steps[steps.length - 1] ?? null, poseAt);
    steps.push(row);
  }
  const res = tr.finish({ steps, comps: [], motors: [], collision: null, collisionsChecked: true, conflictSteps: 0 } as unknown as MotionResult);
  return { res, doc, calls: k.calls };
}

describe("Q-P1 – mez zjemnění spojité kontroly v nastavení studie, předběžný test obálek", () => {
  it("repro: vůle 0,02 mm při natáčení – pevná mez hloubka 6 (dřívější výchozí) nestačí, hlášení radí vyšší mez s použitými hodnotami", async () => {
    // w24r11 (RES10-XD-SPOJITE): bez pevné meze zjemňuje automaticky podle meze posunu – dokáže celé (dřívější výchozí stav
    // hloubka 6 / 64 mezipoloh je teď pevná mez zadaná výslovně)
    const auto = await study(0.02, undefined);
    expect(auto.res.sweep!.mode, sweepLabel(auto.res)).toBe("continuous");
    expect(auto.res.sweep!.limits).toBeUndefined();
    const { res, doc } = await study(0.02, { depth: 6 });
    expect(res.sweep!.mode).toBe("partial");
    expect(res.sweep!.limits).toEqual({ depth: 6, budget: 64 });
    expect(res.between ?? []).toEqual([]);
    const code = clearanceCodes(res, doc).find((c) => c.code === "clash.uncertain")!;
    expect(code.text).toMatch(/nebo vyšší mez zjemnění \(nyní hloubka 6, mezipolohy 64\)/);
  });

  it("vyšší mez v nastavení studie (hloubka 14, mezipolohy 2000) → spojitě dokázáno celé, bez kolize", async () => {
    const { res } = await study(0.02, { depth: 14, budget: 2000 });
    expect(res.sweep!.mode, sweepLabel(res)).toBe("continuous");
    expect(res.sweep!.unproven).toBe(0);
    expect(res.sweep!.limits).toBeUndefined();
    expect(res.between ?? []).toEqual([]);
    expect(sweepLabel(res)).toMatch(/^kontrolováno spojitě i mezi polohami/);
    // skutečný průchod (kulička na dráze) se s vyšší mezí dál najde
    const hit = await study(-0.5, { depth: 14, budget: 2000 });
    expect(hit.res.between?.length).toBe(1);
    expect([hit.res.between![0].k0, hit.res.between![0].k1]).toEqual([0, 1]);
  });

  it("předběžný test obálek (jezdec po oblouku kolem kostky): stejný výsledek, méně přesných výpočtů vzdálenosti v jádře", async () => {
    for (const [gap, cfg] of [[1, undefined], [0.5, { depth: 12, budget: 2000 }]] as const) {
      const on = await study(gap, cfg, { shape: "box" });
      const off = await study(gap, cfg, { shape: "box", prefilter: false });
      expect(on.res.sweep!.mode, String(gap)).toBe("continuous");
      expect(off.res.sweep!.mode).toBe("continuous");
      expect(on.res.sweep!.refined).toBe(off.res.sweep!.refined);
      expect(on.res.sweep!.bounded).toBe(off.res.sweep!.bounded);
      expect(on.res.between ?? []).toEqual(off.res.between ?? []);
      expect(on.res.sweep!.boxed ?? 0).toBeGreaterThan(0);
      expect(on.calls.dist, String(gap)).toBeLessThan(off.calls.dist);
    }
  });

  it("neplatná mez v uloženém nastavení = výchozí (nepočítá se se zadanou), text a skript", async () => {
    // neplatná hloubka s platnými mezipolohami = pevná mez s výchozí hloubkou 6; jen neplatná hloubka = automaticky (w24r11)
    const { res } = await study(0.02, { depth: 0.5 as unknown as number, budget: 64 });
    expect(res.sweep!.limits?.depth).toBe(6);
    const auto = await study(0.02, { depth: 0.5 as unknown as number });
    expect(auto.res.sweep!.mode).toBe("continuous");
    const parse = (t: string) => parseClearanceText(new AsmCursor(asmTokens(t).slice(1)));
    expect(parse("pohyb vůle zjemnit hloubka 10 mezipolohy 500")).toEqual({ k: "set", refine: true, depth: 10, budget: 500 });
    expect(parse("motion clearance refine depth 12 budget 800")).toEqual({ k: "set", refine: true, depth: 12, budget: 800 });
    expect(parse("bewegung spiel verfeinern tiefe 8 zwischenlagen 300")).toEqual({ k: "set", refine: true, depth: 8, budget: 300 });
    expect(() => parse("pohyb vůle hloubka 30")).toThrow(/celé číslo 1 až 20/);
    expect(() => parse("pohyb vůle mezipolohy 2,5")).toThrow(/celé číslo 16 až 20000/);
    const d: CadDoc = { ...emptyDoc("S"), kind: "assembly", components: [], motion: { motors: [], duration: 1, steps: 3, collisions: true, clearance: { refine: false, depth: 10, budget: 500 } } } as CadDoc;
    expect(clearanceScript(d, 0, () => null).lines).toEqual(["pohyb vůle bez zjemnění", "pohyb vůle hloubka 10 mezipolohy 500"]);
    expect(clearanceSettingsText(d, { depth: 10 }, true)).toMatch(/mez zjemnění: hloubka 10, mezipolohy výchozí/);
  });
});

describe("R14 – mez zjemnění v návodu pro AI a v nápovědě CLI", () => {
  it("pohyb vůle zjemnit hloubka N mezipolohy M (cs / en / de)", async () => {
    const { AGENT_GUIDE } = await import("../agent-guide");
    const { AGENT_COMMANDS } = await import("../agent");
    const help = AGENT_COMMANDS.map((c) => `${c.cmd} ${c.en} ${c.de}`).join("\n");
    expect(AGENT_GUIDE).toContain("pohyb vůle zjemnit hloubka 12 mezipolohy 2000");
    for (const t of ["pohyb vůle zjemnit [hloubka 6] [mezipolohy 200]", "motion clearance refine [depth 6] [budget 200]", "bewegung spiel verfeinern [tiefe 6] [zwischenlagen 200]"]) expect(help, t).toContain(t);
  });
});
