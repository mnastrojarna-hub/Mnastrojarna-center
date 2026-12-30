/**
 * Automatická oprava (vlna 28, AG28-02): co se smí opravit samo a co se jen vrátí s označeným místem a příkazem.
 *
 * Samo: překlep s jediným návrhem MCADu, chybějící kóty, zastaralý list, uspořádání pohledů, uložení, které zadání výslovně
 * říká, a příkaz, který MCAD u hlášky sám ověřil. Nikdy samo: rozměr, tvar, materiál ani tolerance, kterou zadání nedává –
 * to je rozhodnutí člověka (R23). Čisté funkce bez jádra.
 */
import { parseAgentText } from "../agent";
import { CODE_ADVICE } from "../engine/code-advice";
import { isCode } from "../engine/codes";
import type { Entry } from "../engine/protocol-types";
import { tr } from "../i18n";

export type Repair = { command: string; why: string };
export type OpenPoint = { /** kde (řádek skriptu, dokument) */ where: string; what: string; /** přesný příkaz k provedení, když ho MCAD zná */ command?: string; /** co udělat, když příkaz závisí na rozhodnutí */ advice?: string };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** regulární výraz z překladového klíče: {0} {1}… = skupiny (hlášky jsou v jazyce běhu) */
function trRe(key: string, slots: number): RegExp {
  const t = tr(key, ...Array.from({ length: slots }, (_, i) => `\u0001${i}\u0002`));
  return new RegExp(esc(t).replace(/\u0001\d+\u0002/g, "(.+?)"), "u");
}

/** překlepy s návrhem MCADu; vrací opravený skript, seznam oprav a zbylé chyby zápisu */
export function fixTypos(script: string): { script: string; repairs: Repair[]; open: OpenPoint[] } {
  const lines = script.split(/\r?\n/);
  const repairs: Repair[] = [];
  const res = [trRe("neznámý příkaz „{0}“ – myslíte „{1}“? Příkazy: {2}", 3), trRe("neznámé slovo „{0}“ – myslíte „{1}“? Nic se neprovedlo, opravte řádek ({2})", 3)];
  let errors = parseAgentText(lines.join("\n")).errors;
  for (let guard = 0; guard < 40 && errors.length; guard++) {
    const hit = errors.map((e) => ({ e, m: res.map((r) => r.exec(e.message)).find(Boolean) })).find((x) => x.m && x.e.line > 0);
    if (!hit?.m) break;
    const i = hit.e.line - 1;
    const [, bad, good] = hit.m;
    const next = lines[i].replace(new RegExp(`(?<![\\p{L}\\d])${esc(bad)}(?![\\p{L}\\d])`, "iu"), good);
    if (next === lines[i]) break;
    const trial = [...lines];
    trial[i] = next;
    const after = parseAgentText(trial.join("\n")).errors;
    if (after.length > errors.length) break;
    lines[i] = next;
    repairs.push({ command: next.trim(), why: tr("řádek {0}: překlep „{1}“ → „{2}“", i + 1, bad, good) });
    errors = after;
  }
  return { script: lines.join("\n"), repairs, open: errors.map((e) => ({ where: tr("řádek {0}: {1}", e.line, (lines[e.line - 1] ?? "").trim()), what: e.message, advice: adviceOf("parse.error") })) };
}

function adviceOf(code: string | undefined): string | undefined {
  return code && isCode(code) ? tr(CODE_ADVICE[code].fix) : undefined;
}

/** opravy listu, které nemění údaje zadání: kód hlášky → příkazy */
const SHEET_FIX: Record<string, string[]> = {
  "drawing.default-sheet": ["výkres z modelu"],
  "drawing.sheet-empty": ["výkres z modelu"],
  "drawing.dims-incomplete": ["výkres dokótovat"],
  "drawing.outdated": ["výkres přepočítat"],
  "drawing.stale": ["výkres přepočítat"],
  "drawing.link-detached": ["výkres přepočítat"],
  "drawing.dim-detached": ["výkres přepočítat"],
  "drawing.tolerances-older": ["výkres aktualizovat tolerance"],
  "drawing.title-tolerances-missing": ["výkres nepředepsané ISO 2768-mK"],
  "drawing.overlap": ["výkres uspořádat"],
  "drawing.section-miss": ["výkres řez ano"],
  "drawing.gear-table-missing": ["výkres tabulka ozubení ano"],
};

