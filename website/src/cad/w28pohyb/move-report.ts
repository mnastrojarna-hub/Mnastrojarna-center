/**
 * KT28-07: co udělala změna vazby. Přidaná nebo upravená vazba přepočítá polohy a pružiny si najdou novou rovnováhu – dřív se
 * vypsala jen nová poloha, takže posunutý předepjatý díl a jiná síla pružiny zůstaly bez povšimnutí. Tady je rozdíl před × po:
 * o kolik se díly pohnuly, jak se změnila délka a síla pružin a co pružinu drží teď (spring-hold.ts).
 */
import { fmt } from "../agent-asm";
import { geoProvider, type AsmEnv } from "../asm-agent";
import { composePlacement, invertPlacement } from "../assembly";
import { springStates } from "../asm-spring";
import { tr } from "../i18n";
import type { GeoProvider } from "../mates";
import { rotationAngleDeg } from "../motion";
import type { CadDoc, Vec3 } from "../types";
import { keepSpringChange } from "./last-change";
import { holdText, springHolds, type SpringHold } from "./spring-hold";

export type CompMove = { id: string; name: string; /** posun [mm] a jeho složky */ d: number; by: Vec3; /** natočení [°] */ deg: number; /** posunula ho rovnováha pružin, ne vazba sama */ balance?: true };
export type SpringChange = { id: string; name: string; length: [number, number]; force?: [number, number]; hold: SpringHold };
export type MoveReport = { moved: CompMove[]; springs: SpringChange[] };

const EPS = 1e-3;
const r4 = (v: number) => Math.round(v * 1e4) / 1e4 || 0;

/** rozdíl poloh a pružin dvou stavů téže sestavy; `eq` = díly, které posunula rovnováha */
export function moveReport(before: CadDoc, after: CadDoc, geoBefore: GeoProvider, geoAfter: GeoProvider, eq: readonly string[] = []): MoveReport {
  const old = new Map((before.components ?? []).map((c) => [c.id, c] as const));
  const moved: CompMove[] = [];
  for (const c of after.components ?? []) {
    const p = old.get(c.id)?.placement;
    if (!p || p === c.placement) continue;
    const by = c.placement.position.map((v, i) => r4(v - p.position[i])) as Vec3;
    const d = Math.hypot(...by);
    const rel = composePlacement(invertPlacement(p), c.placement);
    const deg = rotationAngleDeg([0, 0, 0], rel.rotation);
    if (d > EPS || deg > 1e-2) moved.push({ id: c.id, name: c.name, d: r4(d), by, deg: r4(deg), ...(eq.includes(c.id) ? { balance: true as const } : {}) });
  }
  moved.sort((a, b) => b.d - a.d || b.deg - a.deg);
  const was = new Map(springStates(before, geoBefore).map((s) => [s.id, s] as const));
  const changed = springStates(after, geoAfter).filter((s) => was.has(s.id) && Math.abs(was.get(s.id)!.length - s.length) > EPS);
  const holds = changed.length ? springHolds(after, geoAfter, new Set(changed.map((s) => s.id))) : new Map<string, SpringHold>();
  const springs = changed.map((s): SpringChange => {
    const a = was.get(s.id)!;
    return { id: s.id, name: s.name, length: [a.length, s.length], ...(a.force !== undefined && s.force !== undefined ? { force: [r4(a.force), r4(s.force)] as [number, number] } : {}), hold: holds.get(s.id) ?? { kind: "unknown" } };
  });
  return { moved, springs };
}

const sign = (v: number, d = 3) => `${v > 0 ? "+" : ""}${fmt(v, d).replace(/^-/, "−")}`;
const AX = ["X", "Y", "Z"];
const moveOf = (m: CompMove): string => {
  const parts = m.by.map((v, i) => (Math.abs(v) > EPS ? `${AX[i]} ${sign(v)}` : "")).filter(Boolean);
  const how = [parts.length > 1 ? tr("posun {0} mm ({1})", fmt(m.d, 3), parts.join(", ")) : parts.length ? tr("posun {0} mm", parts[0]) : "", m.deg > 1e-2 ? tr("natočení {0}°", fmt(m.deg, 2)) : ""].filter(Boolean).join(", ");
  return `„${m.name}“ ${how}`;
};
const more = (n: number, max: number) => (n > max ? tr(" a dalších {0}", n - max) : "");

/** „„Deska“ posun Z −5 mm · „Čep“ …“ (nejvýš `max` dílů) */
export const movesText = (list: readonly CompMove[], max = 6): string => list.slice(0, max).map(moveOf).join(" · ") + more(list.length, max);

/** věta o jedné pružině: délka a síla před → po, rozdíl a co ji drží */
export function springChangeText(s: SpringChange): string {
  const dl = s.length[1] - s.length[0];
  const f = s.force ? tr(", síla {0} → {1} N ({2} N)", fmt(s.force[0], 1), fmt(s.force[1], 1), sign(s.force[1] - s.force[0], 1)) : "";
  const h = holdText(s.hold);
  return tr("pružina „{0}“: délka {1} → {2} mm ({3} mm){4}", s.name, fmt(s.length[0], 3), fmt(s.length[1], 3), sign(dl), f) + (h ? ` · ${h}` : "");
}

/** řádky protokolu (prázdné = nic se nepohnulo) */
export const moveLines = (r: MoveReport): string[] => (r.moved.length ? [tr("  změna polohy: {0}", movesText(r.moved))] : []);

/** hotové řádky a záznamy pro příkaz, který změnil vazbu */
export function moveNotes(before: CadDoc, after: CadDoc, env: AsmEnv, eq?: readonly string[]): { lines: string[]; codes: { code: string; args: unknown[]; data: MoveReport }[] } {
  const r = moveReport(before, after, geoProvider(before, env), geoProvider(after, env), eq);
  const c = springMovedCode(r);
  return { lines: moveLines(r), codes: c ? [c] : [] };
}

/** záznam ℹ spring.moved: změna vazby změnila délku pružiny – text i čísla (JSON) pro agenta; null = pružiny beze změny */
export function springMovedCode(r: MoveReport): { code: string; args: unknown[]; data: MoveReport } | null {
  if (!r.springs.length) return null;
  return { code: "spring.moved", args: [r.springs.slice(0, 6).map(springChangeText).join("; ") + more(r.springs.length, 6)], data: r };
}
/** jednořádkové hlášení po změně vazby v okně */
export const moveFlash = (r: MoveReport): string => [r.springs.slice(0, 2).map(springChangeText).join("; ") + more(r.springs.length, 2), r.moved.length ? tr("posunuto: {0}", movesText(r.moved, 3)) : ""].filter(Boolean).join(" · ");
/** okno: hláška, jen když se změnila délka některé pružiny */
export function flashSprings(before: CadDoc, after: CadDoc, geoOf: (d: CadDoc) => GeoProvider, eq: readonly string[], flash: (t: string) => void): void {
  const r = moveReport(before, after, geoOf(before), geoOf(after), eq);
  for (const s of r.springs) keepSpringChange(s.id, s.length[1], springChangeText(s));
  if (r.springs.length) flash(moveFlash(r));
}
