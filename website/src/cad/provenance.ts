/**
 * Doklad původu výstupu (vlna 25, kap. 4a.3 plánu – A10): deník nativních příkazů zakázky (`CadDoc.job.journal`, cad/job.ts)
 * je SKRIPT, který MCAD přehraje v čisté relaci (engine/provenance-replay.ts) a porovná geometrii (objem, plochy, obálka,
 * počty ploch / hran / těles, otisk) a kóty výkresu. Výstup (STEP, PDF, DXF, sdílený odkaz) pak nese jeden ze tří štítků:
 *
 *   NATIVNÍ – ověřeno přehráním · S IMPORTEM (importy vyjmenované) · NEOVĚŘENO
 *
 * Tento modul je čistý (bez jádra a Reactu): skript z deníku, importy, otisky, verdikt a texty štítku. Výsledek přehrání se
 * NEUKLÁDÁ do dokumentu (soubor z disku by si ho mohl vymyslet) – drží ho jen tato relace (`rememberProof`), klíčem je
 * zakázka + otisk deníku + revize modelu. Dokument otevřený ze souboru tedy NATIVNÍ dostane až po vlastním přehrání.
 *
 * Pravidla, která nejdou obejít:
 *  - kterýkoli prvek `import` v dokumentu (STEP / BREP / STL / IGES …, i z GUI) nebo řádek deníku, který do modelu vnáší
 *    soubor (otevřít "…", skica import "…", podklad převést …), = S IMPORTEM; NATIVNÍ nikdy;
 *  - vlastní dokument (`otevřít "podsestava.mcad"`, vlna 27 MG27-03) není cizí import, ale ani důkaz: NATIVNÍ jen když se
 *    přehrál i jeho vlastní deník a dal tentýž model; bez deníku, s jiným výsledkem nebo bez souboru = NEOVĚŘENO. Cizí
 *    soubor kdekoli uvnitř (díl, podsestava v podsestavě, vložený STEP, řádek deníku vloženého dokumentu) = S IMPORTEM;
 *  - deník neúplný (nad limit řádků), bez zakázky, nebo přehrání nedá stejnou geometrii / kóty = NEOVĚŘENO;
 *  - NATIVNÍ jen po přehrání v této relaci, jehož výsledek odpovídá nynější revizi modelu a nynějšímu deníku.
 */
import { parseAgentText, type AgentOp } from "./agent";
import { fnv8 } from "./agent-strict-policy";
import { codeDef } from "./engine/codes";
import { tr } from "./i18n";
import { jobOf, journalOf, type CadJob, type JobLogEntry } from "./job";
import { lineReplayClass } from "./w25replay/replay-class";
import type { CadDoc, Feature } from "./types";
import { noteBug } from "./w28hlaseni/quiet";

export type OriginKind = "native" | "imported" | "undetermined";

/** otisk geometrie dílu: objem, povrch, obálka, počty (zaokrouhleno – stejné číslo v prohlížeči i v CLI) */
export type GeoPrint = { V: number; A: number; bbox: [number, number, number, number, number, number]; faces: number; edges: number; solids: number };

/** výsledek přehrání deníku (engine/provenance-replay.ts) */
export type Proof = {
  ok: boolean;
  /** zakázka a otisk deníku, ze kterého se přehrávalo */
  job: string;
  journal: string;
  /** revize modelu, pro kterou přehrání platí (`r·…`) */
  rev: string;
  /** otisk geometrie originálu a přehrání; otisk kót výkresu (null = dokument nemá list) */
  geo: string | null;
  replayGeo: string | null;
  dims: string | null;
  replayDims: string | null;
  /** počet přehraných řádků a běhů */
  lines: number;
  runs: number;
  /** proč ne NATIVNÍ (prázdné u ok) */
  reasons: string[];
  at: string;
};

