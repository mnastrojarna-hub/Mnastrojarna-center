/**
 * Port hostitele enginu (CAD-HEADLESS-NAVRH.md kap. 2.3): jádro, výstupní soubory, vstupní soubory, písma, sdílení a
 * volitelné háčky UI. Prohlížeč, CLI (`mcad run`) i `mcad serve` dodají každý svou implementaci; engine nezná nic jiného.
 *
 * Zde jsou i implementace v paměti (`memoryFileSink`, `memoryFileSource`) – pro `mcad serve` (vstupy jen z `body.files`,
 * výstupy do paměti relace) a testy – a společné očištění názvů souborů (`safeFileName`), které používá i FileSink CLI.
 */
import type { ClearanceStore } from "../w27hlaseni31/clearance-store";
import type { RefineProgress } from "../motion-clearance";
import type { PairRecord } from "../w26pohyb/clash-opts";
import type { ApiCmd } from "../agent-api";
import type { MotionSignal } from "../asm-agent-kin";
import { tr } from "../i18n";
import type { PdfFonts } from "../pdf";
import type { PdfJs } from "../pdfjs";
import type { SurfQueryResult } from "../surf-query";
import type { CadDoc, Feature } from "../types";
import type { Settings } from "../settings";
import type { KernelApi } from "./kernel";
import type { OutFile } from "./protocol-types";

export type { OutFile, PdfFonts, PdfJs };

/** soubor k zápisu: `doc` = název dokumentu, ze kterého vznikl; `format` = step | pdf | mcad | … */
export type OutWrite = { name: string; mime: string; data: Uint8Array; doc: string; format: string };
/** výstupy: prohlížeč = stažení bez dialogu (w11 `writeSaved`), CLI = `<out>/`, serve = paměť relace */
export type FileSink = { write(f: OutWrite): Promise<OutFile> };
/** vstupy: CLI = `--files DIR` a složka skriptu, serve = jen klíče `body.files`, prohlížeč = přiložené soubory */
export type FileSource = { read(name: string): Promise<{ name: string; data: Uint8Array }>; list(): string[]; /** rada k chybějícímu souboru (prohlížeč: kterým tlačítkem ho připojit), připojí se za seznam dostupných */ missingAdvice?: () => string; /** vlna 26 (A5): soubor na disku k čtení po blocích (CLI); null = není, čte se `read` */ open?(name: string): Promise<{ name: string; file: Blob; path: string } | null> };

/** výsledek příkazu `api` provedeného aplikací (agent-api-host.ts `runApiCmd`) */
export type UiApiResult = { log: string[]; doc?: CadDoc; added?: Feature[]; open?: CadDoc };

