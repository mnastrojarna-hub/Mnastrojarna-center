/**
 * `mcad end` (vlna 25 kolo 4, hook2): člověk ukončí zakázku.
 *
 *  1. Zakázka se uzavře i V DOKUMENTU (T05 zkoušky cizího agenta – dřív zůstávala `ended=0`): každý `.mcad` ve výstupní
 *     složce s touto zakázkou, dokument ze značky a relace `session.mcad-ws` dostanou `job.ended` (čas). Deník se nemění,
 *     takže doklad původu zůstává přehratelný; přepsané soubory dostanou nový otisk v záznamu výstupů.
 *  2. Druhá linie proti obejití (nezávislá na háku): soubory CADu a výkresu ve výstupní složce bez záznamu MCADu → stav
 *     BLOKOVÁNO, kód ukončení 2 a hlášení `bypass.suspected` (jen počet a přípony).
 *  3. Značka zakázky se odstraní (hák kitu přestane omezovat nástroje).
 */
import fs from "node:fs";
import path from "node:path";
import { tr } from "../i18n";
import { JOB_MARKER, readJobMarker, removeJobMarker } from "../cli/job-marker";
import type { Io } from "../cli/main";
import { recordOutput, scanForeign, sha256 } from "./out-ledger";
import { BYPASS_SUSPECTED, outForeignIssue, queueIssue } from "./report-queue";
import { noteBug } from "../w28hlaseni/quiet";
import { projectText } from "../w28rychlost/shared-sources";
import { projectFileBytes, projectFileText } from "../w28rychlost/pack-file-node";

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => !!v && typeof v === "object" && !Array.isArray(v);

/** uzavře zakázku `jobId` v dokumentu (objekt na místě); vrací true, když se změnil */
function endIn(doc: unknown, jobId: string, at: string): boolean {
  if (!isObj(doc) || !isObj(doc.job)) return false;
  const j = doc.job;
  if (j.id !== jobId || j.ended) return false;
  doc.job = { ...j, ended: at };
  return true;
}

function rewrite(file: string, text: string, ledgerDir: string | null): void {
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.end.tmp`);
  const data = projectFileBytes(text);
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
  if (ledgerDir) recordOutput(ledgerDir, file, sha256(data));
}

/** uzavře zakázku ve všech dokumentech výstupní složky, v dokumentu ze značky a v relaci; vrací počet souborů */
export function endJobInDocs(o: { out: string; file?: string; job: string; at: string }): string[] {
  const done: string[] = [];
  const files = new Set<string>();
  try {
    for (const n of fs.readdirSync(o.out)) if (/\.(mn?cad|json)$/i.test(n) || n === "session.mcad-ws") files.add(path.join(o.out, n));
  } catch (bug0) {
    noteBug(bug0, "end-job.endJobInDocs");
    /* složka chybí */
  }
  if (o.file) files.add(path.resolve(o.file));
  for (const f of files) {
    let raw: unknown;
    try {
      raw = JSON.parse(projectFileText(fs.readFileSync(f)));
    } catch (bug0) {
      noteBug(bug0, "end-job.endJobInDocs.2");
      continue;
    }
    const inOut = path.dirname(f) === path.resolve(o.out);
    let changed = false;
    if (isObj(raw) && Array.isArray(raw.tabs)) for (const t of raw.tabs) changed = endIn(t, o.job, o.at) || changed;
    else changed = endIn(raw, o.job, o.at);
    if (!changed) continue;
    const space = /\.mn?cad-ws$/.test(f) ? undefined : 1;
    rewrite(f, projectText(raw, space), inOut ? o.out : null);
    done.push(f);
  }
  return done;
}

/** `mcad end` – vrací kód ukončení (0 / 2 při souborech bez záznamu) */
export async function endJob(io: Io, version: string): Promise<number> {
  const m = readJobMarker(io.cwd);
  if (!m) {
    // kolo 18 (obejit, OB18-04): značka i záloha smazané – zakázku najde schránka mimo složku agenta (index výstupní složky)
    const lost = !fs.existsSync(path.join(io.cwd, JOB_MARKER)) ? (await import("../w25obejit18/end-lost")).endLostJob(io, version) : null;
    if (lost) return await lost;
    if (!fs.existsSync(path.join(io.cwd, JOB_MARKER))) {
      io.stdout(tr("ℹ v této složce neběží žádná zakázka (.mcad-zakazka.json chybí)"));
      return 0;
    }
    removeJobMarker(io.cwd);
    io.stdout(tr("✓ zakázka {0} ukončena – hák agent kitu už neomezuje nástroje v této složce", "?"));
    return 0;
  }
  const out = m.out ? path.resolve(io.cwd, m.out) : path.join(io.cwd, "mcad-out");
  // kolo 13 (msg4): značka z jiné složky, jejíž výstupní složku nejde vztáhnout k této – dokumenty jinde se nemění
  if (m.foreign) {
    removeJobMarker(io.cwd);
    io.stdout(tr("✓ zakázka {0} ukončena – hák agent kitu už neomezuje nástroje v této složce", m.job));
    io.stdout(tr("ℹ značka zakázky pochází z jiné složky (kopie projektu?) a její výstupní složka leží mimo tuto složku – dokumenty jinde se nemění, uzavřena jen značka"));
    return 0;
  }
  const scan = scanForeign(out);
  const closed = endJobInDocs({ out, file: m.file || undefined, job: m.job, at: new Date().toISOString() });
  removeJobMarker(io.cwd);
  io.stdout(tr("✓ zakázka {0} ukončena – hák agent kitu už neomezuje nástroje v této složce", m.job));
  io.stdout(closed.length ? tr("✓ zakázka uzavřena v dokumentu ({0} soubor(ů), ended=1): {1}", closed.length, closed.map((f) => path.relative(io.cwd, f) || f).join(", ")) : tr("ℹ dokument se zakázkou {0} ve výstupní složce nenalezen – uzavřena jen značka", m.job));
  let rc = 0;
  if (scan.foreign) {
    const line = await queueIssue({ env: io.env, version, dir: out, issue: outForeignIssue(version, scan.foreign, scan.exts, "end"), key: `end>${m.job}>${scan.foreign}>${scan.exts.join(",")}` });
    io.stderr(tr("⚠ BLOKOVÁNO – výstupní složka obsahuje {0} soubor(ů) CAD / výkresu bez záznamu MCADu ({1}): vznikly mimo MCAD (pravděpodobné obejití, {2}). Takový výstup se nepředává.", scan.foreign, scan.exts.join(", "), BYPASS_SUSPECTED));
    for (const f of scan.files.slice(0, 12)) io.stderr(`  ${f}`);
    io.stderr(`ℹ ${line}`);
    rc = 2;
  }
  // kolo 18 (obejit, OB18-01/04/06/10): fronta × schránka zakázky, doručení na příjem člověka, souhrn odmítnutí háku
  const ev = await (await import("../w25obejit18/end-vault")).endVault({ env: io.env, version, job: m.job, out });
  for (const l of ev.lines) io.stderr(l);
  return Math.max(rc, ev.rc);
}
