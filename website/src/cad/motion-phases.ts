/**
 * Fáze pohybové studie (vlna 22, bod 3 zprávy): jeden dokument, jedna časová osa – nájezd, sevření, pracovní zdvih, značení,
 * návrat. Model:
 *
 * | prvek | význam |
 * |---|---|
 * | `MotionStudy.phases[]` | fáze v pořadí; každá trvá od svého začátku do začátku další |
 * | `MotionPhase.start` (`MotionCond`) | čas `{ t }`, hodnota vazby `{ mate, op, value }` nebo motoru `{ motor, op, value }`; bez podmínky: první fáze v t = 0, další fáze, až dojedou motory předchozí fáze |
 * | `MotionPhase.enable / suppress` | od začátku fáze zapnout (zachytí NYNĚJŠÍ polohu – zámek, mezera vzdálenosti) / potlačit vazby |
 * | `MotionPhase.mode` | režim fáze (kinematika / kvazistatika; cad/motion-mode.ts `studyMode(doc, study, phase)`) |
 * | `MotionMotor.phase` | motor začne v okamžiku začátku fáze (polohové okno); `MotionMotor.window` = časové okno |
 * | pravidlo motorů | vazbu pohání motor, který na ní začal NEJPOZDĚJI (a už začal); před začátkem motor nepohání; po posledním klíči stojí |
 *
 * Podmínka hodnoty se vyhodnocuje v poloze kroku (po výpočtu kroku); okamžik se odhadne lineárně mezi krokem k−1 a k (`tEst`)
 * a nastavení fáze platí od dalšího kroku; časová podmínka platí už pro krok, ve kterém nastane. Restart = vždy z dokumentu.
 *
 * **Rozšíření pro procesní vrstvu (balík C, bod 4):** procesní událost (střih, otisk, stav výrobku) se váže na tutéž podmínku
 * `MotionCond` (`condMet`, `condText`) a výsledek nese časovou osu událostí `MotionResult.events` (`{ kind: "phase", … }`) – C3 přidá
 * `{ kind: "process", … }` se stejným krokem / časem; hodnoty vazeb v kroku dodá `CondProbe` výpočtu.
 */
import { tr } from "./i18n";
import { MATE_LABEL } from "./mates";
import type { StudyMode } from "./motion-mode";
import { levelName } from "./motion-mode";
import { motorNum } from "./motor-model";
import { uid, type CadDoc, type Mate, type MotionCond, type MotionPhase, type MotionStudy } from "./types";

/** průběh fáze ve výsledku studie */
export type PhaseRun = {
  id: string;
  name: string;
  /** pořadí fáze (od 0) */
  index: number;
  /** fáze nastala; jinak podmínka nebyla do konce studie splněna (⚠ motion.phase-unreached) */
  reached: boolean;
  /** první krok fáze (nastavení fáze platí od něj) a čas začátku [s] (u podmínky hodnoty odhad mezi kroky) */
  step?: number;
  t?: number;
  /** poslední krok fáze */
  end?: number;
  mode: StudyMode;
  /** kroky s nesplněnou vazbou / motorem na mezi / neplatné ve fázi */
  conflictSteps: number;
  stopped: number;
  invalid: number;
  /** podmínka hodnoty platila po celou dobu od začátku předchozí fáze (čeká se na novou hranu) */
  held?: boolean;
  /** hodnota podmínky v kroku, kdy nastala (nebo nejbližší dosažená hodnota, když nenastala) */
  value?: number;
};
/** událost časové osy studie: začátek fáze (C3 přidá procesní události) */
export type MotionEvent = { kind: "phase"; id: string; step: number; t: number } | { kind: "process"; id: string; what: "contact" | "through"; step: number; t: number };

/** hodnoty, které podmínky čtou v poloze kroku (dodá výpočet studie) */
export type CondProbe = { t: number; mate: (id: string) => number | null; motor: (id: string) => number | null };