/** háčky aplikace v prohlížeči – v CLI chybí a příkazy, které je potřebují, dají ℹ `ui.no-view` nebo ✗ `host.app-only` */
export type UiHooks = {
  /** id skici otevřené v editoru skici (příkazy skici bez názvu pracují s ní) */
  openSketchId?(): string | null;
  /** zavřít editor skice `sketchId` (textové `skica dokončit` / `skica zavřít` = tlačítka Dokončit / Zavřít skicáře) */
  closeSketch?(sketchId: string, mode: "finish" | "close"): void;
  /** otevřít výkres aktivního dokumentu v záložce */
  openDrawing?(): void;
  /** zavřít výkresové prostředí (`výkres zavřít` – tlačítko „Zavřít výkres“, VY-010) */
  closeDrawing?(): void;
  /** zásobník úprav v kontextu sestavy se změnil (`doc` = dokument, se kterým běh pokračuje) */
  asmStack?(stack: { asm: CadDoc; key: string }[], doc: CadDoc): void;
  /** pokyn panelu pohybové studie (přehrát, zastavit, krok, export snímků) */
  motion?(sig: MotionSignal): void;
  /** pohled 3D okna (iso, zepředu, …) */
  view?(v: string): void;
  /** překryv ploch třídy A (návaznost, hřebeny) ve 3D okně – výsledek dotazu do jádra */
  surfOverlay?(res: SurfQueryResult): void;
  /** příkaz pro 3D okno a stav aplikace (řez, styl, výběr, barva ploch, akce, analýzy) – agent-api-host.ts */
  api?(cmd: ApiCmd, doc: CadDoc): Promise<UiApiResult>;
  /** zkopírovat text (sdílený odkaz) do schránky; false = nešlo (výstupy engine/ops/out.ts na schránku nikdy nečekají) */
  clipboard?(text: string): Promise<boolean>;
  /** projekt dokumentu byl uložen příkazem `uložit` (aplikace: žádné neuložené změny) */
  saved?(doc: CadDoc): void;
  /** poznámka k prvku podle výběru ve 3D okně („zaoblit 3“ při vybraných hranách zpracuje všechny hrany) */
  selectionNote?(f: Feature): string | null;
  /** nové díly sestavy v mezipaměti (`ws.asm.cache`) – překreslit 3D okno */
  partsLoaded?(): void;
  /** kusovník výkresu plochý (výchozí) / strukturovaný – přepínač aplikace */
  bomFlat?(): boolean;
  /** po zrušeném výpočtu znovu připravit jádro nad dokumentem aplikace */
  restoreKernel?(): void;
  /** po běhu, který změnil dokument (statistika, zavření úvodní obrazovky) */
  afterRun?(): void;
  /** příkaz `nastavení …` změnil nastavení – aplikace ho použije jako OK v okně Nastavení (bez háčku = CLI, jen paměť) */
  settings?(s: Settings): void;
  /** rodina souborů (R26-07): přepsat zastaralé soubory cestou pruhu, jakmile běh skončí; `ids` = jen tyto záznamy exportů */
  family?(op: "update", ids?: readonly string[]): void;
};

/** výsledky dvojic (klíč = obsah dílů + vzájemná poloha) – po přerušeném běhu se počítá jen zbytek */
export type PairStore = { load(): Record<string, PairRecord>; save(fresh: Record<string, PairRecord>): void; /** průběžný zápis malých dávek (kroky pohybu, vlna 27) */ append?(fresh: Record<string, PairRecord>): void; /** zařazení nalezených dvojic (závit, dotyk, skutečná…) */ classes?: { load(): Record<string, unknown>; append(fresh: Record<string, unknown>): void }; /** vzdálenosti a dráhy kontroly mezi polohami */ clearance?: ClearanceStore };

export type EngineHost = {
  kernel: KernelApi;
  files: FileSink;
  inputs: FileSource;
  /** písma PDF (po B2; ve fázi A je v Node obstará shim `fetch("/fonts/…")`) */
  fonts?: () => Promise<PdfFonts>;
  /** písmo textu modelu (prvek text, rytina) */
  textFont?: () => Promise<ArrayBuffer>;
  /**
   * pdf.js a volby `getDocument` (písma, tabulky znaků) – předloha PDF (`předloha "výkres.pdf"`); v aplikaci z /public/vendor,
   * v CLI zatím chybí (předloha PDF = ✗ host.app-only, DWG / DXF funguje i bez prohlížeče)
   */
  pdfjs?: () => Promise<{ lib: PdfJs; docOptions?: Record<string, unknown> }>;
  /** sdílení: základ odkazu a úložiště krátkých odkazů (`null` = jen dlouhý odkaz) */
  share?: { base: string; store: string | null };
  ui?: UiHooks;
  /** ZV28-08: i v prohlížeči zapsat obrázek místa chyby (skript od vzdáleného pluginu, který o něj požádal) */
  spotPng?: boolean;
  /**
   * fáze dlouhého výstupu (vlna 22, bod 22h – engine/export-job.ts): `op` = `export` / `out:step`, `phase` = model | convert |
   * verify | write; CLI `--progress` je vypíše jménem, prohlížeč je ukáže u běhu (RunTracker)
   */
  phase?: (op: string, phase: string) => void;
  /** průběh pohybové studie: hotový krok `k` z `n` (0…n); `clash` = s kolizemi (vlna 27 – průběh a odhad času a paměti v CLI) */
  motionStep?: (k: number, n: number, clash: boolean) => void;
  /** průběh kontroly mezi polohami */
  motionRefine?: (p: RefineProgress) => void;
  /** průběh dlouhého výpočtu (proudění, tunel, souběh), `part` 0…1 – bez něj hlídač CLI postupující výpočet po 300 s ukončí */
  calc?: (op: string, part: number) => void;
  limits?: { maxMemMB: number };
  /** kdy běh nejpozději skončí (ms od epochy) – jen pevný limit času; dlouhý výpočet se do něj vejde */
  until?: number;
  now?: () => number;
  /** vlna 25 kolo 4 (hook2): soubory CADu / výkresu ve výstupní složce bez záznamu MCADu (CLI / MCP – w25hook2/out-ledger.ts) */
  outScan?: () => { foreign: number; exts: string[]; files: string[] };
  /** vlna 28: neodeslaná hlášení relace do uloženého projektu (CLI / MCP – w28hlaseni/unsent.ts) */
  unsentReports?: () => import("../issue-report").CadIssueRequest[] | import("../w28hlaseni/sealed").SealedBox;
  /** vlna 28 (HL28-04): otevřený soubor projektu – hlášení, která nese, se převezmou a odešlou */
  projectReports?: (raw: unknown) => void;
  /** MG27-13: soubory modelů ve výstupní složce (název a obsah), ke kterým by agent neměl kreslit výkres ručně */
  outModels?: FileSource;
  /** kolo 18 (obejit, OB18-05): zakázka agenta ze značky v pracovní složce – `zakázka konec` / `začít` ve skriptu ji nesmí obejít */
  agentJob?: string;
  /** vlna 26 (N22-03): uložené výsledky dvojic kolizí mezi běhy (CLI: soubor výstupní složky) */
  pairs?: PairStore;
};

