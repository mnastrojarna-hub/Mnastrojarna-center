/** Provedení příkazů bezvýkresové dokumentace (rozbor parse.ts): údaje u ploch, barvy podle tolerancí, barevná tabulka. */
import { sheetsWithGeneral } from "../w25g/title-general";
import { parseAgentText, selectFaces, type FaceLite } from "../agent";
import { threadByName } from "../defaults";
import { parseTolArg } from "../drawing-tolrules";
import { coded, say, type OpCtx } from "../engine/ops/util";
import { modelRev } from "../engine/result-key";
import { runOf } from "../engine/run-doc";
import { tr } from "../i18n";
import { loadSettings, saveSettings } from "../settings";
import { threadClassError } from "../thread-spec";
import type { CadDoc, FunctionalMark } from "../types";
import { quiet } from "../w28hlaseni/quiet";
import { ownOf } from "./follow";
import { findings, stops, type Finding } from "./check";
import { factsLine, inputLine, nFaces, tableTitle } from "./legend";
import { legendOf, paintStale } from "./paint";
import { fold, type FactInput, type MbdCmd, type MbdTarget, type OneTarget } from "./parse";
import { proposals, type Proposal } from "./propose";
import { factsOf, holeFaces, onSegment, paintOf, sameCylinder, threadText } from "./spec";
import { sheetsBehind } from "./sheet-state";
import { tableOf } from "./sig";
import { checkTable, dropRow, readTable, rowLabel, setRow, tableFile, template, type ColorTable } from "./table";

export type Geo = {
  faceGeom: (d: CadDoc, i: number) => Promise<FunctionalMark["geom"]>;
  printOf: (d: CadDoc, i: number) => Promise<FunctionalMark["print"] | null>;
  refind: (d: CadDoc) => Promise<{ doc: CadDoc; refound: number }>;
};
type Topo = { faces: FaceLite[]; bbox: Parameters<typeof selectFaces>[2] };
const listF = (l: readonly number[], max = 12) => l.slice(0, max).map((i) => `F${i + 1}`).join(", ") + (l.length > max ? " …" : "");
const nextId = (ms: readonly FunctionalMark[]) => {
  for (let n = 1; ; n++) if (!ms.some((m) => m.id === `f${n}`)) return `f${n}`;
};

export async function topoOf(ctx: OpCtx, d: CadDoc): Promise<Topo> {
  const t = await ctx.host.kernel.topology({ ...d, activeBody: undefined });
  if (!t) throw new Error(tr("žádné těleso – nejdřív vytvořte tvar (kvádr, vysunutí…)"));
  return { faces: t.faces, bbox: t.bbox };
}

/** strany dílu tak, jak jsou v pohledech (přední = −Y); horní a spodní zná selectFaces samo */
const SIDE_AXIS: Record<string, string> = Object.fromEntries((["+X pravá right rechts", "-X levá left links", "-Y přední front vorne", "+Y zadní back hinten"] as const).flatMap((l) => { const [a, ...w] = l.split(" "); return w.map((x) => [fold(x), a]); }));

/** „Ø40“ = všechny díry a čepy toho průměru; písmeno uložení (H7 / h6) vybere jen díry, nebo jen čepy */
function byDia(d: CadDoc, l: readonly MbdTarget[], topo: Topo, tol?: string): OneTarget[] {
  return l.flatMap((t) => {
    if (!("dia" in t)) return [t];
    const fit = /^[A-Za-z]/.test(tol ?? "") && !/^M\d/.test(tol!) ? /^[A-Z]/.test(tol!) : null;
    const cyl = topo.faces.filter((f) => f.cyl && !f.cyl.cone);
    const hit = cyl.filter((f) => Math.abs(2 * f.cyl!.r - t.dia) < 0.01);
    if (!hit.length) throw new Error(tr("průměr Ø{0} v dílu není – má Ø{1}", String(t.dia).replace(".", ","), [...new Set(cyl.map((f) => String(Math.round(2000 * f.cyl!.r) / 1000).replace(".", ",")))].join(", Ø") || "—"));
    const pick = fit === null ? hit : hit.filter((f) => !!f.cyl!.inner === fit);
    const seen = new Set<string | number>();
    // bez správného druhu ať odmítne `put` s vysvětlením H7 × h6
    return (pick.length ? pick : hit).flatMap((f) => {
      const x = resolve(d, { face: f.index }, topo);
      const key = x.hole ?? Math.min(...x.faces);
      return seen.has(key) ? [] : (seen.add(key), [{ face: f.index }]);
    });
  });
}

