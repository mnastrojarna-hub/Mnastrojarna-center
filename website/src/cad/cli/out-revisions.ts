/**
 * Výstupy CLI bez „(2)“, „(3)“ (vlna 25 kolo 4, A13 bod 4 – nález T01 a ver3 1d): jeden běh dřív zapsal tentýž PDF třikrát
 * (`výkres export pdf`, `předat pdf`, závěr `--formats`) a další běhy přidávaly „Deska (2).step“, „Deska (3).mncad“ – agent
 * nevěděl, který soubor je aktuální, a `mncad overit` starého mezikroku prošel bez upozornění.
 *
 * Pravidla (cli/file-sink.ts `CliFileSink`, závěr běhu cli/job.ts):
 *  1. **V jednom běhu** = jeden soubor na název: další zápis téhož názvu soubor nahradí (poslední stav běhu vyhrává), stejný
 *     obsah se nezapisuje znovu; závěr `--formats` zapíše PDF / STEP / STL / .mncad dokumentu pod názvem, který běh už použil
 *     (cli/out-dedupe.ts `runAliasSink`), STEP téže revize vůbec ne.
 *  2. **Napříč běhy**, táž revize modelu (`r·…` – řádek F `rev=`) = soubor se přepíše (ℹ `out.replaced`).
 *  3. **Napříč běhy**, jiná (nebo neznámá) revize: aktuální soubor má VŽDY základní název (`Deska.step` – stálá cesta pro
 *     `--open`, `mncad overit`, předání), starý se přejmenuje na `Deska (stará revize r-1a2b3c).step` (ℹ `out.superseded`)
 *     – revize je v názvu staré kopie, nový soubor ji nese v řádku F a v evidenci výstupů.
 *  4. Evidence výstupů složky `.mncad-out.json` (název → revize, SHA-256, dokument, formát) – zapisuje ji CLI na konci běhu;
 *     soubor bez záznamu (cizí, starší verze CLI) se porovná obsahem (SHA-256), jinak je to „neznámá revize“ (bod 3).
 *  5. Symbolický odkaz nebo jiný než běžný soubor se nikdy nepřepíše ani nenásleduje – nový soubor dostane „ (2)“ jako dřív.
 *
 * Starý soubor se během běhu jen odloží pod skrytý název (`.<název>.prev-<pid>-<čas>`); o přepsání / přejmenování se
 * rozhodne až na konci běhu (`settle`), kdy je známa revize nového souboru. Odložený soubor po pádu CLI přejmenuje příští
 * běh na „(stará revize ?)“ – nic se neztratí.
 */
import fs from "node:fs";
import path from "node:path";
import { tr } from "../i18n";
import { uniqueFileName } from "../engine/host";
import { noteBug } from "../w28hlaseni/quiet";

export const OUT_MANIFEST = ".mncad-out.json";
export type ManifestRow = {
  rev: string | null;
  sha256: string;
  doc: string;
  format: string;
  superseded?: true;
  /** vlna 25 kolo 5 (job): dokument zakázky zapsaný `mncad start` (prázdný díl / znovu otevřená zakázka) – další běh ho nahradí */
  start?: true;
};
export type Manifest = Record<string, ManifestRow>;
const PREV_RE = /^\.(.+)\.prev-\d+-[0-9a-z]+$/;

export function readManifest(root: string): Manifest {
  try {
    const p = path.join(root, OUT_MANIFEST);
    if (!fs.lstatSync(p).isFile()) return {}; // odkaz mimo složku se nečte
    const j = JSON.parse(fs.readFileSync(p, "utf8")) as unknown;
    return j && typeof j === "object" && !Array.isArray(j) ? (j as Manifest) : {};
  } catch (bug0) {
    noteBug(bug0, "out-revisions.readManifest");
    return {};
  }
}

const exists = (root: string) => (n: string) => {
  try {
    fs.lstatSync(path.join(root, n));
    return true;
  } catch (bug0) {
    noteBug(bug0, "out-revisions.exists");
    return false;
  }
};

/**
 * název staré kopie: `Deska (stará revize r-1a2b3c).step`; neznámá revize = `(stará revize neznámá)` – vlna 25 kolo 5:
 * dřív „?“, znak v názvu souboru na Windows neplatný; z revize se odstraní všechny znaky neplatné v názvu souboru
 */