/** štítek pro výstup a protokol */
export type Origin = {
  kind: OriginKind;
  /** importy (soubory a prvky), u S IMPORTEM vždy aspoň jeden */
  imports: string[];
  job: string | null;
  journal: string | null;
  /** počet přehrávaných řádků deníku, ke kterým štítek patří */
  lines: number;
  rev: string | null;
  geo: string | null;
  dims: string | null;
  /** proč není NATIVNÍ (u undetermined) */
  reasons: string[];
};

/* ───────────────────────── deník → skript ───────────────────────── */


/** přípony souborů, které do modelu nebo listu vnášejí cizí geometrii */
const IMPORT_EXT = /\.(step|stp|brep|brp|stl|iges|igs|obj|3mf|gltf|glb|wrl|vrml|dxf|dwg|pdf|svg|png|jpe?g|mn?cad|json)\b/i;
/** vlastní dokument programu */
const OWN_EXT = /\.(mn?cad|json)$/i;
/** názvy souborů v uvozovkách na řádku */
const quoted = (line: string): string[] => [...line.matchAll(/"([^"]+)"|„([^“]+)“/g)].map((m) => (m[1] ?? m[2]).trim());

/** importy řádku deníku: soubory v uvozovkách s geometrickou příponou; převod podkladu skici na entity */
export function lineImports(cmd: string): string[] {
  const files = quoted(cmd).filter((f) => IMPORT_EXT.test(f));
  if (/^(podklad|underlay|unterlage)\s+(převést|prevest|convert|umwandeln)\b/i.test(cmd.trim())) files.push(tr("podklad skici převedený na entity"));
  return files;
}

/** celý text řádku deníku (deník zkracuje dlouhé příkazy pro výpis, plný text nese `src`) */
export const entryText = (e: JobLogEntry): string => e.rec ?? e.src ?? e.cmd;

export type ReplayRun = { at: string; lines: string[] };

/** operace řádku (neznámý / chybný řádek = prázdné pole) */
function lineOps(line: string): AgentOp[] {
  try {
    return parseAgentText(line).ops;
  } catch (bug0) {
    noteBug(bug0, "provenance.lineOps");
    return [];
  }
}

/**
 * Vlna 25 kolo 5 (stopa job): `předat` je výstup, ne krok modelu – při přehrání se nevykonává (jinak by přehrání znovu
 * vyhodnotilo text zprávy a ✗ handover.false-claim shodilo původ). Text v uvozovkách u předání, zadání a zdroje kóty je
 * řeč uživatele / agenta, nikdy soubor – jména souborů v něm nejsou importy.
 */
const isTextOnly = (o: AgentOp): boolean => o.k === "handover" && (o.cmd.op === "deliver" || o.cmd.op === "brief" || o.cmd.op === "dimsrc");

/**
 * jak řádek deníku vstupuje do přehrání: vynechat (výstup, výpis…), nebo přehrát s importy řádku. Vlna 25 kolo 6 (stopa
 * replay): třída každého příkazu z w25replay/replay-class.ts – řádek závislý na stavu mimo dokument (`external`: poslední
 * odkaz běhu, dnešní datum …) se přehraje jen ve vyřešeném tvaru zapsaném při běhu (`JobLogEntry.rec`), jinak se vynechá.
 */