/** plochy cíle; `hole` = údaj patří prvku Díra (platí pro všechny jeho díry a přežije každou změnu modelu) */
function resolve(d: CadDoc, t: OneTarget, topo: Topo): { hole?: string; name: string; faces: number[] } {
  const holes = holeFaces(d, topo.faces);
  const ofHole = (id: string) => ({ hole: id, name: d.features.find((f) => f.id === id)!.name, faces: [...holes].filter(([, h]) => h.id === id).map(([i]) => i) });
  if ("face" in t) {
    if (!topo.faces.some((f) => f.index === t.face)) throw new Error(tr("plocha F{0} v dílu není – díl má F1 až F{1}", t.face + 1, topo.faces.length));
    const h = holes.get(t.face);
    return h ? ofHole(h.id) : { name: `F${t.face + 1}`, faces: sameCylinder(topo.faces, t.face) };
  }
  if ("side" in t) {
    const l = selectFaces([SIDE_AXIS[fold(t.side)] ?? t.side], topo.faces, topo.bbox);
    if (l.length !== 1) throw new Error(l.length ? tr("strana „{0}“ má víc ploch ({1}) – zadejte číslo plochy", t.side, listF(l)) : tr("strana „{0}“ nemá rovinnou plochu – zadejte číslo plochy", t.side));
    return { name: `F${l[0] + 1}`, faces: l };
  }
  const f = d.features.find((x) => fold(x.name) === fold(t.feature));
  if (!f) throw new Error(tr("prvek „{0}“ v dílu není – prvky: {1}", t.feature, d.features.filter((x) => x.type !== "sketch").map((x) => x.name).join(", ") || "—"));
  if (f.type === "hole") return ofHole(f.id);
  // prvek Válec: jeho plášť, pokud je v dílu jediný takový (podstavy jsou roviny, ty se zadávají stranou)
  if (f.type === "cylinder" && !f.suppressed) {
    const same = topo.faces.filter((x) => x.cyl && !x.cyl.cone && Math.abs(x.cyl.r - f.radius) < 0.005);
    // dva válce stejného průměru za sebou (osazený čep Ø20 k6 / Ø20 h6): plášť na úseku osy tohoto prvku
    const own = f.dirDef || f.positionRef ? [] : same.filter((x) => onSegment(x.cyl!, f.position, f.axis === "X" ? [1, 0, 0] : f.axis === "Y" ? [0, 1, 0] : [0, 0, 1], f.height));
    const l = own.length ? own : same;
    if (l.length && l.every((x) => sameCylinder(topo.faces, l[0].index).includes(x.index))) return { name: `F${l[0].index + 1}`, faces: l.map((x) => x.index) };
  }
  throw new Error(tr("prvek „{0}“ má víc ploch – klepněte na plochu nebo zadejte její číslo (F7)", f.name));
}

