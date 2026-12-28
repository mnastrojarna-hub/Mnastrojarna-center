/**
 * Vlna 25 kolo 16 (cli, CLI16-01): po běhu, který zapsal NOVOU revizi dokumentu (`Deska.mncad` r·B), zůstaly ve výstupní
 * složce STEP / PDF / DXF téhož dokumentu z dřívějšího běhu (r·A) pod ZÁKLADNÍM názvem – typicky po BLOKOVANÉM předání
 * (výkres odpojen, nic se neexportovalo). Agent i `mncad overit` je pak brali jako aktuální.
 *
 * Pravidlo: základní název nese vždy jen poslední revizi. Zapsal-li běh `.mncad` dokumentu se známou revizí, každý jiný
 * výstup téhož dokumentu v evidenci `.mncad-out.json` se známou JINOU revizí (a nezapsaný tímto během) se přejmenuje na
 * „<název> (stará revize r-…)<přípona>“ – stejně jako starý `.mncad`. Hlásí se ℹ `out.stale-doc` s radou exportovat znovu.
 * Neznámá revize (null) se nepřejmenovává – nelze rozhodnout (u nich platí porovnání při ověření).
 */
import fs from "node:fs";
import path from "node:path";
import { staleName, type Manifest } from "../cli/out-revisions";
import { noteBug } from "../w28hlaseni/quiet";

export type StaleDocRename = { name: string; to: string; rev: string; newRev: string; doc: string; format: string };

export function supersedeOlderDocOutputs(root: string, man: Manifest, written: readonly { name: string; doc: string; format: string }[]): StaleDocRename[] {
  const out: StaleDocRename[] = [];
  const mine = new Set(written.map((w) => w.name));
  const heads = new Map<string, string>();
  for (const w of written) {
    const rev = man[w.name]?.rev;
    if (w.format === "mncad" && w.doc && rev) heads.set(w.doc, rev);
  }
  for (const [doc, newRev] of heads) {
    for (const [name, row] of Object.entries(man)) {
      if (mine.has(name) || row.superseded || row.start || row.doc !== doc || !row.rev || row.rev === newRev) continue;
      const to = staleName(root, name, row.rev);
      try {
        if (!fs.lstatSync(path.join(root, name)).isFile()) continue;
        fs.renameSync(path.join(root, name), path.join(root, to));
      } catch (bug0) {
        noteBug(bug0, "doc-stale.supersedeOlderDocOutputs");
        continue;
      }
      delete man[name];
      man[to] = { ...row, superseded: true };
      out.push({ name, to, rev: row.rev, newRev, doc, format: row.format });
    }
  }
  return out;
}
