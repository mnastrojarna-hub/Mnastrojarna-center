/**
 * Soubory CLI (CAD-HEADLESS-NAVRH.md kap. 2.3, 3.1, 3.5): výstupy do `--out` a vstupy z `--files DIR` / složky skriptu.
 *
 * `CliFileSink` – název se očistí (`safeFileName`: bez `/ \ : NUL…`, bez `..`, nikdy s oddělovačem cesty), cesta je
 * `realpath(out)/název` a zápis proběhne, jen když výsledná cesta leží v `realpath(out)`. Soubor se vytváří výhradně
 * (`wx` = O_CREAT|O_EXCL); symbolický odkaz se nepřepíše a nenásleduje – název dostane příponu „ (2)“ (jako w11
 * `outFileName`). Běžný soubor téhož názvu: v tomtéž běhu se nahradí, z dřívějšího běhu se přepíše při téže revizi, jinak
 * se přejmenuje na „(stará revize r-…)“ (vlna 25 kolo 4 – cli/out-revisions.ts). Pevné soubory (`protocol-full.txt`, `session.mcad-ws`) se přepisují atomicky přes
 * dočasný soubor a `rename`, který nahradí i případný odkaz, ne jeho cíl.
 *
 * `CliFileSource` – skript smí číst jen soubory ve složkách `roots` (`--files DIR`, složka skriptu) a soubory výslovně
 * zadané na příkazové řádce (`--open`); cokoli jiného (`../../etc/passwd`, odkaz ven ze složky) je ✗ `file.missing`.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import { adoptOldOut } from "../w28jmeno/old-files";
import path from "node:path";
import { tr } from "../i18n";
import { recordOutput, sha256 as ledgerSha } from "../w25hook2/out-ledger";
import { matchInputName, MissingInputError, OutPathError, safeFileName, sha256Hex, uniqueFileName, type FileSink, type FileSource, type OutFile, type OutWrite } from "../engine/host";
import { OUT_MANIFEST, prevName, readManifest, recoverPrev, staleName, supersedeSiblings, type Manifest } from "./out-revisions";
import { supersedeOlderDocOutputs, type StaleDocRename } from "../w25cli16/doc-stale";
import { noteBug } from "../w28hlaseni/quiet";

export { OutPathError, MissingInputError };

/** největší vstupní soubor (bajty) – víc odmítne `read` */
export const INPUT_MAX_BYTES = 512 * 1024 * 1024;

/** je `p` uvnitř složky `root` (obě cesty absolutní a normalizované)? */
export function isInside(root: string, p: string): boolean {
  const rel = path.relative(root, p);
  return !!rel && !rel.startsWith("..") && !path.isAbsolute(rel);
}

/** Výstupní složka: vytvoří ji (`mkdir -p`) a vrátí její skutečnou cestu (`realpath`). */
export function prepareOutDir(dir: string): string {
  fs.mkdirSync(dir, { recursive: true });
  const real = fs.realpathSync(dir);
  if (!fs.statSync(real).isDirectory()) throw new Error(tr("„{0}“ není složka", dir));
  adoptOldOut(real);
  return real;
}

/**
 * Cesta souboru `name` ve výstupní složce `root` (už `realpath`): název se očistí; výsledek musí ležet přímo v `root`,
 * jinak `OutPathError` (engine ✗ `out.path`).
 */
export function confinedPath(root: string, name: string): { name: string; path: string } {
  const clean = safeFileName(name);
  const p = path.resolve(root, clean);
  if (path.dirname(p) !== root || !isInside(root, p)) throw new OutPathError(name);
  return { name: clean, path: p };
}

export type SinkRename = { from: string; to: string };

