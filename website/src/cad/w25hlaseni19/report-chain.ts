/**
 * Vlna 25 kolo 19 (stopa hlaseni, N19-12 a N19-24): hlášení z jednoho běhu s vazbami.
 *
 * N19-24 (zpráva agenta 3): fronta dostala z jednoho chybného názvu komponenty řadu navazujících ✗ jako samostatné
 * závady, 33 výskytů jednoho klíče jako 33 hlášení a o náhradní cestě (první úspěšné opakování) nevěděla nic.
 *  - PŘÍČINA × NÁSLEDEK: ✗/STOP, jehož hláška jmenuje stejnou položku („…“ / "…") jako dřívější ✗ téhož běhu, je
 *    navazující chyba – nejde jako samostatné hlášení, ale do hlášení první příčiny (`follow-ups=N steps=L… codes=…`);
 *  - SESKUPENÍ KLÍČE: 3 a víc ✗ téhož kódu a typu prvku v jednom běhu = jedno hlášení s počtem, kroky a odlišnými příkazy;
 *  - NÁHRADNÍ CESTA: po ✗ na řádku s typem prvku F první pozdější řádek téhož typu bez ✗ → `retry-ok=L<m> via="<příkaz>"`;
 *    v dalším běhu relace (selhání z dřívějška, teď týž typ prvku bez ✗) jedno hlášení `report.retry-ok` s odkazem;
 *  - KAŽDÉ hlášení nese fázi (`phase=`), rozsah kontroly (`scope=`) a typ změny (`change=`).
 * N19-12: ⚠ předpokladů (`material.density-assumed`, `handover.unsourced`) mají otisk na zakázku (bez zakázky na
 * výstupní složku) – v zakázce jedno hlášení s počtem a seznamem, další běhy se jen započítají (`seen.count`).
 *
 * Izomorfní (CLI i prohlížeč); pomocné funkce dodá auto-report.ts (bez cyklického importu).
 */
import { CAD_ISSUE_LIMITS, type CadIssueReport } from "../issue-report";
import type { RunReport } from "../engine/protocol-types";
import { ASSUMED_GROUP_CODES } from "./group-assumed";

type Trigger = "error" | "warn" | "stop" | "interrupt" | "friction" | "bypass";
export type ChainCand = { fp: string; report: CadIssueReport; trigger: Trigger };
export type ChainHelpers = {
  featureOf: (line: string) => string;
  maskCommand: (line: string) => string;
  fingerprint: (code: string, feature: string, version: string, maskedCommand: string) => string;
};
export type ChainCtx = { run: RunReport; script: string; version: string; source: CadIssueReport["source"]; job: string | null; earlierFailures: readonly { code: string; feature: string }[] };

const MAX = CAD_ISSUE_LIMITS.actual;
const cut = (s: string, n: number = MAX) => (Array.from(s).length > n ? `${Array.from(s).slice(0, n - 1).join("")}…` : s);
const failing = (t: Trigger) => t === "error" || t === "stop";

/** fáze podle kódu */
export function phaseOf(code: string): string {
  if (/^(?:out\.|export\.|step\.)/.test(code)) return "export";
  if (/(?:^solid\.|\.check|reload|verify|valid)/.test(code)) return "check";
  if (/^(?:drawing\.|2d\.|draft\.|sheet\.)/.test(code)) return "drawing";
  if (/^(?:asm\.|mate\.|motion\.|bom\.)/.test(code)) return "assembly";
  if (/^handover\./.test(code)) return "handover";
  if (/^(?:run\.|cli\.|host\.)/.test(code)) return "run";
  if (/^(?:kit\.|bypass\.|r24\.|report\.)/.test(code)) return "agent";
  return "build";
}

