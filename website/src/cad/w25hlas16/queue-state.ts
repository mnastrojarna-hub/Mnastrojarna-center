/**
 * Vlna 25 kolo 16 (stopa hlas): fronta neodeslaných hlášení bez ztráty – izomorfní pravidla (CLI soubor i prohlížeč).
 *
 *  * HL16-2 / HL16-6: `safeIssue` – každé hlášení před zařazením projde očištěním (tajemství a odkaz s #fragmentem pryč,
 *    ořez po kódových bodech, žádná osamocená polovina UTF-16, prázdné pole = „-“) → `parseCadIssue` už nespadne a příjem
 *    hlášení trvale neodmítne.
 *  * HL16-4: `mergeState` – trojcestné sloučení (stav při načtení × můj stav × stav na disku teď): souběžné procesy nad
 *    toutéž výstupní složkou si nepřepíší položky fronty ani otisky (zápis pod zámkem souboru, auto-report-cli.ts).
 *  * HL16-5: `capQueue` – fronta nad mezí nezahazuje tiše: nejdřív sloučí shodná hlášení (stejný otisk příjmu), pak
 *    nejstarší; počty zahozených podle kódu nese jedno souhrnné hlášení `report.queue-overflow` (vždy se vejde).
 *  * HL16-6: `permanentFailure` – trvalé odmítnutí příjmem (HTTP 4xx mimo 408/429, neplatné hlášení) = hlášení se odloží
 *    stranou (`dead`) a fronta pokračuje dalšími položkami; místo něj odejde krátké `report.rejected` (kód a HTTP stav).
 */
import { CAD_ISSUE_LIMITS, parseCadIssue, type CadIssueReport, type CadIssueRequest } from "../issue-report";
import { cutCodePoints, scrubSensitive, wellFormed } from "./redact";
import { noteBug } from "../w28hlaseni/quiet";

/** jedno hlášení ve frontě (shodný tvar jako auto-report.ts `QueuedReport`) */
export type QItem = { fp: string; request: CadIssueRequest; tries: number; /** souhrn přetečení: zahozené počty podle kódu */ dropped?: Record<string, number> };
export type DeadItem = { fp: string; request: CadIssueRequest; why: string };
/** části stavu, se kterými pracuje tento modul (zbytek AutoReportState se slučuje obecně) */
export type QState = {
  v: 1;
  seen: Record<string, { count: number; id?: string }>;
  queue: QItem[];
  failures: { code: string; feature: string }[];
  bypassed: string[];
  disabled?: boolean;
  noticeShown?: boolean;
  runs: number;
  /** HL16-5: zahozeno při přetečení a ještě nenahlášeno (kód → počet) */
  dropped?: Record<string, number>;
  /** HL16-6: trvale odmítnutá hlášení odložená stranou (nejvýš DEAD_MAX) */
  dead?: DeadItem[];
};

export const OVERFLOW_CODE = "report.queue-overflow";
export const REJECTED_CODE = "report.rejected";
export const DEAD_MAX = 20;

const TEXT = ["version", "operation", "expected", "actual", "code"] as const;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/gu;

/** hlášení, které příjem přijme: tajemství pryč, bez řídicích znaků, well-formed UTF-16, délky po kódových bodech */
export function safeIssue(r: CadIssueReport): CadIssueReport {
  const out: CadIssueReport = { ...r };
  for (const k of TEXT) {
    const v = out[k];
    if (v === undefined) continue;
    const s = cutCodePoints(scrubSensitive(wellFormed(String(v)).replace(CONTROL, " ")).trim(), CAD_ISSUE_LIMITS[k]).trim();
    (out as Record<string, unknown>)[k] = s || "-";
  }
  if (out.step !== undefined) out.step = Number.isInteger(out.step) && out.step >= 1 ? Math.min(out.step, CAD_ISSUE_LIMITS.step) : undefined;
  if (out.step === undefined) delete out.step;
  if (out.duration_ms !== undefined) out.duration_ms = Math.max(0, Math.min(Math.round(Number(out.duration_ms) || 0), CAD_ISSUE_LIMITS.duration_ms));
  return out;
}

/** žádost pro frontu; null jen když hlášení nejde opravit (neznámý druh / zdroj) */
export function safeRequest(id: string, r: CadIssueReport): CadIssueRequest | null {
  try {
    return parseCadIssue({ p_request_id: id, p_report: safeIssue(r) });
  } catch (bug0) {
    noteBug(bug0, "queue-state.safeRequest");
    return null;
  }
}