/** hodnota podmínky v kroku (null = nelze změřit) */
export function condValue(c: MotionCond, p: CondProbe): number | null {
  if ("t" in c) return p.t;
  if ("mate" in c) return p.mate(c.mate);
  return p.motor(c.motor);
}
/**
 * tolerance podmínky hodnoty VAZBY [mm / °]: hodnota vazby je výsledek řešiče (dotyk na mezi „Dosed“ sedí o zbytek řešiče nad 0),
 * proto stejná tolerance jako nesplněná vazba / porušená mez (1e-3). Dřív 1e-9 – podmínka „vazba "Dosed" <= 0“ nastala pozdě
 * a jen náhodou (oponent kola 6). Čas a hodnota motoru (předepsané, bez řešiče) zůstávají na 1e-9.
 */
export const COND_MATE_TOL = 1e-3;
/** je podmínka splněná (vazba: COND_MATE_TOL, čas a motor: 1e-9) */
export function condMet(c: MotionCond, p: CondProbe): boolean {
  const v = condValue(c, p);
  if (v === null) return false;
  if ("t" in c) return v >= c.t - 1e-9;
  const tol = "mate" in c ? COND_MATE_TOL : 1e-9;
  return c.op === "<=" ? v <= c.value + tol : v >= c.value - tol;
}
/** další nenastalá fáze, jejíž podmínka hodnoty platila bez přestávky (nikdy se „nenabila“) → příznak do protokolu */
export function markHeld(runs: PhaseRun[], armed: boolean[], phases: MotionPhase[], cur: number): void {
  const r = runs[cur + 1];
  const c = phases[cur + 1]?.start;
  if (cur >= 0 && r && !r.reached && c && !("t" in c) && !armed[cur + 1]) r.held = true;
}
/** lineární odhad okamžiku splnění podmínky hodnoty mezi dvěma kroky */
export function crossTime(c: MotionCond, a: { t: number; v: number }, b: { t: number; v: number }): number {
  if ("t" in c) return c.t;
  const target = c.value;
  if (Math.abs(b.v - a.v) < 1e-12) return b.t;
  const s = Math.min(1, Math.max(0, (target - a.v) / (b.v - a.v)));
  return a.t + s * (b.t - a.t);
}

/** popis vazby pro podmínku: „ZDVIH“ / „Vzdálenost Přidržovač → Deska A“ */
export function mateWord(m: Mate | undefined, doc: CadDoc): string {
  if (!m) return "?";
  const nm = (id: string) => doc.components?.find((c) => c.id === id)?.name ?? id;
  return m.name ?? `${tr(MATE_LABEL[m.type])} ${nm(m.a.compId)} → ${nm(m.b.compId)}`;
}

/** Podmínka slovy: „t ≥ 0,4 s“, „vazba „ZDVIH“ ≤ 30“, „motor 1 ≥ 10“, „po dojetí motorů předchozí fáze“. */
export function condText(c: MotionCond | undefined, doc: CadDoc, study: Pick<MotionStudy, "motors">, index: number): string {
  if (!c) return index === 0 ? tr("od začátku studie") : tr("po dojetí motorů předchozí fáze");
  if ("t" in c) return tr("t ≥ {0} s", motorNum(c.t, 3));
  const op = c.op === "<=" ? "≤" : "≥";
  if ("mate" in c) return tr("vazba „{0}“ {1} {2}", mateWord(doc.mates?.find((m) => m.id === c.mate), doc), op, motorNum(c.value));
  const i = study.motors.findIndex((m) => m.id === c.motor);
  return tr("motor {0} {1} {2}", i >= 0 ? i + 1 : "?", op, motorNum(c.value));
}

/** popis fáze do definice studie (`pohyb stav`, panel): „2. Sevření · při vazba „PŘIDRŽ“ ≤ 0 · zapnout: Zámek … · kvazistatika“ */
export function phaseText(ph: MotionPhase, i: number, doc: CadDoc, study: Pick<MotionStudy, "motors">): string {
  const mates = doc.mates ?? [];
  const ml = (id: string) => {
    const m = mates.find((x) => x.id === id);
    return m ? `${mates.indexOf(m) + 1}. ${mateWord(m, doc)}` : id;
  };
  const motors = study.motors.map((m, k) => (m.phase === ph.id ? k + 1 : 0)).filter(Boolean);
  const parts = [`${i + 1}. ${ph.name}`, condText(ph.start, doc, study, i)];
  if (ph.enable?.length) parts.push(tr("zapnout: {0}", ph.enable.map(ml).join(", ")));
  if (ph.suppress?.length) parts.push(tr("potlačit: {0}", ph.suppress.map(ml).join(", ")));
  if (ph.mode) parts.push(levelName({ level: ph.mode }));
  if (motors.length) parts.push(tr("motory: {0}", motors.join(", ")));
  return parts.join(" · ");
}

