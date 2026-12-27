/**
 * Proč se otáčení seká (vlna 27, VS27-01): z doby snímků, práce stránky a paměti se pozná, co opravdu brzdí – grafika, výpočet,
 * nebo paměť. Každá příčina má jinou pomoc a program nesmí nabízet tu, která nepomůže.
 *
 * Snímek pohybu trvá `dt`. Z toho `draw` je kreslení (volání karty), `script` ostatní práce stránky (Long Animation Frames; null =
 * prohlížeč ji neumí změřit, příčina pak zůstane nejistá). Co zbude, je čekání na kartu. `busy` = běží výpočet v jádře (bere procesor i grafice bez karty).
 * Rozhoduje se až z několika sekund pohybu, jeden zásek nestačí. Bez grafické karty kreslí tentýž procesor, který počítá, a příčiny
 * se mísí: nabídka musí stát na jasné převaze, jinak se neříká nic.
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
/** poslední posouzení: podíl práce stránky a výpočtu, neměřený podíl, počet snímků a skutečná doba */
export type SlowWindow = { own: number; blind: number; frames: number; ms: number };
/** delší snímek se počítá nejvýš takhle – jednotlivý zásek (přepnutí okna, úklid paměti) nikdy nerozhodne sám */
const CAP_MS = 700;
/** grafika jen tehdy, když práce stránky a výpočet zabraly nejvýš tolik z pomalých snímků; výpočet od poloviny; mezi tím = nejisté */
const GRAPHICS_MAX = 0.35;
/** zaplnění paměti, od kterého hrozí pád karty prohlížeče */
const FULL = 0.85;

/**
 * Práce stránky po snímcích. Prohlížeč ji hlásí se zpožděním několika snímků (na vytíženém stroji i přes sekundu), proto snímek
 * čeká, až přijde hlášení o době po jeho konci, a práce se k němu přiřadí podle času – ne podle toho, kdy hlášení dorazilo.
 */
export class ScriptClock {
  private frames: { end: number; dt: number; draw: number; busy: boolean }[] = [];
  private scripts: { start: number; end: number }[] = [];
  private known = 0;

  /** hlášení: do kdy sahá a úseky práce stránky v něm */
  report(until: number, scripts: { startTime: number; duration: number }[]) {
    this.known = Math.max(this.known, until);
    for (const s of scripts) this.scripts.push({ start: s.startTime, end: s.startTime + s.duration });
  }

  /**
   * Nový snímek (skončil v `end`); vrací ty, o kterých už je všechno známo. Krátká práce se nehlásí vůbec, proto se nečeká donekonečna:
   * aspoň `WAIT_MS` a zároveň `WAIT_FRAMES` snímků (hlášení se zpožďuje o snímky, ne o sekundy – při snímku přes sekundu by samotný
   * čas vypršel dřív a skutečná práce by se počítala jako nula). Snímek, který hlášení mít musí (samotné kreslení je dlouhé), a pořád
   * nepřišlo, má práci neznámou, ne nulovou.
   */
  push(f: { end: number; dt: number; draw: number; busy: boolean }): MotionFrame[] {
    this.frames.push(f);
    const out: MotionFrame[] = [];
    while (this.frames.length && (this.known >= this.frames[0].end || (f.end - this.frames[0].end > WAIT_MS && this.frames.length > WAIT_FRAMES))) {
      const { end, dt, draw, busy } = this.frames.shift()!;
      const start = end - dt;
      if (this.known < end && draw >= REPORTED_MS) {
        out.push({ dt, draw, busy, script: null });
        continue;
      }
      const work = this.scripts.reduce((n, s) => n + Math.max(0, Math.min(s.end, end) - Math.max(s.start, start)), 0);
      this.scripts = this.scripts.filter((s) => s.end > end);
      out.push({ dt, draw, busy, script: Math.max(0, Math.min(dt, work - draw)) });
    }
    return out;
  }
}
const WAIT_MS = 2500;
const WAIT_FRAMES = 6;
/** od kdy prohlížeč práci stránky ve snímku hlásí vždy (norma: 50 ms; rezerva na nepřesné měření) */
const REPORTED_MS = 60;

export class SlowWatch {
  last: SlowWindow | null = null;
  private all = 0;
  private ms = 0;
  private total = 0;
  private slow = 0;
  private frames = 0;
  private work = 0;
  private busy = 0;
  private full = 0;
  /** pomalé snímky, u kterých prohlížeč práci stránky neměří */
  private blind = 0;

  reset() {
    this.total = this.slow = this.frames = this.work = this.busy = this.full = this.blind = this.all = this.ms = 0;
  }

  /** snímek pohybu (jen mezi dvěma po sobě jdoucími snímky); vrací příčinu, až je jistá (nejistá = null, posuzuje se dál) */
  frame(f: MotionFrame): SlowCause | null {
    const k = Math.min(f.dt, CAP_MS);
    this.total += k;
    this.all++;
    this.ms += f.dt;
    if (f.dt > SLOW_MS) {
      this.slow += k;
      this.frames++;
      if (f.busy) this.busy += k;
      else if (f.script === null) this.blind += k;
      else this.work += k * Math.min(1, f.script / f.dt);
    }
    // čas i počet: při snímcích přes půl sekundy by úsek podle času skončil dřív, než je z čeho soudit, a nikdy by nerozhodl
    if (this.total < NEED_MS || this.all < NEED_FRAMES) return null;
    const { slow, total, frames, work, busy, blind } = this;
    const own = slow ? (busy + work) / slow : 0;
    this.last = { own, blind: slow ? blind / slow : 0, frames: this.all, ms: Math.round(this.ms) };
    this.total = this.slow = this.frames = this.work = this.busy = this.blind = this.all = this.ms = 0;
    if (slow / total < NEED_SHARE || frames < NEED_FRAMES) return null;
    if (own > 0.5) return "compute";
    // co se neměřilo (Safari, Firefox), mohla být práce stránky – grafika se pak tvrdit nedá
    return own + blind / slow <= GRAPHICS_MAX ? "graphics" : null;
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
