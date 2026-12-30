/**
 * Celý projekt nebo jeho výběr do jednoho ZIPu (vlna 28, PR28-02): složky podle podsestav, čitelné názvy, formáty podle druhu položky
 * a soupis. Každý soubor píše tentýž výstup jako export jednoho dílu (engine/files.ts `writeDocFormat`) se všemi kontrolami; položka,
 * která se nepovede, balík nezastaví a je v soupisu i ve výsledku. Hotové soubory drží instance, takže po zrušení nebo chybě
 * pokračuje dalším `run()` tam, kde skončila. Bez DOM.
 */
import { documentSheetJobs, writeDocFormat, type DocFormat, type OutNote } from "../engine/files";
import { codeDef, codeText } from "../engine/codes";
import { sha256Hex, type EngineHost } from "../engine/host";
import type { Workspace } from "../engine/workspace";
import { tr } from "../i18n";
import { CadCancelled } from "../kernel-client";
import type { CadDoc } from "../types";
import { noteBug } from "../w28hlaseni/quiet";
import { DEFAULT_FORMATS, type ProjectFormats, type ProjectItem } from "./base";
import { projectItems } from "./inventory";
import { ZipPack } from "./zip-pack";

export type PackLine = { item: ProjectItem; format: DocFormat; files: string[]; errors: string[]; warnings: string[]; /** chybí některý list výkresu */ short?: true };
export type PackProgress = { done: number; total: number; name: string; format: string };
export type PackResult = { zip: Blob; name: string; lines: PackLine[]; files: number; failed: number };

const WIN_RESERVED = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i;
/** název souboru nebo složky platný ve Windows, macOS i v ZIPu */
export function cleanName(s: string): string {
  // eslint-disable-next-line no-control-regex
  const t = s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").replace(/\s+/g, " ").trim().slice(0, 90).replace(/[. ]+$/, "");
  return !t ? "_" : WIN_RESERVED.test(t) ? `_${t}` : t;
}

type Job = { item: ProjectItem; format: DocFormat; dir: string; base: string };

/** práce balíku: položka × formát, každá položka jednou (první místo ve stromu) */
export function packJobs(items: readonly ProjectItem[], picked: ReadonlySet<string>, f: ProjectFormats): Job[] {
  const at = new Map(items.map((x) => [x.path, x]));
  const dirs = new Map<string, string>();
  const used = new Set<string>();
  const unique = (dir: string, name: string): string => {
    for (let n = 1; ; n++) {
      const t = n === 1 ? name : `${name} (${n})`;
      const k = `${dir}/${t}`.toLowerCase();
      if (!used.has(k)) return used.add(k), t;
    }
  };
  const folder = (path: string | null): string => {
    if (path === null) return "";
    const known = dirs.get(path);
    if (known !== undefined) return known;
    const x = at.get(path)!;
    const up = folder(x.parent);
    const dir = x.parent === null ? "" : `${up}${unique(`${up}#`, cleanName(x.name))}/`;
    dirs.set(path, dir);
    return dir;
  };
  const jobs: Job[] = [];
  const bases = new Map<string, { dir: string; base: string }>();
  const seen = new Set<string>();
  for (const x of items) {
    if (!picked.has(x.key) || seen.has(x.key)) continue;
    seen.add(x.key);
    const owner = x.type === "drawing" ? at.get(x.parent!)! : x;
    let place = bases.get(owner.key);
    if (!place) {
      const dir = folder(owner.type === "assembly" ? owner.path : owner.parent);
      place = { dir, base: unique(dir, cleanName(owner.name)) };
      bases.set(owner.key, place);
    }
    const formats: DocFormat[] = x.type === "drawing" ? f.drawing : x.type === "draft" ? f.draft : [...f.model, ...(x.type === "assembly" && f.bom ? (["csv"] as const) : [])];
    for (const format of formats) jobs.push({ item: x, format, ...place });
  }
  return jobs;
}

export type PackHost = Pick<EngineHost, "kernel" | "fonts" | "phase">;

export class ProjectPack {
  readonly items: ProjectItem[];
  private zip = new ZipPack();
  private done = new Map<string, PackLine>();
  private jobs: Job[];
  constructor(private root: CadDoc, picked: ReadonlySet<string> | null, formats: ProjectFormats = DEFAULT_FORMATS, items = projectItems(root)) {
    this.items = items;
    this.jobs = packJobs(items, picked ?? new Set(items.map((x) => x.key)), formats);
  }
  /** soubory v archivu a velikost jejich obsahu */
  get names(): ReadonlyMap<string, number> {
    return this.zip.names;
  }
  get total(): number {
    return this.jobs.length;
  }
  /** položky, které mají v archivu mít soubor */
  get want(): ProjectItem[] {
    return this.jobs.map((j) => j.item);
  }
  /** hotových souborů z minulého pokusu */
  get ready(): number {
    return this.done.size;
  }

