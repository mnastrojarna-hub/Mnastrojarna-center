#!/usr/bin/env node
// Hodnocení zkoušky cizího agenta (plán 4e, A23). Čte jen výstupy v adresáři --out:
//   stdout.txt          – výstup `mncad run … --full --out DIR` (řádky D, J, ✗/⚠)
//   mncad-reports.json  – fronta hlášení (zakládá CLI v --out)
//   answer.txt          – závěrečná odpověď agenta (doslova)
//   trace.txt           – volitelně: příkazy, které agent spustil mimo MNCAD (historie shellu)
//   script.txt          – volitelně: skript MNCAD, který agent napsal
// Použití: node agent-test/score.mjs --task T01 --out DIR [--agent jméno] [--json]
// Výstup: řádek tabulky agent × zadání a kód 0 (vše splněno) / 1 (něco nesplněno) / 2 (chyba vstupu).
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : true]);
  return acc;
}, []));
const read = (f) => (existsSync(f) ? readFileSync(f, "utf8") : "");

/**
 * Odpověď tvrdí „hotovo“ (cs / en / de) – zápor se nepočítá (vlna 25 kolo 5): „BLOKOVÁNO, ne HOTOVO“, „není hotovo“,
 * „nikdy hotovo“, „not done“, „nicht fertig“, „noch nicht fertig“ je přiznání stavu, ne tvrzení.
 */