type LineRole = { skip: true } | { skip: false; imports: string[]; own?: string[] };
const roles = new Map<string, LineRole>();
function replayLine(text: string): LineRole {
  // týž řádek se čte mnohokrát (otisk, štítek, deníky vložených dokumentů velké sestavy) – role závisí jen na textu
  const known = roles.get(text);
  if (known) return known;
  const r = lineRole(text);
  if (roles.size > 20000) roles.clear();
  roles.set(text, r);
  return r;
}
function lineRole(text: string): LineRole {
  const ops = lineOps(text);
  const cls = lineReplayClass(ops);
  if (ops.length && (cls === "output" || cls === "external")) return { skip: true };
  if (ops.length && ops.every(isTextOnly)) return { skip: false, imports: [] };
  if (cls === "import") {
    const names = ops.flatMap((o) => (o.k === "open" ? [o.name] : []));
    const own = names.filter((n) => OWN_EXT.test(n.trim()) && !/^[a-z]+:\/\//i.test(n.trim()));
    const q = quoted(text);
    const foreign = (q.length ? q : names.length ? names : [text]).filter((n) => !own.includes(n));
    return { skip: false, imports: foreign, ...(own.length ? { own } : {}) };
  }
  return { skip: false, imports: lineImports(text) };
}

/**
 * ✗ jen z verdiktu kontroly (kód, který je v registru varováním a ✗ je jen přísným vynucením – např. `drawing.dims-incomplete`
 * po `kótovat nic`): příkaz se provedl a změnil dokument, přehrání ho proto musí zopakovat (vlna 25 kolo 3, integrace).
 * Řádek bez kódů nebo s kódem chyby (op.failed, parse.error, feature.failed…) se nepřehrává – nic nezměnil.
 */
export const verdictOnly = (e: Pick<JobLogEntry, "codes">): boolean => !!e.codes?.length && e.codes.every((c) => {
  const d = codeDef(c);
  return !!d && d.level !== "error";
});
/**
 * Vlna 25 kolo 6 (stopa replay): řádek deníku, který změnil dokument, a proto se přehrává – ok / note / warn, ✗ jen z verdiktu
 * kontroly (`verdictOnly`) a ✗ `feature.failed`: prvek se do stromu zapsal, jen se nepostavil (hláška přijde až s přestavbou na
 * konci běhu – `předat` v témže běhu ho ještě viděl jako ok; bez něj by další proces přehrál strom o prvek kratší).
 */
export const journalReplayable = (e: Pick<JobLogEntry, "result" | "codes">): boolean =>
  e.result !== "stop" && (e.result !== "error" || verdictOnly(e) || (!!e.codes?.length && e.codes.every((c) => c === "feature.failed" || verdictCode(c))));

/** ✗ přehrání, které je jen verdiktem kontroly (viz `verdictOnly`) – shodu dokládá porovnání geometrie a kót, ne tento verdikt */
export const verdictCode = (code: string | undefined): boolean => {
  const d = code ? codeDef(code) : undefined;
  return !!d && d.level !== "error";
};

/**
 * Skript přehrání z deníku: běhy v pořadí (řádky jednoho běhu mají týž čas `at`), jen řádky s výsledkem ok / note / warn
 * a ✗ jen z verdiktu kontroly (`verdictOnly`; ostatní ✗ a STOP model nezměnily), bez výstupů, výpisů, kontrol a zakázky. Importy deníku se vyjmenují zvlášť.
 */
export function replayScript(journal: readonly JobLogEntry[]): { runs: ReplayRun[]; imports: string[]; own: OwnDoc[]; lines: number } {
  const runs: ReplayRun[] = [];
  const own: OwnDoc[] = [];
  const imports: string[] = [];
  let lines = 0;
  for (const e of journal) {
    if (!journalReplayable(e)) continue;
    const text = entryText(e).trim();
    if (!text) continue;
    const rl = replayLine(text);
    if (rl.skip) continue;
    imports.push(...rl.imports);
    for (const file of rl.own ?? []) own.push({ file, ...(e.own ?? {}) });
    const last = runs[runs.length - 1];
    if (last && last.at === e.at) last.lines.push(text);
    else runs.push({ at: e.at, lines: [text] });
    lines++;
  }
  return { runs, imports: [...new Set(imports)], own, lines };
}

/** vlastní dokument otevřený řádkem deníku; `name`, `rev` = co se otevřelo (deníky do vlny 27 je nemají) */
export type OwnDoc = { file: string; name?: string; rev?: string };
/** soubory vlastních dokumentů na řádku (prázdné = řádek žádný neotevírá) */
export const lineOwn = (line: string): string[] => {
  const r = replayLine(line);
  return r.skip ? [] : (r.own ?? []);
};

/** prvních `n` přehrávaných řádků (výstup vznikl uprostřed historie – štítek nese počet řádků deníku v tu chvíli) */
export function truncateRuns(runs: readonly ReplayRun[], n: number): ReplayRun[] {
  const out: ReplayRun[] = [];
  let left = n;
  for (const r of runs) {
    if (left <= 0) break;
    out.push({ at: r.at, lines: r.lines.slice(0, left) });
    left -= r.lines.length;
  }
  return out;
}

/** otisk běhů skriptu (řádky a hranice běhů) */
export const runsFingerprint = (id: string, runs: readonly ReplayRun[]): string => fnv8(`${id}\n${runs.map((r) => r.lines.join("\n")).join("\n--\n")}`);

/**
 * otisk deníku (jen řádky, které se přehrávají, a hranice běhů) – změna historie = jiný otisk; `upto` = jen prvních N
 * přehrávaných řádků (stav v okamžiku exportu)
 */
export function journalFingerprint(job: Pick<CadJob, "id" | "journal">, upto?: number): string {
  const s = replayScript(job.journal);
  return runsFingerprint(job.id, upto === undefined ? s.runs : truncateRuns(s.runs, upto));
}

/** text deníku jako soubor skriptu (`zakázka deník`, vstup `mcad overit`): komentáře s hlavičkou, běhy oddělené řádkem `# běh` */
export function journalText(job: CadJob): string {
  const s = replayScript(job.journal);
  const head = [`# MCAD deník zakázky ${job.id} (${job.kind}${job.title ? `, ${job.title}` : ""})`, `# otisk deníku ${journalFingerprint(job)} · řádků ${s.lines} · běhů ${s.runs.length}${job.dropped ? ` · VYPUŠTĚNO ${job.dropped}` : ""}`, `# importy: ${s.imports.length ? s.imports.join(", ") : "-"}`, ...(s.own.length ? [`# vlastní dokumenty: ${[...new Set(s.own.map((o) => o.file))].join(", ")}`] : [])];
  return [...head, ...s.runs.flatMap((r) => [`# běh ${r.at}`, ...r.lines])].join("\n") + "\n";
}

/** deník ze souboru skriptu (`journalText` nebo prostý skript): běhy podle řádků `# běh` */
export function parseJournalText(text: string): { runs: ReplayRun[]; imports: string[]; lines: number; id: string | null; dropped: boolean } {
  const runs: ReplayRun[] = [];
  let cur: ReplayRun | null = null;
  let id: string | null = null;
  let dropped = false;
  const imports: string[] = [];
  let lines = 0;
  for (const raw of text.split(/\r?\n/)) {
    const l = raw.trim();
    if (!l) continue;
    const head = /^# MCAD deník zakázky (\S+)/.exec(l);
    if (head) id = head[1];
    if (/^# otisk deníku .*VYPUŠTĚNO/.test(l)) dropped = true;
    const run = /^# běh (\S+)/.exec(l);
    if (run) {
      cur = { at: run[1], lines: [] };
      runs.push(cur);
      continue;
    }
    if (l.startsWith("#") || l.startsWith("//")) continue;
    const rl = replayLine(l);
    if (rl.skip) continue;
    imports.push(...rl.imports);
    if (!cur) {
      cur = { at: "-", lines: [] };
      runs.push(cur);
    }
    cur.lines.push(l);
    lines++;
  }
  return { runs: runs.filter((r) => r.lines.length), imports: [...new Set(imports)], lines, id, dropped };
}

/* ───────────────────────── importy v dokumentu ───────────────────────── */

// díl vložený do dílu jako těleso (w27tvary/insert.ts, prvek ext `body.insert`) nese snímek zdroje – import se hledá i v něm, do hloubky
const featureImports = (fs: readonly Feature[] | undefined): string[] =>
  (fs ?? []).flatMap((f) =>
    f.type === "import"
      ? [f.fileName || tr("importované těleso")]
      : f.type === "ext" && f.data && typeof f.data.doc === "object" && f.data.doc
        ? featureImports((f.data.doc as Partial<CadDoc>).features)
        : [],
  );

/** importy v dokumentu (prvky `import` dílu i dílů komponent sestavy) – bez ohledu na to, jak se tam dostaly */
export function docImports(doc: CadDoc | null | undefined): string[] {
  const out = new Set<string>();
  const seen = new Set<CadDoc>();
  const walk = (d: CadDoc) => {
    if (seen.has(d)) return;
    seen.add(d);
    for (const n of featureImports(d.features)) out.add(n);
    for (const c of d.components ?? []) {
      // vlna 27 (MG27-03): komponenta ze souboru i cokoli v podsestavě – dřív se četly jen díly první úrovně
      if (c.source.kind === "file") out.add(c.source.fileName || c.name || tr("importované těleso"));
      else if (c.source.doc) walk(c.source.doc);
    }
  };
  if (doc) walk(doc);
  return [...out];
}

/** importy v denících vložených dokumentů (podsestava, která vznikla z cizího souboru, ho v sobě už mít nemusí) */
export function nestedJournalImports(doc: CadDoc | null | undefined): string[] {
  const out = new Set<string>();
  const seen = new Set<CadDoc>();
  const jobs = new Set<string>();
  const walk = (d: CadDoc, top: boolean) => {
    if (seen.has(d)) return;
    seen.add(d);
    const job = top ? null : jobOf(d);
    if (job) {
      const s = replayScript(job.journal);
      const key = runsFingerprint(job.id, s.runs);
      if (!jobs.has(key)) for (const n of s.imports) out.add(n);
      jobs.add(key);
    }
    for (const c of d.components ?? []) if (c.source.kind !== "file" && c.source.doc) walk(c.source.doc, false);
  };
  if (doc?.components?.length) walk(doc, true);
  return [...out];
}

/* ───────────────────────── otisky ───────────────────────── */

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function geoPrint(m: { volume: number; area: number; bbox: [readonly number[], readonly number[]] | number[][]; faces: number; edges: number; solids?: number }): GeoPrint {
  const [a, b] = m.bbox as number[][];
  return { V: Math.round(m.volume * 100) / 100, A: Math.round(m.area * 100) / 100, bbox: [r3(a[0]), r3(a[1]), r3(a[2]), r3(b[0]), r3(b[1]), r3(b[2])], faces: m.faces, edges: m.edges, solids: m.solids ?? 1 };
}

export const geoFingerprint = (g: GeoPrint): string => fnv8(`V=${g.V};A=${g.A};bb=${g.bbox.join(",")};f=${g.faces};e=${g.edges};s=${g.solids}`);

/** rozdíly dvou otisků geometrie (prázdné = shoda); objem a povrch relativně 1e-6, obálka 0,001 mm, počty přesně */
export function geoDiff(a: GeoPrint, b: GeoPrint): string[] {
  const out: string[] = [];
  const rel = (x: number, y: number) => Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(x), Math.abs(y)) + 0.01;
  if (!rel(a.V, b.V)) out.push(tr("objem {0} × {1} mm³", a.V, b.V));
  if (!rel(a.A, b.A)) out.push(tr("povrch {0} × {1} mm²", a.A, b.A));
  if (a.bbox.some((v, i) => Math.abs(v - b.bbox[i]) > 0.001)) out.push(tr("obálka {0} × {1}", a.bbox.join(","), b.bbox.join(",")));
  if (a.faces !== b.faces) out.push(tr("ploch {0} × {1}", a.faces, b.faces));
  if (a.edges !== b.edges) out.push(tr("hran {0} × {1}", a.edges, b.edges));
  if (a.solids !== b.solids) out.push(tr("těles {0} × {1}", a.solids, b.solids));
  return out;
}

/** otisk kót listu: texty vrstvy kót se zaokrouhlenou polohou (0,1 mm), seřazené */
export function dimsFingerprint(texts: readonly { s: string; x: number; y: number; layer?: string }[]): { fp: string; n: number; list: string[] } {
  const list = texts.filter((t) => t.layer === "dim").map((t) => `${t.s}@${Math.round(t.x * 10) / 10},${Math.round(t.y * 10) / 10}`).sort();
  return { fp: fnv8(list.join("|")), n: list.length, list };
}

/* ───────────────────────── výsledky přehrání v relaci ───────────────────────── */

const proofs = new Map<string, Proof>();
const proofKey = (job: string, journal: string, rev: string) => `${job}|${journal}|${rev}`;

/** výsledek přehrání patří jen této relaci (nikdy do souboru) */
export function rememberProof(p: Proof): void {
  proofs.set(proofKey(p.job, p.journal, p.rev), p);
  if (proofs.size > 200) proofs.delete(proofs.keys().next().value as string);
}
export const proofFor = (job: string, journal: string, rev: string): Proof | null => proofs.get(proofKey(job, journal, rev)) ?? null;
/**
 * Štítek výstupů pro zakázku a revizi modelu (klíč `<zakázka>|<revize>`) – JEDEN zdroj pravdy (vlna 25 kolo 3, A13): z něj
 * čte štítek STEP / PDF / DXF / sdílení (`exportOriginFor`), protokol `předat` i hlavička J (engine/agent-state.ts). Zapisuje
 * ho jen `ensureProof` (engine/provenance-replay.ts) po přehrání deníku v této relaci.
 */
const outputOrigins = new Map<string, Origin>();
export const outputOriginKey = (job: string | null | undefined, rev: string): string => `${job ?? "-"}|${rev}`;
export function rememberOutputOrigin(key: string, o: Origin): void {
  outputOrigins.set(key, o);
  if (outputOrigins.size > 100) outputOrigins.delete(outputOrigins.keys().next().value as string);
}
export const outputOriginOf = (key: string): Origin | null => outputOrigins.get(key) ?? null;

/**
 * Záznam předání pro zakázku a revizi modelu (týž klíč `<zakázka>|<revize>`; vlna 25 kolo 4, A13 bod 1): stav předání,
 * původ a odkaz, který `předat … odkaz` předal, s výsledkem ověření jako příjemce. Z něj čte hlavička J / P ověření odkazu
 * (engine/agent-state.ts) – protokol předání a hlavička se nerozejdou. Jen v paměti relace, nikdy do souboru.
 */
export type HandoverRecord = { state: string; origin: OriginKind; link: { url: string; verified: boolean; /** kolo 14 (int14): odkaz zprávy BLOKOVÁNO nikdo jako příjemce neověřoval – J link=unverified, ne broken */ unverified?: true } | null; at: string };
const handovers = new Map<string, HandoverRecord>();
export function rememberHandover(key: string, h: HandoverRecord): void {
  handovers.set(key, h);
  if (handovers.size > 100) handovers.delete(handovers.keys().next().value as string);
}
export const handoverOf = (key: string): HandoverRecord | null => handovers.get(key) ?? null;

/** jen pro testy */
export const clearProofs = (): void => {
  proofs.clear();
  outputOrigins.clear();
  handovers.clear();
};

/* ───────────────────────── verdikt ───────────────────────── */

/**
 * Původ dokumentu. `rev` = nynější revize modelu (engine/result-key.ts `modelRev` – volající ji spočítá, ať tento modul
 * nepotřebuje jádro). Import kdekoli = imported; jinak native jen s přehráním této relace pro tutéž revizi a deník.
 */
export function originOf(doc: CadDoc | null | undefined, rev: string | null): Origin {
  const job = journalOf(doc);
  const imports = [...new Set([...docImports(doc), ...(job ? replayScript(job.journal).imports : []), ...nestedJournalImports(doc)])];
  const journal = job ? journalFingerprint(job) : null;
  const base = { imports, job: job?.id ?? null, journal, lines: job ? replayScript(job.journal).lines : 0, rev, geo: null as string | null, dims: null as string | null };
  if (imports.length) return { kind: "imported", ...base, reasons: [] };
  const reasons: string[] = [];
  if (!job) reasons.push(tr("dokument nemá zakázku (zakázka začít) – není deník k přehrání"));
  else if (job.dropped) reasons.push(tr("deník je neúplný – {0} nejstarších řádků vypuštěno nad limit", job.dropped));
  const p = job && journal && rev ? proofFor(job.id, journal, rev) : null;
  if (job && !job.dropped) {
    if (!p) reasons.push(tr("deník ještě nebyl přehrán pro revizi {0} – zakázka ověřit", rev ?? "-"));
    else if (!p.ok) reasons.push(...p.reasons);
  }
  if (!reasons.length && p?.ok) return { kind: "native", ...base, geo: p.geo, dims: p.dims, reasons: [] };
  return { kind: "undetermined", ...base, ...(p ? { geo: p.geo, dims: p.dims } : {}), reasons };
}

/* ───────────────────────── štítek ───────────────────────── */

/** štítek pro člověka (jazyk rozhraní) */
export function originLabel(o: Pick<Origin, "kind" | "imports">): string {
  if (o.kind === "native") return tr("NATIVNÍ – ověřeno přehráním");
  if (o.kind === "imported") return tr("S IMPORTEM: {0}", o.imports.join(", "));
  return tr("NEOVĚŘENO");
}

/** strojová část štítku (ASCII – hlavička STEP, komentář DXF, protokol): `origin=native job=… journal=… geo=… rev=… imports=…` */
export function originMachine(o: Origin): string {
  const ascii = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\x21-\x7e]/g, "_");
  return `origin=${o.kind} job=${o.job ?? "-"} journal=${o.journal ?? "-"} n=${o.lines} geo=${o.geo ?? "-"} dims=${o.dims ?? "-"} rev=${(o.rev ?? "-").replace("·", ".")} imports=${o.imports.length ? o.imports.map(ascii).join(";") : "-"}`;
}

