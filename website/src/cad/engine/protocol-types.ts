/**
 * Datové typy protokolu běhu textového skriptu (CAD-HEADLESS-NAVRH.md kap. 4.3) – stejné pro CLI (`mcad run --json`),
 * místní HTTP API (`mcad serve`) i konzoli prohlížeče. Formátování stručného a plného protokolu je v `protocol.ts`,
 * registr kódů hlášek v `codes.ts`.
 *
 * Modul je čistě typový (žádný kód za běhu) – smí ho importovat engine, CLI i aplikace.
 */
import type { CadLang } from "../i18n";
import type { Vec3 } from "../types";
import type { RunStamp } from "./run-queue";

/** úroveň záznamu: ✓ ok, ℹ note, ⚠ warn, ✗ error, `=` measure (vyžádaná hodnota / výpis) */
export type Level = "ok" | "note" | "warn" | "error" | "measure";

/**
 * Jeden záznam protokolu.
 * * `line` – řádek skriptu (1…), `null` = bez řádku (`L-`: hostitel, časový limit, dokument z `--open`).
 * * `lines` – všechny řádky sloučených záznamů (`mergeEntries`: stejná úroveň, kód, dokument, text i data; `L-` zvlášť);
 *   `line` = první z nich, `count` = počet výskytů. Hlášky s jiným textem nebo daty se nikdy neslučují.
 * * `code` – stabilní kód z `codes.ts` (ASCII, stejný ve všech jazycích). U `=` je to druh výpisu (`measure`, `clash`, …).
 * * `text` – u ✓/ℹ/⚠/✗ lokalizovaný volný text; u `=` strojová část `klíč=hodnota …` (víc řádků = víceřádkový výpis).
 * * `doc` – název dokumentu, ke kterému se záznam vztahuje.
 */
/**
 * Záznam protokolu. U výpisu `=` (`level: "measure"`) je `text` strojová část (`klíč=hodnota …`, kap. 4.2; další řádky =
 * pokračovací řádky výpisu) a `detail` lokalizovaný text výpisu, jak ho ukazuje konzole prohlížeče (plný protokol, JSON).
 */
export type Entry = {
  line: number | null;
  lines?: number[];
  level: Level;
  code?: string;
  text: string;
  doc?: string;
  data?: unknown;
  count?: number;
  detail?: string;
  /**
   * stabilní identifikátor záznamu (vlna 22, bod 15 – engine/entry-ids.ts): `L36.motion`, `L-.share.rejected`, druhý
   * stejný na řádku `L12.ok#2`; opakovaný běh téhož skriptu dá tatáž id. Úplná reference = `<run.id>:<id>` (`r3:L36.motion`).
   */
  id?: string;
};

