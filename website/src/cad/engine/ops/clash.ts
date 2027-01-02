/**
 * `kolize`: kontrola průniků komponent sestavy v jádře; výsledek do protokolu a do stavu (`ws.asm.clash`).
 * Dvojice se zařadí geometricky v jádře (clash-class.ts + operace `clashDetail`, kap. 6.3): šroub v závitové díře = ℹ
 * `clash.thread`, prstenec pod hlavou šroubu = ℹ `clash.underhead`, ostatní = ⚠ `clash.real`; nevyhodnotitelné dvojice
 * ⚠ `clash.undetermined`, skryté komponenty ℹ `clash.hidden` (5.2 č. 20). Výpis `= clash` má počty tříd (stejný v cs/en/de).
 * Uložený výsledek nese otisk sestavy (`clashSig`): když se sestava potom změní, textový stav ho označí jako neplatný a CLI
 * ho na konci běhu přepočítá pro konečný stav (řádek D / Σ nikdy neukáže kolize jiné sestavy, než jaká se odevzdává).
 */
import { resultId, stampResult } from "../result-key";
import { resumeDetail } from "../../w27hlaseni31/motion-resume";
import { classifyClashes, clashKv, clashSig, countClasses, type ClashCounts, type ClashDetail } from "../../clash-class";
import { applyClashPolicy, isFault, staticRuleCtx, touchTol } from "../../clash-rules";
import { CLASS_ORDER, className, countsText, entryClashes, fmtVol, groupClashes, groupText, leafLabel, nf, pathA, pathB, ruleText, type ClashGroup } from "../../clash-report";
import { applyClashDocCmd, type ClashCmd } from "../../agent-clash";
import { cadLocale, tr } from "../../i18n";
import { ensureLeaves } from "../asm-status";
import type { Code, CodeEntryInit } from "../codes";
import type { PairStore } from "../host";
import type { KernelApi } from "../kernel";
import { clashCsv, coverage, coverageText, incompleteText, motionRows, openItems, openLines, SLICE_MS, staticRows } from "../../w26pohyb/clash-run";
import { docKeyOf, runOf } from "../run-doc";
import type { Workspace } from "../workspace";
import type { Interference, InterferenceStats } from "../../asm-kernel";
import type { CadDoc } from "../../types";
import { motionStateOf, motionStoreOf } from "../../motion-cache";
import { windowOf, windowSteps, windowStroke } from "../../w27hlaseni31/rule-window";
import type { ClashAdvice } from "../../w28vazba/kolize-typ";
import { adviceKv, adviceLines, fixCommands } from "../../w28vazba/kolize-text";
import { quiet } from "../../w28hlaseni/quiet";
import { breathe } from "../../w28rychlost/breathe";
import { clashHelped, clashJob, type ClashKernel } from "../../w28rychlost/clash-pool";
import { asmHooks, coded, say, sayKv, type OpCtx, type OpHandler } from "./util";

/**
 * Kam zařazené dvojice zapsat: `coded` = záznam s řádkem konzole (⚠ / ℹ), `quiet` = záznam jen do reportu (šroub v závitu
 * se počítá, nevypisuje). Operace běhu: `ctxOut(ctx)`; závěrečný souhrn CLI zapisuje rovnou do reportu.
 */
export type ClashOut = { coded: (code: Code, o: CodeEntryInit) => void; quiet: (code: Code, o: CodeEntryInit) => void };
export const ctxOut = (ctx: OpCtx): ClashOut => ({ coded: (c, o) => coded(ctx, c, o), quiet: (c, o) => void ctx.report.code(c, { line: ctx.line, ...o }) });

/**
 * Důvody zařazení, u kterých se dvojice posuzovala jako šroub v díře – jen ty nesou v JSON díru a pásmo závitu (kolo 6: dotyk
 * „Deska A“ × „Deska B“ nesl `hole` M12 z jiné díry desky; dotyk, pracovní kontakt ani skutečná kolize bez šroubu díru nemají).
 */