export class CliFileSink implements FileSink {
  /** soubory zapsané touto instancí (pořadí zápisu; v jednom běhu jeden záznam na název – vlna 25 kolo 4, out-revisions.ts) */
  readonly written: OutFile[] = [];
  /** přejmenování kvůli symbolickému odkazu / zvláštnímu souboru (engine je hlásí jako ℹ out.renamed) */
  readonly renamed: SinkRename[] = [];
  /** soubory z dřívějšího běhu přepsané touto revizí (ℹ out.replaced) a staré revize odložené pod „(stará revize …)“ (ℹ out.superseded) */
  readonly replaced: { name: string; rev: string | null }[] = [];
  readonly superseded: { name: string; to: string; rev: string | null; newRev: string | null }[] = [];
  /** kolo 16 (CLI16-01): výstupy dokumentu starší revize než nově zapsaný .mcad – přejmenované (ℹ out.stale-doc) */
  readonly staleDoc: StaleDocRename[] = [];
  /** evidence výstupů složky (.mcad-out.json) při založení */
  private readonly manifest: Manifest;
  /** název → odložený starý soubor (rozhodne se v `settle`) */
  private readonly prev = new Map<string, string>();

  private constructor(readonly root: string) {
    this.manifest = readManifest(root);
    for (const r of recoverPrev(root, this.manifest)) this.superseded.push({ name: r.from, to: r.to, rev: this.manifest[r.from]?.rev ?? null, newRev: null });
  }

  /** výstupní složka `dir` (vytvoří se); kořen je `realpath(dir)` */
  static create(dir: string): CliFileSink {
    return new CliFileSink(prepareOutDir(dir));
  }

