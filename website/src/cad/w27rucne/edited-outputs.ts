/**
 * MG27-13: výstup MNCADu dodatečně upravený jiným nástrojem (skript doplní do STEP barvy, přepíše DXF…). Kontroly a otisk
 * platí jen pro soubor, který zapsal MNCAD, proto to řekne každý další běh se stejnou výstupní složkou (⚠ `out.edited`),
 * nejen `předat` a `mncad end`. Poznají se dva případy: zapsaný soubor má jiný obsah, nebo vedle něj leží jeho kopie se
 * štítkem MNCADu a doplněným názvem (`díl_barvy.step`). `.mncad` se nehlídá – ten smí člověk uložit z prohlížeče.
 */
import fs from "node:fs";
import path from "node:path";
import { LEDGER_FILE, sha256 } from "../w25hook2/out-ledger";
import { noteBug } from "../w28hlaseni/quiet";

const WATCH = /\.(step|stp|iges|igs|brep|stl|3mf|obj|dxf|dwg|pdf|svg)$/i;
const stem = (n: string) => n.replace(/\.[^.]+$/, "");

export function editedOutputs(dir: string): string[] {
  let files: Record<string, string>;
  try {
    files = (JSON.parse(fs.readFileSync(path.join(dir, LEDGER_FILE), "utf8")) as { files?: Record<string, string> }).files ?? {};
  } catch (bug0) {
    noteBug(bug0, "edited-outputs.editedOutputs");
    return []; // složka bez záznamu výstupů
  }
  const names = new Set(Object.values(files));
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!e.isFile() || !WATCH.test(e.name)) continue;
    const own = names.has(e.name);
    const ext = path.extname(e.name).toLowerCase();
    const copy = !own && [...names].some((n) => path.extname(n).toLowerCase() === ext && stem(e.name).startsWith(stem(n)));
    if (!own && !copy) continue;
    const data = fs.readFileSync(path.join(dir, e.name));
    if (files[sha256(data)] !== undefined) continue;
    if (own || data.subarray(0, 65536).includes("MNCAD") || data.subarray(-8192).includes("MNCAD")) out.push(e.name);
  }
  return out.sort();
}