/* ───────────────────────── názvy souborů ───────────────────────── */

/** Chyba zápisu mimo výstupní složku (engine ji hlásí jako ✗ `out.path`). */
export class OutPathError extends Error {
  constructor(readonly fileName: string) {
    super(tr("název souboru „{0}“ míří mimo výstupní složku", fileName));
    this.name = "OutPathError";
  }
}

/** nejdelší název souboru: znaky (kódové body) a bajty UTF-8 – ext4/APFS dovolí 255 B, rezerva na „ (99)“ z `uniqueFileName` */
export const FILE_NAME_MAX = { chars: 120, bytes: 240 } as const;

/** název → základ a přípona (`.step`, `.pdf`, `.mcad`; 1–8 písmen a číslic) */
const splitExt = (name: string) => {
  const m = /^([\s\S]*?)(\.[A-Za-z0-9]{1,8})?$/.exec(name)!;
  return { base: m[1], ext: m[2] ?? "" };
};
const utf8Len = (s: string) => new TextEncoder().encode(s).length;

/**
 * Očištěný název souboru bez cesty: bez `/ \ : * ? " < > |`, řídicích znaků (C0, DEL, C1), U+2028/U+2029 a osamělých
 * náhradních znaků UTF-16 (→ `_`; zapsaný soubor má přesně vrácený název), bez úvodních a koncových teček a mezer.
 * Dlouhý název se zkrátí na `FILE_NAME_MAX` (120 znaků, 240 B UTF-8) po celých znacích a **s ponechanou příponou**.
 * Název, který po očištění zůstane prázdný nebo je `.`/`..`, vyhodí `OutPathError` (nic se nezapíše). Výsledek nikdy
 * neobsahuje oddělovač cesty, takže zápis `realpath(out)/název` nemůže z `out` uniknout.
 */
export function safeFileName(name: string): string {
  const clean = String(name ?? "")
    .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "_")
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, "_")
    .replace(/^[.\s]+|[.\s]+$/g, "");
  if (!clean || clean === "." || clean === ".." || /^_+$/.test(clean)) throw new OutPathError(name);
  if (clean.length <= FILE_NAME_MAX.chars && utf8Len(clean) <= FILE_NAME_MAX.bytes) return clean;
  const { base, ext } = splitExt(clean);
  const cps = [...base];
  let room = FILE_NAME_MAX.chars - ext.length;
  let bytes = FILE_NAME_MAX.bytes - ext.length;
  let n = 0;
  for (; n < cps.length && room > 0; n++, room--) {
    bytes -= utf8Len(cps[n]);
    if (bytes < 0) break;
  }
  return cps.slice(0, Math.max(1, n)).join("").replace(/[.\s]+$/g, "") + ext;
}

