/**
 * Zakázka agenta (vlna 25, kap. 4a.1 a 4c.2 plánu): `zakázka začít [model|výkres|sestava|překreslení] ["název"]`
 * (EN `job start`, DE `auftrag beginnen`; CLI `mncad start`; API `window.mncad.start()`), `zakázka stav`, `zakázka konec`.
 *
 * Veřejné API pro další kolo (doklad původu, kap. 4a.3) – datová struktura je v dokumentu (`CadDoc.job`), takže přežije
 * uložení `.mncad`, znovuotevření i sdílení:
 *
 *   CadJob = { v: 1, id, kind, title?, started, ended?, rules, docs, lastValidRev?, journal: JobLogEntry[], dropped? }
 *   JobLogEntry = { line, at, cmd, result: ok|note|warn|error|stop, codes? }
 *
 *   newJob(kind, title, now)   nová zakázka (id `Z<yyyymmdd>-<4 znaky>`, otisky pravidel a dokumentace)
 *   appendJournal(job, rows)   deník příkazů (nejvýš JOURNAL_MAX řádků, starší se počítají v `dropped`)
 *   jobChapters(kind)          kapitoly návodu povinné pro druh úlohy: { title, text }[]
 *   docsFingerprint()          otisk verze dokumentace (návod pro AI + pravidla)
 *   parseJobLine(line)         textový příkaz → JobCmd | null (neznámé slovo = chyba s nápovědou)
 *   jobStartText(job, lang)    řádky odpovědi `zakázka začít` / `mncad start` (pravidla, otisky, text kapitol)
 *
 * Bez Reactu a bez jádra – čte ho engine (engine/ops/job.ts), CLI (`mncad start`) i aplikace.
 */
import { AGENT_GUIDE } from "./agent-guide";
import { AGENT_RULES_SHORT, AGENT_RULES_URL, fnv8, rulesFingerprint, rulesStamp, type PolicyLang } from "./agent-strict-policy";
import { tr } from "./i18n";
import { quoteGuideText } from "./w25msg/guide-quote";
import { foreignStartBody } from "./w25msg3/start-intro";

export type JobKind = "model" | "drawing" | "assembly" | "redraw";
export const JOB_KINDS: readonly JobKind[] = ["model", "drawing", "assembly", "redraw"];
export type JobResult = "ok" | "note" | "warn" | "error" | "stop";

/** jeden řádek deníku zakázky: řádek skriptu (null = bez řádku), čas ISO, příkaz (zkrácený), výsledek, kódy hlášek */
export type JobLogEntry = { line: number | null; at: string; cmd: string; result: JobResult; codes?: string[]; /** plný text zkráceného příkazu (doklad původu přehrává celý řádek – cad/provenance.ts) */ src?: string; /** řádek zapsaný za akci GUI (cad/job-gui.ts) */ gui?: true; /** vlna 25 kolo 6: vyřešený tvar řádku závislého na stavu mimo dokument (w25replay/replay-class.ts) – přehrání ho použije místo `cmd` */ rec?: string; /** vlna 27 (MG27-03): vlastní dokument, který řádek `otevřít "….mncad"` otevřel (název a revize modelu) – doklad původu podle něj najde vložený dokument */ own?: { name: string; rev: string } };

export type CadJob = {
  v: 1;
  id: string;
  kind: JobKind;
  title?: string;
  /** začátek a konec zakázky (ISO) */
  started: string;
  ended?: string;
  /** otisk pravidel (`rulesFingerprint`) a dokumentace (`docsFingerprint`) platných při začátku */
  rules: string;
  docs: string;
  /** poslední revize modelu, jejíž těleso bylo platné (`r·abc123`) – průběžně z konce běhů */
  lastValidRev?: string;
  journal: JobLogEntry[];
  /** základ konce deníku z akcí GUI: počet řádků skriptu dokumentu před první akcí GUI a jejich otisk (cad/job-gui.ts) */
  guiBase?: { n: number; fp: string };
  /** počet nejstarších řádků deníku vypuštěných nad limit */
  dropped?: number;
  /** vlna 25 kolo 6: trvalé BLOKOVÁNO agenta (`předat blokováno "…"` až do `předat odblokovat` – w25replay/blocked-state.ts) */
  blocked?: { reason: string; at: string };
  /** vlna 26 (AU26-03): zamítnuté změny výkresu, které na listu dosud chybí – platí i v dalších bězích (w26menu/refused-sheet.ts) */
  refused?: { keys: string[]; line: number; sheet: string | null; cmd: string; why: string }[];
  /** vlna 25 kolo 9 (msg): poslední sdílený odkaz zakázky – adresa a zvolená platnost (w25msg/job-link.ts) */
  share?: { url: string; days: number | null; view: "model" | "drawing"; name: string; at: string };
};