/**
 * Řádky protokolu po fázích (výsledek): „Fáze 2 „Sevření“: kroky 8–16 · t = 0,412–0,8 s · začátek: vazba „PŘIDRŽ“ ≤ 0 · režim
 * kvazistatika · nesplněné vazby 0“ – nebo „⚠ fáze 3 „Střih“ nenastala – podmínka … do konce studie nesplněna (nejblíž 31,2)“.
 */
export function phaseLines(runs: PhaseRun[], doc: CadDoc, study: Pick<MotionStudy, "motors" | "phases">, stepT: (i: number) => number): string[] {
  const out: string[] = [];
  for (const r of runs) {
    const ph = study.phases?.find((p) => p.id === r.id);
    const cond = condText(ph?.start, doc, study, r.index);
    if (!r.reached) {
      const before = runs.find((x) => x.index === r.index - 1);
      out.push(
        before && !before.reached
          ? tr("⚠ fáze {0} „{1}“ nenastala – čeká na fázi {2} „{3}“, která nezačala (podmínka {4} se nevyhodnocovala)", r.index + 1, r.name, before.index + 1, before.name, cond)
          : r.held
            ? tr("⚠ fáze {0} „{1}“ nenastala – podmínka {2} platila už od začátku předchozí fáze a nikdy nepřestala (čeká se na nové splnění)", r.index + 1, r.name, cond)
            : tr("⚠ fáze {0} „{1}“ nenastala – podmínka {2} do konce studie nesplněna{3}", r.index + 1, r.name, cond, r.value !== undefined ? tr(" (nejblíž {0})", motorNum(r.value)) : ""),
      );
      continue;
    }
    // fáze bez vlastního kroku (začala i skončila mezi dvěma kroky): jen krok začátku
    const end = r.end ?? r.step;
    const steps = r.step === end ? String(r.step) : `${r.step}–${end}`;
    const tEnd = r.end === undefined ? (r.t ?? 0) : stepT(r.end);
    const bad = r.conflictSteps ? tr("nesplněné vazby v {0} krocích", r.conflictSteps) : tr("nesplněné vazby 0");
    const extra = [r.stopped ? tr("motor na mezi v {0} krocích", r.stopped) : "", r.invalid ? tr("neplatné kroky {0}", r.invalid) : ""].filter(Boolean).join(" · ");
    out.push(
      tr("Fáze {0} „{1}“: kroky {2} · t = {3}–{4} s · začátek: {5} · {6} · {7}", r.index + 1, r.name, steps, motorNum(r.t ?? 0, 3), motorNum(tEnd, 3), cond, levelName({ level: r.mode }), bad) + (extra ? ` · ${extra}` : ""),
    );
  }
  return out;
}

