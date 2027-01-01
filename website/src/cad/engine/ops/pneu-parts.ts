/** `pneumatika přípojky | spojit | hadice` (vlna 28, PN28-04) – díly pneumatiky v sestavě spojené přípojkami. */
import { findComp, parseAsmText } from "../../agent-asm";
import { instanceRef, partComponent } from "../../assembly";
import { tr } from "../../i18n";
import { HOSES } from "../../library/pneu-tables";
import { familyById, libraryNote, makeStandard, withDefaults, type Family, type Values } from "../../library";
import { fmt } from "../../library/util";
import type { AsmComponent, CadDoc } from "../../types";
import { hoseGap, layHose, minRadius, rerouteHoses } from "../../w28pneudily/hose";
import { compPorts, findPort, inWorld, joinParts, mustBeFree, occupant, portText, type WorldPort } from "../../w28pneudily/join";
import type { Side } from "../../w28pneudily/parse";
import { makeAsmEnv } from "../asm-env";
import { docKeyOf, runOf } from "../run-doc";
import { asmOp } from "./asm";
import { asmHooks, coded, say, type OpCtx, type OpHandler } from "./util";

const GROUP = "Normálie";
/** komponenta z dílu knihovny */
const comp = (d: CadDoc, at: [number, number, number] = [0, 0, 0], extra: Partial<AsmComponent> = {}): AsmComponent => partComponent(d, { position: at }, { group: GROUP, number: d.props?.number, color: d.color ?? "#b9c2cc", ...extra });
const asmLine = async (ctx: OpCtx, line: string) => {
  const cmd = parseAsmText("assembly", line);
  if (!cmd) throw new Error(line);
  await asmOp({ k: "asm", cmd, line: ctx.line }, ctx);
};
const assembly = (ctx: OpCtx) => {
  const r = runOf(ctx);
  if (r.doc.kind !== "assembly") throw new Error(tr("přípojky se spojují v sestavě – díly do ní vložte příkazem normálie"));
  return r;
};
const put = (ctx: OpCtx, doc: CadDoc) => {
  const r = runOf(ctx);
  r.doc = doc;
  r.changed = true;
};
/** Díly posunuté od posledního přepočtu nejdřív dosednou na své vazby – jinak by hadice vedla na místo, kde díl nezůstane. */
const settled = async (ctx: OpCtx): Promise<CadDoc> => {
  const { doc } = assembly(ctx);
  if (!doc.mates?.length) return doc;
  const { solveAsm } = await import("../../asm-agent");
  const s = await solveAsm(doc, makeAsmEnv(ctx.ws, ctx.host.kernel, { stack: [...ctx.ws.asm.stack], docKey: docKeyOf(ctx), ...asmHooks(ctx) }));
  return s.moved.length && !s.conflict ? s.doc : doc;
};
/** číslo komponenty pro příkaz sestavy */
const ref = (doc: CadDoc, id: string): string => `#${(doc.components ?? []).findIndex((c) => c.id === id) + 1}`;