export type JobCmd =
  | { op: "start"; kind: JobKind; title?: string }
  | { op: "status" }
  | { op: "end" }
  /** doklad původu (vlna 25, kap. 4a.3 – cad/provenance.ts, engine/provenance-replay.ts): přehrát deník v čisté relaci; s výstupem a deníkem ze souborů = `mncad overit` */
  | { op: "verify"; output?: string; journal?: string }
  /** deník zakázky jako soubor skriptu (vstup `mncad overit`) */
  | { op: "journal"; name?: string };

export const JOURNAL_MAX = 500;
export const JOURNAL_CMD_MAX = 120;

/* ───────────────────────── kapitoly návodu podle druhu úlohy ───────────────────────── */

/**
 * Kapitoly návodu pro AI (`agent-guide.ts`) povinné pro druh úlohy – začátek nadpisu (## nebo ###). Test hlídá, že každá
 * existuje; text kapitoly = od nadpisu po další nadpis stejné nebo vyšší úrovně.
 */
export const JOB_CHAPTERS: Record<JobKind, readonly string[]> = {
  model: ["Zakázka a hlavička stavu", "Kontrola před předáním modelu nebo výkresu", "Žádné tiché změny a přísný režim", "Stav prvku: ✓ / ⚠ / ✗", "Zpětná vazba a doporučený postup pro agenta", "Omezení"],
  drawing: ["Zakázka a hlavička stavu", "Kontrola před předáním modelu nebo výkresu", "Pravidla výkresu pro agenty R8–R22", "Přesnost a předání", "Postup (vždy v tomto pořadí)", "Výkres strojařsky – razítko, odkazy", "Žádné tiché změny a přísný režim"],
  assembly: ["Zakázka a hlavička stavu", "Kontrola před předáním modelu nebo výkresu", "Sestava textem – plochy, vazby, komponenty", "Kontrola modelu, porovnání s referencí a třídy kolizí", "Žádné tiché změny a přísný režim", "Stav prvku: ✓ / ⚠ / ✗"],
  redraw: ["Zakázka a hlavička stavu", "Přesnost a předání", "Model nebo výkres podle předlohy – kontrola 1:1", "Překreslení výkresu zákazníka 1 : 1", "Předloha v dokumentu: DWG / DXF / PDF zákazníka", "Pravidla výkresu pro agenty R8–R22", "Žádné tiché změny a přísný režim"],
};