export function staleName(root: string, name: string, rev: string | null): string {
  const m = /^([\s\S]*?)(\.[A-Za-z0-9-]{1,8})?$/.exec(name)!;
  const tag = rev ? rev.replace(/[·<>:"/\\|?*\u0000-\u001f]/g, "-") : tr("neznámá");
  return uniqueFileName(`${m[1] || name} (${tr("stará revize {0}", tag)})${m[2] ?? ""}`, exists(root));
}

/** skrytý odkladní název starého souboru během běhu */
export const prevName = (name: string): string => `.${name}.prev-${process.pid}-${Date.now().toString(36)}`;

/** odložené soubory z přerušeného běhu (pád CLI) → `(stará revize ?)` / podle evidence */
export function recoverPrev(root: string, man: Manifest): { from: string; to: string }[] {
  const out: { from: string; to: string }[] = [];
  let list: string[] = [];
  try {
    list = fs.readdirSync(root);
  } catch {
    return out;
  }
  for (const f of list) {
    const m = PREV_RE.exec(f);
    if (!m) continue;
    const to = staleName(root, m[1], man[m[1]]?.rev ?? null);
    try {
      fs.renameSync(path.join(root, f), path.join(root, to));
      out.push({ from: m[1], to });
    } catch (bug0) {
      noteBug(bug0, "out-revisions.recoverPrev");
      /* nechá se na příště */
    }
  }
  return out;
}

/**
 * Vlna 25 kolo 5 (job): `mncad start` zapsal dokument zakázky – evidence `.mncad-out.json` ho zná jako `start`, takže další
 * běh `--open` ho nahradí bez „(stará revize …)“ (dřív každý start nechal „Deska (stará revize ?).mncad“). Znovu otevřená
 * zakázka (`start --open`) si ponechá revizi z evidence – změna modelu pak starou revizi odloží s jejím číslem.
 */
export function markStartFile(root: string, file: string, sha256: string, doc: string): void {
  try {
    const man = readManifest(root);
    const name = path.basename(file);
    const prev = man[name];
    man[name] = { rev: prev && !prev.superseded ? prev.rev : null, sha256, doc, format: "mncad", start: true };
    const p = path.join(root, OUT_MANIFEST);
    try {
      if (!fs.lstatSync(p).isFile()) return; // odkaz se nepřepisuje
    } catch (bug0) {
      noteBug(bug0, "out-revisions.markStartFile.2");
      /* neexistuje */
    }
    const tmp = path.join(root, `.${OUT_MANIFEST}.${process.pid}.tmp`);
    fs.writeFileSync(tmp, JSON.stringify(man, null, 1));
    fs.renameSync(tmp, p);
  } catch (bug0) {
    noteBug(bug0, "out-revisions.markStartFile");
    /* evidence je pomůcka */
  }
}

/**
 * Vlna 25 kolo 5 (job, nález ver4 bod 6): výstup téhož dokumentu a formátu z dřívějšího běhu pod JINÝM názvem
 * (`výkres export pdf` → „Deska_vykres.pdf“, později `předat` → „Deska výkres.pdf“) – platný je jen poslední; starý se
 * odloží pod „(stará revize …)“, pokud nese jinou (nebo neznámou) revizi než nový. Vrací přejmenování.
 */
export function supersedeSiblings(root: string, man: Manifest, written: readonly { name: string; doc: string; format: string }[]): { name: string; to: string; rev: string | null; newRev: string | null }[] {
  const out: { name: string; to: string; rev: string | null; newRev: string | null }[] = [];
  const mine = new Set(written.map((w) => w.name));
  for (const w of written) {
    const cur = man[w.name];
    if (!cur || !w.doc) continue;
    for (const [name, row] of Object.entries(man)) {
      if (mine.has(name) || row.superseded || row.start || row.doc !== w.doc || row.format !== w.format) continue;
      if (row.rev && row.rev === cur.rev) continue; // táž revize modelu – platí dál
      const to = staleName(root, name, row.rev);
      try {
        if (!fs.lstatSync(path.join(root, name)).isFile()) continue;
        fs.renameSync(path.join(root, name), path.join(root, to));
      } catch (bug0) {
        noteBug(bug0, "out-revisions.supersedeSiblings");
        continue;
      }
      delete man[name];
      man[to] = { ...row, superseded: true };
      out.push({ name, to, rev: row.rev, newRev: cur.rev });
    }
  }
  return out;
}