/** zapíše údaje na cíl; vrací nový dokument a hlášku */
export async function put(ctx: OpCtx, geo: Geo, d0: CadDoc, t: OneTarget, x0: FactInput, topo: Topo, by: FunctionalMark["by"]): Promise<{ doc: CadDoc; text: string }> {
  let d = d0;
  const at = resolve(d, t, topo);
  const face = topo.faces.find((f) => f.index === at.faces[0]);
  if (!at.faces.length || !face) throw new Error(tr("prvek „{0}“ nemá v nynějším modelu žádnou stěnu díry – je potlačený, nebo ho překryl jiný prvek", at.name));
  const hole = at.hole ? d.features.find((f) => f.id === at.hole && f.type === "hole") : undefined;
  // „M8“ je u závitové díry závit, u hladké uložení ISO 286 (pole M)
  const { tol: tol0, ...rest0 } = x0;
  const x: FactInput = tol0 && /^M\d/.test(tol0) && !x0.thread && hole?.type === "hole" && hole.kind === "tapped" ? { ...rest0, thread: tol0 } : x0;
  if (x.tol) {
    const nominal = face.cyl && !face.cyl.cone ? 2 * face.cyl.r : null;
    const z = /^[A-Za-z]/.test(x.tol);
    if (z && !nominal) throw new Error(tr("{0} není válcová plocha – uložení {1} patří k díře nebo čepu; vzdálenost roviny zapište úchylkou (±0,02)", at.name, x.tol));
    if (z && /^[A-Z]/.test(x.tol) !== !!face.cyl!.inner) throw new Error(face.cyl!.inner ? tr("{0} je díra – uložení díry má velké písmeno (H7), ne {1}", at.name, x.tol) : tr("{0} je čep – uložení čepu má malé písmeno (h6), ne {1}", at.name, x.tol));
    if (hole?.type === "hole" && hole.kind === "tapped") throw new Error(tr("{0} je závitová díra – toleranci závitu zapište třídou, např. {1}", at.name, threadText(hole)));
    parseTolArg(x.tol, nominal ?? 100);
  }
  // základnou je i osa válce – souosost a házení se jinak zapsat nedají
  if (x.datum && !face.planar && (!face.cyl || face.cyl.cone)) throw new Error(tr("základna {0}: plocha F{1} není rovinná ani válcová – základnou může být rovina nebo osa válce", x.datum, face.index + 1));
  if (x.seat && !face.planar) throw new Error(tr("{0} není rovinná plocha – dosedací plocha musí být rovina", at.name));
  // závit nese prvek modelu, ne druhý zápis vedle něj: údaj ho potvrdí nebo mu změní třídu
  if (x.thread) {
    if (hole?.type !== "hole" || hole.kind !== "tapped") throw new Error(tr("{0} není závitová díra – závit se zadává prvkem díry (díra {1} …), aby ho nesl model, výkres i STEP", at.name, x.thread));
    const [des, cls] = x.thread.split("-");
    const now = threadByName(hole.thread)?.name ?? hole.thread ?? "";
    if ((threadByName(des)?.name ?? des) !== now) throw new Error(tr("{0} má v modelu závit {1}, ne {2} – změňte prvek díry (upravit \"{0}\" thread={2})", at.name, now, des));
    if (cls) {
      const why = threadClassError(cls, true);
      if (why) throw new Error(why);
      if (cls !== hole.threadClass) d = { ...d, features: d.features.map((f) => (f.id === hole.id && f.type === "hole" ? { ...f, threadClass: cls } : f)) };
    }
  }
  const ms = [...(d.functional ?? [])];
  const mine = (m: FunctionalMark) => (at.hole ? m.feature === at.hole : !!m.face && !m.feature && at.faces.includes(m.face.index) && (!m.rev || m.rev === modelRev(d0)));
  let anchor: Partial<FunctionalMark> = { feature: at.hole };
  if (!at.hole && (x.tol || x.ra || x.gtol || x.seat || x.datum)) {
    const i = face.index;
    const [geom, print, own] = [await geo.faceGeom(d, i), await geo.printOf(d, i), await ownOf(d, i, topo.faces, (doc, k) => ctx.host.kernel.faceOwner(doc, k)).catch((bug0) => quiet(bug0, "w28bezvykresu.own", undefined))];
    anchor = { face: { index: i }, ...(geom ? { geom } : {}), rev: modelRev(d), ...(print ? { print } : {}), ...(own ? { own } : {}) };
  }
  const was: string[] = [];
  const add = (m: Partial<FunctionalMark> & Pick<FunctionalMark, "kind">, old?: FunctionalMark) => {
    const next = { ...anchor, ...m, id: old?.id ?? nextId(ms), ...(by ? { by } : {}) } as FunctionalMark;
    const k = old ? ms.indexOf(old) : -1;
    if (k >= 0) ms[k] = next;
    else ms.push(next);
  };
  if (x.tol) {
    const old = ms.find((m) => m.kind === "functional" && mine(m));
    if (old?.tol && old.tol !== x.tol) was.push(`${old.tol} → ${x.tol}`);
    // tolerance průměru díry; funkční prvek označený dřív příkazem `funkční` hlídá dál i polohu
    add({ kind: "functional", tol: x.tol, ...(at.hole && (!old || old.sizeOnly) ? { sizeOnly: true as const } : {}) }, old);
  }
  if (x.ra || x.gtol || x.seat) {
    const old = ms.find((m) => m.kind === "spec" && mine(m));
    if (old?.ra && x.ra && old.ra !== x.ra) was.push(`${old.ra} → ${x.ra}`);
    const gtol = [...(old?.gtol ?? []).filter((g) => !x.gtol?.some((n) => n.symbol === g.symbol)), ...(x.gtol ?? [])];
    add({ kind: "spec", ...(x.ra ?? old?.ra ? { ra: x.ra ?? old?.ra } : {}), ...(gtol.length ? { gtol } : {}), ...(x.seat || old?.seat ? { seat: true } : {}) }, old);
  }
  if (x.datum) add({ kind: "datum", label: x.datum }, ms.find((m) => m.kind === "datum" && m.label === x.datum));
  const head = at.hole ? tr("{0} ({1})", at.name, nFaces(at.faces.length)) : at.name;
  return { doc: { ...d, ...(ms.length ? { functional: ms } : {}) }, text: `${head}: ${inputLine(x)}${was.length ? tr(" (dříve {0})", was.join(", ")) : ""}` };
}

