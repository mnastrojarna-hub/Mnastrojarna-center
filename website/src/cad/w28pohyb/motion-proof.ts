/**
 * KT28-13: doklad pohybové studie. Spočítaný pohyb ještě není správný pohyb – teprve zadané kritérium (zdvih nebo natočení dílu)
 * říká, co má vyjít. Ověření studii přepočítá i s polovičním krokem a zapíše čísla: dosažený zdvih, největší chybu vazeb, shodu
 * s jemnějším krokem a u dynamiky změnu energie. Doklad platí jen pro stav sestavy, ze kterého vznikl (otisk studie).
 */
import { fmt, findComp } from "../agent-asm";
import type { AsmEnv, AsmResult } from "../asm-agent";
import { geoProvider } from "../asm-agent";
import { motionRun, studyDoc } from "../asm-agent-kin";
import { tr } from "../i18n";
import { kinCtx, mateLost, memoGeo } from "../mates";
import { poseOf } from "../mates-kin";
import { rotationAngleDeg, type MotionResult } from "../motion";
import { motionStoreOf, motionVerdict } from "../motion-cache";
import { mateDev, mateName } from "../motion-quasi";
import type { CadDoc, MotionCheck, MotionProof, MotionStudy, Vec3 } from "../types";
import { chainLinks } from "./chain-follow";
import type { MotionCheckCmd } from "./motion-check-cmd";
import { physicsOf, proofSig } from "./verdict-parts";

/** dovolená chyba vazeb v kroku [mm nebo °] */
const MATE_TOL = 0.01;
/** dovolený rozdíl proti polovičnímu kroku: 1 % zdvihu, nejméně 0,02 mm */
const stepTol = (travel: number) => Math.max(0.02, travel * 0.01);

const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** zdvih dílu = vzdálenost krajních poloh jeho počátku (i když studie začíná uprostřed zdvihu) */
export function strokeOf(res: Pick<MotionResult, "steps">, id: string): number {
  const p = res.steps.map((s) => s.place[id]?.position).filter((x): x is Vec3 => !!x);
  const far = (from: Vec3) => p.reduce((m, x) => (dist(from, x) > dist(from, m) ? x : m), from);
  if (!p.length) return 0;
  const a = far(p[0]);
  return dist(a, far(a));
}
/** celkové natočení dílu [°] – součet po krocích, u velkých kroků přes mezikroky řešiče */
export function turnOf(res: Pick<MotionResult, "steps">, id: string): number {
  let sum = 0;
  for (let k = 1; k < res.steps.length; k++) {
    const [a, b] = [res.steps[k - 1].place[id], res.steps[k].place[id]];
    if (a && b) sum += res.steps[k].turned ? (res.steps[k].turned![id] ?? 0) : rotationAngleDeg(a.rotation, b.rotation);
  }
  return sum;
}

/** největší odchylka vazeb ve všech krocích; vazby zapínané fázemi se neposuzují */
function mateError(res: MotionResult, doc: CadDoc, env: AsmEnv): MotionProof["mate"] {
  const geo = memoGeo(geoProvider(doc, env));
  const phased = new Set((doc.motion?.phases ?? []).flatMap((p) => [...(p.enable ?? []), ...(p.suppress ?? [])]));
  const big = new Set(res.steps.flatMap((s) => Object.entries(s.turned ?? {}).filter(([, v]) => v > 170).map(([id]) => id)));
  const mates = (res.mates ?? doc.mates ?? []).filter((m) => !m.suppressed && !mateLost(m) && m.type !== "fixed" && !phased.has(m.id) && !(["gear", "rack", "screw", "universal"].includes(m.type) && (big.has(m.a.compId) || big.has(m.b.compId))));
  const name = (id: string) => doc.components?.find((c) => c.id === id)?.name ?? id;
  const last = new Map<string, number>();
  const base = new Map((doc.components ?? []).map((c) => [c.id, c.placement]));
  let worst: MotionProof["mate"] = { dev: 0, unit: "mm", name: "" };
  for (const s of res.steps) {
    const poses = new Map([...base].map(([id, pl]) => [id, poseOf(s.place[id] ?? pl)]));
    const seen = new Map<string, number>();
    const ctx = kinCtx(poses, geo, (k, d) => {
      const p = last.get(k) ?? 0;
      const v = d - 2 * Math.PI * Math.round((d - p) / (2 * Math.PI));
      seen.set(k, v);
      return v;
    });
    for (const m0 of mates) {
      // vazba s motorem: její hodnotu v kroku určuje motor, ne dokument (víc motorů na vazbě nebo motor na mezi se neposuzuje)
      const mine = res.motors.map((x, i) => ({ x, i })).filter(({ x }) => x.mate === m0.id);
      let m = m0;
      if (mine.length && ["distance", "angle", "slot", "path"].includes(m0.type)) {
        const i = mine[0].i;
        if (mine.length > 1 || s.status || !res.motorInfo?.[i]?.abs || !Number.isFinite(s.motors[i])) continue;
        m = { ...m0, value: s.motors[i] };
      }
      const d = mateDev(m, ctx, "");
      if (Number.isFinite(d.dev) && Math.abs(d.dev) > Math.abs(worst.dev)) worst = { dev: Math.abs(d.dev), unit: d.unit, name: mateName(m, name) };
    }
    for (const [k, v] of seen) last.set(k, v);
  }
  return worst;
}