/** fáze, které nenastaly – ⚠ motion.phase-unreached (protokol s kódem, panel) */
export function phaseFindings(runs: PhaseRun[], doc: CadDoc, study: Pick<MotionStudy, "motors" | "phases">): { code: "motion.phase-unreached"; args: string[]; text: string }[] {
  return runs
    .filter((r) => !r.reached)
    .map((r) => {
      const cond = condText(study.phases?.find((p) => p.id === r.id)?.start, doc, study, r.index);
      // fáze čeká na předchozí, která nezačala: její podmínka se vůbec nevyhodnocovala – skutečná příčina je předchozí fáze (kolo 6)
      const before = runs.find((x) => x.index === r.index - 1);
      if (before && !before.reached)
        return {
          code: "motion.phase-unreached" as const,
          args: [r.name, cond, before.name],
          text: tr("fáze „{0}“ nenastala: čeká na předchozí fázi „{1}“, která nezačala – podmínka {2} se nevyhodnocovala; opravte nejdřív fázi „{1}“", r.name, before.name, cond),
        };
      // podmínka platila celou dobu od začátku předchozí fáze: fáze čeká na HRANU – dřív text tvrdil „nesplnila se (nejbližší 57,5)“
      const c0 = study.phases?.find((p) => p.id === r.id)?.start;
      if (r.held && c0 && !("t" in c0))
        return {
          code: "motion.phase-unreached" as const,
          args: [r.name, cond, r.value !== undefined ? motorNum(r.value) : "?"],
          text: tr("fáze „{0}“ nenastala: podmínka {1} platila už od začátku předchozí fáze a nikdy nepřestala – fáze začne, až podmínka přestane platit a znovu nastane; upravte hodnotu, znaménko nebo dejte čas (pohyb fáze N upravit od T s)", r.name, cond),
        };
      const near = r.value !== undefined ? motorNum(r.value) : "?";
      return {
        code: "motion.phase-unreached",
        args: [r.name, cond, near],
        text: tr("fáze „{0}“ nenastala: podmínka {1} se do konce studie nesplnila (nejbližší hodnota {2}) – upravte podmínku (pohyb fáze N upravit při …) nebo prodlužte pohyb motoru", r.name, cond, near),
      };
    });
}

/** strojové pole řádku `= … motion …`: `phases=<nastalé>/<všechny>` (jen se studií s fázemi) */
export const phaseKv = (runs: PhaseRun[] | undefined): string[] => (runs?.length ? [`phases=${runs.filter((r) => r.reached).length}/${runs.length}`] : []);

/* ───────────────────────── úpravy fází (text i panel) ───────────────────────── */

/** fáze podle čísla (od 1) nebo názvu */
export function findPhase(study: Pick<MotionStudy, "phases">, ref: string): { ph: MotionPhase; i: number } {
  const list = study.phases ?? [];
  const n = /^\d+$/.test(ref) ? Number(ref) : NaN;
  const i = Number.isFinite(n) ? n - 1 : list.findIndex((p) => p.name.toLowerCase() === ref.toLowerCase());
  if (!list[i]) throw new Error(tr("fáze „{0}“ ve studii není – fáze: {1}", ref, list.length ? list.map((p, k) => `${k + 1}. ${p.name}`).join(", ") : tr("žádné")));
  return { ph: list[i], i };
}

/** nová fáze s jedinečným id */
export const newPhase = (name: string, rest: Partial<Omit<MotionPhase, "id" | "name">> = {}): MotionPhase => ({ id: uid(), name, ...rest });