  async write(f: OutWrite): Promise<OutFile> {
    const first = confinedPath(this.root, f.name);
    const sha256 = await sha256Hex(f.data);
    // týž název v tomtéž běhu: jeden soubor – poslední stav běhu ho nahradí (stejný obsah se nezapisuje znovu)
    const mine = this.written.findIndex((x) => x.name === first.name);
    if (mine >= 0) {
      if (this.written[mine].sha256 !== sha256) this.writeFixed(first.name, f.data);
      const file: OutFile = { name: first.name, format: f.format, bytes: f.data.length, sha256, doc: f.doc, path: first.path };
      this.written[mine] = file;
      return file;
    }
    let name = first.name;
    // soubor z dřívějšího běhu (běžný soubor, ne odkaz): odloží se – přepsání / „stará revize“ rozhodne `settle`
    try {
      const st = fs.lstatSync(first.path);
      if (st.isFile() && !st.isSymbolicLink() && !this.prev.has(name)) {
        const hidden = path.join(this.root, prevName(name));
        fs.renameSync(first.path, hidden);
        this.prev.set(name, hidden);
      }
    } catch (bug0) {
      noteBug(bug0, "file-sink.write");
      /* neexistuje */
    }
    for (let attempt = 0; ; attempt++) {
      const p = path.join(this.root, name);
      let fd: number;
      try {
        fd = fs.openSync(p, "wx", 0o644);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "EEXIST" || attempt > 9_999) throw e;
        name = uniqueFileName(first.name, (n) => {
          try {
            fs.lstatSync(path.join(this.root, n));
            return true;
          } catch (bug0) {
            noteBug(bug0, "file-sink.write.2");
            return false;
          }
        });
        continue;
      }
      try {
        fs.writeFileSync(fd, f.data);
      } finally {
        fs.closeSync(fd);
      }
      if (name !== first.name) this.renamed.push({ from: first.name, to: name });
      const file: OutFile = { name, format: f.format, bytes: f.data.length, sha256, doc: f.doc, path: p };
      recordOutput(this.root, name, sha256); // vlna 25 kolo 4 (hook2): záznam výstupů MCADu – druhá linie proti obejití
      this.written.push(file);
      return file;
    }
  }

  /**
   * Konec běhu (cli/job.ts): odložené soubory dřívějšího běhu – táž revize (nebo týž obsah) = přepsáno, jiná / neznámá
   * revize = `<název> (stará revize r-…)<přípona>`; evidence výstupů `.mcad-out.json`. `revOf` = revize souboru běhu
   * (`OutFile.modelRev`, jinak revize jeho dokumentu na konci běhu).
   */
  settle(revOf: (f: OutFile) => string | null): void {
    const man: Manifest = { ...this.manifest };
    for (const f of this.written) man[f.name] = { rev: revOf(f), sha256: f.sha256, doc: f.doc, format: f.format };
    for (const [name, hidden] of this.prev) {
      const old = this.manifest[name];
      const cur = man[name];
      let oldSha = old?.sha256 ?? "";
      if (!old) {
        try {
          oldSha = createHash("sha256").update(fs.readFileSync(hidden)).digest("hex");
        } catch (bug0) {
          noteBug(bug0, "file-sink.settle");
          /* nečitelný – neznámá revize */
        }
      }
      // vlna 25 kolo 5 (job): dokument zakázky z `mcad start` bez revize = prázdná zakázka, kterou tento běh otevřel – nahradí se
      const same = !!cur && ((!!old?.rev && old.rev === cur.rev) || (!!oldSha && oldSha === cur.sha256) || (!!old?.start && !old.rev));
      try {
        if (same) {
          fs.rmSync(hidden, { force: true });
          this.replaced.push({ name, rev: cur.rev });
        } else {
          const to = staleName(this.root, name, old?.rev ?? null);
          fs.renameSync(hidden, path.join(this.root, to));
          man[to] = { ...(old ?? { rev: null, sha256: oldSha, doc: cur?.doc ?? "", format: cur?.format ?? "" }), superseded: true };
          this.superseded.push({ name, to, rev: old?.rev ?? null, newRev: cur?.rev ?? null });
        }
      } catch (bug0) {
        noteBug(bug0, "file-sink.settle.2");
        /* zůstane odložený – příští běh ho přejmenuje (recoverPrev) */
      }
    }
    this.prev.clear();
    this.superseded.push(...supersedeSiblings(this.root, man, this.written)); // vlna 25 kolo 5: jen poslední platný výstup
    this.staleDoc.push(...supersedeOlderDocOutputs(this.root, man, this.written)); // kolo 16 (CLI16-01): STEP/PDF starší revize
    for (const k of Object.keys(man)) if (!fs.existsSync(path.join(this.root, k))) delete man[k];
    try {
      // skrytý název přímo (confinedPath by úvodní tečku odstranil a příští běh by evidenci nenašel)
      this.writeAt(path.join(this.root, OUT_MANIFEST), JSON.stringify(man, null, 1));
    } catch (bug0) {
      noteBug(bug0, "file-sink.settle.3");
      /* evidence je pomůcka – bez ní platí porovnání obsahu */
    }
  }

  /**
   * Pevný soubor (přepíše se): `protocol-full.txt`, `session.mcad-ws`. Zápis do dočasného souboru ve stejné složce a
   * `rename` – existující symbolický odkaz se nahradí, jeho cíl zůstane netknutý. Vrací absolutní cestu.
   */
  writeFixed(name: string, data: Uint8Array | string): string {
    return this.writeAt(confinedPath(this.root, name).path, data);
  }

  private writeAt(p: string, data: Uint8Array | string): string {
    const tmp = path.join(this.root, `.${path.basename(p)}.${process.pid}.${Date.now().toString(36)}.tmp`);
    const fd = fs.openSync(tmp, "wx", 0o600);
    try {
      fs.writeFileSync(fd, data);
    } finally {
      fs.closeSync(fd);
    }
    try {
      fs.renameSync(tmp, p);
    } catch (e) {
      fs.rmSync(tmp, { force: true });
      throw e;
    }
    fs.chmodSync(p, 0o644);
    recordOutput(this.root, path.basename(p), ledgerSha(data)); // vlna 25 kolo 4 (hook2): záznam výstupů MCADu
    return p;
  }
}

/**
 * Vstupy skriptu: soubory ve složkách `roots` (nejdřív `--files DIR`, pak složka skriptu) a soubory `explicit`
 * (výslovně zadané na příkazové řádce). Název se hledá v kořenech v pořadí; skutečná cesta (`realpath`, i přes odkazy)
 * musí ležet v kořeni, jinak se soubor nečte.
 */