/** rozsah kontroly: soubor ≠ těleso ≠ výkres (N19-14: rada musí říct rozsah) */
export function scopeOf(code: string, actual: string): string {
  if (/^out\.|reload|step/.test(code) || /\bcheck=(?:ok|fail)/.test(actual)) return "file";
  if (/^solid\.|brep|valid/.test(code)) return "solid";
  if (/^(?:drawing\.|2d\.|draft\.)/.test(code)) return "drawing";
  if (/^(?:asm\.|mate\.|motion\.)/.test(code)) return "assembly";
  return "feature";
}

const DEL = /^(?:smaz|odebr|odstra|delete|remove|entfern|losch|lösch)/i;
const EDIT = /^(?:uprav|změn|zmen|posu|přejmen|prejmen|nastav|edit|change|move|rename|set|ander|änder|verschieb|umbenenn)/i;
/** typ změny podle příkazu (první a druhé slovo) */
export function changeOf(op: string): string {
  const w = op.trim().split(/\s+/).slice(0, 3);
  if (!w[0] || w[0].startsWith("(")) return "-";
  if (w.some((x) => DEL.test(x))) return "delete";
  if (w.some((x) => EDIT.test(x))) return "edit";
  if (/^(?:export|předat|predat|handover|uložit|ulozit|save|kontrola|check|měřit|merit|measure|stav|status)/i.test(w[0])) return "none";
  return "add";
}

/** pojmenovaná položka v hlášce (název komponenty, dokumentu, prvku): první text v uvozovkách */
function entityOf(text: string): string | null {
  const m = /„([^“]{1,120})“|"([^"]{1,120})"/.exec(text);
  return m ? (m[1] ?? m[2]) : null;
}

const opOf = (r: CadIssueReport) => r.operation.replace(/ · path=.*$/, "");

/** doplní fázi, rozsah a typ změny (pokud se vejdou) */
function tag(r: CadIssueReport): CadIssueReport {
  const code = r.code ?? "";
  const t = ` · phase=${phaseOf(code)} · scope=${scopeOf(code, r.actual)} · change=${changeOf(opOf(r))}`;
  return / · phase=/.test(r.actual) ? r : { ...r, actual: cut(r.actual + t) };
}

/**
 * Hlášení běhu s vazbami (viz hlavička). Vstup = kandidáti z `candidatesFromRun` (pořadí zachová), výstup = kandidáti
 * k deduplikaci a zařazení. Nic se neztratí: navazující a seskupené chyby jsou vypsané v hlášení příčiny / skupiny.
 */