const SCREW_WHY = new Set<ClashDetail["why"]>(["thread", "underhead", "off-axis", "outside-band", "rest-deep", "rest-large", "unknown-designation", "no-thread-feature", "thread-rule"]);
const screwData = (x: Pick<ClashDetail, "why" | "cls">) => x.cls !== "touch" && x.cls !== "work" && SCREW_WHY.has(x.why);

/** data záznamu skupiny (JSON `entries[].data`): třída, důvod, počet, instance, cesty, objem a místo každé položky */
const groupData = (g: ReturnType<typeof groupClashes>[number]) => ({
  // dřívější tvar `data` šroubu v závitu (díra, pásmo) z první položky – JSON zůstává zpětně čitelný; jen u dvojice šroub × díra
  ...(screwData(g.items[0]) && g.items[0].holeIn ? { holeIn: g.items[0].holeIn } : {}),
  ...(screwData(g.items[0]) && g.items[0].hole ? { hole: g.items[0].hole } : {}),
  ...(screwData(g.items[0]) && g.items[0].band !== undefined ? { band: g.items[0].band, rest: g.items[0].rest, restDepth: g.items[0].restDepth } : {}),
  cls: g.cls,
  why: g.why,
  n: g.items.length,
  pair: [g.a, g.b],
  items: g.items.map((i) => ({ a: i.la, b: i.lb, aPath: pathA(i), bPath: pathB(i), volume: Math.round(i.volume * 1000) / 1000, ...(i.at ? { at: i.at } : {}), ...(i.box ? { box: i.box } : {}), ...(i.depth !== undefined ? { depth: Math.round(i.depth * 1e4) / 1e4 } : {}), ...(i.rule ? { rule: i.rule } : {}), ...(screwData(i) && i.hole ? { hole: i.hole } : {}), ...(screwData(i) && i.band !== undefined ? { band: i.band, rest: i.rest } : {}) })),
});

/**
 * Záznamy zařazených dvojic po pravidlech dokumentu (vlna 22, bod 5), SESKUPENÉ (stejná třída, stejné díly, objem v toleranci):
 * skutečná kolize ⚠ `clash.real` a nevyhodnotitelná ⚠ `clash.undetermined` (s důvodem a nápovědou) s instancemi a místem;
 * pracovní kontakt ℹ `clash.work` (vypíše se – nikdy se neskryje tiše); šroub v závitu, prstenec pod hlavou a dotyk jen ℹ do
 * reportu (počítají se, seznam nezahltí). Argumenty kódu `clash.real` = [díl A, díl B, objem] jako dřív.
 */
export function clashFindings(out: ClashOut, d: CadDoc, list: readonly ClashDetail[], res: readonly Interference[], advice?: { of: (g: ClashGroup) => ClashAdvice | undefined; say: (a: ClashAdvice) => void }): void {
  const fin = applyClashPolicy(list, d, staticRuleCtx(d));
  for (const g of groupClashes(fin, d)) {
    const one = g.items.length === 1;
    const a = one ? g.items[0].la : g.a;
    const b = one ? g.items[0].lb : g.b;
    const text = groupText(g, d);
    const data = groupData(g);
    const why = g.cls === "real" ? advice?.of(g) : undefined; // ZV28-05: příčina, plochy a vyzkoušená rada
    if (g.cls === "real") {
      out.coded("clash.real", { doc: d.name, args: [a, b, fmtVol(g.volume)], text, data: why ? { ...data, advice: { ...why, commands: why.fixes.map((f) => fixCommands(d, f)) } } : data });
      if (why) advice!.say(why);
    } else if (g.cls === "undetermined") out.coded("clash.undetermined", { doc: d.name, args: [a, b], text, data });
    else if (g.cls === "work") out.coded("clash.work", { doc: d.name, args: [a, b], text, data });
    else out.quiet(g.cls === "thread" ? "clash.thread" : g.cls === "underhead" ? "clash.underhead" : "clash.touch", { doc: d.name, args: [a, b], text, data });
  }
  const st = (res as { stats?: InterferenceStats }).stats;
  if (st?.openCount) out.coded("clash.incomplete", { doc: d.name, args: [coverageText(st), st.openCount], text: incompleteText(d, st), data: { coverage: coverage(st), pairs: st.pairs, resolved: st.pairs - st.openCount - st.undetermined, open: st.openCount, items: openItems(d, st) } });
  const und = st?.undetermined ?? 0;
  if (und > 0) out.coded("clash.undetermined", { doc: d.name, text: tr("{0} dvojic komponent nelze vyhodnotit – booleovská operace jádra selhala (dvojice se nehlásí jako kolize)", und) });
}

