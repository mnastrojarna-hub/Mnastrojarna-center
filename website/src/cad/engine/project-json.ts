/**
 * Projekt `.mcad` s revizí modelu (vlna 22, bod 12 – „uložení pracuje s jasně určeným dokončeným stavem“): soubor nese
 * `modelRev` = krátkou revizi modelu (`r·a1b2c3`, engine/result-key.ts), ze které vznikl – stejnou hodnotu ukazuje záznam
 * exportu, řádek F (`rev=`) a stav běhu (`inputRev`). Revize se počítá z dokumentu s vloženými daty importů (tak, jak se
 * zapíše), takže prohlížeč i CLI dají pro tentýž model totéž.
 *
 * Jediné místo, kde vzniká text projektu: příkaz `uložit` / `export mcad` (engine/files.ts `projectFile`), Soubor › Uložit
 * a `window.mcad.exportFile("mcad")` v aplikaci. Při otevření se `modelRev` z dokumentu odebere (`stripModelRev`) – revize
 * se při dalším uložení spočítá znovu; nesouhlas uložené a spočítané revize (`savedRevMismatch`) prozradí ručně upravený soubor.
 */
import { embedBlobs } from "../blobs";
import type { CadIssueRequest } from "../issue-report";
import type { CadDoc } from "../types";
import type { FileShapes } from "../w28rychlost/file-shapes";
import { projectText, restoreSources, shareSources } from "../w28rychlost/shared-sources";
import type { SealedBox } from "../w28hlaseni/sealed";
import { modelRev } from "./result-key";

/**
 * text projektu `.mcad` (odsazení 1, `modelRev` na konci objektu); opakované díly sestavy jen jednou (w28rychlost/shared-sources.ts)
 * a s nimi hotové tvary k rychlému otevření (`shapes`, w28rychlost/file-shapes.ts) – do revize modelu se nepočítají
 */
export function projectJson(doc: CadDoc, space: number | undefined = 1, unsent: readonly CadIssueRequest[] | SealedBox = [], shapes?: FileShapes): { json: string; modelRev: string } {
  const rest = stripModelRev(embedBlobs(doc));
  const rev = modelRev(rest);
  const file = { ...shareSources(rest), modelRev: rev, ...(("reports" in unsent ? unsent.reports : unsent).length ? { unsentReports: unsent } : {}), ...(shapes ? { shapes } : {}) };
  return { json: projectText(file, space), modelRev: rev };
}

/** revize uložená v souboru projektu (null = soubor bez revize, starší verze) */
export function savedModelRev(raw: unknown): string | null {
  const v = raw && typeof raw === "object" ? (raw as { modelRev?: unknown }).modelRev : undefined;
  return typeof v === "string" && /^r·[0-9a-f]{6}$/.test(v) ? v : null;
}

/**
 * dokument ze souboru: bez údaje revize, neodeslaných hlášení a hotových tvarů (patří souboru, ne dokumentu – po změně by lhaly)
 * a s díly zpátky na místě
 */
export function stripModelRev<T extends object>(d: T): T {
  if (!d || typeof d !== "object" || !("modelRev" in d || "unsentReports" in d || "shapes" in d || "sources" in d)) return d;
  const { modelRev: _r, unsentReports: _u, shapes: _s, ...rest } = d as T & { modelRev?: unknown; unsentReports?: unknown; shapes?: unknown };
  void _r;
  void _u;
  void _s;
  return restoreSources(rest) as T;
}

/** uložená revize nesouhlasí s obsahem (soubor upravený mimo CAD) – null = souhlasí nebo revize chybí */
export function savedRevMismatch(raw: unknown): { saved: string; actual: string } | null {
  const saved = savedModelRev(raw);
  if (!saved) return null;
  const actual = modelRev(stripModelRev(raw as CadDoc));
  return actual === saved ? null : { saved, actual };
}