/** studie s polovičním krokem: u kinematiky dvakrát víc kroků, u dynamiky poloviční krok výpočtu */
const finer = (s: MotionStudy): MotionStudy => {
  const { collisions: _c, process: _p, ...rest } = s;
  void [_c, _p];
  return s.mode === "dynamic" ? { ...rest, dyn: { ...(s.dyn ?? { dt: 0.0005 }), dt: (s.dyn?.dt ?? 0.0005) / 2 } } : { ...rest, steps: Math.min(2000, s.steps * 2) };
};

export async function proveMotion(d: CadDoc, env: AsmEnv): Promise<MotionProof> {
  const res = await motionRun(d, env);
  // vedlejší výpočet do vlastního úložiště – výsledek studie v panelu zůstává
  const fine = await motionRun({ ...d, motion: finer(d.motion!) }, { ...env, motion: { key: "overeni", store: motionStoreOf({}) }, onMotionStep: undefined });
  const doc = await studyDoc(d, env);
  const links = chainLinks(d);
  const at = new Map(fine.steps.map((s) => [s.t.toFixed(6), s]));
  let diff = 0;
  let where = "";
  let travel = 0;
  let same = 0;
  for (const c of res.comps) if (!links.has(c.id)) travel = Math.max(travel, strokeOf(res, c.id));
  for (const s of res.steps) {
    const f = at.get(s.t.toFixed(6));
    if (!f) continue;
    same++;
    for (const c of res.comps) {
      if (links.has(c.id) || !s.place[c.id] || !f.place[c.id]) continue;
      const v = dist(s.place[c.id].position, f.place[c.id].position);
      if (v > diff) [diff, where] = [v, c.name];
    }
  }
  const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
  const checks = (d.motion!.check ?? []).map((k) => {
    const got = k.kind === "stroke" ? strokeOf(res, k.comp) : turnOf(res, k.comp);
    return { ...k, name: d.components?.find((c) => c.id === k.comp)?.name ?? "?", got: r6(got), ok: Math.abs(got - k.value) <= k.tol + 1e-9 };
  });
  const mate = mateError(res, doc, env);
  const energy = (res as { dynamic?: { energy?: { drift: number | null } } }).dynamic?.energy?.drift ?? null;
  const tol = stepTol(travel);
  const v = motionVerdict(res, d).state;
  const bad = v === "conflict" || v === "clash" || mate.dev > MATE_TOL || !same || diff > tol || (energy !== null && energy > 0.05) || checks.some((c) => !c.ok);
  return { sig: proofSig(d), state: bad ? "fail" : checks.length ? "ok" : "unchecked", verdict: v, checks, mate: { ...mate, dev: r6(mate.dev) }, step: { diff: r6(diff), tol: r6(tol), comp: where, same }, ...(energy !== null ? { energy: r6(energy) } : {}) };
}