/** posun fáze v pořadí (−1 nahoru, +1 dolů); první fáze bez podmínky začíná v t = 0 */
export function movePhase(phases: MotionPhase[], i: number, dir: -1 | 1): MotionPhase[] {
  const j = i + dir;
  if (j < 0 || j >= phases.length) return phases;
  const out = [...phases];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/**
 * Smazání fáze: motory vázané na fázi ji ztratí (začnou v t = 0 – nebo okně) a podmínky na ni nemíří – vrací studii a počet
 * motorů, které fázi ztratily (protokol to řekne).
 */
export function removePhase(study: MotionStudy, i: number): { study: MotionStudy; motors: number } {
  const ph = study.phases?.[i];
  if (!ph) return { study, motors: 0 };
  let n = 0;
  const motors = study.motors.map((m) => {
    if (m.phase !== ph.id) return m;
    n++;
    const x = { ...m };
    delete x.phase;
    return x;
  });
  const phases = (study.phases ?? []).filter((_, k) => k !== i);
  const out: MotionStudy = { ...study, motors, phases };
  if (!phases.length) delete out.phases;
  return { study: out, motors: n };
}

/**
 * Typy vazeb, jejichž hodnotu umí výpočet studie změřit pro podmínku fáze (motion.ts `mateNow`): hodnota vazby (Vzdálenost, Drážka
 * s polohou), posuv / natočení od výchozí polohy (Souosost, Šroub, Závěs, Dráha, Úhel) a mezera meze (Mez vzdálenosti, Mez úhlu,
 * Drážka bez polohy). Zámek, Shoda, Rovnoběžnost … hodnotu nemají – podmínka na nich by nikdy nenastala (vlna 22, bod 3 – kolo 6).
 */
const MEASURABLE = new Set<Mate["type"]>(["distance", "slot", "path", "concentric", "screw", "hinge", "angle", "limitDistance", "limitAngle"]);
export const condMeasurable = (m: Pick<Mate, "type">): boolean => MEASURABLE.has(m.type);

/** Kontrola definice fází (text i panel): neznámé vazby / motory podmínek, dynamika ve fázi kinematické studie. */
export function phaseProblems(study: MotionStudy, mates: Mate[]): string[] {
  const out: string[] = [];
  (study.phases ?? []).forEach((ph, i) => {
    const c = ph.start;
    if (c && "mate" in c && !mates.some((m) => m.id === c.mate)) out.push(tr("fáze {0} „{1}“: vazba podmínky v sestavě není", i + 1, ph.name));
    const cm = c && "mate" in c ? mates.find((m) => m.id === c.mate) : undefined;
    if (cm && !condMeasurable(cm))
      out.push(tr("fáze {0} „{1}“: hodnotu vazby „{2}“ ({3}) nejde měřit – podmínka by nikdy nenastala; podmínku dejte na vazbu Vzdálenost, Mez vzdálenosti, Souosost, Úhel / Mez úhlu, na motor (při motor N …) nebo na čas (od T s)", i + 1, ph.name, cm.name ?? tr(MATE_LABEL[cm.type]), tr(MATE_LABEL[cm.type])));
    if (c && "motor" in c && !study.motors.some((m) => m.id === c.motor)) out.push(tr("fáze {0} „{1}“: motor podmínky ve studii není", i + 1, ph.name));
    for (const id of [...(ph.enable ?? []), ...(ph.suppress ?? [])]) if (!mates.some((m) => m.id === id)) out.push(tr("fáze {0} „{1}“: vazba {2} v sestavě není", i + 1, ph.name, id));
    // QA3-B104: tatáž vazba zapnout i potlačit = protichůdné příkazy (výsledek by závisel na skrytém pořadí)
    for (const id of ph.enable ?? []) if (ph.suppress?.includes(id)) {
      const m = mates.find((x) => x.id === id);
      out.push(tr("fáze {0} „{1}“: vazbu {2} „{3}“ nejde zároveň zapnout i potlačit – nechte jen jedno", i + 1, ph.name, m ? mates.indexOf(m) + 1 : id, m ? (m.name ?? tr(MATE_LABEL[m.type])) : id));
    }
    // QA3-U132: podmínka na motor, který začíná s touto (nebo pozdější) fází – motor čeká na fázi, fáze čeká na motor
    if (c && "motor" in c) {
      const mi = study.motors.findIndex((m) => m.id === c.motor);
      const pj = mi >= 0 && study.motors[mi].phase ? (study.phases ?? []).findIndex((p) => p.id === study.motors[mi].phase) : -1;
      if (pj >= i)
        out.push(
          pj === i
            ? tr("fáze {0} „{1}“: motor {2} začíná s touto fází a fáze čeká, až motor {2} dosáhne hodnoty – kruh se nikdy nespustí; podmínku dejte na jiný motor / vazbu / čas, nebo motor spusťte dřív", i + 1, ph.name, mi + 1)
            : tr("fáze {0} „{1}“: motor {2} začíná až s pozdější fází {3} – podmínka by nikdy nenastala; podmínku dejte na jiný motor / vazbu / čas", i + 1, ph.name, mi + 1, pj + 1),
        );
    }
    // dynamika počítá celou studii najednou (hmotnosti a rychlosti přecházejí mezi fázemi) – jednotlivá fáze režim přepnout nemůže
    if (ph.mode === "dynamic" && study.mode !== "dynamic")
      out.push(tr("fáze {0} „{1}“: dynamiku nejde zapnout jen pro jednu fázi – zapněte ji pro celou studii (pohyb dynamika), fáze pak počítá všechny", i + 1, ph.name));
    if (study.mode === "dynamic" && ph.mode && ph.mode !== "dynamic")
      out.push(tr("fáze {0} „{1}“: studie běží jako dynamika a fáze má vlastní režim ({2}) – nastavte fázi na automaticky, nebo studii vraťte: pohyb automaticky", i + 1, ph.name, levelName({ level: ph.mode })));
  });
  return out;
}
