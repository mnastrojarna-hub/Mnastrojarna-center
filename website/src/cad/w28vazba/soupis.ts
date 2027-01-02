/**
 * ZV28-01: soupis chyb a dlouhých prací – co hláška říká o místě a o velikosti. Radu (proč a co s tím) drží code-advice.ts,
 * tady je jen KDE a O KOLIK. Nový kód ✗ / ⚠, který sem nikdo nezapsal, neprojde překladem typů (`Missing`) ani zkouškou.
 */
import { CODES, type Code } from "../engine/codes";

/** kde je chyba: bod v modelu, bod na listu, prvek stromu, dvojice / díl sestavy, vazba nebo motor, list, řádek skriptu, soubor nebo odkaz, celý běh */
export type Place = "model" | "sheet-xy" | "feature" | "part" | "mate" | "sheet" | "line" | "file" | "run";
export type Row = { where: Place; /** o kolik: hodnota je ve větě, v datech záznamu, nebo nemá smysl */ amount: "text" | "data" | "none" };

const g = <const C extends readonly Code[]>(where: Place, amount: Row["amount"], codes: C) => ({ where, amount, codes });
const GROUPS = [
  // bod v modelu, na který okno najede a CLI ho nakreslí (ukázat chybu)
  g("model", "data", ["clash.real", "feature.failed", "feature.warning", "motion.conflict", "motion.conflict-steps", "motion.invalid", "motion.proof-fail"]),
  g("sheet-xy", "data", ["drawing.overlap"]),
  g("feature", "text", ["hole.cbore-dropped", "hole.tap-diameter"]),
  g("feature", "none", ["thread.tip-tangent", "weld.unsupported", "weld.overhang", "thread.no-reach", "thread.wrong-side", "hole.start-inside", "thread.pitch-nonstandard", "feature.unverified", "check.hole-missing", "functional.lost", "dim.change-mismatch"]),
  g("part", "text", ["clash.clearance", "motion.process-pierced", "asm.faces-truncated", "material.density-assumed", "material.class-conflict", "motion.left-envelope", "asm.unsolved"]),
  g("part", "none", ["clash.undetermined", "geom.exact-invalid", "solid.invalid", "check.invalid", "asm.face-missing", "asm.empty-part", "asm.weld-invalid", "asm.instance-duplicate", "motion.undetermined", "motion.unsupported", "motion.process-miss", "motion.process-between", "motion.process-failed", "spring.material-mismatch", "supply.mismatch", "supply.incomplete", "bom.make-incomplete", "compare.mismatch"]),
  g("mate", "text", ["motion.motor-limit", "motion.phase-unreached", "motion.start-jump", "motion.motor-short", "motion.gap-negative", "motion.duration-extended", "motion.end-unused", "mate.gear-sense", "chain.check"]),
  g("mate", "none", ["mate.lost", "mate.conflict", "mate.in-conflict", "motion.motor-conflict", "spring.lost"]),
  g("sheet", "none", [
    "drawing.warning", "drawing.bom-overflow", "drawing.dims-incomplete", "drawing.detail-without-dims", "drawing.dia-concentric", "drawing.asm-incomplete", "drawing.overview", "drawing.gear-table-missing", "drawing.arc-center", "drawing.dim-detached",
    "drawing.title-tolerances-missing", "drawing.dim-tol-unstructured", "drawing.dim-untoleranced-functional", "drawing.fit-nonstandard", "drawing.thread-class-missing", "drawing.notes-limit", "drawing.note-style", "drawing.note-title-data", "drawing.notes-sheet",
    "drawing.leaders-limit", "drawing.note-not-model", "drawing.note-free-leader", "drawing.title-conflict", "drawing.notes-loaded", "drawing.sheet-empty", "drawing.sheet-duplicate", "drawing.pmi-lost", "drawing.pmi-unplaced", "drawing.pmi-range", "drawing.outdated",
    "drawing.ref-unverified", "drawing.dim-aux-functional", "drawing.dim-chain-closed", "drawing.fill-repeat", "drawing.dim-chain-conflict", "drawing.dim-duplicate", "drawing.output-mismatch", "drawing.section-miss", "drawing.section-legacy", "drawing.tolerance-missing",
    "drawing.stale", "drawing.link-detached", "drawing.output-working", "draft.dim-angle-rounded", "draft.radius-label", "draft.manual-drawing", "draft.manual-purpose", "draft.outdated", "draft.text-too-small", "draft.plot-space-mismatch", "mbd.incomplete", "out.pmi-missing",
    "dim.estimate-consent", "dim.unjustified", "handover.qr-mismatch",
  ]),
  // výpočet řekne veličinu a mez ve větě
  g("run", "text", [
    "strength.overload", "strength.fatigue", "strength.mesh", "flow.fail", "belt.fail", "heat.fail", "couple.fail", "tunnel.fail", "flow.channel-fail", "hydro.fail", "pneu.fail", "flight.fail", "system.fail", "wingload.fail", "airframe.fail", "print.fail", "turbo.fail", "circuit.fail",
    "clash.uncertain", "clash.incomplete", "clash.stale", "motion.step-coarse", "motion.energy-drift", "run.timeout", "run.memory", "asm.depth",
  ]),
  g("line", "text", ["param.clamped", "share.days-clamped", "share.long-link", "share.days-unlimited", "out.too-big", "tab.settle-timeout"]),
  g("line", "none", [
    "parse.error", "parse.unknown", "parse.unused", "parse.coord-missing", "parse.axis", "parse.conflict", "op.failed", "build.failed", "run.crash", "run.interrupted", "run.cancelled", "run.cancelled-partial", "host.app-only", "host.fonts", "history.empty", "name.renamed",
    "tab.empty-replaced", "hole.depth-default", "hole.conflict", "hole.no-surface", "select.fallback", "select.ambiguous", "insert.name-ignored", "asm.stale-copy", "geom.volume-failed", "motion.stale", "strength.no-limit", "calc.openings", "calc.stale", "material.not-used", "couple.input",
    "drawing.default-sheet", "share.fallback-link", "share.picked", "job.active", "job.end-agent", "job.script-repeated", "job.none", "cloud.failed", "msg.error", "msg.warn",
  ]),
  g("file", "none", [
    "file.missing", "out.path", "out.empty", "out.no-body", "out.not-built", "out.rolled-back", "out.check-failed", "out.reload-invalid", "out.no-solid", "out.free-surfaces", "out.unsupported", "out.lost-imports", "out.edited", "outputs.update-failed", "bypass.suspected",
    "motion.video-format", "motion.video-failed", "share.rejected", "share.restricted", "share.link-broken", "share.link-unverified", "share.store-unavailable", "share.stale", "reference.mismatch", "reference.source-conflict",
    "reference.unverified", "reference.unsupported", "origin.imported", "origin.unverified", "origin.mismatch", "origin.not-latest", "handover.agent-text", "handover.forbidden-phrase", "handover.false-claim", "handover.pending", "handover.unsourced", "handover.blocked",
    "handover.brief-mismatch", "kit.brief-changed",
  ]),
] as const;

type ErrCode = Extract<(typeof CODES)[number], { level: "error" | "warn" }>["code"];
type Missing = Exclude<ErrCode, (typeof GROUPS)[number]["codes"][number]>;
/** nový kód bez místa: překladač vypíše jeho jméno */
const complete: [Missing] extends [never] ? true : Missing = true;
void complete;

/** kód → kde a o kolik (jen ✗ a ⚠) */
export const PLACES: ReadonlyMap<string, Row> = new Map(GROUPS.flatMap((x) => x.codes.map((c) => [c, { where: x.where, amount: x.amount }] as const)));
export const errorCodes = (): string[] => CODES.filter((c) => c.level === "error" || c.level === "warn").map((c) => c.code);
/** kódy zapsané dvakrát (soupis by si odporoval) */
export const doubled = (): string[] => {
  const all = GROUPS.flatMap((x) => x.codes as readonly string[]);
  return all.filter((c, i) => all.indexOf(c) !== i);
};