export class CliFileSource implements FileSource {
  private readonly roots: string[];
  private readonly explicit = new Map<string, string>();

  constructor(roots: string[], explicit: string[] = []) {
    this.roots = [];
    for (const r of roots) {
      try {
        const real = fs.realpathSync(r);
        if (fs.statSync(real).isDirectory() && !this.roots.includes(real)) this.roots.push(real);
      } catch (bug0) {
        noteBug(bug0, "file-sink");
        /* neexistující složka – nic z ní */
      }
    }
    for (const f of explicit) {
      const abs = path.resolve(f);
      try {
        this.explicit.set(abs, fs.realpathSync(abs));
      } catch {
        this.explicit.set(abs, abs); // chybějící soubor ohlásí read() jako file.missing
      }
    }
  }

  list(): string[] {
    const out = new Set<string>();
    for (const r of this.roots) {
      try {
        for (const d of fs.readdirSync(r, { withFileTypes: true })) if (d.isFile()) out.add(d.name);
      } catch (bug0) {
        noteBug(bug0, "file-sink.list");
        /* nečitelná složka */
      }
    }
    // výslovně zadané soubory jen ty, které existují (chybějící `--open` není „dostupný“)
    for (const [abs, real] of this.explicit) {
      try {
        if (fs.statSync(real).isFile()) out.add(path.basename(abs));
      } catch (bug0) {
        noteBug(bug0, "file-sink.list.2");
        /* neexistuje */
      }
    }
    return [...out].sort();
  }

  /**
   * Skutečná cesta souboru `name`, nebo null (mimo povolené složky / neexistuje). Nenajde-li se přesná cesta, platí stejné
   * pravidlo jako v prohlížeči a v HTTP (`matchInputName`): název bez cesty, pak bez ohledu na velikost písmen (jednoznačně)
   * – vždy jen mezi soubory povolených složek a výslovně zadanými soubory.
   */
  resolve(name: string): string | null {
    const exact = this.resolveExact(name);
    if (exact || !name || name.includes("\0")) return exact;
    const hit = matchInputName(name, this.list());
    return hit && hit !== name ? this.resolveExact(hit) : null;
  }

  /** soubor na disku pro čtení po blocích (velký STEP, vlna 26 A5) */
  async open(name: string): Promise<{ name: string; file: Blob; path: string } | null> {
    const p = this.resolve(name);
    return p ? { name: path.basename(p), file: await fs.openAsBlob(p), path: p } : null;
  }

  private resolveExact(name: string): string | null {
    if (!name || name.includes("\0")) return null;
    // výslovně zadaný soubor: přesná cesta (relativně k pracovní složce) nebo jen název souboru
    const abs = path.resolve(name);
    const ex = this.explicit.get(abs) ?? [...this.explicit.entries()].find(([k]) => path.basename(k) === name)?.[1];
    if (ex && fs.existsSync(ex) && fs.statSync(ex).isFile()) return ex;
    if (path.isAbsolute(name)) {
      for (const r of this.roots) if (isInside(r, abs)) return this.real(r, abs);
      return null;
    }
    for (const r of this.roots) {
      const p = this.real(r, path.resolve(r, name));
      if (p) return p;
    }
    return null;
  }

  private real(root: string, p: string): string | null {
    if (!isInside(root, p)) return null;
    try {
      const real = fs.realpathSync(p);
      return isInside(root, real) && fs.statSync(real).isFile() ? real : null;
    } catch (bug0) {
      noteBug(bug0, "file-sink.real");
      return null;
    }
  }

  async read(name: string): Promise<{ name: string; data: Uint8Array }> {
    const p = this.resolve(name);
    if (!p) throw new MissingInputError(name, this.list());
    const size = fs.statSync(p).size;
    if (size > INPUT_MAX_BYTES) throw new Error(tr("soubor „{0}“ je příliš velký ({1} MB, nejvýš {2} MB)", name, Math.round(size / 1048576), INPUT_MAX_BYTES / 1048576));
    return { name: path.basename(p), data: new Uint8Array(fs.readFileSync(p)) };
  }
}
