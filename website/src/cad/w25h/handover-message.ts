/**
 * Vlna 25 kolo 8 (stopa r24s, R24 – pevná struktura): předávací zprávu sestaví MNCAD sám.
 *
 *  - `předat` uloží do záznamu protokolu (data záznamu `=` předání) strukturovaná data zprávy: stav, zakázku, revizi, počty
 *    protokolu, původ, otevřené body, otázky na kóty „?“ (R23) a odkaz;
 *  - po běhu (CLI `mncad run`, MCP `run`, HTTP) se z dat a zapsaných souborů složí zpráva `predani.txt` ve výstupní složce
 *    a vypíše se i na stdout mezi značkami;
 *  - agent odpoví uživateli touto zprávou beze změny a ničím jiným (kolo 10, r24z: přesná shoda, od kola 15 r24x po bajtech,
 *    tolerují se jen mezery na konci řádku a prázdné řádky) – kontrola odpovědi: `mncad odpoved <soubor>` (w25h/answer-check.ts, w25r24z/answer-exact.mjs).
 *
 * Volný text agenta (`předat "text"`) se do zprávy nedostane: je to jen poznámka (ℹ v protokolu), zpráva ji neobsahuje.
 * Důvod `předat blokováno "…"` se do zprávy dostane jen tehdy, když neobsahuje žádost o kontrolu / přenos odpovědnosti
 * (detektor žádostí w25r24z/agent-text.ts) – jinak zpráva uvede, že důvod byl vynechán.
 */
import { askLines } from "../w25pravda18/asks"; // kolo 18 (pravda): otázky k hodnotám bez zdroje
import { stopSessionLine } from "../w25msg3/stop-truth";
import { tr } from "../i18n";
import type { Entry, OutFile, RunReport } from "../engine/protocol-types";
import type { OpCtx } from "../engine/ops/util";
import { sayKv, say } from "../engine/ops/util";
import { defaultsLines, linkLine } from "../w25msg/msg-truth";
import { heldNameOut } from "../w25r24z/held-name";
import { fileNote, messageState, stateWhyLine } from "../w25msg2/msg-state";

export type HandoverMsgState = "hotovo" | "k-potvrzeni" | "blokovano";

/** data zprávy v záznamu `=` předání (jazykově nezávislá kromě textů otevřených bodů, které jsou v jazyce běhu) */
export type HandoverMsgData = {
  mncadHandover: 1;
  state: HandoverMsgState;
  doc: string;
  job?: string;
  rev?: string;
  counts: { match: number; mismatch: number; missing: number; illegible: number; estimate: number; change: number; unjustified: number };
  origin: string;
  open: string[];
  /** part (kolo 8, a21e): „?“ jen u části kóty – ptá se na toleranci / toleranci polohy, ne na hodnotu */
  questions: { ann: string; label: string; part?: "tol" | "pos" }[];
  /** kolo 18 (pravda): otázky pro uživatele k hodnotám bez zdroje (w25pravda18/value-source.ts) */
  asks?: string[];
  /** held (kolo 9, msg): proč se odkaz nepředává – BLOKOVÁNO / starší stav / sdílený dříve (w25msg/msg-truth.ts) */
  link?: { url: string; verified: boolean; held?: "blocked" | "stale" | "earlier" } | null;
  /** kolo 9 (msg): výchozí údaje razítka z Nastavení firmy, které zadání neuvádí */
  defaults?: import("../w25msg/msg-truth").MsgDefaults;
  /** kolo 13 (msg4, N2): dřívější selhání sdílení v zakázce, po kterém žádné sdílení neuspělo (w25msg4/share-failure.ts) */
  linkFail?: string;
  /** kolo 9 (msg): ✗ / ⚠ běhu navíc k bodům předání – doplní konec běhu (agent-state.ts), J open = počet bodů zprávy */
  extra?: string[];
  /** kolo 10 (a21g, V9-7): změny zadání v zakázce – pokyny uvnitř zadání a přepsání pozdějším zadáním (w25a21g/brief-diff.ts) */
  briefChanges?: string[];
  /** agent poslal volný text (předat "…") – do zprávy nepatří */
  note?: boolean;
  /** kolo 10 (r24z, V9-3): název dílu zachycený detektorem žádostí – ve zprávě se nikde neobjeví (w25r24z/handover-agent-text.ts) */
  heldName?: string;
  /** kolo 10 (msg2, V9-10): výstupy, které `předat` mělo vytvořit a nevytvořilo, s důvodem („PDF výkres: nevytvořeno – …“) */
  missingOut?: string[];
};