/** souhrn jednoho dokumentu běhu (řádek `D`, JSON `docs[]`) */
export type DocSummary = {
  ref: string;
  name: string;
  kind: "part" | "assembly" | "draft";
  /** hlavní dokument běhu (`--doc`, jinak poslední sestava, jinak aktivní) – jeho řádek D je ve stručném protokolu vždy */
  main?: boolean;
  /** `unchecked` = prvky, po kterých se platnost tělesa nekontrolovala, `off` = potlačené prvky (nestavěly se) – nejsou v `ok` (vlna 22) */
  features?: { ok: number; warn: number; error: number; unchecked?: number; off?: number };
  /** objem dílu; u sestavy součet objemů komponent (V.sum, rozhodnutí 15.1) */
  volume_mm3?: number;
  /** u sestavy objem sjednocení komponent bez překryvů (V.union, rozhodnutí 15.1) – když se počítal */
  volume_union_mm3?: number;
  /** objem přesně z B-rep (false = ze sítě, ℹ geom.approx) */
  exact?: boolean;
  mass_kg?: number;
  /** počet výskytů bez známé hmotnosti: u dílu `m=?`, u sestavy je `mass_kg` jen součet známých (`m.unknown=N`) – MG27-04 */
  mass_unknown?: number;
  /** sestava: výskyty, jejichž hmotnost je jen z předpokládané hustoty (MG27-16) */
  mass_assumed?: number;
  density?: number;
  densityAssumed?: boolean;
  bbox?: [Vec3, Vec3];
  components?: number;
  /** různé díly v celém stromu (vlna 27, MG27-07: ne podsestavy) */
  parts?: number;
  /** vložené podsestavy a výskyty dílů v celém stromu – jen u sestavy s podsestavami */
  subs?: number;
  occurrences?: number;
  mates?: { total: number; ok: number; conflict: number; missing: number; suppressed: number; /** ztracené reference (vlna 22, bod 20) */ lost?: number };
  /** pružiny sestavy: jen když má některá ztracenou dosedací plochu (řádek D / Σ `springs.lost=N`, vlna 22, bod 20) */
  springs?: { total: number; lost: number };
  clashes?: { /** dvojice, na které nedošlo (AU28-16) – kontrola není hotová */ open?: number; total: number; thread: number; real: number; undetermined: number; /** prstenec pod hlavou šroubu (ℹ clash.underhead) */ underhead?: number; /** dotyk pod tolerancí a pracovní kontakt podle pravidla (vlna 22, bod 5) */ touch?: number; work?: number };
  sheets?: number;
  /** díl: počet objemových těles (vlna 22 – úroveň „konečné těleso“) */
  solids?: number;
  /** díl: celkový počet ploch konečného tělesa (B-rep; JSON `faces`, automatické hlášení `faces=` – vlna 25 kolo 2, HL-1) */
  faces?: number;
  /** díl: plochy mimo objemová tělesa (volné plochy, pláště) – jen když nějaké jsou (řádek D `free=N`) */
  free?: number;
  /** díl: platnost tělesa (BRepCheck); `null` = nezkontrolováno (řádek D `valid=unchecked`) */
  valid?: boolean | null;
  /** díl: kterou kontrolou platnost vznikla – rychlá BRepCheck po stavbě, nebo přesná (řádek D `vcheck=exact`; vlna 22, bod 22a) */
  validCheck?: "fast" | "exact";
  /** revize modelu `r·a1b2c3` (cad/doc-outputs.ts `modelId`) – u dokumentu s výkresy nebo záznamy exportů (vlna 22, bod 20) */
  rev?: string;
  /**
   * druhy uložených výsledků dokumentu, které pro jeho konečný stav neplatí (řádek D `stale=clash,mates,motion,measure,compare`;
   * engine/result-key.ts `staleResults`) – výsledek vznikl pro jinou revizi geometrie, konfiguraci nebo polohu; navíc
   * `drawing` (vydaný list ze starší revize modelu) a `export` (záznam exportu ze starší revize) – cad/doc-outputs.ts
   */
  stale?: string[];
  /**
   * překryvy na listech dokumentu (vlna 22, bod 17 – cad/drawing-overlaps.ts): součet za listy zkontrolované v tomto běhu;
   * jen když byly zkontrolované všechny listy (jinak pole chybí – nikdy „0“ bez kontroly). Řádek D `overlaps=`.
   */
  overlaps?: number;
};

/** zapsaný soubor (řádek `F`, JSON `files[]`) */
export type OutFile = {
  name: string;
  format: string;
  bytes: number;
  sha256: string;
  doc: string;
  path?: string;
  base64?: string;
  url?: string;
  sheets?: number;
  /** kontrola souboru; `unchecked` = soubor odpovídá modelu, ale jeho platnost se nezkontrolovala (řádek F `check=unchecked`, 22c kolo 7) */
  /** `sha256` (N19-21) = otisk souboru, ke kterému výsledek kontroly patří (jiný soubor = jiná kontrola) */
  check?: { ok: boolean; text: string; unchecked?: boolean; sha256?: string };
  run?: "fail";
  /** AU28-02: stav samotného souboru v neúspěšném běhu (w28behy/file-state.ts) */
  own?: "ok" | "open" | "fail";
  /** revize modelu, ze které soubor vznikl (`r·a1b2c3` – řádek F `rev=`; vlna 22, bod 12) */
  modelRev?: string;
  /** časy fází exportu 3D modelu (model / convert / verify / write – engine/export-job.ts, bod 22h) */
  phases?: { phase: string; ms: number }[];
};

export type ShareMode = "self" | "store" | "link";
/** sdílený odkaz (řádek `O`); `exp` = ISO datum `YYYY-MM-DD` nebo `null` (bez platnosti) */
export type ShareInfo = {
  url: string;
  mode: ShareMode;
  bytes: number;
  exp: string | null;
  note?: string;
  /** řádek skriptu, který odkaz vytvořil (`sdílet` / `odkaz`; CLI `--share` = null) – vlna 22, bod 16 */
  line?: number | null;
  view?: "model" | "drawing";
  password?: boolean;
  /** co odkaz obsahuje (engine/share-content.ts) */
  content?: import("./share-content").ShareContent;
};