/**
 * Kontrola kolizí sestavy (díly musí být postavené – `ensureLeaves`): průniky v jádře, zařazení dvojic a uložení výsledku
 * pod klíčem dokumentu s otiskem sestavy a řádkem kontroly. Volá `kolize`, `kontrola sestava` i závěrečný souhrn CLI.
 * Záznam nese geometrické zařazení `list` (pravidla dokumentu se nad ním uplatní živě – clash-report.ts `entryClashes`)
 * a počty tříd po pravidlech v době kontroly (`classes`).
 */
export async function checkClashes(ws: Workspace, kernel: KernelApi, d: CadDoc, key: string, line: number | null, o: { /** čas celkem [ms] */ limit?: number; pairs?: PairStore } = {}): Promise<{ res: Interference[] & { stats?: InterferenceStats }; list: ClashDetail[]; counts: ClashCounts }> {
  // vlna 26 (N22-03): po úsecích – po každém se nové dvojice uloží, takže ukončený běh naváže; limit = částečný výsledek
  const t0 = Date.now();
  const left = () => (o.limit === undefined ? Infinity : o.limit - (Date.now() - t0));
  const plain = !o.pairs && o.limit === undefined;
  // VE28-09: velká sestava v prohlížeči – počítá víc jader procesoru
  const job = clashJob();
  const helped = plain ? await clashHelped({ main: kernel as ClashKernel, doc: d, resultOf: (k) => ws.asm.cache.get(k) }) : null;
  let res: Interference[] & { stats?: InterferenceStats } = helped ?? await kernel.interference(d, ...(plain ? [] : [{ ms: Math.max(1, Math.min(SLICE_MS, left())), fresh: !!o.pairs, job, ...(o.pairs ? { seed: o.pairs.load() } : {}) }]));
  if (res.stats?.fresh) o.pairs?.save(res.stats.fresh);
  while ((res.stats?.openCount ?? 0) > 0 && left() > 0) {
    res = await kernel.interference(d, { ms: Math.max(1, Math.min(SLICE_MS, left())), fresh: !!o.pairs, job });
    if (res.stats?.fresh) o.pairs?.save(res.stats.fresh);
  }
  const keys = res.stats?.keys;
  if (res.stats) {
    delete res.stats.fresh;
    delete res.stats.keys; // jen pro uložení zařazení, do výsledku nepatří
  }
  await breathe();
  const { list } = await classifyClashes(resumeDetail(kernel, o.pairs, keys), d, res);
  await breathe();
  const counts = countClasses(applyClashPolicy(list, d, staticRuleCtx(d)));
  // záznam s razítkem, pro co platí (dokument, revize, počet komponent, poloha z dokumentu) – panel Kolize a `stav` (result-key.ts)
  const at = new Date().toLocaleTimeString(cadLocale());
  const sig = clashSig(d);
  const comps = (d.components ?? []).length;
  ws.asm.clash.set(key, stampResult({ res, list, at, comps, classes: counts, sig, line }, resultId("clash", key, d, { sig, comps, at, line })));
  return { res, list, counts };
}

