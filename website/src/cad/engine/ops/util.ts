/** Společné pro obsluhy operací: zápis řádků protokolu konzole + záznamů reportu za právě prováděnou operaci. */
import type { AsmEnvOptions } from "../asm-env";
import type { CodeEntryInit, Code } from "../codes";
import { proofLines, proofsOf, type CalcKind } from "../../w28protokol/proof";
import { facesIn, markFaces } from "../../w28ulohy/faces";
import { recordCalc } from "../../w28ulohy/tasks";
import type { OpCtx, OpHandler, OpKind } from "./registry";

export type { OpCtx, OpHandler, OpKind };

/** řádky protokolu operace (texty jako dřív v `log.push` smyčky v cad-app.tsx) */
export function say(ctx: OpCtx, ...texts: string[]): void {
  const doc = ctx.run.doc?.name;
  if (ctx.log) ctx.log.push(ctx.line, opKind(ctx), texts, doc);
  else for (const t of texts) ctx.report.add({ line: ctx.line, level: "measure", code: "value", text: t });
}

/**
 * Řádky protokolu operace s výpisem, který má strojovou část (`kv`, engine/kv.ts – stejná v cs/en/de): konzole dostane
 * `texts` beze změny, stručný protokol `= <loc> <druh> "<dokument>" <kv>` a lokalizovaný výpis je v `Entry.detail`.
 */
export function sayKv(ctx: OpCtx, kv: string, ...texts: string[]): void {
  sayKvAs(ctx, ctx.run.doc?.name, kv, ...texts);
}

/**
 * Jako `sayKv`, ale výpis patří jinému dokumentu / dílu než pracovnímu dokumentu běhu (`kontrola díl "B"`, `porovnat …
 * díl "B"`): v uvozovkách stručného protokolu i v JSON `entries[].doc` je název kontrolovaného dílu, ne aktivní záložky.
 */
export function sayKvAs(ctx: OpCtx, doc: string | undefined, kv: string, ...texts: string[]): void {
  if (ctx.log) ctx.log.push(ctx.line, opKind(ctx), texts, doc, kv);
  else ctx.report.measure(ctx.line, opKind(ctx), kv, { ...(doc !== undefined ? { doc } : {}), detail: texts.join("\n") });
}

/**
 * AU28-15: zadání výpočtu s výsledkem do dokumentu, aby ho otevřený soubor uměl spočítat znovu. Volá se po úspěšné operaci
 * (registry.ts) – upozornění, že výsledek nevyhovuje, zápisu nebrání, selhaný výpočet se neuloží.
 */
export async function keepCalc(ctx: OpCtx): Promise<void> {
  const { op, run, calc } = ctx;
  ctx.calc = undefined;
  if (!op || !calc || op.k !== calc.kind || !("cmd" in op)) return;
  const faces = facesIn(op.cmd).length ? markFaces(op.cmd, (await ctx.host.kernel.topology(run.doc))?.faces ?? []) : undefined;
  const src = run.srcLines?.[ctx.line - 1]?.trim();
  const doc = recordCalc(run.doc, { op: { k: calc.kind, cmd: op.cmd }, kv: calc.kv, at: new Date((ctx.host.now ?? Date.now)()).toISOString(), ...(src ? { src } : {}), ...(faces ? { faces } : {}) });
  if (doc === run.doc) return;
  run.doc = doc;
  run.changed = true;
}

/** LT28-01: protokol ověřeného výsledku za výpočtem (`= L<n> proof …`) – hodnota, nejistota, ověřený rozsah, stav; `kv` = řádek výsledku */
export function sayProof(ctx: OpCtx, kind: CalcKind, kv: string, doc: string | undefined = ctx.run.doc?.name): void {
  ctx.calc = { kind, kv };
  for (const p of proofsOf(kind, kv)) {
    if (ctx.log) ctx.log.push(ctx.line, "proof", proofLines(p), doc, p.kv);
    else ctx.report.measure(ctx.line, "proof", p.kv, { ...(doc !== undefined ? { doc } : {}), detail: proofLines(p).join("\n") });
  }
}

/**
 * Q26-11: řádky protokolu operace, jejichž ⚠ nesou kód z registru (`lineCodes`: přesný text řádku → kód) – dřív každý takový
 * řádek skončil jako ⚠ `msg.warn` bez kódu (přísný režim STOP, hlášení bez textu). `kv` jako u `sayKv`.
 */
export function sayCoded(ctx: OpCtx, kv: string | undefined, texts: readonly string[], lineCodes: Readonly<Record<string, Code>>): void {
  const doc = ctx.run.doc?.name;
  if (ctx.log) return ctx.log.push(ctx.line, opKind(ctx), texts, doc, kv, lineCodes);
  const plain = texts.filter((t) => !lineCodes[t]);
  if (kv !== undefined) ctx.report.measure(ctx.line, opKind(ctx), kv, { ...(doc !== undefined ? { doc } : {}), detail: plain.join("\n") });
  else for (const t of plain) ctx.report.add({ line: ctx.line, level: "measure", code: "value", text: t });
  for (const t of texts) {
    const c = lineCodes[t];
    if (!c) continue;
    const body = t.trim().replace(/^[⚠✗]\s*/, "");
    ctx.report.code(c, { line: ctx.line, text: body.startsWith(`${c} `) ? body.slice(c.length + 1) : body, ...(doc !== undefined ? { doc } : {}) });
  }
}

/** záznam s kódem a jeho řádek v konzoli (ℹ ui.no-view, ✗ host.app-only, …) */
export function coded(ctx: OpCtx, code: Code, o: CodeEntryInit = {}): void {
  if (ctx.log) ctx.log.coded(ctx.line, code, { doc: ctx.run.doc?.name, ...o });
  else ctx.report.code(code, { line: ctx.line, ...o });
}

const opKind = (ctx: OpCtx): string => ctx.kind ?? "value";

/**
 * Háčky prostředí sestavy pro operaci (sestava, stav, kolize, výkres): restart jádra vyprázdnil mezipaměti → ℹ
 * `asm.kernel-restarted` na řádku operace, plocha dílu ani po novém postavení → ✗ `asm.face-missing`, nové díly v mezipaměti
 * → překreslit 3D okno aplikace (kap. 2.5).
 */
export function asmHooks(ctx: OpCtx): Required<Pick<AsmEnvOptions, "onRestart" | "onFaceMissing" | "onParts" | "onFacesTruncated">> {
  return {
    onRestart: () => coded(ctx, "asm.kernel-restarted"),
    onFaceMissing: (m) => coded(ctx, "asm.face-missing", { args: [m.index + 1, m.name] }),
    onParts: () => ctx.host.ui?.partsLoaded?.(),
    onFacesTruncated: (name, limit) => coded(ctx, "asm.faces-truncated", { args: [name, limit] }),
  };
}