/** přebytek stručného protokolu – celý protokol je v souboru `file` (`protocol-full.txt`) */
export type Overflow = { entries: number; bytes: number; file: string };

export type RunCounts = { lines: number; ops: number; ok: number; notes: number; warnings: number; errors: number };
export type OpTiming = { line: number; op: string; ms: number };

export type RunReport = {
  v: 1;
  ok: boolean;
  strict: boolean;
  /** přísný režim zastavil běh na tomto řádku a kódu (hlavička `STOP`) */
  stopped?: { line: number | null; code: string };
  ms: number;
  lang: CadLang;
  counts: RunCounts;
  entries: Entry[];
  docs: DocSummary[];
  files: OutFile[];
  /** AU28-02: vyžádané soubory, které kvůli ✗ nevznikly (řádek F `written=no`) */
  unwritten?: { name: string; format: string; doc?: string; line: number; code?: string }[];
  share?: ShareInfo;
  /**
   * všechny odkazy běhu v pořadí vzniku (vlna 22, bod 16: tři `sdílet` = tři adresy); `share` = poslední (řádek O,
   * kompatibilita). Chybí, když běh žádný odkaz nevytvořil.
   */
  shares?: ShareInfo[];
  /** 5 nejpomalejších operací */
  timing: OpTiming[];
  /** nejvyšší hlášená paměť běhu (WASM halda + RSS), MB */
  peakMB: number;
  /**
   * identita běhu (vlna 22, bod 12 – engine/run-queue.ts): `id` běhu (`r12` prohlížeč, `r1` CLI, `j3` serve), `inputRev` =
   * klíč dokumentu + revize modelu před během, `state` = dokončeno / zrušeno / chyba; Σ `run=<id>`
   */
  run?: RunStamp;
  /** stručný protokol (vyplní `finalizeReport` / `toJson`) */
  protocol: string;
  overflow?: Overflow;
  /** plný protokol (jen na vyžádání: `--full`, HTTP `full: true`) */
  full?: string;
  /**
   * protokol konzole prohlížeče (dnešní text `runAgentText`: řádky operací, výsledky prvků po stavbě, stav dokumentu) –
   * vyplní `runScript`; do JSON / HTTP se nepřenáší (`finalizeReport` ho odebere)
   */
  console?: string;
  /** chyby jádra, které v záznamech běhu nejsou (w28hlaseni/kernel-fails.ts) – jen pro automatické hlášení, `finalizeReport` je odebere */
  kernelFails?: { op: string; text: string; count: number }[];
  /** jména z modelu (díly, součásti, prvky), která automatické hlášení nahradí zástupcem – `finalizeReport` je odebere */
  userNames?: string[];
  /**
   * automatické hlášení po běhu (vlna 25 hl – auto-report.ts): odesláno, ve frontě, jen započítáno, ✗/⚠/STOP bez potvrzeného
   * ID (NEHLÁŠENO) a řádky oznámení; chybí, když hlášení je vypnuté nebo běh nic nehlásil
   */
  autoReport?: { sent: number; queued: number; repeated: number; unreported: number; lines: string[] };
  /**
   * hlavička stavu a pět verdiktů (vlna 25 – engine/agent-state.ts): zakázka, ověřeno, otevřené body, chybějící kóty,
   * verdikty příkazu / tělesa / původu / exportu / odkazu, poslední platná revize, řádky J a P a rady ke kódům ✗ / ⚠
   */
  agent?: import("./agent-state").AgentState;
};

/** volby běhu skriptu (`runScript`, balík B2; CLI a HTTP je předávají beze změny) */
export type RunOptions = {
  /** `setDocument(json, { inPlace: true })` – nahradit dokument aktivní záložky jedním krokem historie */
  inPlace?: boolean;
  strict?: boolean | { except: string[] };
  mode?: "full" | "short";
  /** tvrdý rozpočet stručného protokolu v bajtech UTF-8 (výchozí 2048) */
  budget?: number;
  lang?: CadLang;
  /** dokumenty k otevření před během (`--open`, HTTP `open`) */
  open?: string[];
  /** vypsat i ℹ (s nejnižší prioritou) */
  notes?: boolean;
};