/** souhrnná věta kontroly (dřívější tvar, dotyk / pracovní kontakt jen když nejsou nulové) */
function clashSummaryText(n: number, comps: number, c: ClashCounts): string {
  // žádný průnik není „bez kolizí“ ani „nic nedře“ (vlna 22, bod 6): práh objemu a výslovně nezkontrolovaná vůle, bez ✓
  if (!n) return tr("kolize: žádný průnik (objem nad 0,001 mm³) – {0} komponent · vůle nekontrolována (pohyb vůle \"A\" \"B\" min 0,05)", comps);
  if (c.touch || c.work) return tr("kolize: {0} – {1}", n, countsText(c));
  return c.underhead || c.undetermined ? tr("kolize: {0} – šroub v závitu {1}, pod hlavou {2}, skutečné {3}, nevyhodnotitelné {4}", n, c.thread, c.underhead, c.real, c.undetermined) : tr("kolize: {0} – šroub v závitu {1}, skutečné {2}", n, c.thread, c.real);
}

const coverageKv = (st: InterferenceStats | undefined): string => coverageText(st).replace(/\s?%$/, "%").replace(",", ".");

/** `kolize seznam [třída]`: poslední kontrola po skupinách (pravidla dokumentu živě), filtr třídy */
function listCmd(ctx: OpCtx, d: CadDoc, filter: Extract<ClashCmd, { op: "list" }>["filter"]): void {
  const entry = ctx.ws.asm.clash.get(docKeyOf(ctx));
  if (!entry) throw new Error(tr("kolize seznam: sestava ještě nebyla zkontrolována – nejdřív „kolize“"));
  if (entry.sig && entry.sig !== clashSig(d)) coded(ctx, "clash.stale", { args: [entry.at] });
  const fin = entryClashes(entry, d);
  const st = (entry.res as { stats?: InterferenceStats }).stats;
  const missing = openLines(d, st);
  const openKv = st?.openCount ? ` coverage=${coverageKv(st)} pairs=${st.pairs} open=${st.openCount}` : "";
  if (filter === "open") return sayKv(ctx, `${clashKv(countClasses(fin))} shown=${missing.length ? (st?.open?.length ?? 0) : 0} filter=open${openKv}`, ...(missing.length ? missing : [tr("Kolize (zkontrolováno {0}): výsledek má všech {1} dvojic", entry.at, st?.pairs ?? 0)]));
  const keep = (c: ClashDetail["cls"]) => filter === "all" || (filter === "faults" ? isFault(c) : c === filter);
  const groups = groupClashes(fin, d).filter((g) => keep(g.cls));
  const c = countClasses(fin);
  const lines = [tr("Kolize (zkontrolováno {0}): {1} · zobrazeno {2} skupin ({3})", entry.at, countsText(c), groups.length, filter === "all" ? tr("vše") : filter === "faults" ? tr("závady") : className(filter))];
  // výpis, ne nové nálezy: řádky bez ⚠ / ℹ na začátku (protokol by z nich udělal další varování) – třída slovem
  for (const cls of CLASS_ORDER) for (const g of groups.filter((x) => x.cls === cls)) lines.push(` ${isFault(g.cls) ? "!" : "·"} ${className(g.cls)}: ${groupText(g, d)}`);
  if (filter === "all" || filter === "faults") lines.push(...missing); // AU28-16: výpis neúplné kontroly nesmí vypadat úplně
  sayKv(ctx, `${clashKv(c)} shown=${groups.length} filter=${filter}${openKv}`, ...lines);
}

/** platný výsledek pohybové studie dokumentu (bez výpočtu) */
const motionOf = (ctx: OpCtx, d: CadDoc) => {
  const st = motionStateOf(motionStoreOf(ctx.ws.asm), docKeyOf(ctx), d);
  return st.state === "ok" ? st.entry.res : null;
};