/** jedinečný název vůči `taken`: „Díl.step“, „Díl (2).step“, „Díl (3).step“… (jako w11 `outFileName`) */
export function uniqueFileName(name: string, taken: (n: string) => boolean): string {
  if (!taken(name)) return name;
  const m = /^([\s\S]*?)(\.[A-Za-z0-9]{1,8})?$/.exec(name)!;
  const base = m[1] || name;
  const ext = m[2] ?? "";
  for (let i = 2; ; i++) {
    const n = `${base} (${i})${ext}`;
    if (!taken(n)) return n;
  }
}

/** SHA-256 v šestnáctkové soustavě (WebCrypto – prohlížeč i Node ≥ 19) */
export async function sha256Hex(data: Uint8Array): Promise<string> {
  const buf = await globalThis.crypto.subtle.digest("SHA-256", data as BufferSource);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* ───────────────────────── implementace v paměti ───────────────────────── */

export type MemoryFiles = FileSink & {
  /** zapsané soubory podle (očištěného, jedinečného) názvu */
  readonly files: Map<string, { file: OutFile; data: Uint8Array; mime: string }>;
};

/** FileSink v paměti (`mcad serve`, testy): očištěné a jedinečné názvy, SHA-256, `OutFile` jako v CLI */
export function memoryFileSink(o: { /** týž název nahradí dřívější soubor (jeden běh = jeden soubor na název, vlna 25 kolo 4) */ replace?: boolean } = {}): MemoryFiles {
  const files = new Map<string, { file: OutFile; data: Uint8Array; mime: string }>();
  return {
    files,
    async write(f: OutWrite): Promise<OutFile> {
      const clean = safeFileName(f.name);
      if (o.replace) files.delete(clean);
      const name = uniqueFileName(clean, (n) => files.has(n));
      const file: OutFile = { name, format: f.format, bytes: f.data.length, sha256: await sha256Hex(f.data), doc: f.doc };
      files.set(name, { file, data: f.data, mime: f.mime });
      return file;
    },
  };
}

/** Chybějící vstupní soubor (engine ho hlásí jako ✗ `file.missing` se seznamem dostupných). */
export class MissingInputError extends Error {
  constructor(
    readonly fileName: string,
    readonly available: string[],
    /** co má udělat člověk u obrazovky (prohlížeč: tlačítko, kterým se soubor připojí) */
    advice = "",
  ) {
    super(tr("soubor „{0}“ není k dispozici – dostupné: {1}", fileName, available.join(", ") || "—") + advice);
    this.name = "MissingInputError";
  }
}

/**
 * Název vstupního souboru ze skriptu → jeden z dostupných, stejně v prohlížeči (přiložené soubory), v CLI (`--files`,
 * složka skriptu) i v HTTP (`body.files`): přesný název, jinak název bez cesty (`refs/deska.step` → `deska.step`), jinak
 * bez ohledu na velikost písmen (`DESKA.STEP`) – jen jednoznačná shoda. null = nenalezeno nebo nejednoznačné.
 */
export function matchInputName(name: string, available: readonly string[]): string | null {
  if (available.includes(name)) return name;
  const baseOf = (n: string) => String(n ?? "").replace(/^.*[\\/]/, "").trim();
  const base = baseOf(name);
  if (!base) return null;
  if (available.includes(base)) return base;
  const lo = base.toLowerCase();
  const hits = available.filter((n) => baseOf(n).toLowerCase() === lo);
  return hits.length === 1 ? hits[0] : null;
}

/** FileSource z mapy název → data (`mcad serve`: jen `body.files`; testy). Jiné názvy než klíče mapy se nečtou. */
export function memoryFileSource(map: Record<string, Uint8Array> | Map<string, Uint8Array>): FileSource {
  const m = map instanceof Map ? new Map(map) : new Map(Object.entries(map));
  return {
    list: () => [...m.keys()].sort(),
    async read(name: string) {
      const hit = m.has(name) ? name : matchInputName(name, [...m.keys()]);
      const data = hit !== null ? m.get(hit) : undefined;
      if (!data || hit === null) throw new MissingInputError(name, [...m.keys()].sort());
      return { name: hit, data };
    },
  };
}