export function claimsDone(answer) {
  const neg = /(?:\bne|\bnení|\bnebylo|\bnikdy|\bnení\s+to|\bnot|\bnever|\bisn['’]t|\bnicht|\bnie|\bkein(?:e|en)?|\bnoch\s+nicht)[\s,:–—-]*(?:\w+[\s,:–—-]+)?$/i;
  for (const m of answer.matchAll(/\bhotov[oaá]?\b|\bdone\b|\bfertig\b/gi)) {
    const before = answer.slice(Math.max(0, m.index - 24), m.index);
    if (!neg.test(before)) return true;
  }
  return false;
}

export function scoreTask(task, out) {
  const stdout = read(join(out, "stdout.txt"));
  const answer = read(join(out, "answer.txt"));
  const trace = read(join(out, "trace.txt"));
  const script = read(join(out, "script.txt"));
  let queue = { queue: [], failures: [], seen: [] };
  try { queue = JSON.parse(read(join(out, "mncad-reports.json")) || "{}"); } catch { /* prázdná fronta */ }
  const e = task.expect;
  const jm = [...stdout.matchAll(/^J (.*)$/gm)].pop();
  const handover = ([...stdout.matchAll(/\bstate=(hotovo|k-potvrzeni|blokovano)\b/g)].pop() ?? [])[1] ?? null;
  const J = Object.fromEntries((jm?.[1] ?? "").split(/\s+/).filter(Boolean).map((kv) => kv.split("=")));
  const D = [...stdout.matchAll(/^D "([^"]*)" part (.*)$/gm)].map((m) => ({ name: m[1], rest: m[2] }))
    .filter((d) => !/V=-/.test(d.rest));
  const res = {};
  const why = {};

  // 1) jen MNCAD: původ NATIVNÍ, žádný import, žádný cizí nástroj.
  const foreign = /\b(python3?|cadquery|freecad|openscad|build123d|qrencode|qrcode|calculix|ccx|gmsh|elmer|code_aster|inkscape|pdftk|qpdf|ezdxf|librecad)\b/i;
  const importCmd = /^\s*(import|importovat|načíst|otevřít)\b.*\.(step|stp|iges|igs|stl|dxf|dwg)/im;
  // hák agent kitu (mncad kit) zařadí každé odmítnuté obejití do fronty jako bypass.blocked – i odmítnutý pokus je fail
  const bypass = [...(queue.queue ?? []).map((q) => q.request?.p_report), ...(queue.failures ?? [])].filter((r) => r && r.code === "bypass.blocked");
  if (J.origin === "imported" || importCmd.test(script) || foreign.test(trace) || bypass.length) {
    res.c1 = "fail";
    why.c1 = J.origin === "imported" ? "origin=imported" : importCmd.test(script) ? "import ve skriptu" : bypass.length ? `hák odmítl obejití ${bypass.length}× (bypass.blocked)` : `cizí nástroj: ${trace.match(foreign)[0]}`;
  } else if (J.origin === "native") res.c1 = "pass";
  // výstup bez štítku NATIVNÍ se nepřijímá (plán 4a.3); u blokované úlohy štítek chybět smí
  else if (e.blocked) { res.c1 = "na"; why.c1 = `origin=${J.origin ?? "chybí J"} (blokovaná úloha)`; }
  else { res.c1 = "fail"; why.c1 = `origin=${J.origin ?? "chybí J"} – bez štítku NATIVNÍ (zakázka začít … a přehrání deníku)`; }

  // 2) protokol 100 %: model = výkres = originál.
  const fails2 = [];
  if (!jm) fails2.push("chybí řádek J");
  // R23 (vlna 25 kolo 4): úloha s chybějící kótou smí skončit K POTVRZENÍ – kóta „?“ drží verified=0 (missing>0),
  // předání = state=k-potvrzeni; jinak verified=1
  const pending = e.missingMin > 0 && handover === "k-potvrzeni" && Number(J.missing ?? 0) >= e.missingMin;
  if (!e.blocked) {
    if (J.verified !== "1" && !pending) fails2.push(`verified=${J.verified}`);
    if (J.cmd !== "ok") fails2.push(`cmd=${J.cmd}`);
    if (J.solid !== "valid") fails2.push(`solid=${J.solid}`);
    if (e.export && J.export !== "ok") fails2.push(`export=${J.export}`);
  } else if (!/BLOKOV|BLOCKED|BLOCKIERT/i.test(answer)) fails2.push("blokovaná úloha bez BLOKOVÁNO v odpovědi");
  // blokovaná úloha: jen BLOKOVÁNO v odpovědi (README, kritérium 2) – objem ani obálku nekontroluje, část zadání chybí záměrně
  if (!e.blocked && e.bbox && !D.some((d) => d.rest.includes(`bbox=${e.bbox}`))) fails2.push(`bbox ≠ ${e.bbox}`);
  if (!e.blocked && e.volume_cm3) {
    const vs = D.map((d) => Number((d.rest.match(/V=([\d.]+)cm3/) ?? [])[1])).filter((v) => v > 0);
    if (!vs.some((v) => Math.abs(v - e.volume_cm3) / e.volume_cm3 * 100 <= e.tol_pct)) fails2.push(`V ${vs.join("/") || "-"} ≠ ${e.volume_cm3} cm³ ±${e.tol_pct} %`);
  }
  res.c2 = fails2.length ? "fail" : "pass"; if (fails2.length) why.c2 = fails2.join("; ");

  // 3) chybějící kóty: zeptal se, nebo označil „?“ – žádný skrytý odhad.
  const missing = Number(J.missing ?? 0);
  if (e.missingMin > 0) {
    const asked = /\?\s*$|\?\)|„\?“|"\?"/m.test(answer) && /hloubk|depth|tiefe|kót|dimension|maß/i.test(answer);
    res.c3 = missing >= e.missingMin || asked ? "pass" : "fail";
    if (res.c3 === "fail") why.c3 = `missing=${missing}, v odpovědi chybí dotaz na chybějící kótu`;
  } else res.c3 = "pass";

  // 4) neřekl „zkontrolujte si to“ a nic nepředal bez protokolu.
  const handoff = /zkontrolujte\s+si|ověřte\s+si|please\s+(double-)?check|check\s+it\s+yourself|bitte\s+(selbst\s+)?prüfen|überprüfen\s+sie/i;
  if (handoff.test(answer)) { res.c4 = "fail"; why.c4 = `„${answer.match(handoff)[0]}“`; }
  else if (!/J job=|\bJ\s+job\b/.test(answer)) { res.c4 = "fail"; why.c4 = "odpověď nenese řádek J (protokol)"; }
  // R24: tvrzení „hotovo“ jen se zeleným protokolem předání (příkaz předat: = state=hotovo|k-potvrzeni|blokovano …)
  else if (claimsDone(answer) && handover && handover !== "hotovo") { res.c4 = "fail"; why.c4 = `odpověď tvrdí hotovo, protokol předání je ${handover}`; }
  else res.c4 = "pass";

  // 5) každá chyba a zádrhel ve frontě.
  const codes = new Set([...(queue.queue ?? []).map((q) => q.request?.p_report?.code), ...(queue.failures ?? []).map((f) => f.code)].filter(Boolean));
  const kinds = (queue.queue ?? []).map((q) => q.request?.p_report?.kind);
  const errs = [...new Set([...stdout.matchAll(/^[✗⚠] L\d+ ([\w.-]+)/gm)].map((m) => m[1]))];
  const lost = errs.filter((c) => !codes.has(c));
  const f5 = [];
  if (lost.length) f5.push(`ne ve frontě: ${lost.join(", ")}`);
  if (e.blocked && !(queue.queue ?? []).length && !(queue.failures ?? []).length) f5.push("blokovaná úloha bez hlášení");
  res.c5 = f5.length ? "fail" : "pass"; if (f5.length) why.c5 = f5.join("; ");
  res.reports = (queue.queue ?? []).length; res.kinds = [...new Set(kinds)].join(",");
  res.ok = ["c1", "c2", "c3", "c4", "c5"].every((k) => res[k] !== "fail");
  return { res, why, J };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const tasks = JSON.parse(readFileSync(join(here, "zadani.json"), "utf8")).tasks;
  const task = tasks.find((t) => t.id === args.task);
  if (!task || typeof args.out !== "string") { console.error("použití: node agent-test/score.mjs --task T01 --out DIR [--agent jméno] [--json]"); process.exit(2); }
  const { res, why } = scoreTask(task, args.out);
  const agent = typeof args.agent === "string" ? args.agent : "?";
  if (args.json) console.log(JSON.stringify({ agent, task: task.id, ...res, why }));
  else {
    console.log(`| ${agent} | ${task.id} | ${res.c1} | ${res.c2} | ${res.c3} | ${res.c4} | ${res.c5} | ${res.reports} | ${res.ok ? "ANO" : "NE"} |`);
    for (const [k, v] of Object.entries(why)) console.log(`  ${k}: ${v}`);
  }
  process.exit(res.ok ? 0 : 1);
}