/** `kolize export ["soubor.csv"]`: tabulka poslední kontroly (dvojice, výsledek, objem, hloubka, důvod) i s nevyhodnocenými */
async function exportCmd(ctx: OpCtx, d: CadDoc, file?: string): Promise<void> {
  const entry = ctx.ws.asm.clash.get(docKeyOf(ctx));
  const rows = [...(entry ? staticRows(d, entryClashes(entry, d), (entry.res as { stats?: InterferenceStats }).stats) : []), ...motionRows(d, motionOf(ctx, d))];
  if (!entry && !rows.length) throw new Error(tr("kolize export: sestava ještě nebyla zkontrolována – nejdřív „kolize“ nebo pohybová studie s kolizemi"));
  if (entry?.sig && entry.sig !== clashSig(d)) coded(ctx, "clash.stale", { args: [entry.at] });
  const name = (file || `${d.name}-kolize.csv`).replace(/^.*[\\/]/, "").replace(/(?:\.csv)?$/i, ".csv");
  const data = new TextEncoder().encode(clashCsv(rows));
  const f = await ctx.host.files.write({ name, mime: "text/csv", data, doc: d.name, format: "csv" });
  f.check = (await import("../../w27hlaseni/table-readback")).checkTableCsv(data, rows.length);
  if (!f.check.ok) coded(ctx, "out.check-failed", { text: f.check.text });
  sayKv(ctx, `file="${f.name}" rows=${rows.length}`, tr("✓ tabulka kolizí uložena: {0} ({1} řádků)", f.name, rows.length));
}

/** kolika různým kolizím se rada počítá a jak dlouho nejvýš – ostatní mají tutéž příčinu častěji než ne a oprava je stejně změní */
const ADVICE_MAX = 12;
const ADVICE_MS = 15_000;
/** ZV28-05: příčiny a rady ke skutečným kolizím (jedna na skupinu); jádro bez téhle operace nebo její selhání nález nezruší */
async function adviceFor(ctx: OpCtx, d: CadDoc, list: readonly ClashDetail[]): Promise<Parameters<typeof clashFindings>[4]> {
  const real = groupClashes(applyClashPolicy(list, d, staticRuleCtx(d)), d).filter((g) => g.cls === "real");
  const kernel = ctx.host.kernel as Partial<KernelApi>;
  if (!real.length || !kernel.clashAdvice) return undefined;
  const pair = (x: ClashDetail) => ({ a: x.a, b: x.b, volume: x.volume, aPath: pathA(x), bPath: pathB(x) });
  const key = (a: readonly string[], b: readonly string[]) => `${a.join("/")}|${b.join("/")}`;
  const t0 = Date.now();
  const got = await kernel.clashAdvice(d, real.slice(0, ADVICE_MAX).map((g) => pair(g.items[0])), list.map(pair), ADVICE_MS).catch((e) => {
    if (e instanceof Error && e.name === "CadCancelled") throw e;
    return quiet(e, "clash.advice", [] as ClashAdvice[]);
  });
  await breathe();
  const by = new Map(got.map((a) => [key(a.aPath, a.bPath), a]));
  if (real.length > got.length) say(ctx, tr("rada spočítaná k {0} z {1} různých kolizí za {2} s – oprav je a spusť „kolize“ znovu, další se dopočítají", got.length, real.length, nf((Date.now() - t0) / 1000, 1)));
  return {
    of: (g) => by.get(key(pathA(g.items[0]), pathB(g.items[0]))),
    say: (a) => (ctx.log ? ctx.log.push(ctx.line, "clashfix", adviceLines(d, a), d.name, adviceKv(d, a)) : ctx.report.measure(ctx.line, "clashfix", adviceKv(d, a), { doc: d.name, detail: adviceLines(d, a).join("\n") })),
  };
}

