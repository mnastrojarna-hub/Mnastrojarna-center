/** KT28-13: `pohyb kritérium …` a `pohyb ověřit` – rozbor (provedení motion-proof.ts). */
import type { AsmCursor } from "../agent-asm";
import { tr } from "../i18n";

export type MotionCheckCmd = { k: "list" } | { k: "prove" } | { k: "remove"; no?: number } | { k: "set"; comp: string; kind: "stroke" | "turn"; value: number; tol?: number };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const W = (...a: string[]) => new Set([...a, ...a.map(fold)]);
const CHECK = W("kritérium", "kritéria", "criterion", "criteria", "kriterium", "kriterien");
const PROVE = W("ověřit", "overit", "verify", "prove", "prüfen", "pruefen", "nachweisen");
const DEL = W("smazat", "zrušit", "delete", "remove", "löschen", "loeschen");
const STROKE = W("zdvih", "posun", "stroke", "travel", "hub", "weg");
const TURN = W("natočení", "otočení", "rotation", "turn", "drehung");
const TOL = W("tolerance", "odchylka", "tol", "toleranz", "±");
const USE = () => tr("pohyb kritérium \"díl\" zdvih 30 [±0,1] | natočení 360 [±0,5] · pohyb kritérium smazat [N] · pohyb ověřit");

export function parseMotionCheck(c: AsmCursor): MotionCheckCmd | null {
  if (c.is(PROVE)) return { k: "prove" };
  if (!c.is(CHECK)) return null;
  c.i++;
  if (c.done) return { k: "list" };
  if (c.is(DEL)) {
    c.i++;
    return { k: "remove", ...(c.done ? {} : { no: Math.round(c.num(tr("číslo kritéria"))) }) };
  }
  const comp = c.next()!.t.trim();
  const kind = c.is(STROKE) ? "stroke" : c.is(TURN) ? "turn" : null;
  if (!kind) throw new Error(USE());
  c.i++;
  const value = c.num(tr(kind === "stroke" ? "zdvih" : "natočení"));
  let tol: number | undefined;
  if (c.is(TOL)) {
    c.i++;
    tol = c.num(tr("tolerance"));
  } else if (!c.done && /^(±|\+-)/.test(c.peek()!.t)) {
    const n = Number(c.next()!.t.replace(/^(±|\+-)/, "").replace(",", ".").replace(/(mm|°)$/, ""));
    tol = Number.isFinite(n) ? n : NaN;
  }
  if (!c.done || (tol !== undefined && !(tol > 0)) || !(value >= 0)) throw new Error(USE());
  return { k: "set", comp, kind, value, ...(tol !== undefined ? { tol } : {}) };
}