/** Válec v sestavě: těleso a pístnice s vazbami, takže se pístnice vysouvá o zdvih (PN28-01). */
export async function insertSlide(ctx: OpCtx, f: Family, v: Values, at: [number, number, number]): Promise<string | null> {
  const s = f.slide?.(v);
  if (!s) return null;
  const r = runOf(ctx);
  const noted = (d: CadDoc): CadDoc => ({ ...d, supply: { kind: "buy" }, ...(f.simple ? { props: { ...(d.props ?? {}), note: libraryNote(f.simple) } } : {}) });
  const body = comp(noted(s.fixed), at);
  const rod = comp(noted(s.moving), [at[0], at[1], at[2] + s.out], { inside: body.id });
  put(ctx, { ...r.doc, components: [...(r.doc.components ?? []), body, rod] });
  const [a, b, d] = [ref(r.doc, rod.id), ref(r.doc, body.id), fmt(2 * s.radius)];
  await asmLine(ctx, `sestava vazba souosost "${a}" válcová Ø${d} "${b}" válcová Ø${d}`);
  await asmLine(ctx, `sestava vazba mez vzdálenosti "${a}" +Z "${b}" +Z min ${fmt(s.min)} max ${fmt(s.max)} obráceně název "${tr("Zdvih válce")}"`);
  return body.name;
}
async function join(ctx: OpCtx, sa: Side, sb: Side, turn: number, gap?: number): Promise<void> {
  const r = assembly(ctx);
  const j = joinParts(r.doc, sa, sb, turn, gap);
  put(ctx, j.doc);
  await asmLine(ctx, `sestava vazba zámek "${ref(r.doc, j.a.comp.id)}" "${ref(r.doc, j.b.comp.id)}"`);
  say(ctx, tr("✓ spojeno: {0} {1} – {2} {3}", j.a.comp.name, j.a.label, j.b.comp.name, j.b.label) + (j.gap ? ` · ${tr("mezera {0} mm", fmt(j.gap))}` : ""));
}
function redo(ctx: OpCtx, always: boolean): void {
  const r = runOf(ctx);
  if (!(r.doc.components ?? []).some((c) => c.hose)) {
    if (always) throw new Error(tr("v sestavě není hadice mezi přípojkami"));
    return;
  }
  const n = rerouteHoses(r.doc);
  if (n.done.length) put(ctx, n.doc);
  for (const d of n.done) say(ctx, tr("✓ hadice vedena znovu: {0}", d));
  for (const f of n.failed) coded(ctx, "pneu.hose", { args: [`${f.name}: ${f.why}`] });
  if (always && !n.done.length && !n.failed.length) say(ctx, tr("✓ hadice sedí na přípojkách, nic se neměnilo"));
}
/** do závitu se samo našroubuje nástrčné šroubení; hadice pak vede z něj */
async function fitted(ctx: OpCtx, p: WorldPort, d: number): Promise<Side> {
  const r = runOf(ctx);
  const direct = { comp: ref(r.doc, p.comp.id), port: p.id };
  // šroubení tu už je: hadice povede z něj
  const there = occupant(r.doc, p);
  const open = there && compPorts(there.comp).filter((q) => q.join === `tube ${d}` && q.sex === "f").map((q) => inWorld(there.comp, q)).find((q) => !occupant(r.doc, q));
  if (open) return { comp: ref(r.doc, there.comp.id), port: open.id };
  mustBeFree(r.doc, p);
  if (p.join.startsWith("tube ") || p.sex !== "f") return direct;
  const fam = familyById("pushfit")!;
  const has = (k: string, v: string) => fam.params.some((q) => q.key === k && q.kind === "enum" && q.options.some((o) => o.v === v));
  if (!has("thread", p.join) || !has("tube", String(d))) return direct;
  const fit = comp(makeStandard(fam, withDefaults(fam, { tube: String(d), thread: p.join })));
  put(ctx, { ...r.doc, components: [...(r.doc.components ?? []), fit] });
  const own = compPorts(fit);
  const me = ref(r.doc, fit.id);
  await join(ctx, { comp: me, port: own.find((x) => x.join === p.join)!.id }, direct, 0);
  return { comp: me, port: own.find((x) => x.join.startsWith("tube "))!.id };
}
export const pneuPartOp: OpHandler<"pneuPart"> = async (op, ctx) => {
  const { cmd } = op;
  const r = assembly(ctx);
  const now = await settled(ctx);
  if (cmd.k === "ports") {
    const list = (now.components ?? []).filter((c) => compPorts(c).length);
    const only = cmd.comp ? [findComp(now, cmd.comp)] : list;
    const none = only.find((c) => !compPorts(c).length);
    if (none) throw new Error(tr("„{0}“ nemá přípojky – spojit jdou díly pneumatiky z knihovny", none.name));
    if (!only.length) throw new Error(tr("v sestavě není díl s přípojkami – vložte ho příkazem normálie"));
    say(ctx, ...only.map((c) => `• ${instanceRef(now, c)} ${c.name}: ${compPorts(c).map(portText).join(" | ")}`));
    for (const c of only) {
      const gap = c.hose ? hoseGap(now, c) : 0;
      if (gap === null) coded(ctx, "pneu.hose", { args: [tr("{0}: díl, ke kterému vedla, v sestavě není", c.name)] });
      else if (gap > 1e-4) coded(ctx, "pneu.hose", { args: [tr("{0}: konec nesedí na přípojce – díly se pohnuly, použijte pneumatika hadice obnovit", c.name)] });
    }
    return;
  }
  if (now !== r.doc) put(ctx, now);
  if (cmd.k === "reroute") return redo(ctx, true);
  if (cmd.k === "join") {
    await join(ctx, cmd.a, cmd.b, cmd.turn, cmd.gap);
    return redo(ctx, false);
  }
  if (!HOSES[cmd.d]) throw new Error(tr("hadici Ø{0} knihovna nemá – má {1}", fmt(cmd.d), Object.keys(HOSES).join(", ")));
  const ends = [findPort(r.doc, cmd.a), findPort(r.doc, cmd.b)];
  if (ends[0].comp.id === ends[1].comp.id && ends[0].id === ends[1].id) throw new Error(tr("hadice musí vést mezi dvěma různými přípojkami"));
  const need = minRadius(cmd.d);
  if (cmd.radius && cmd.radius < need) coded(ctx, "pneu.hose", { args: [tr("poloměr ohybu {0} mm je menší než obvyklý nejmenší {1} mm pro hadici Ø{2} – může se zlomit", fmt(cmd.radius), fmt(need), cmd.d)] });
  const before = { doc: r.doc, changed: r.changed };
  try {
    const sides = [await fitted(ctx, ends[0], cmd.d), await fitted(ctx, ends[1], cmd.d)];
    const [a, b] = sides.map((s) => findPort(r.doc, s));
    const radius = cmd.radius ?? need;
    const n = layHose(a, b, cmd.d, radius, cmd.via);
    const c = comp(n.doc, n.at, { fixed: true, hose: { a: { comp: a.comp.id, port: a.id }, b: { comp: b.comp.id, port: b.id }, d: cmd.d, radius, via: cmd.via } });
    put(ctx, { ...r.doc, components: [...(r.doc.components ?? []), c] });
    say(ctx, tr("✓ {0}: {1} → {2}, {3} ohybů s poloměrem {4} mm", n.doc.name, a.comp.name, b.comp.name, n.route.path.bends, fmt(n.route.radius)));
  } catch (e) {
    // šroubení bez hadice v sestavě nenechávat
    [r.doc, r.changed] = [before.doc, before.changed];
    throw e;
  }
};