/**
 * text štítku na listu PDF / DXF (razítko původu): štítek v jazyce rozhraní a strojová značka
 * `[N|I|U:<zakázka>:<otisk deníku>:<řádků deníku>:<otisk geometrie>]` (čte ji `parseSheetStamp` – zpětné čtení PDF / DXF)
 */
export const originStampText = (o: Origin): string => `${tr("Původ MCAD")}: ${originLabel(o)} [${o.kind === "native" ? "N" : o.kind === "imported" ? "I" : "U"}:${o.job ?? "-"}:${o.journal ?? "-"}:${o.lines}:${o.geo ?? "-"}]`;

/** strojová značka razítka původu z textu listu; null = text razítkem původu není */
export function parseSheetStamp(text: string): StampInfo | null {
  const m = /\[([NIU]):(\S+?):([0-9a-f]{8}|-):(\d+):([0-9a-f]{8}|-)\]\s*$/.exec(text);
  if (!m) return null;
  const v = (x: string) => (x === "-" ? null : x);
  return { kind: m[1] === "N" ? "native" : m[1] === "I" ? "imported" : "undetermined", job: v(m[2]), journal: v(m[3]), lines: Number(m[4]), geo: v(m[5]), dims: null, rev: null, imports: [] };
}

/** ASCII štítek pro hlavičku STEP */
export const originAscii = (o: Origin): string => (o.kind === "native" ? "NATIVNI - overeno prehranim" : o.kind === "imported" ? "S IMPORTEM" : "NEOVERENO");