/** otisk PŘÍJMU (druh, verze, zdroj, kód, příkaz) – shodná hlášení nad mezí příjem stejně jen započítá */
const intakeKey = (q: QItem) => {
  const p = q.request.p_report;
  return [p.kind, p.version, p.source, p.code ?? "", p.operation.toLowerCase()].join("\u0001");
};
const idOf = (q: { request: CadIssueRequest }) => q.request.p_request_id;
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** souhrnné hlášení zahozených položek (jen kódy a počty – žádný text hlášení) */
export function overflowIssue(dropped: Record<string, number>, version: string, source: CadIssueReport["source"], max: number): CadIssueReport {
  const total = Object.values(dropped).reduce((a, b) => a + b, 0);
  const codes = Object.entries(dropped)
    .sort((a, b) => b[1] - a[1])
    .map(([c, n]) => `${c.replace(/[^a-z0-9._-]/gi, "-")}=${n}`)
    .join(",");
  return {
    kind: "friction",
    source,
    version,
    operation: `report queue overflow · max ${max}`,
    expected: "every report reaches the intake; a long outage keeps the queue, the oldest or duplicate reports are merged only with a counted summary",
    actual: `${OVERFLOW_CODE} · dropped ${total} · ${codes}`,
    code: OVERFLOW_CODE,
  };
}

/** krátké hlášení místo trvale odmítnutého (kód, HTTP stav, délky polí – bez textu) */
export function rejectedIssue(dead: DeadItem, version: string, source: CadIssueReport["source"]): CadIssueReport {
  const p = dead.request.p_report;
  const lens = TEXT.map((k) => `${k}=${p[k] === undefined ? "-" : Array.from(String(p[k])).length}`).join(" ");
  return {
    kind: "bug",
    source,
    version,
    operation: `report delivery · intake rejected · code=${(p.code ?? "-").replace(/[^a-z0-9._-]/gi, "-")}`,
    expected: "the intake accepts every queued MNCAD report",
    actual: `${REJECTED_CODE} · ${dead.why.replace(/[^\w .:-]/g, "-").slice(0, 120)} · ${lens}`,
    code: REJECTED_CODE,
  };
}

/** chyba odeslání je trvalá (stejné hlášení nikdy neprojde) – ne výpadek sítě, časový limit ani kvóta */
export function permanentFailure(e: unknown): string | null {
  const m = e instanceof Error ? e.message : String(e);
  const http = /HTTP (\d{3})/.exec(m);
  if (http) {
    const s = Number(http[1]);
    return s >= 400 && s < 500 && s !== 408 && s !== 429 ? `HTTP ${s}` : null;
  }
  // neplatné hlášení (parseCadIssue v submitCadIssue) – opakování nepomůže
  if (/^(?:kind|source|version|operation|expected|actual|code|step|duration_ms|p_report|p_request_id|Use only|Expected a JSON):?/.test(m)) return `invalid: ${m.slice(0, 80)}`;
  return null;
}

/**
 * Fronta nad `max`: (1) shodná hlášení (otisk příjmu) se sloučí – zůstane nejstarší, (2) zbytek nejstarší první; každé
 * zahozené se započte do `dropped` (podle kódu) a jeho otisk se zapomene (další výskyt se nahlásí znovu). Souhrn
 * `report.queue-overflow` se vždy vejde (rezervované místo) a nahradí neodeslaný starší souhrn. Vrací počet zahozených teď.
 */
export function capQueue(st: QState, max: number, mk: (dropped: Record<string, number>) => QItem | null): number {
  let dropNow = 0;
  const regular = () => st.queue.filter((q) => !q.dropped);
  const drop = (q: QItem) => {
    const code = q.request.p_report.code ?? "-";
    st.dropped = st.dropped ?? {};
    st.dropped[code] = (st.dropped[code] ?? 0) + 1;
    if (!st.seen[q.fp]?.id) delete st.seen[q.fp];
    st.queue = st.queue.filter((x) => x !== q);
    dropNow++;
  };
  const room = Math.max(1, max - 1);
  if (regular().length > max || (Object.keys(st.dropped ?? {}).length > 0 && regular().length > room)) {
    // (1) sloučit shodná: od nejnovějšího, ponechat první výskyt
    const firstOf = new Map<string, QItem>();
    for (const q of regular()) if (!firstOf.has(intakeKey(q))) firstOf.set(intakeKey(q), q);
    for (const q of [...regular()].reverse()) {
      if (regular().length <= room) break;
      if (firstOf.get(intakeKey(q)) !== q) drop(q);
    }
    // (2) nejstarší první
    while (regular().length > room) drop(regular()[0]);
  }
  // souhrn: jeden, aktuální, pokud je co hlásit
  const total = Object.values(st.dropped ?? {}).reduce((a, b) => a + b, 0);
  const sums = st.queue.filter((q) => q.dropped);
  const same = sums.length === 1 && JSON.stringify(sums[0].dropped) === JSON.stringify(st.dropped ?? {});
  if (total > 0 && !same) {
    const s = mk(clone(st.dropped ?? {}));
    st.queue = st.queue.filter((q) => !q.dropped);
    if (s) st.queue.push(s);
  } else if (!total && sums.length) st.queue = st.queue.filter((q) => !q.dropped);
  return dropNow;
}

/** souhrn přetečení doručen: odečíst nahlášené počty */
export function overflowDelivered(st: QState, q: QItem): void {
  if (!q.dropped || !st.dropped) return;
  for (const [c, n] of Object.entries(q.dropped)) {
    const left = (st.dropped[c] ?? 0) - n;
    if (left > 0) st.dropped[c] = left;
    else delete st.dropped[c];
  }
  if (!Object.keys(st.dropped).length) delete st.dropped;
}

