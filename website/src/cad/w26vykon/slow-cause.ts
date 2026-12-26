/**
 * Proč se otáčení seká (vlna 27, VS27-01): z doby snímků, práce stránky a paměti se pozná, co opravdu brzdí – grafika, výpočet,
 * nebo paměť. Každá příčina má jinou pomoc a program nesmí nabízet tu, která nepomůže.
 *
 * Snímek pohybu trvá `dt`. Z toho `draw` je kreslení (volání karty), `script` ostatní práce stránky (Long Animation Frames; null =
 * prohlížeč ji neumí změřit). Co zbude, je čekání na kartu. `busy` = běží výpočet v jádře (bere procesor i grafice bez karty).
 * Rozhoduje se až z několika sekund pohybu, jeden zásek nestačí.
 */

export type SlowCause = "graphics" | "compute" | "memory";
export type MotionFrame = { dt: number; draw: number; script: number | null; busy: boolean };
export type MemSample = { /** obsazená / nejvyšší paměť stránky; null = prohlížeč ji neříká */ fill: number | null; /** díly, na které nezbylo místo */ held: number };

/** pomalejší snímek už je vidět jako sekání (méně než 20 snímků za sekundu) */
export const SLOW_MS = 50;
/** kolik pohybu se posuzuje, kolik z něj musí být pomalé a nejméně kolik pomalých snímků */
const NEED_MS = 3000;
const NEED_SHARE = 0.7;
const NEED_FRAMES = 6;
/** delší snímek se počítá nejvýš takhle – jednotlivý zásek (přepnutí okna, úklid paměti) nikdy nerozhodne sám */
const CAP_MS = 700;
/** zaplnění paměti, od kterého hrozí pád karty prohlížeče */
const FULL = 0.85;

export class SlowWatch {
  private total = 0;
  private slow = 0;
  private frames = 0;
  private work = 0;
  private busy = 0;
  private full = 0;

  reset() {
    this.total = this.slow = this.frames = this.work = this.busy = this.full = 0;
  }

  /** snímek pohybu (jen mezi dvěma po sobě jdoucími snímky); vrací příčinu, až je jistá */
  frame(f: MotionFrame): SlowCause | null {
    const k = Math.min(f.dt, CAP_MS);
    this.total += k;
    if (f.dt > SLOW_MS) {
      this.slow += k;
      this.frames++;
      if (f.busy) this.busy += k;
      else this.work += k * Math.min(1, (f.script ?? 0) / f.dt);
    }
    if (this.total < NEED_MS) return null;
    const { slow, total, frames, work, busy } = this;
    this.total = this.slow = this.frames = this.work = this.busy = 0;
    if (slow / total < NEED_SHARE || frames < NEED_FRAMES) return null;
    return busy + work > slow / 2 ? "compute" : "graphics";
  }

  /** paměť, zhruba jednou za pár sekund; zaplněná musí být třikrát po sobě (špička před úklidem není problém) */
  memory(m: MemSample): SlowCause | null {
    if (m.held > 0) return "memory";
    this.full = m.fill !== null && m.fill >= FULL ? this.full + 1 : 0;
    return this.full >= 3 ? "memory" : null;
  }
}

/** co jde nabídnout pro danou příčinu; prázdné = nic, co by opravdu pomohlo */
export type SlowHelp = "motion" | "std" | "focus" | "disk" | "cancel";
export type HelpState = { /** odlehčení v pohybu už běží */ motion: boolean; /** kolik normálií je vidět */ std: number; /** je vybraná podsestava nebo díl a je vidět i něco jiného */ focus: boolean; disk: boolean; busy: boolean };
export function helpFor(cause: SlowCause, s: HelpState): SlowHelp[] {
  if (cause === "compute") return s.busy ? ["cancel"] : [];
  const out: SlowHelp[] = [];
  if (cause === "graphics" && !s.motion) out.push("motion");
  if (cause === "memory" && !s.disk) out.push("disk");
  if (s.std > 0) out.push("std");
  if (s.focus) out.push("focus");
  return out;
}