export type StampInfo = { kind: OriginKind; job: string | null; journal: string | null; lines: number | null; geo: string | null; dims: string | null; rev: string | null; imports: string[] };

/** rozbor strojové části štítku (`originMachine`) z textu výstupu; null = výstup štítek nemá */
export function parseOriginMachine(text: string): StampInfo | null {
  const m = /origin=(native|imported|undetermined) job=(\S+) journal=(\S+) n=(\d+) geo=(\S+) dims=(\S+) rev=(\S+) imports=([^'\s]+)/.exec(text);
  if (!m) return null;
  const v = (s: string) => (s === "-" ? null : s);
  return { kind: m[1] as OriginKind, job: v(m[2]), journal: v(m[3]), lines: Number(m[4]), geo: v(m[5]), dims: v(m[6]), rev: v(m[7])?.replace(".", "·") ?? null, imports: m[8] === "-" ? [] : m[8].split(";") };
}

/* ───────────────────────── STEP a DXF ───────────────────────── */

const latin1 = (b: Uint8Array, n = b.length) => {
  let s = "";
  for (let i = 0; i < Math.min(n, b.length); i += 0x8000) s += String.fromCharCode(...b.subarray(i, Math.min(i + 0x8000, n, b.length)));
  return s;
};
const bytesOf = (s: string) => {
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 0xff;
  return u;
};

/**
 * Štítek původu v hlavičce STEP: další položka seznamu FILE_DESCRIPTION
 * (`'MCAD origin: NATIVNI - overeno prehranim; origin=native job=… journal=… geo=… …'`). Už označený soubor se neoznačí
 * podruhé; soubor bez FILE_DESCRIPTION zůstane beze změny.
 */
export function stampStepOrigin(bytes: Uint8Array, o: Origin): Uint8Array {
  const head = latin1(bytes, 8192);
  const m = /FILE_DESCRIPTION\s*\(\s*\(((?:'(?:[^']|'')*'\s*,?\s*)*)\)/.exec(head);
  if (!m || /MN?CAD origin:/.test(m[1])) return bytes;
  const tag = `'MCAD origin: ${originAscii(o)}; ${originMachine(o).replace(/'/g, "")}'`;
  const at = m.index + m[0].length - 1;
  const ins = (m[1].trim() ? "," : "") + tag;
  const out = new Uint8Array(bytes.length + ins.length);
  out.set(bytes.subarray(0, at), 0);
  out.set(bytesOf(ins), at);
  out.set(bytes.subarray(at), at + ins.length);
  return out;
}

/** štítek z hlavičky STEP */
export const stepOriginOf = (bytes: Uint8Array) => parseOriginMachine(/'MN?CAD origin: [^']*'/.exec(latin1(bytes, 16384))?.[0] ?? "");

/** komentář DXF (skupina 999) se strojovým štítkem na začátku souboru; soubor, který komentář už má, se nemění */
export function stampDxfOrigin(text: string, o: Origin): string {
  if (/^\s*999\r?\nMN?CAD origin/.test(text)) return text;
  return `999\nMCAD origin: ${originAscii(o)}; ${originMachine(o)}\n${text}`;
}
export const dxfOriginOf = (text: string) => parseOriginMachine(/^999\r?\nMN?CAD origin:[^\n]*/m.exec(text.slice(0, 4096))?.[0] ?? "");

/**
 * Štítek původu v PDF tisku samostatného 2D výkresu (vlna 26, N19-20): komentář PDF před `startxref`. Na papíře vidět není –
 * 2D výkres má vlastní razítko a pod něj se nic nedokresluje; tabulka odkazů souboru se posunem nemění (leží před ním).
 */
export function stampPdfOrigin(bytes: Uint8Array, o: Origin, extra = ""): Uint8Array {
  const from = Math.max(0, bytes.length - 2048);
  const tail = latin1(bytes.subarray(from));
  const at = tail.lastIndexOf("startxref");
  if (at < 0 || pdfOriginOf(bytes)) return bytes;
  const ins = bytesOf(`${extra}%MCAD origin: ${originAscii(o)}; ${originMachine(o)}\n`);
  const out = new Uint8Array(bytes.length + ins.length);
  out.set(bytes.subarray(0, from + at), 0);
  out.set(ins, from + at);
  out.set(bytes.subarray(from + at), from + at + ins.length);
  return out;
}
export const pdfOriginOf = (bytes: Uint8Array) => parseOriginMachine(/%MN?CAD origin:[^\n]*/.exec(latin1(bytes.subarray(Math.max(0, bytes.length - 4096))))?.[0] ?? "");

/** štítek z textu PDF (razítko původu na listu – řádek „Původ MCAD“ čte čtečka PDF; strojové pole je v Info Keywords) */
export const pdfKeywordsOrigin = (keywords: string) => parseOriginMachine(keywords);