/** soubor předávací zprávy ve výstupní složce */
export const HANDOVER_FILE = "predani.txt";

/** záznam `=` předání s daty zprávy (prohlížečová konzole bez dat – zpráva se tam skládá z hlavního záznamu) */
export function sayHandover(ctx: OpCtx, kvText: string, data: HandoverMsgData, lines: string[]): void {
  if (ctx.log) {
    // konzole zapíše záznam `=` sama (ConsoleLog.push) – data se připojí k prvnímu záznamu `=` tohoto výpisu
    const rb = ctx.report as unknown as { add(e: Entry): Entry };
    const orig = rb.add;
    let done = false;
    rb.add = function (e: Entry): Entry {
      if (!done && e.level === "measure") {
        done = true;
        return orig.call(this, { ...e, data });
      }
      return orig.call(this, e);
    };
    try {
      sayKv(ctx, kvText, ...lines);
    } finally {
      rb.add = orig;
    }
    return;
  }
  ctx.report.measure(ctx.line, ctx.kind ?? "value", kvText, { ...(ctx.run.doc?.name !== undefined ? { doc: ctx.run.doc.name } : {}), data, detail: lines.join("\n") });
}

/** `předat "text"`: poznámka agenta se do předávací zprávy nedostane (R24, pevná struktura) */
export function noteIgnored(ctx: OpCtx): void {
  say(ctx, tr("→ volný text předání je jen poznámka: do předávací zprávy MNCADu se nedostane (R24) – odpověz uživateli zprávou {0} beze změny", HANDOVER_FILE));
}

/** důvod `předat blokováno "…"` do zprávy jen bez žádosti o kontrolu / přenosu odpovědnosti */
export async function checkedOpen(open: string[], blocked: string | null): Promise<string[]> {
  if (!blocked) return open;
  // vlna 25 kolo 10 (r24z, V9-9): detektor žádostí bez vrstvy „věta mimo povolené typy“ – „chybí / nemám / neumí“ není žádost
  const { agentRequests } = await import("../w25r24z/agent-text");
  if (!agentRequests(blocked).length) return open;
  const { blockedOpenPoint } = await import("../w25e/deliver-blocked");
  const point = blockedOpenPoint(blocked);
  return open.map((x) => (x === point ? tr("BLOKOVÁNO agentem – důvod do zprávy nepřevzat (žádal o kontrolu nebo přenášel odpovědnost, R24); důvod je v protokolu") : x));
}

const isData = (d: unknown): d is HandoverMsgData => !!d && typeof d === "object" && (d as { mncadHandover?: unknown }).mncadHandover === 1;

/** poslední předání běhu (data zprávy) */
export function handoverDataOf(r: Pick<RunReport, "entries">): HandoverMsgData | null {
  for (let i = r.entries.length - 1; i >= 0; i--) {
    const e: Entry = r.entries[i];
    if (e.level === "measure" && isData(e.data)) return e.data;
  }
  return null;
}

const STATE = (s: HandoverMsgState) => (s === "hotovo" ? tr("HOTOVO") : s === "k-potvrzeni" ? tr("K POTVRZENÍ") : tr("BLOKOVÁNO – nepředáno"));
const ORIGIN = (o: string) => (o === "native" ? tr("NATIVNÍ – deník zakázky přehrán v čisté relaci") : o === "imported" ? tr("S IMPORTEM") : tr("NEOVĚŘENO"));
const FMT = (f: OutFile) => (f.format === "pdf" ? tr("PDF výkres") : f.format === "mncad" ? "MNCAD" : f.format.toUpperCase());

export type MessageOpts = {
  /** cesta souboru, jak ji zpráva uvede (relativně k pracovní složce agenta) */
  path?: (f: OutFile) => string;
  /** řádek J hlavičky stavu (RunReport.agent.header[0]) */
  j?: string | null;
  /** jak zpráva označí svůj soubor */
  file?: string;
  /** záznamy běhu – ověření výkresu zpětným čtením (R19) u výstupů zprávy (kolo 10, msg2) */
  entries?: readonly Entry[];
};