const numDelta = (cur: number | undefined, mine: number | undefined, base: number | undefined) => Math.max(0, (cur ?? 0) + ((mine ?? 0) - (base ?? 0)));

/**
 * Trojcestné sloučení stavu fronty: `base` = stav, který proces načetl (nebo naposledy zapsal), `mine` = jeho stav teď,
 * `cur` = co je na disku teď (mezitím zapsal jiný proces). Co proces přidal, se přidá; co odebral (odesláno, zahozeno
 * s počtem, odloženo), se odebere; co mezitím přidal jiný proces, zůstane. Čítače se sčítají po rozdílech.
 */
export function mergeState<T extends QState>(base: T | null, mine: T, cur: T | null): T {
  if (!cur) return clone(mine);
  const b = base ?? ({ v: 1, seen: {}, queue: [], failures: [], bypassed: [], runs: 0 } as unknown as T);
  const out = clone(cur);
  // fronta
  const baseIds = new Set(b.queue.map(idOf));
  const mineById = new Map(mine.queue.map((q) => [idOf(q), q]));
  const curIds = new Set(cur.queue.map(idOf));
  const baseById = new Map(b.queue.map((q) => [idOf(q), q]));
  const queue: QItem[] = [];
  for (const q of cur.queue) {
    const id = idOf(q);
    if (baseIds.has(id) && !mineById.has(id)) continue; // já odeslal / zahodil / odložil
    const m = mineById.get(id);
    queue.push(m ? { ...q, tries: Math.max(q.tries, m.tries, baseById.get(id)?.tries ?? 0) } : q);
  }
  const curFps = new Set(cur.queue.map((q) => q.fp));
  for (const q of mine.queue) {
    const id = idOf(q);
    if (baseIds.has(id) || curIds.has(id)) continue;
    if (!q.dropped && (curFps.has(q.fp) || cur.seen[q.fp]?.id)) continue; // totéž mezitím zařadil / odeslal jiný proces
    queue.push(clone(q));
  }
  out.queue = queue;
  // otisky
  const keys = new Set([...Object.keys(cur.seen), ...Object.keys(mine.seen), ...Object.keys(b.seen)]);
  const seen: QState["seen"] = {};
  for (const k of keys) {
    const c = cur.seen[k];
    const m = mine.seen[k];
    const o = b.seen[k];
    if (o && !m) continue; // já zapomněl (zahozeno s počtem)
    if (o && !c && m && m.count === o.count && !m.id) continue; // jiný proces zapomněl, já nic nezměnil
    if (!c && !m) continue;
    const id = m?.id ?? c?.id;
    seen[k] = { count: Math.max(1, numDelta(c?.count, m?.count, o?.count)), ...(id ? { id } : {}) };
  }
  out.seen = seen;
  // selhání, obejití, odložená
  const fk = (f: { code: string; feature: string }) => `${f.code}\u0001${f.feature}`;
  const fs = new Map([...cur.failures, ...mine.failures].map((f) => [fk(f), f]));
  out.failures = [...fs.values()].slice(-50);
  out.bypassed = [...new Set([...cur.bypassed, ...mine.bypassed])];
  const deadIds = new Set((cur.dead ?? []).map(idOf));
  const dead = [...(cur.dead ?? []), ...(mine.dead ?? []).filter((d) => !deadIds.has(idOf(d)))];
  if (dead.length) out.dead = dead.slice(-DEAD_MAX);
  // položka odložená kterýmkoli procesem už ve frontě není
  const deadAll = new Set(dead.map(idOf));
  out.queue = out.queue.filter((q) => !deadAll.has(idOf(q)));
  // zahozené počty
  const dk = new Set([...Object.keys(cur.dropped ?? {}), ...Object.keys(mine.dropped ?? {}), ...Object.keys(b.dropped ?? {})]);
  const dropped: Record<string, number> = {};
  for (const k of dk) {
    const n = numDelta(cur.dropped?.[k], mine.dropped?.[k], b.dropped?.[k]);
    if (n > 0) dropped[k] = n;
  }
  if (Object.keys(dropped).length) out.dropped = dropped;
  else delete out.dropped;
  // přepínače: moje změna vyhrává, jinak disk
  if (mine.disabled !== b.disabled) out.disabled = mine.disabled;
  if (mine.noticeShown !== b.noticeShown) out.noticeShown = mine.noticeShown;
  out.runs = numDelta(cur.runs, mine.runs, b.runs);
  // ostatní klíče (budoucí rozšíření): moje změna vyhrává
  for (const k of Object.keys(mine) as (keyof T)[]) {
    if (["v", "seen", "queue", "failures", "bypassed", "dead", "dropped", "disabled", "noticeShown", "runs"].includes(k as string)) continue;
    if (JSON.stringify(mine[k]) !== JSON.stringify(b[k])) out[k] = clone(mine[k]);
  }
  return out;
}