/** barvy z nynějších údajů (jen je-li obarvení zapnuté) */
function repaint(d: CadDoc, topo: Topo): CadDoc {
  if (!d.mbd?.on) return d;
  return { ...d, mbd: { ...d.mbd, paint: paintOf(d, topo.faces).paint } };
}

/**
 * Zapnuté barvy po změně tvaru: čísla ploch se posunula, proto se plochy dohledají a obarví znovu (konec běhu, export STEP) –
 * vždy s řádkem v protokolu. Nedohledané plochy hlásí functional.lost.
 */
export async function settleColors(ctx: OpCtx, geo: Geo): Promise<void> {
  const r = runOf(ctx);
  if (r.doc.kind === "assembly" && r.doc.mbd?.asm) return (await import("./asm-op")).settleAsmColors(ctx, geo);
  if (r.doc.kind === "assembly" || r.doc.kind === "draft" || !paintStale(r.doc)) return;
  const found = (await geo.refind(r.doc)).doc;
  const t = await ctx.host.kernel.topology({ ...found, activeBody: undefined });
  if (!t) return;
  r.doc = repaint(found, { faces: t.faces, bbox: t.bbox });
  r.changed = true;
  say(ctx, tr("→ barvy podle tolerancí přepočítány na nynější model"));
}

/** před zápisem STEP: plochy s údaji označené na starší revizi se dohledají (i bez zapnutých barev), pak barvy */
export async function settleMarks(ctx: OpCtx, geo: Geo): Promise<void> {
  const r = runOf(ctx);
  if (r.doc.kind === "assembly" || r.doc.kind === "draft") return;
  if (r.doc.functional?.some((m) => m.face && m.rev && m.rev !== modelRev(r.doc))) {
    r.doc = (await geo.refind(r.doc)).doc;
    r.changed = true;
  }
  return settleColors(ctx, geo);
}

function legendLines(d: CadDoc, topo?: Topo): string[] {
  const t = tableOf(d);
  const l = legendOf(d);
  const hand = Object.entries(d.faceColors ?? {});
  const out: string[] = [];
  if (d.mbd?.on && l.length) {
    out.push(tr("Barvy podle tolerancí – tabulka: {0}", tableTitle(t)));
    for (const r of l) out.push(`  ${r.color} ${rowLabel(r)} – ${nFaces(r.faces.length)} (${listF(r.faces)})`);
    if (topo) {
      const p = paintOf(d, topo.faces);
      if (p.outside.length) out.push(tr("  mimo tabulku – {0}: {1}", nFaces(p.outside.length), p.outside.slice(0, 8).map((i) => `F${i + 1} ${factsLine(p.facts.get(i))}`).join(", ")));
    }
  } else if (d.mbd?.on) out.push(tr("Barvy podle tolerancí patří ke starší revizi modelu – znovu: barvy podle tolerancí"));
  else out.push(tr("Barvy podle tolerancí jsou vypnuté – zapnout: barvy podle tolerancí"));
  if (hand.length) {
    const by = new Map<string, number[]>();
    for (const [i, c] of hand) by.set(c, [...(by.get(c) ?? []), Number(i)]);
    out.push(d.mbd?.on ? tr("Ručně nebo ze souboru obarvené plochy (teď překryté):") : tr("Ručně nebo ze souboru obarvené plochy:"));
    for (const [c, faces] of by) out.push(`  ${c} – ${nFaces(faces.length)}: ${faces.slice(0, 12).map((i) => `F${i + 1}${topo ? ` ${shape(topo.faces.find((f) => f.index === i))}` : ""}`).join(", ")}${faces.length > 12 ? " …" : ""}`);
  }
  return out;
}
const n2 = (n: number) => String(Math.round(n * 100) / 100 || 0).replace(".", ",");
const shape = (f: FaceLite | undefined): string => (!f ? "" : f.cyl ? `${f.cyl.inner ? tr("díra") : tr("čep")} Ø${n2(2 * f.cyl.r)}` : f.planar && f.normal ? tr("rovina {0}", f.normal.map(n2).join("; ")) : tr("plocha"));

