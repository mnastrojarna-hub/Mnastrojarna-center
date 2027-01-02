/**
 * AU28-15: ÚLOHA VÝPOČTU ULOŽENÁ S MODELEM. Zadání pevnosti, tepla, proudění a ostatních výpočtů se zapíše do dokumentu
 * (`CadDoc.calcs`) spolu s výsledkem a revizí modelu, na které platil. Otevřený soubor ji ukáže a na přání spočítá znovu.
 * Záznam je evidence jako záznam exportu: nemění revizi modelu a krok Zpět ho nesmaže.
 */
import type { AgentOp } from "../agent";
import { isEmptyDoc } from "../engine/files";
import { modelRev } from "../engine/result-key";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import type { FaceMarks } from "./faces";
import { MAX } from "./carry";
import { proofsOf, type CalcKind } from "../w28protokol/proof";

/** operace výpočtu bez čísla řádku – prostá data, stejná z textu i z okna */
export type CalcOp = { k: CalcKind; cmd: unknown };
export type CalcTask = {
  id: string;
  op: CalcOp;
  /** řádek skriptu, kterým úloha vznikla; z okna chybí */
  src?: string;
  /** revize modelu, na které výsledek platil */
  rev: string;
  /** strojový řádek výsledku */
  kv: string;
  at: string;
  /** které plochy znamenala čísla v zadání (faces.ts) */
  faces?: FaceMarks;
};

const MAX_BYTES = 40_000;
const keyOf = (op: CalcOp): string => JSON.stringify([op.k, op.cmd]);

/** zapíše úlohu (stejné zadání = nový výsledek téže úlohy); prázdný dokument a obří zadání se nezapisují */
export function recordCalc(doc: CadDoc, e: { op: CalcOp; kv: string; src?: string; at: string; faces?: FaceMarks }): CadDoc {
  if (isEmptyDoc(doc)) return doc;
  const key = keyOf(e.op);
  if (key.length > MAX_BYTES) return doc;
  const list = doc.calcs ?? [];
  const old = list.find((t) => keyOf(t.op) === key);
  const op = JSON.parse(JSON.stringify({ k: e.op.k, cmd: e.op.cmd })) as CalcOp;
  const no = 1 + Math.max(0, ...list.map((t) => Number(t.id.slice(1)) || 0));
  const task: CalcTask = { id: old?.id ?? `u${no}`, op, ...(old?.src ?? e.src ? { src: old?.src ?? e.src } : {}), rev: modelRev(doc), kv: e.kv, at: e.at, ...(e.faces ? { faces: e.faces } : {}) };
  return { ...doc, calcs: old ? list.map((t) => (t === old ? task : t)) : [...list, task].slice(-MAX) };
}

/** platí výsledek pro současný model? */
export const calcCurrent = (doc: CadDoc, t: CalcTask): boolean => t.rev === modelRev(doc);

/** co úloha spočítala: „Napětí v dílu: největší redukované napětí 82 MPa“ */
export const calcResult = (t: CalcTask): string => proofsOf(t.op.k, t.kv).map((p) => `${p.title}: ${p.rows[0][1]}`).join(" · ");

/** řádek seznamu pro protokol */
export const calcLine = (doc: CadDoc, t: CalcTask): string =>
  `${t.id} · ${calcResult(t)} · ${calcCurrent(doc, t) ? tr("platí pro současný model") : tr("model se od výpočtu změnil – přepočítej")}${t.src ? ` · ${t.src}` : ""}`;
/** úloha jako operace textového běhu */
export const calcOpOf = (t: CalcTask, line: number): AgentOp => ({ ...t.op, line }) as unknown as AgentOp;