export const clashOp: OpHandler<"clash"> = async (op, ctx) => {
  const r = runOf(ctx);
  const d = r.doc;
  if (d.kind !== "assembly") throw new Error(tr("kolize: otevřený dokument není sestava"));
  const cmd: ClashCmd = op.cmd ?? { op: "check" };
  if (cmd.op === "list") return listCmd(ctx, d, cmd.filter);
  if (cmd.op === "rules") {
    const rules = d.clashRules ?? [];
    say(ctx, rules.length ? tr("Pravidla kolizí ({0}) · tolerance dotyku {1} mm:", rules.length, nf(touchTol(d), 6)) : tr("Pravidla kolizí: žádná · tolerance dotyku {0} mm – kolize pravidlo pracovní \"A\" \"B\" [kroky 10..20]", nf(touchTol(d), 6)), ...rules.map((x, i) => ` ${i + 1}. ${ruleText(d, x)}`));
    return;
  }
  if (cmd.op === "export") return exportCmd(ctx, d, cmd.file);
  const changed = cmd.op === "check" ? null : applyClashDocCmd(d, cmd);
  // okno v krocích patří ke studii, ve které uživatel kolize viděl (jiný počet kroků ho přepočítá podle času – vlna 27)
  const seen = cmd.op === "rule" && cmd.steps ? motionOf(ctx, d) : null;
  let stroke: ReturnType<typeof windowStroke> = null;
  if (changed?.rule?.when?.steps && seen?.collisionsChecked) {
    const of = windowOf(d);
    if (of) changed.rule.when.of = of;
    stroke = windowStroke(d, windowSteps(changed.rule.when, of)!, seen.steps);
  }
  if (changed) {
    r.doc = changed.doc;
    r.changed = true;
    if (changed.rule) say(ctx, tr("✓ pravidlo kolizí {0}", ruleText(changed.doc, changed.rule)), ...(stroke ? [tr("  totéž podle zdvihu (nezávisí na počtu kroků): kolize pravidlo … pohyb {0} {1}..{2}", stroke.mate, nf(stroke.from, 3), nf(stroke.to, 3))] : []));
    else if (changed.removed) say(ctx, tr("✓ odebráno pravidel kolizí: {0}", changed.removed.length));
    else say(ctx, tr("✓ tolerance dotyku {0} mm (průnik tenčí = dotyk, ne kolize)", nf(touchTol(changed.doc), 6)));
    // uložená kontrola zůstává platná (geometrie se nezměnila) – třídy po nových pravidlech ukáže `kolize seznam` / `stav`
    const entry = ctx.ws.asm.clash.get(docKeyOf(ctx));
    if (entry && (!entry.sig || entry.sig === clashSig(changed.doc))) sayKv(ctx, clashKv(countClasses(entryClashes(entry, changed.doc))), tr("kolize po pravidlech: {0}", countsText(countClasses(entryClashes(entry, changed.doc)))));
    return;
  }
  if (cmd.op !== "check") return;
  const leaves = await ensureLeaves(ctx.ws, ctx.host.kernel, d, asmHooks(ctx)); // díly postavené i pro stav sestavy a souhrn
  await breathe();
  const { res, list, counts } = await checkClashes(ctx.ws, ctx.host.kernel, d, docKeyOf(ctx), ctx.line, { ...(cmd.limit ? { limit: cmd.limit * 1000 } : {}), pairs: ctx.host.pairs });
  const comps = (d.components ?? []).length;
  const part = !!res.stats?.openCount;
  const more = part || cmd.limit || cmd.resume ? ` coverage=${coverageKv(res.stats)} pairs=${res.stats?.pairs ?? 0} open=${res.stats?.openCount ?? 0}` : "";
  // neúplná kontrola nikdy neřekne „žádný průnik“ bez pokrytí
  sayKv(ctx, clashKv(counts) + more, clashSummaryText(res.length, comps, counts) + (more ? tr(" · pokrytí {0} ({1} dvojic, bez výsledku {2})", coverageText(res.stats), res.stats?.pairs ?? 0, res.stats?.openCount ?? 0) : ""));
  await breathe();
  clashFindings(ctxOut(ctx), d, list, res, await adviceFor(ctx, d, list));
  const hidden = leaves.filter((l) => l.hidden).length;
  if (hidden) coded(ctx, "clash.hidden", { args: [hidden] });
};

/** popis dvojice pro jiné moduly (stav, GUI): „Šroub M12 [S2] × Přidržovač“ */
export const pairLabel = (d: CadDoc, x: ClashDetail) => `${leafLabel(d, pathA(x))} × ${leafLabel(d, pathB(x))}`;