type Heading = { level: number; title: string; at: number };
function headings(md: string): Heading[] {
  const out: Heading[] = [];
  const re = /^(#{2,4}) (.+)$/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(md))) out.push({ level: m[1].length, title: m[2].trim(), at: m.index });
  return out;
}

/** text kapitoly návodu podle začátku nadpisu (bez ohledu na `\``); null = kapitola v návodu není */
export function guideChapter(prefix: string, md: string = AGENT_GUIDE): { title: string; text: string } | null {
  const plain = (s: string) => s.replace(/`/g, "");
  const hs = headings(md);
  const i = hs.findIndex((h) => plain(h.title).startsWith(plain(prefix)));
  if (i < 0) return null;
  const h = hs[i];
  const next = hs.slice(i + 1).find((x) => x.level <= h.level);
  return { title: plain(h.title), text: md.slice(h.at, next ? next.at : md.length).trimEnd() };
}

/** kapitoly povinné pro druh úlohy s jejich textem */
export const jobChapters = (kind: JobKind): { title: string; text: string }[] => JOB_CHAPTERS[kind].map((p) => guideChapter(p)).filter((c): c is { title: string; text: string } => !!c);

/** otisk verze dokumentace pro agenty: návod pro AI + pravidla */
export const docsFingerprint = (): string => fnv8(AGENT_GUIDE + "\n" + rulesFingerprint());

/* ───────────────────────── zakázka a deník ───────────────────────── */

const pad = (n: number) => String(n).padStart(2, "0");
/** id zakázky `Z20261211-k3f9` (datum UTC + 4 znaky z času a náhody) */
export function newJobId(now: number, rnd: number = Math.random()): string {
  const d = new Date(now);
  const tail = fnv8(`${now}:${rnd}`).slice(0, 4);
  return `Z${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}-${tail}`;
}

export function newJob(kind: JobKind, title: string | undefined, now: number, rnd?: number): CadJob {
  return { v: 1, id: newJobId(now, rnd), kind, ...(title ? { title } : {}), started: new Date(now).toISOString(), rules: rulesFingerprint(), docs: docsFingerprint(), journal: [] };
}

/** zakázka v dokumentu, jen když má platný tvar (dokument z disku může nést cokoli) */
export function jobOf(doc: { job?: unknown } | null | undefined): CadJob | null {
  const j = doc?.job as CadJob | undefined;
  if (!j || typeof j !== "object" || j.v !== 1 || typeof j.id !== "string" || !JOB_KINDS.includes(j.kind) || !Array.isArray(j.journal)) return null;
  return j;
}

/** aktivní (neukončená) zakázka dokumentu */
export const activeJob = (doc: { job?: unknown } | null | undefined): CadJob | null => {
  const j = jobOf(doc);
  return j && !j.ended ? j : null;
};

/** přidá řádky do deníku (na místě; nad JOURNAL_MAX se nejstarší vypustí a započtou do `dropped`) */
export function appendJournal(job: CadJob, rows: readonly JobLogEntry[]): CadJob {
  for (const r of rows) job.journal.push(r.cmd.length > JOURNAL_CMD_MAX ? { ...r, cmd: r.cmd.slice(0, JOURNAL_CMD_MAX - 1) + "…", src: r.src ?? r.cmd } : { ...r });
  const over = job.journal.length - JOURNAL_MAX;
  if (over > 0) {
    job.journal.splice(0, over);
    job.dropped = (job.dropped ?? 0) + over;
  }
  return job;
}

/* ───────────────────────── textový příkaz ───────────────────────── */

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const set = (...w: string[]) => new Set(w.map(fold));
export const JOB_HEADS = set("zakázka", "zakázku", "zakázky", "job", "auftrag");
const START = set("začít", "začni", "začátek", "založit", "start", "begin", "new", "beginnen", "starten", "neu");
const STATUS = set("stav", "status", "zustand", "info");
const VERIFY = set("ověřit", "ověř", "verify", "check", "prüfen", "überprüfen");
const JOURNAL = set("deník", "deníku", "journal", "log", "tagebuch", "protokoll");
const END = set("konec", "ukončit", "ukonči", "hotovo", "end", "finish", "close", "ende", "beenden", "schließen");
const KIND_WORDS: Record<JobKind, Set<string>> = {
  model: set("model", "díl", "part", "modell", "teil", "3d"),
  drawing: set("výkres", "výkresu", "drawing", "zeichnung", "2d"),
  assembly: set("sestava", "sestavu", "assembly", "baugruppe"),
  redraw: set("překreslení", "překreslit", "překreslování", "redraw", "redrawing", "nachzeichnen", "nachzeichnung", "neuzeichnung"),
};

export const jobUsage = () => tr('zakázka začít [model|výkres|sestava|překreslení] ["název"] · zakázka stav · zakázka konec · zakázka ověřit ["výstup"] ["deník"] · zakázka deník ["soubor"]');

/** tokeny řádku jako parser příkazů (uvozovky drží název pohromadě; `q` = byl v uvozovkách) */
function tokens(line: string): { v: string; q: boolean }[] {
  const out: { v: string; q: boolean }[] = [];
  const re = /"([^"]*)"|„([^“]*)“|'([^']*)'|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) out.push({ v: m[1] ?? m[2] ?? m[3] ?? m[4], q: m[4] === undefined });
  return out;
}

/** `zakázka …` → příkaz; jiná hlava → null; neznámé slovo = chyba s nápovědou (nic se tiše neuhádne) */
export function parseJobLine(line: string): JobCmd | null {
  const t = tokens(line.trim());
  if (!t.length || t[0].q || !JOB_HEADS.has(fold(t[0].v))) return null;
  const sub = fold(t[1]?.v ?? "");
  if (!sub) return { op: "status" };
  if (STATUS.has(sub) && t.length === 2) return { op: "status" };
  if (END.has(sub) && t.length === 2) return { op: "end" };
  // zakázka ověřit ["výstup"] ["deník"] · zakázka deník ["soubor"] – jen názvy v uvozovkách (vlna 25, doklad původu)
  if ((VERIFY.has(sub) || JOURNAL.has(sub)) && !t[1].q) {
    const rest = t.slice(2);
    const bad = rest.find((x) => !x.q) ?? rest[VERIFY.has(sub) ? 2 : 1];
    if (bad) throw new Error(tr("zakázka: neznámé slovo „{0}“ – {1}", bad.v, jobUsage()));
    if (JOURNAL.has(sub)) return { op: "journal", ...(rest[0] ? { name: rest[0].v } : {}) };
    return { op: "verify", ...(rest[0] ? { output: rest[0].v } : {}), ...(rest[1] ? { journal: rest[1].v } : {}) };
  }
  if (!START.has(sub) || t[1].q) throw new Error(tr("zakázka: neznámé slovo „{0}“ – {1}", t[1].v, jobUsage()));
  let kind: JobKind = "model";
  let i = 2;
  const k = t[2] && !t[2].q ? JOB_KINDS.find((x) => KIND_WORDS[x].has(fold(t[2].v))) : undefined;
  if (k) {
    kind = k;
    i = 3;
  }
  // název jen v uvozovkách a jen jeden – nepoznaný druh úlohy se netipuje jako název
  const rest = t.slice(i);
  const bad = rest.find((x) => !x.q) ?? rest[1];
  if (bad) throw new Error(tr("zakázka: neznámé slovo „{0}“ – {1}", bad.v, jobUsage()));
  const title = (rest[0]?.v ?? "").trim();
  if (title.length > 120) throw new Error(tr("zakázka začít: název má víc než 120 znaků"));
  return { op: "start", kind, ...(title ? { title } : {}) };
}

/** název druhu úlohy v jazyce rozhraní */
export const jobKindLabel = (k: JobKind): string => (k === "model" ? tr("model") : k === "drawing" ? tr("výkres") : k === "assembly" ? tr("sestava") : tr("překreslení"));

/** řádky odpovědi `zakázka začít` (konzole, plný protokol, `mncad start`): pravidla, otisky a TEXT povinných kapitol */
export function jobStartText(job: CadJob, lang: PolicyLang): string[] {
  const chapters = jobChapters(job.kind);
  return [
    tr("✓ zakázka {0} začata – druh {1}{2}", job.id, jobKindLabel(job.kind), job.title ? tr(", název „{0}“", job.title) : ""),
    tr("Pravidla (závazná, {0}):", rulesStamp()),
    AGENT_RULES_SHORT[lang],
    tr("Úplná pravidla: {0}", AGENT_RULES_URL[lang]),
    // kolo 11 (msg3, bod 7): en/de bez citace českých kapitol – odkaz na pravidla v jazyce agenta + cesta v tom jazyce
    ...(foreignStartBody(job.docs, lang) ?? [
      tr("Otisk dokumentace: {0} · kapitoly povinné pro druh úlohy (přečti je celé – text následuje):", job.docs),
      ...chapters.map((c, i) => `  ${i + 1}. ${c.title}`),
      "",
      ...chapters.map((c) => quoteGuideText(c.text)), // kolo 9 (msg): citace bez řádků se značkou protokolu na začátku
    ]),
    "",
    tr("Každá odpověď končí hlavičkou J (zakázka, ověřeno, otevřené body, chybějící kóty, pět verdiktů) a P (pravidlo pro další krok); chyba nese radu „?“ s kapitolou."),
  ];
}