export function chainRun(cands: ChainCand[], ctx: ChainCtx, h: ChainHelpers): ChainCand[] {
  const lines = ctx.script.split(/\r?\n/);
  const textAt = new Map<number, string>();
  for (const e of ctx.run.entries) if ((e.level === "error" || e.level === "warn") && typeof e.line === "number" && !textAt.has(e.line)) textAt.set(e.line, e.text);
  const errLines = new Set(ctx.run.entries.filter((e) => e.level === "error").flatMap((e) => (e.lines?.length ? e.lines : [e.line])).filter((x): x is number => typeof x === "number"));
  const feat = (step?: number) => (step && lines[step - 1]?.trim() ? h.featureOf(lines[step - 1]) : "-");

  // 1) příčina × následek: stejná pojmenovaná položka jako dřívější ✗
  const causeOf = new Map<ChainCand, ChainCand>();
  const causes: { ent: string; c: ChainCand }[] = [];
  const failingSorted = cands.filter((c) => failing(c.trigger)).sort((a, b) => (a.report.step ?? 0) - (b.report.step ?? 0));
  for (const c of failingSorted) {
    const ent = entityOf(textAt.get(c.report.step ?? -1) ?? "");
    if (!ent) continue;
    const cause = causes.find((x) => x.ent === ent && x.c !== c);
    if (cause) causeOf.set(c, cause.c);
    else causes.push({ ent, c });
  }
  // 2) seskupení klíče: ≥3 ✗ téhož kódu a typu prvku (mimo navazující)
  const keyGroups = new Map<string, ChainCand[]>();
  for (const c of failingSorted) {
    if (causeOf.has(c) || c.trigger !== "error") continue;
    const k = `${c.report.code}\u0000${feat(c.report.step)}`;
    keyGroups.set(k, [...(keyGroups.get(k) ?? []), c]);
  }
  const groupOf = new Map<ChainCand, ChainCand[]>();
  for (const g of keyGroups.values()) if (g.length >= 3) for (const c of g) groupOf.set(c, g);

  const out: ChainCand[] = [];
  const done = new Set<ChainCand[]>();
  for (const c of cands) {
    if (causeOf.has(c)) continue; // jde do hlášení příčiny
    let r = c.report;
    let fp = c.fp;
    const g = groupOf.get(c);
    if (g) {
      if (done.has(g)) continue;
      done.add(g);
      const steps = g.map((x) => x.report.step).filter((s): s is number => typeof s === "number");
      const ops = [...new Set(g.map((x) => opOf(x.report)))];
      let body = `${r.actual} · group count=${g.length} steps=${steps.map((s) => `L${s}`).join(",")}`;
      for (const [i, o] of ops.slice(1).entries()) {
        const next = `${body} · [${i + 2}] ${o}`;
        if (Array.from(next).length > MAX - 120) {
          body += ` · +${ops.length - 1 - i} more`;
          break;
        }
        body = next;
      }
      r = { ...r, actual: cut(body) };
      fp = h.fingerprint(r.code ?? "-", `run-key:${feat(r.step)}`, ctx.version, `${r.code} ${steps.join(",")}`);
    }
    if (failing(c.trigger)) {
      const fol = cands.filter((x) => causeOf.get(x) === c);
      if (fol.length) {
        const steps = fol.map((x) => x.report.step).filter((s): s is number => typeof s === "number");
        const codes = [...new Set(fol.map((x) => x.report.code ?? "-"))];
        r = { ...r, actual: cut(`${r.actual} · cause=L${r.step ?? "-"} follow-ups=${fol.length} steps=${steps.map((s) => `L${s}`).join(",")} codes=${codes.join(",")}`) };
      }
      // 3) náhradní cesta v témže běhu
      const f = feat(r.step);
      if (r.step && f !== "-" && f !== "?") {
        for (let i = r.step; i < lines.length; i++) {
          const ln = i + 1;
          if (!lines[i].trim() || errLines.has(ln) || h.featureOf(lines[i]) !== f) continue;
          r = { ...r, actual: cut(`${r.actual} · retry-ok=L${ln} via="${cut(h.maskCommand(lines[i]), 160)}"`) };
          break;
        }
      }
    }
    if (ASSUMED_GROUP_CODES.has(r.code ?? "") && c.trigger === "warn") fp = h.fingerprint(r.code!, "assumed-group", ctx.version, ctx.job ?? "-"); // N19-12
    out.push({ ...c, fp, report: tag(r) });
  }

  // 3b) náhradní cesta v dalším běhu relace: dřívější selhání, teď týž typ prvku bez ✗
  const failedNow = new Set(cands.filter((c) => failing(c.trigger)).map((c) => c.report.code));
  for (const f of ctx.earlierFailures) {
    if (failedNow.has(f.code) || f.feature === "-" || f.feature === "?") continue;
    const i = lines.findIndex((l, k) => l.trim() && !errLines.has(k + 1) && h.featureOf(l) === f.feature);
    if (i < 0) continue;
    const via = cut(h.maskCommand(lines[i]), 300);
    out.push({
      fp: h.fingerprint("report.retry-ok", f.feature, ctx.version, f.code),
      trigger: "friction",
      report: tag({
        kind: "friction",
        source: ctx.source,
        version: ctx.version,
        operation: cut(`${via} · path=retry`, CAD_ISSUE_LIMITS.operation),
        expected: `link: earlier failure ${f.code} (feature=${f.feature}) – first successful retry in this session`,
        actual: cut(`report.retry-ok · failed=${f.code} feature=${f.feature} · retry-ok=L${i + 1} via="${via}"`),
        code: "report.retry-ok",
        step: i + 1,
      }),
    });
  }
  return out;
}