const proposalLines = (l: Proposal[], faces: readonly Proposal[]): string[] => l.map((p) => `  ${faces.indexOf(p) + 1}. ${tr("NÁVRH")} ${p.label} – ${p.why}`);

/** výpis kontroly bez výkresu – konzole i předání */
export const findingLines = (l: readonly Finding[]): string[] => l.map((x) => `  ${x.stop ? "✗" : "ℹ"} ${x.text}${x.fix ? ` → ${x.fix}` : ""}`);
export const checkHead = (l: readonly Finding[]): string => {
  const n = stops(l).length;
  return n ? tr("Bez výkresu: zbývá vyřešit {0}", n) : tr("✓ bez výkresu: údaje jsou úplné – dílna dostane vše v modelu");
};

export async function mbdOp(cmd: MbdCmd, ctx: OpCtx, geo: Geo): Promise<void> {
  const r = runOf(ctx);
  if (r.doc.kind === "assembly" && cmd.op === "paint") return (await import("./asm-op")).asmColors(cmd.on, ctx, geo);
  if (r.doc.kind === "assembly" || r.doc.kind === "draft") throw new Error(tr("údaje ploch a barvy podle tolerancí patří do dílu – otevřete díl (záložka dílu)"));
  const commit = (d: CadDoc) => {
    if (d === r.doc) return;
    r.doc = d;
    r.changed = true;
  };
  if (cmd.op === "table") return tableOp(cmd, ctx, commit);
  if (cmd.op === "paint" && !cmd.on) {
    if (!r.doc.mbd?.on) return say(ctx, tr("→ barvy podle tolerancí už jsou vypnuté"));
    const { on: _on, paint: _paint, ...rest } = r.doc.mbd;
    void _on, _paint;
    commit({ ...r.doc, mbd: rest });
    return say(ctx, tr("✓ barvy podle tolerancí vypnuty – údaje u ploch zůstávají{0}", Object.keys(r.doc.faceColors ?? {}).length ? tr(", platí zase ruční barvy") : ""));
  }
  // plochy označené na starší revizi se napřed dohledají
  if (r.doc.functional?.some((m) => m.face && m.rev && m.rev !== modelRev(r.doc))) commit((await geo.refind(r.doc)).doc);
  let topo = await topoOf(ctx, r.doc);
  const list = () => proposals(r.doc, topo.faces, factsOf(r.doc, topo.faces).facts);
  /** po změně údajů: obarvit znovu, je-li zapnuto, a upozornit na výkres */
  const settle = async (before: CadDoc) => {
    if (modelRev(before) !== modelRev(r.doc)) {
      commit((await geo.refind(r.doc)).doc); // změna třídy závitu je nová revize modelu – tytéž plochy, jen nové razítko
      topo = await topoOf(ctx, r.doc);
    }
    if (r.doc.mbd?.on) {
      commit(repaint(r.doc, topo));
      say(ctx, tr("  barvy a legenda přepočítány"));
    }
    if (r.doc.mbd?.measured) commit((await import("./measure")).remeasure(r.doc, topo.faces));
    if (sheetsBehind(r.doc).length) say(ctx, tr("  výkres zatím nese starší tolerance – výkres aktualizovat tolerance"));
  };
  switch (cmd.op) {
    case "file":
    case "pmi": {
      const before = r.doc;
      const { foreignOp } = await import("./foreign-op");
      commit(await foreignOp(cmd, ctx, geo, r.doc, topo));
      return r.doc === before ? undefined : settle(before);
    }
    case "set": {
      const before = r.doc;
      let d = r.doc;
      const texts: string[] = [];
      for (const t of byDia(d, cmd.targets, topo, cmd.facts.tol)) {
        const p = await put(ctx, geo, d, t, cmd.facts, topo, "agent");
        d = p.doc;
        texts.push(p.text);
      }
      commit(d);
      say(ctx, ...texts.map((t) => tr("✓ {0}", t)));
      return settle(before);
    }
    case "clear": {
      const before = r.doc;
      const ms = r.doc.functional ?? [];
      const own = (m: FunctionalMark) => m.kind === "spec" || m.kind === "datum" || (m.kind === "functional" && !m.profile);
      let keep: FunctionalMark[];
      if (cmd.targets === "all") keep = ms.filter((m) => !own(m));
      else {
        const l = byDia(r.doc, cmd.targets, topo).map((t) => ("face" in t && !topo.faces.some((f) => f.index === t.face) ? { faces: [t.face], hole: undefined } : resolve(r.doc, t, topo)));
        keep = ms.filter((m) => !own(m) || !l.some((x) => (x.hole ? m.feature === x.hole : !!m.face && x.faces.includes(m.face.index))));
      }
      if (keep.length === ms.length) throw new Error(tr("tolerance plocha zrušit: plocha žádný údaj nemá – výpis: tolerance plocha"));
      const next = { ...r.doc, functional: keep };
      if (!keep.length) delete (next as CadDoc).functional;
      commit(next);
      say(ctx, tr("✓ zrušeno {0} – zbývá {1}", ms.length - keep.length, keep.length));
      return settle(before);
    }
    case "list": {
      const { facts, lost } = factsOf(r.doc, topo.faces);
      const seen = new Set<number>();
      const lines = [...facts].sort((a, b) => a[0] - b[0]).flatMap(([i, f]) => {
        if (seen.has(i)) return [];
        const h = holeFaces(r.doc, topo.faces).get(i);
        const same = [...facts].filter(([k, x]) => !seen.has(k) && factsLine(x) === factsLine(f) && (h ? holeFaces(r.doc, topo.faces).get(k)?.id === h.id : sameCylinder(topo.faces, i).includes(k))).map(([k]) => k);
        same.forEach((k) => seen.add(k));
        return [`  ${listF(same)}${h ? ` ${h.name}` : ""}: ${factsLine(f)}`];
      });
      say(ctx, ...(lines.length ? [tr("Údaje u ploch ({0}):", lines.length), ...lines] : [tr("žádná plocha nemá údaj – tolerance plocha F7 H7 · barvy navrhnout")]), ...(lost.length ? [tr("  nedohledáno po změně modelu: {0}", lost.map((m) => `${m.face ? `F${m.face.index + 1}` : m.id} ${m.tol ?? m.ra ?? m.label ?? ""}`.trim()).join(", "))] : []));
      return;
    }
    case "general": {
      const before = r.doc;
      const { general: g0, ...rest } = r.doc.mbd ?? {};
      if (cmd.clear && !g0) throw new Error(tr("obecná tolerance: díl žádnou nemá"));
      const g = cmd.clear ? undefined : { ...g0, ...(cmd.tol ? { tol: cmd.tol } : {}), ...(cmd.ra ? { ra: cmd.ra } : {}) };
      const mbd = { ...rest, ...(g ? { general: g } : {}) };
      const next: CadDoc = { ...r.doc, mbd };
      if (!Object.keys(mbd).length) delete next.mbd;
      commit(sheetsWithGeneral(next));
      say(ctx, g ? tr("✓ obecná tolerance dílu: {0} – platí pro plochy bez vlastního údaje", [g.tol, g.ra].filter(Boolean).join(", ")) : tr("✓ obecná tolerance dílu zrušena"));
      return settle(before);
    }
    case "check": {
      const l = findings(r.doc, topo.faces);
      const bad = stops(l);
      say(ctx, checkHead(l), ...findingLines(l));
      if (bad.length) {
        if (cmd.step) throw new Error(tr("soubor pro dílnu nevznikl – napřed vyřešte: {0}", bad.slice(0, 3).map((x) => x.text).join("; ")));
        return coded(ctx, "mbd.incomplete", { args: [bad.length, bad.slice(0, 3).map((x) => x.text).join("; ")] });
      }
      if (!cmd.step) return;
      const { runEngineOp } = await import("../engine/ops/registry");
      const go = async (text: string) => {
        for (const op of parseAgentText(text).ops) await runEngineOp({ ...op, line: ctx.line ?? op.line } as typeof op, ctx);
      };
      if (cmd.pack) await (await import("./package")).packageOp(ctx, topo.faces, { link: !!cmd.link, leaf: !!cmd.leaf }, go);
      else await go("export step");
      // příští změny se porovnají s tím, co dílna právě dostala
      return commit((await import("./rev")).withSent(r.doc, topo.faces));
    }
    case "tech": {
      const { levelName, techLine, techOf, withCostLook, withoutLook } = await import("./tech");
      if (cmd.show === false) {
        say(ctx, tr("✓ 3D ukazuje zase barvy dílu"));
        return commit(withoutLook(r.doc));
      }
      const rows = techOf(r.doc, topo.faces);
      if (!rows.length) throw new Error(tr("bez výkresu postup: díl nemá u ploch žádný údaj – nejdřív zadejte tolerance (tolerance plocha F7 H7)"));
      say(ctx, tr("Postup výroby podle tolerancí (vodítko, ne postup dílny):"));
      for (const x of rows) say(ctx, `  ${x.no}. ${x.what} (${listF(x.faces)}): ${techLine(x)} – ${levelName(x.level)}${x.easier ? tr(" · levnější by bylo {0}", x.easier) : ""}`);
      if (!cmd.show) return;
      say(ctx, tr("✓ 3D ukazuje náročnost výroby: zelená běžná, žlutá zvýšená, oranžová přesná, červená nejnáročnější"));
      return commit(withCostLook(r.doc, rows));
    }
    case "changes": {
      const { changeLine, changesOf, withRevLook, withSent } = await import("./rev");
      if (cmd.save) {
        const next = withSent(r.doc, topo.faces);
        say(ctx, tr("✓ příští změny se porovnají s nynějšími údaji ({0})", next.mbd!.sent!.rev));
        return commit(next);
      }
      if (cmd.show === false) {
        say(ctx, tr("✓ 3D ukazuje zase barvy dílu"));
        return commit((await import("./tech")).withoutLook(r.doc));
      }
      const c = changesOf(r.doc, topo.faces);
      if (!c) throw new Error(tr("bez výkresu změny: díl zatím nikdo nedostal – porovnání začne po předání (bez výkresu balíček), nebo teď: bez výkresu změny uložit"));
      say(ctx, c.list.length ? tr("Změny proti předané revizi {0}:", c.rev) : tr("✓ údaje ploch se od předané revize {0} nezměnily", c.rev), ...c.list.map((x) => `  ${changeLine(x)}`));
      if (c.shape) say(ctx, tr("  od předání se změnil i tvar dílu"));
      if (!cmd.show) return;
      say(ctx, tr("✓ 3D ukazuje změny: modrá nová, oranžová změněná, fialová zrušená"));
      return commit(withRevLook(r.doc, c.list));
    }
    case "measure": {
      const { measureOp } = await import("./measure-op");
      return commit(await measureOp(cmd, ctx, r.doc, topo.faces));
    }
    case "legend":
      return say(ctx, ...legendLines(r.doc, topo));
    case "paint": {
      const d = r.doc;
      const table = d.mbd?.table ?? loadSettings().colorTable ?? template("toolshop");
      const base: CadDoc = { ...d, mbd: { ...d.mbd, table, on: true } };
      const p = paintOf(base, topo.faces);
      commit({ ...base, mbd: { ...base.mbd, paint: p.paint } });
      say(ctx, tr("✓ barvy podle tolerancí zapnuty – barva plyne z údaje plochy, legenda jde i do STEP"), ...legendLines(r.doc, topo));
      const n = list().length;
      if (n) say(ctx, tr("  návrhy k potvrzení: {0} – barvy navrhnout (samy se nepoužijí)", n));
      if (p.lost.length) say(ctx, tr("  nedohledané plochy ({0}) mají obecnou barvu – označte je znovu", p.lost.length));
      return;
    }
    case "propose": {
      const l = list();
      say(ctx, ...(l.length ? [tr("Návrhy údajů ({0}) – platí až po potvrzení: barvy potvrdit 1 2 | vše", l.length), ...proposalLines(l, l)] : [tr("→ žádný návrh – co není určeno, má obecnou toleranci")]));
      return;
    }
    case "confirm":
    case "dismiss": {
      const l = list();
      if (!l.length && cmd.op === "dismiss" && cmd.which === "all") return say(ctx, tr("→ žádný návrh k odmítnutí"));
      if (!l.length) throw new Error(tr("žádný návrh k potvrzení – barvy navrhnout"));
      const pick = cmd.which === "all" ? l : cmd.which.map((w) => {
        const p = l.find((x) => x.key === w) ?? l[Number(w) - 1];
        if (!p) throw new Error(tr("návrh „{0}“ není – barvy navrhnout vypíše 1 až {1}", w, l.length));
        return p;
      });
      if (cmd.op === "dismiss") {
        commit({ ...r.doc, mbd: { ...r.doc.mbd, dismissed: [...new Set([...(r.doc.mbd?.dismissed ?? []), ...pick.map((p) => p.key)])] } });
        return say(ctx, tr("✓ odmítnuto: {0}", pick.map((p) => p.label).join(", ")));
      }
      const before = r.doc;
      let d = r.doc;
      for (const p of pick) {
        const x = await put(ctx, geo, d, p.target, p.facts, topo, "agent");
        d = x.doc;
        say(ctx, tr("✓ {0}", x.text));
      }
      commit(d);
      return settle(before);
    }
  }

  async function tableOp(c: Extract<MbdCmd, { op: "table" }>, x: OpCtx, save: (d: CadDoc) => void): Promise<void> {
    const d = r.doc;
    const now = d.mbd?.table ?? loadSettings().colorTable ?? template("toolshop");
    const adopt = async (t: ColorTable, text: string) => {
      const next: CadDoc = { ...d, mbd: { ...d.mbd, table: t } };
      if (next.mbd!.on) {
        const found = (await geo.refind(next)).doc;
        save(repaint(found, await topoOf(x, found)));
      } else save(next);
      say(x, text, ...tableLines(t));
    };
    switch (c.act) {
      case "show":
        return say(x, d.mbd?.table ? tr("Barevná tabulka dokumentu:") : loadSettings().colorTable ? tr("Barevná tabulka firmy (dokument vlastní nemá):") : tr("Barevná tabulka (dokument ani firma vlastní nemá):"), ...tableLines(now));
      case "template":
        return adopt(template(c.id), tr("✓ barevná tabulka v dokumentu:"));
      case "row":
        return adopt(setRow(now, { when: c.when, color: c.color, ...(c.text !== undefined ? { text: c.text } : {}) }), tr("✓ řádek „{0}“ = {1}", rowLabel({ when: c.when, text: c.text }), c.color));
      case "drop":
        return adopt(dropRow(now, c.when), tr("✓ řádek „{0}“ smazán", rowLabel({ when: c.when })));
      case "save": {
        if (c.file === null) {
          const s = { ...loadSettings(), colorTable: now };
          const ui = x.host.ui?.settings;
          if (ui) ui(s);
          else saveSettings(s);
          return say(x, tr("✓ tabulka „{0}“ uložena jako firemní – použije ji každý další díl bez vlastní tabulky", now.name));
        }
        const name = /\.json$/i.test(c.file) ? c.file : `${c.file}.json`;
        const f = await x.host.files.write({ name, mime: "application/json", data: new TextEncoder().encode(tableFile(now)), doc: d.name, format: "json" });
        return say(x, tr("✓ barevná tabulka uložena do souboru {0}", f.name));
      }
      case "load": {
        if (c.file === null) {
          const t = loadSettings().colorTable;
          if (!t) throw new Error(tr("firemní barevná tabulka zatím není – uložte ji: barevná tabulka uložit firma"));
          return adopt(checkTable(t), tr("✓ firemní tabulka „{0}“ v dokumentu:", t.name));
        }
        const { inputFile } = await import("../engine/ops/reference");
        const f = await inputFile(x.host.inputs, c.file);
        if (!f) throw new Error(tr("barevná tabulka: soubor „{0}“ není přiložený ({1})", c.file, x.host.inputs.list().join(", ") || "—"));
        const t = readTable(new TextDecoder().decode(f.bytes), f.name);
        return adopt(t, tr("✓ tabulka „{0}“ ze souboru {1} v dokumentu:", t.name, f.name));
      }
    }
  }
}
const tableLines = (t: ColorTable): string[] => [`  ${tableTitle(t)}`, ...t.rows.map((r) => `  ${r.color} = ${rowLabel(r)}`)];