/** příkazy, které MCAD u hlášky sám vyzkoušel („oprava ověřená MCADem: …“) – jen úpravy listu */
export function verifiedCommands(text: string): string[] {
  const m = trRe("oprava ověřená MCADem: {0} (překryvů na listu {1} → {2})", 3).exec(text);
  // bez opravy celého listu aspoň posun jedné značky nebo kóty, který MCAD u dvojice vyzkoušel („a2 × a9 → výkres upravit …“)
  const cmd = m?.[1].trim() ?? trRe("{0} (zbude překryvů {1})", 2).exec(text)?.[1].split("→").pop()?.trim();
  if (!cmd) return [];
  const p = parseAgentText(cmd);
  return !p.errors.length && p.ops.length && p.ops.every((o) => o.k === "drawingCmd") ? [cmd] : [];
}

/** poloha děr s uložením bez tolerance (R9c): hodnotu zadání nedává – popis dostane „?“ a list je K POTVRZENÍ, nic se neodhaduje */
function askCommands(e: Entry): string[] {
  const ids = e.code === "drawing.dim-untoleranced-functional" ? (e.data as { ask?: unknown } | undefined)?.ask : undefined;
  return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string" && /^a\d+$/.test(x)).map((x) => `kóta ${x} doplní zákazník poloha`) : [];
}

/** opravy podle záznamů běhu; `done` = už provedené příkazy (stejná oprava se neopakuje) */
export function sheetRepairs(entries: readonly Entry[], done: ReadonlySet<string>): Repair[] {
  const out: Repair[] = [];
  for (const e of entries) {
    if (e.level !== "warn" && e.level !== "error" && e.code !== "drawing.tolerances-older") continue;
    const own = verifiedCommands(e.text);
    for (const command of [...own, ...(own.length ? [] : (SHEET_FIX[e.code ?? ""] ?? askCommands(e)))]) if (!done.has(command) && !out.some((x) => x.command === command)) out.push({ command, why: e.text.slice(0, 200) });
  }
  return out;
}

/** hlášky, které nejsou vadou výstupu (hlášení, značka, výkon) – mezi otevřené body nepatří */
const NOT_OPEN = /^(?:handover\.|kit\.|report\.|run\.|live\.)/;

/** neopravená ✗ / ⚠ běhu jako otevřené body s místem (`lines` = skript běhu) */
export function openPoints(entries: readonly Entry[], lines: readonly string[]): OpenPoint[] {
  const out: OpenPoint[] = [];
  for (const e of entries) {
    if ((e.level !== "warn" && e.level !== "error") || NOT_OPEN.test(e.code ?? "")) continue;
    const src = e.line ? (lines[e.line - 1] ?? "").trim() : "";
    const where = [e.doc ? `„${e.doc}“` : "", src ? tr("řádek {0}: {1}", e.line!, src) : ""].filter(Boolean).join(" · ") || tr("celý běh");
    const command = verifiedCommands(e.text)[0];
    const advice = adviceOf(e.code);
    if (!out.some((x) => x.what === e.text)) out.push({ where, what: e.text, ...(command ? { command } : {}), ...(advice ? { advice } : {}) });
  }
  return out;
}

/** menší hodnoty selhaného zaoblení / sražení ke zkoušce (nikdy se nepoužijí samy – jen jako návrh příkazu) */
export function smallerCandidates(line: string): string[] {
  const m = /^(\s*(?:zaoblit|srazit|fillet|chamfer|verrunden|fase)\s+)(\d+(?:[.,]\d+)?)(\s.*)?$/iu.exec(line);
  if (!m) return [];
  const v = Number(m[2].replace(",", "."));
  const vals = [0.8, 0.6, 0.45, 0.3, 0.2, 0.1].map((k) => (v * k >= 2 ? Math.floor(v * k * 2) / 2 : Math.round(v * k * 10) / 10)).filter((x) => x > 0 && x < v);
  return [...new Set(vals)].map((x) => `${m[1]}${String(x).replace(".", ",")}${m[3] ?? ""}`);
}