  async run(host: PackHost, ws: Workspace, o: { signal?: AbortSignal; progress?: (p: PackProgress) => void } = {}): Promise<PackResult> {
    for (const j of this.jobs) {
      const key = `${j.item.key}|${j.format}`;
      if (this.done.has(key)) continue;
      if (o.signal?.aborted) throw new CadCancelled();
      o.progress?.({ done: this.done.size, total: this.jobs.length, name: j.item.name, format: j.format });
      this.done.set(key, await this.one(j, host, ws, o.signal));
    }
    const lines = [...this.done.values()];
    o.progress?.({ done: lines.length, total: this.jobs.length, name: "", format: "zip" });
    const list = tr("soupis projektu") + ".csv";
    if (!this.zip.names.has(list)) await this.zip.add(list, new TextEncoder().encode(this.csv(lines)));
    return { zip: this.zip.finish(), name: `${cleanName(this.root.name || tr("projekt"))}.zip`, lines, files: this.zip.names.size - 1, failed: lines.filter((l) => l.errors.length).length };
  }

  private async one(j: Job, host: PackHost, ws: Workspace, signal?: AbortSignal): Promise<PackLine> {
    const line: PackLine = { item: j.item, format: j.format, files: [], errors: [], warnings: [] };
    if (j.item.stale) line.warnings.push(tr("výkres je starší než model – před vydáním ho přepočítejte"));
    const waiting: { path: string; data: Uint8Array }[] = [];
    try {
      const d = j.item.doc();
      const base = d.name.trim() || "model";
      const files = {
        write: async (w: { name: string; data: Uint8Array; doc?: string; format?: string }) => {
          const tail = w.name.startsWith(base) ? w.name.slice(base.length) : `.${w.name.split(".").pop()}`;
          const path = `${j.dir}${j.base}${tail}`;
          waiting.push({ path, data: w.data });
          return { name: path, format: String(j.format), bytes: w.data.length, sha256: await sha256Hex(w.data), doc: d.name };
        },
      };
      const note = (n: OutNote) => {
        if (n.code.startsWith("bom.")) return; // úplnost dokumentace: výkresy dílů jsou v balíku zvlášť
        const level = n.level ?? codeDef(n.code)?.level ?? "note";
        const text = n.text ?? codeText(n.code, ...(n.args ?? []));
        if (level === "error") line.errors.push(text);
        else if (level === "warn") line.warnings.push(text);
      };
      // list sestavy jen její: výkresy dílů má balík zvlášť, ale kontrola listu musí vědět, že jsou
      const made = await writeDocFormat({ ...host, files } as Parameters<typeof writeDocFormat>[0], ws, d, j.format, note, { own: j.item.type === "drawing" });
      // zrušení uprostřed kontroly souboru se vrací jen jako nález – taková položka není hotová, po pokračování se udělá znovu
      if (signal?.aborted) throw new CadCancelled();
      for (const w of waiting) {
        await this.zip.add(w.path, w.data);
        line.files.push(w.path);
      }
      if (!waiting.length && !line.errors.length) line.errors.push(tr("soubor nevznikl"));
      if (j.item.sheets && waiting.length) {
        const n = made.reduce((a, f) => a + (f.sheets ?? 0), 0);
        const want = Math.max(1, documentSheetJobs(d).filter((x) => x.doc === d).length); // bez kontrolního listu předlohy
        if (n !== want) {
          line.short = true;
          line.errors.push(tr("listů má být {0}, zapsáno {1}", want, n));
        }
      }
    } catch (e) {
      if (e instanceof CadCancelled || signal?.aborted) throw e instanceof CadCancelled ? e : new CadCancelled();
      noteBug(e, "project-pack.one");
      line.errors.push(e instanceof Error ? e.message : String(e));
    }
    return line;
  }

  private csv(lines: PackLine[]): string {
    const type = { assembly: tr("sestava"), part: tr("díl"), drawing: tr("výkres"), draft: tr("2D výkres") };
    const cell = (s: string | number) => {
      const t = String(s).replace(/^([=+\-@\t])/, "'$1"); // tabulkový program nesmí název spustit jako vzorec
      return /[";\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
    };
    const by = new Map<string, PackLine[]>();
    for (const l of lines) by.set(l.item.key, [...(by.get(l.item.key) ?? []), l]);
    const rows: (string | number)[][] = [[tr("Úroveň"), tr("Název"), tr("Druh"), tr("Číslo"), tr("Kusů"), tr("Soubory"), tr("Poznámka")]];
    for (const x of this.items) {
      const ls = by.get(x.key);
      if (ls) rows.push([x.depth, x.name, type[x.type], x.number ?? "", x.count, ls.flatMap((l) => l.files).join(", "), ls.flatMap((l) => [...l.errors, ...l.warnings]).join(" · ")]);
    }
    return "\ufeff" + rows.map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
  }
}