const u = (k: MotionCheck["kind"]) => (k === "stroke" ? " mm" : "°");
export function checkLines(d: CadDoc): string[] {
  const list = d.motion?.check ?? [];
  if (!list.length) return [tr("Kritérium pohybu: žádné – výsledek je NEOVĚŘENÝ; zadej, co má vyjít: pohyb kritérium \"díl\" zdvih 30 ±0,1 | natočení 360")];
  return list.map((c, i) => tr("Kritérium {0}: „{1}“ {2} {3} ±{4}", i + 1, d.components?.find((x) => x.id === c.comp)?.name ?? "?", tr(c.kind === "stroke" ? "zdvih" : "natočení"), `${fmt(c.value)}${u(c.kind)}`, fmt(c.tol)));
}
export function proofLines(d: CadDoc): string[] {
  const p = d.motion?.proof;
  const phys = physicsOf(d);
  if (!p) return phys === "none" ? [] : [tr("Pohyb: NEOVĚŘENO – pohyb ověřit")];
  if (p.sig !== proofSig(d)) return [tr("Pohyb: NEOVĚŘENO – sestava nebo studie se od ověření změnila; pohyb ověřit")];
  const mark = (ok: boolean) => (ok ? "✓" : "⚠");
  return [
    phys === "ok" ? tr("✓ Pohyb OVĚŘEN podle zadaného kritéria") : phys === "fail" ? tr("⚠ Pohyb NEVYHOVUJE") : tr("Pohyb: NEOVĚŘENO – chybí kritérium, čísla níže jen popisují výpočet"),
    ...p.checks.map((c) => ` ${mark(c.ok)} ${tr("„{0}“ {1} {2} (má být {3} ±{4})", c.name, tr(c.kind === "stroke" ? "zdvih" : "natočení"), `${fmt(c.got)}${u(c.kind)}`, `${fmt(c.value)}${u(c.kind)}`, fmt(c.tol))}`),
    ` ${mark(p.mate.dev <= MATE_TOL)} ${p.mate.dev <= 1e-6 ? tr("chyba vazeb 0") : tr("největší chyba vazeb {0} ({1})", `${fmt(p.mate.dev, 4)}${p.mate.unit === "°" ? "°" : " mm"}`, p.mate.name)}`,
    ` ${mark(p.step.same > 0 && p.step.diff <= p.step.tol)} ${tr("rozdíl proti polovičnímu kroku {0} mm (dovoleno {1} mm)", fmt(p.step.diff, 4), fmt(p.step.tol, 3))}${p.step.comp ? ` – „${p.step.comp}“` : ""}`,
    ...(p.energy !== undefined ? [` ${mark(p.energy <= 0.05)} ${tr("změna energie {0} %", fmt(p.energy * 100, 2))}`] : []),
    ...(p.verdict === "conflict" ? [` ⚠ ${tr("v některém kroku nejsou splněné vazby")}`] : p.verdict === "clash" ? [` ⚠ ${tr("v některém kroku se díly protínají")}`] : []),
  ];
}
export function proofKv(d: CadDoc): string {
  const p = d.motion?.proof;
  const phys = physicsOf(d);
  if (!p || p.sig !== proofSig(d)) return `motion.proof physics=${phys} criteria=${d.motion?.check?.length ?? 0}`;
  return `motion.proof physics=${phys} criteria=${p.checks.length} met=${p.checks.filter((c) => c.ok).length} got=${p.checks.map((c) => `${c.got}${c.kind === "stroke" ? "mm" : "deg"}`).join(",") || "-"} mate.err=${p.mate.dev}${p.mate.unit === "°" ? "deg" : "mm"} step.diff=${p.step.diff}mm step.tol=${p.step.tol}mm${p.energy !== undefined ? ` energy=${p.energy}` : ""} state=${p.verdict}`;
}
export const proofCodes = (d: CadDoc): NonNullable<AsmResult["codes"]> => (physicsOf(d) === "fail" ? [{ code: "motion.proof-fail", args: [proofLines(d).filter((l) => /^ ⚠/.test(l)).map((l) => l.slice(3)).join("; ")] }] : []);

export async function applyMotionCheck(d: CadDoc, cmd: MotionCheckCmd, env: AsmEnv): Promise<AsmResult> {
  const motion = d.motion;
  if (!motion || !(motion.motors.length || motion.mode === "dynamic")) throw new Error(tr("sestava nemá pohybovou studii – nejdřív motor: pohyb motor rotační \"Klika\" 0..360"));
  const end = (doc: CadDoc, log: string[], changed: boolean): AsmResult => {
    const codes = cmd.k === "prove" ? proofCodes(doc) : [];
    return { doc, log, changed, kv: proofKv(doc), ...(codes.length ? { codes } : {}) };
  };
  if (cmd.k === "list") return end(d, [...checkLines(d), ...proofLines(d)], false);
  if (cmd.k === "prove") {
    const doc = { ...d, motion: { ...motion, proof: await proveMotion(d, env) } };
    return end(doc, [...proofLines(doc), ...(motion.check?.length ? [] : checkLines(doc))], true);
  }
  const { proof: _p, check, ...rest } = motion; // jiné kritérium = starý doklad neplatí
  void _p;
  let list = check ?? [];
  if (cmd.k === "remove") {
    if (cmd.no !== undefined && !list[cmd.no - 1]) throw new Error(tr("kritérium číslo {0} ve studii není", cmd.no));
    list = cmd.no === undefined ? [] : list.filter((_, i) => i !== cmd.no! - 1);
  } else {
    const comp = findComp(d, cmd.comp).id;
    const one: MotionCheck = { comp, kind: cmd.kind, value: cmd.value, tol: cmd.tol ?? (cmd.kind === "stroke" ? 0.1 : 0.5) };
    list = [...list.filter((c) => !(c.comp === comp && c.kind === cmd.kind)), one];
  }
  const doc: CadDoc = { ...d, motion: { ...rest, ...(list.length ? { check: list } : {}) } };
  return end(doc, checkLines(doc), true);
}