/** předávací zpráva z dat předání a zapsaných souborů běhu */
export function handoverMessage(d: HandoverMsgData, files: readonly OutFile[], o: MessageOpts = {}): string {
  const c = d.counts;
  const L: string[] = [tr("MNCAD – předávací zpráva")];
  L.push([tr("Díl: {0}", d.doc), ...(d.job ? [tr("zakázka {0}", d.job)] : []), ...(d.rev ? [tr("revize {0}", d.rev)] : [])].join(" · "));
  // kolo 10 (msg2, V9-8): stav vychází z hlavičky J – zpráva nikdy neřekne HOTOVO, když J říká opak (w25msg2/msg-state.ts)
  const ms = messageState(d.state, o.j);
  L.push(tr("Stav: {0}", STATE(ms.state)));
  if (ms.why.length) L.push(stateWhyLine(d.state, ms.why));
  const stopped = stopSessionLine(o.j); // kolo 11 (msg3, Z4): STOP = relace neuložena
  if (stopped) L.push(stopped);
  L.push(tr("Protokol předání: SHODA {0} · NESHODA {1} · CHYBÍ {2} · NEČITELNÉ {3} · ODHAD {4} · ZMĚNA {5} · NEZDŮVODNĚNÉ {6}", c.match, c.mismatch, c.missing, c.illegible, c.estimate, c.change, c.unjustified));
  L.push(tr("Původ: {0}", ORIGIN(d.origin)));
  if (d.briefChanges?.length) {
    L.push(tr("Změny zadání ({0}):", d.briefChanges.length));
    d.briefChanges.forEach((x, i) => L.push(`  ${i + 1}) ${x}`));
  }
  // výstupy = soubory, které běh skutečně zapsal (i běh s ✗), s výsledkem ověření; nevytvořené výstupy předání s důvodem
  const outs = files;
  const miss = d.missingOut ?? [];
  if (!outs.length && !miss.length) L.push(tr("Výstupy: žádné"));
  else {
    L.push(!outs.length ? tr("Výstupy: žádné") : ms.state === "blokovano" ? tr("Výstupy (pracovní, nepředávat):") : tr("Výstupy:"));
    for (const f of outs) L.push(`  ${FMT(f)} – ${o.path ? o.path(f) : (f.path ?? f.name)}${fileNote(f, o.entries)}`);
    for (const x of miss) L.push(`  ${x}`);
  }
  // kolo 9 (msg): skutečný odkaz a proč se nepředává; výchozí údaje razítka; body = tentýž seznam jako J open
  L.push(!d.link?.url && d.linkFail ? tr("Odkaz: žádný – {0}", d.linkFail) : linkLine(d.link));
  // vlna 27 (MG27-08): bez odkazu uživatel výsledek na webu nemá – nabídka je přímo ve zprávě (agent k ní nic nepřidává, R24)
  if (!d.link?.url && !d.linkFail && ms.state !== "blokovano" && outs.length) L.push(tr("Chcete model otevřít v prohlížeči na počítači nebo telefonu? Napište „uložit odkaz“ – uloží se pod krátký odkaz s QR kódem."));
  L.push(...defaultsLines(d.defaults));
  const open = [...d.open, ...(d.extra ?? [])];
  if (!open.length) L.push(tr("Otevřené body: žádné"));
  else {
    L.push(tr("Otevřené body ({0}):", open.length));
    open.forEach((x, i) => L.push(`  ${i + 1}) ${x.replace(/\s+/g, " ").trim()}`));
  }
  if (d.asks?.length) L.push(...askLines(d.asks)); // kolo 18 (pravda)
  if (!d.questions.length && !d.asks?.length) L.push(tr("Otázky: žádné"));
  else {
    L.push(tr("Otázky ke kótám „?“ ({0}):", d.questions.length));
    d.questions.slice(0, 20).forEach((q, i) =>
      L.push(`  ${i + 1}) ${q.part === "pos" ? tr("kóta {0} „{1}“ – jaká je tolerance polohy?", q.ann, q.label) : q.part === "tol" ? tr("kóta {0} „{1}“ – jaká je tolerance?", q.ann, q.label) : tr("kóta {0} „{1}“ – jaká je správná hodnota?", q.ann, q.label)}`),
    );
  }
  if (o.j) L.push(o.j);
  L.push(tr("Zprávu sestavil MNCAD z protokolu předání ({0}).", o.file ?? HANDOVER_FILE));
  return heldNameOut(L.join("\n"), d.heldName) + "\n";
}

/** zpráva na stdout mezi značkami (značky do zprávy nepatří) */
export function messageBlock(text: string, file: string): string {
  return [
    tr("──── PŘEDÁVACÍ ZPRÁVA MNCADu ({0}) – odpověz uživateli přesně tímto textem a ničím jiným ────", file),
    text.replace(/\n$/, ""),
    tr("──── konec předávací zprávy · kontrola odpovědi: mncad odpoved <soubor> ────"),
  ].join("\n");
}
