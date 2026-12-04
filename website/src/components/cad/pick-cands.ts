/**
 * Vlna 24, kolo 4, stopa ux – U2 „výběr je jistý“ ve 3D okně (dřív jen ve výkrese, B07a):
 *  - všichni kandidáti pod kurzorem (vrchol, hrany, plochy podél paprsku i zakryté, komponenty za sebou),
 *  - předzvýraznění s popisem entity a pořadím („Plocha F3 · 2/4 – Tab další“),
 *  - cyklování Tab / Shift+Tab / Alt+kolečko, na dotyku opakované klepnutí na stejné místo,
 *  - lupa v hustých místech (víc viditelných kandidátů pod kurzorem).
 * Čistá logika (pořadí, sloučení, cyklus, text popisku) – výpočet geometrie dělá viewport.tsx.
 */
import { tr } from "@/cad/i18n";
import { selKey, type SelItem } from "./selection";

/** kandidát pod kurzorem: `front` = viditelný (není za přední plochou), `desc` = popis pro člověka */
export type PickCand = { item: SelItem; front: boolean; desc: string };

/** výchozí kandidát (dosavadní výběr klikem) první, pak ostatní v pořadí; duplicity (stejná entita) jen jednou */
export function mergeCands(first: PickCand | null, rest: readonly PickCand[]): PickCand[] {
  const out: PickCand[] = [];
  const seen = new Set<string>();
  for (const c of first ? [first, ...rest] : rest) {
    const k = selKey(c.item);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(c);
  }
  return out;
}

/** husté místo = aspoň 3 viditelní kandidáti pod kurzorem (roh: vrchol + hrany + plocha) → lupa */
export const isDense = (list: readonly PickCand[]): boolean => list.filter((c) => c.front).length >= 3;

/**
 * Stav cyklování: po Tab se zvolený kandidát „připne“ – drobný pohyb myši ho drží, dokud je pod kurzorem;
 * klik vybere připnutého kandidáta, ne výchozího.
 */
export class CandCycle {
  list: PickCand[] = [];
  idx = 0;
  pinned: SelItem | null = null;
  /** nový seznam pod kurzorem; vrátí aktuálního kandidáta */
  update(list: PickCand[]): PickCand | null {
    this.list = list;
    if (this.pinned) {
      const k = list.findIndex((c) => selKey(c.item) === selKey(this.pinned!));
      if (k >= 0) this.idx = k;
      else {
        this.pinned = null;
        this.idx = 0;
      }
    } else this.idx = 0;
    return list[this.idx] ?? null;
  }
  /** další (dir 1) / předchozí (−1) kandidát; null = není mezi čím přepínat */
  step(dir: number): PickCand | null {
    const n = this.list.length;
    if (n < 2) return null;
    this.idx = (((this.idx + dir) % n) + n) % n;
    this.pinned = this.list[this.idx].item;
    return this.list[this.idx];
  }
  /** kandidát pro klik ze seznamu v místě kliku: připnutý, pokud tam je, jinak výchozí */
  choose(list: PickCand[]): PickCand | null {
    if (this.pinned) {
      const k = list.findIndex((c) => selKey(c.item) === selKey(this.pinned!));
      if (k >= 0) return list[k];
    }
    return list[0] ?? null;
  }
  reset() {
    this.list = [];
    this.idx = 0;
    this.pinned = null;
  }
}

/** text popisku u kurzoru: „Plocha F3 · rovinná (2/4) – Tab nebo Alt+kolečko = další“ */
export function candTip(list: readonly PickCand[], idx: number, touch = false): string {
  const c = list[idx];
  if (!c) return "";
  if (list.length < 2) return c.desc;
  return tr("{0} ({1}/{2}) – {3}", c.desc, idx + 1, list.length, touch ? tr("klepněte znovu = další") : tr("Tab nebo Alt+kolečko = další"));
}
