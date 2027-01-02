/**
 * Pohybová studie sestavy: motory (rotační na Souososti / Závěsu / Šroubu, lineární na Vzdálenosti / Drážce / Dráze / Souososti),
 * délka a počet kroků. V každém kroku se nastaví hodnota motorů a globální řešič (cad/mates-kin.ts) najde polohy všech komponent
 * při splnění všech vazeb včetně mechanických (Ozubení, Hřeben, Šroub, Vačka, Kardan) a mezí. Kroky navazují (výchozí poloha
 * = předchozí krok), úhly se rozbalují – motor tak umí i více otáček. Volitelně kontrola kolizí v každém kroku (callback do jádra)
 * a stopa bodu komponenty. Výsledek = tabulka poloh a natočení po krocích (CSV).
 * Čisté funkce bez jádra (geometrii ploch dodá volající jako v řešiči vazeb).
 */
import { oneStep } from "./w26m1/krok"; // jeden krok v jednotném čísle
import { yielder } from "./yield-main";
import type { InterferenceStats } from "./asm-kernel";
import { clashCsvCell, leafLabel, motionClashSummary } from "./clash-report";
import { isFault, type MaybeClassified } from "./clash-rules";
import { instanceKey, rotMatrix } from "./assembly";
import { springComps, springMotionLines, springSteps, type SpringStep } from "./asm-spring";
import { getLang, tr } from "./i18n";
import { kinCluster, kinCtx, mateLost, memoGeo, MATE_LABEL, solveMates, type GeoProvider } from "./mates";
import { chainFollower } from "./w28pohyb/chain-follow";
import { DEG, LINEAR_MOTOR_TYPES, ROTARY_MOTOR_TYPES, dofValue, initMate, kinResidual, L, pivotOf, placementOf, poseOf, rigidGroups, syncGroups, toWorld, worldOf, wrap, type Pose } from "./mates-kin";
import { DEFAULT_STUDY_DURATION, JUMP_EPS, motorIsAbsolute, motorKeys, motorMeaningText, motorNotes, motorNum, motorStartTime, profileAt, type MotorInfo, type MotorNote } from "./motor-model";
import { findTurns, mayTurnBetween, motionTimes } from "./w26pohyb/motion-extremes"; // vlna 26 N22-02
import { substepTimes, turnPerUnit } from "./w26pohyb/motion-substeps"; // vlna 26 N22-01
import { levelLine, levelOf, studyMode, type LevelInfo, type StudyMode } from "./motion-mode";
import { condMet, condValue, crossTime, markHeld, phaseFindings, phaseLines, phaseProblems, type CondProbe, type MotionEvent, type PhaseRun } from "./motion-phases";
import { groupLines, rigidMotionGroups } from "./motion-groups";
import { devText, eqResidual, freeLimits, isLimitMate, limitGap, mateComps, mateDev, mateName, mateTerm, preferTerms, solveStep, springDev, springEnergyTerm, springStopTerm, springTerms, type MateDev, type Term } from "./motion-quasi";
import { clearanceOf, type PoseAt } from "./motion-clearance";
import { clearanceCsvCells, clearanceCsvHead, clearanceSummaryLines } from "./clearance-report";
import { unsupportedNotes } from "./w27hlaseni31/unsupported";
import { dynCoarse, dynQualityNotes } from "./w28motor/dyn-quality";
import { jamAt, jamText, type Jam } from "./w28vazba/zasek";
import { processCsvCells, processCsvHead } from "./motion-process";
import type { CadDoc, Mate, MotionMotor, MotionStudy, Placement, Vec3 } from "./types";

/** dvojice kolize kroku (a, b = komponenty nejvyšší úrovně; cesty listů v podsestavách, místo průniku, třída – clash-rules.ts) */
export type MotionCollision = MaybeClassified;
/** Výsledek kontroly kolizí v kroku; `stats` = počty přesných / znovupoužitých / odfiltrovaných dvojic z jádra (přírůstková kontrola). */
export type MotionClashes = MotionCollision[] & { stats?: InterferenceStats };
/** Časy výpočtu studie [ms] pro protokol (Σ slow=, JSON timing) a průběh. */
export type MotionTiming = {
  ms: number;
  /** řešič vazeb (všechny kroky) */
  solveMs: number;
  /** kontrola kolizí (všechny kroky, včetně přenosu do jádra) */
  collideMs: number;
  /** nejpomalejší krok */
  slowStep: { i: number; ms: number } | null;
  /** neznámé řešiče (poloh na krok) a počet tuhých skupin ze zámků */
  vars: number;
  groups: number;
  /** součet počtů kontroly kolizí přes kroky (přesné průniky, znovupoužité, odfiltrované obálkou, nevyhodnotitelné) */
  clash?: InterferenceStats;
};
/**
 * Nález studie pro protokol: ⚠ `motion.conflict` ve tvaru registru kódů (engine/codes.ts, balík A1): klíč
 * „pohyb porušuje vazbu „{0}“ v kroku {1}“ s `args` = [vazba, krok nebo úsek kroků s časem, např. „27–40 (t = 1.35–2 s)“],
 * `text` = tentýž text v aktuálním jazyce (`codeEntry("motion.conflict", { args })` dá totéž). Jeden záznam na vazbu a souvislý
 * úsek kroků (`steps`, `t`), `step` = první krok; `mate` = id vazby („motor:…“ = motor nedosáhl hodnoty).
 */
export type MotionIssue = { code: "motion.conflict"; level: "warn"; step: number; steps: [number, number]; t: [number, number]; mate: string; args: [string, string]; text: string };
/** vazby v podmínce procesní operace, které nepohání žádný motor: jejich hodnota v poloze kroku (jinak null) */
export function condMateValues(study: Pick<MotionStudy, "motors" | "process">, value: (id: string) => number | null): Record<string, number> | null {
  const out: Record<string, number> = {};
  for (const op of study.process ?? []) {
    if (!op.at || !("mate" in op.at) || study.motors.some((m) => m.mate === (op.at as { mate: string }).mate)) continue;
    const v = value(op.at.mate);
    if (v !== null) out[op.at.mate] = v;
  }
  return Object.keys(out).length ? out : null;
}
export type MotionStep = {
  i: number;
  /** čas [s] */
  t: number;
  /** krajní poloha pohonu nebo výstupu mezi rovnoměrnými kroky (vlna 26 N22-02) */
  extra?: true;
  /** hodnoty motorů v pořadí `study.motors` (° / mm, jak byly zadány) */
  motors: number[];
  /** umístění komponent nejvyšší úrovně */
  place: Record<string, Placement>;
  /** vazby (id), které se v kroku nepodařilo splnit; „motor:…“ = motor nedosáhl hodnoty */
  conflicts: string[];
  /**
   * úhel [°], který komponenta urazila od předchozího kroku, spočtený přes mezikroky (vlna 27) – jen když se za krok něco otočí
   * o víc než 90°. Rozdíl poloh dvou kroků zná jen nejkratší cestu a z 622° za krok dělal 98°.
   */
  turned?: Record<string, number>;
  /** hodnoty vazeb, na které čeká procesní operace a které nepohání motor (vlna 26, M26-06 bod 4) – id vazby → mm / ° */
  condMates?: Record<string, number>;
  /** stopa bodu (světové souřadnice) */
  trace?: Vec3;
  /** kolize v kroku (jen při kontrole kolizí) */
  clashes?: MotionCollision[];
  /** pružiny (cad/asm-spring.ts): délka podle dosedacích ploch v kroku, síla, stav – id komponenty → stav */
  springs?: Record<string, SpringStep>;
  /**
   * stav kroku s konfliktem (vlna 22, bod 8; cad/motion-quasi.ts): „stopped“ = motor stojí na mezi (poloha je fyzikální, motor
   * nedosáhl hodnoty – `reached`), „invalid“ = neřešitelný krok: `place` je poslední platná poloha (krok `shows`), nikdy kompromis
   */
  status?: "stopped" | "invalid";
  /** proč krok neprošel: motor žádá hodnotu za mezí (`motor`), nebo si vazby odporují i bez motoru (`mates`) */
  cause?: "motor" | "mates";
  /** dosažené hodnoty motorů (krok, kde motor stojí na mezi) */
  reached?: number[];
  /** odchylky konfliktní množiny (vazby, dorazy pružin, motory) v poloze konfliktu – všechny (detail kroku) */
  devs?: MateDev[];
  /** neplatný krok: číslo kroku, jehož polohu ukazuje (poslední platný) */
  shows?: number;
  /** fáze studie, která v kroku platí (pořadí od 0; vlna 22, bod 3) */
  phase?: number;
};
/** motor, který začal později (okno, fáze) a hodnota vazby v okamžiku začátku se liší od jeho začátku – ⚠ motion.start-jump */
export type MotorStart = { motor: number; step: number; t: number; value: number; from: number };
/** Díl, jehož polohu vazby neurčují (volný v mezi): kinematika ho nechává, kde byl (⚠ motion.undetermined). */
export type MotionUndetermined = { comp: string; mates: string[]; springs: string[] };
export type MotionResult = {
  steps: MotionStep[];
  comps: { id: string; name: string }[];
  motors: MotionMotor[];
  /** první kolize (krok, čas, dvojice komponent) */
  collision: (MotionCollision & { step: number; t: number }) | null;
  collisionsChecked: boolean;
  /** N22-04: kolize kontrolované jen ve skupině – dílů ve skupině a mimo ni */
  group?: { n: number; out: number };
  /** počet kroků s nesplněnou vazbou */
  conflictSteps: number;
  /** vazby se doplněným výchozím stavem (uložit do dokumentu) */
  mates?: Mate[];
  /** časy výpočtu (protokol, průběh) */
  timing?: MotionTiming;
  /**
   * motory ve výchozí poloze studie (pořadí `motors`): je hodnota motoru hodnotou vazby (`abs`) a kolik vazba měří před pohybem
   * (`current`; u posuvu / natočení od výchozí polohy 0) – z toho ⚠ `motion.start-jump`, když začátek motoru neodpovídá (bod 11)
   */
  motorInfo?: MotorInfo[];
  /** úroveň simulace (cad/motion-mode.ts) – vypisuje se v každém protokolu studie */
  level?: LevelInfo;
  /** díly volné v mezi (vazbami neurčená poloha) – ⚠ motion.undetermined */
  undetermined?: MotionUndetermined[];
  /** průběh fází (vlna 22, bod 3; cad/motion-phases.ts) a časová osa událostí (začátky fází; procesní události doplní C3) */
  phases?: PhaseRun[];
  events?: MotionEvent[];
  /** motory, které začaly později se skokem hodnoty (⚠ motion.start-jump) */
  starts?: MotorStart[];
  /**
   * komponenty, jejichž poloha v kroku 0 se liší od polohy v dokumentu (posun mm / natočení °) – výchozí poloha studie není poloha
   * sestavy (preferovaná strana meze, kterou v sestavě přebila rovnováha pružiny, nevyřešené vazby); ⚠ motion.start-jump (kolo 6)
   */
  start0?: { comp: string; d: number; deg: number; cause?: "pref" | "springs" | "motor" }[];
  /**
   * nevedené díly (jen rovinné vazby se stejnou normálou – posuv v rovině a natočení kolem normály nic neurčuje), které rovnováha
   * pružin posunula v rovině / natočila (moment mimoosé pružiny): poloha zůstala na nejmenší změně od předchozího kroku a výsledek
   * v těchto stupních volnosti není fyzikální – ⚠ motion.undetermined (vlna 22, body 2 a 8 – kolo 6)
   */
  unguided?: { comp: string; springs: string[]; steps: [number, number]; d: number; deg: number }[];
  /** vnitřní: časy krajních poloh nalezené prvním průchodem (N22-02) */
  turns?: number[];
};

export const defaultStudy = (): MotionStudy => ({ motors: [], duration: DEFAULT_STUDY_DURATION, steps: 36 });

/**
 * Hodnota motoru v kroku `k` z `n`: profil motoru (cad/motor-model.ts `motorKeys` – rozsah „od–do“, tam a zpět, rychlost od hodnoty
 * „od“ bez konce, rozsah × rychlost se zastavením na „do“) v čase kroku.
 */
export function motorValue(mo: MotionMotor, k: number, n: number, duration: number): number {
  const t = n > 0 ? (duration * k) / n : 0;
  return profileAt(motorKeys(mo, duration), t, { k, n });
}

/** Proč motor nejde použít s danou vazbou (null = jde). */
export function motorProblem(mo: Pick<MotionMotor, "kind" | "mate">, mates: Mate[]): string | null {
  const m = mates.find((x) => x.id === mo.mate);
  if (!m) return tr("vazba motoru v sestavě není");
  if (m.suppressed) return tr("vazba motoru je potlačená");
  if (mateLost(m)) return tr("vazba motoru má ztracenou referenci plochy (díl se změnil) – vyberte plochu znovu: sestava vazby");
  const ok = mo.kind === "rotary" ? ROTARY_MOTOR_TYPES.has(m.type) : LINEAR_MOTOR_TYPES.has(m.type);
  if (!ok)
    return mo.kind === "rotary"
      ? tr("rotační motor potřebuje vazbu Souosost, Závěs nebo Šroub – vazba „{0}“ je {1}", m.name ?? tr(MATE_LABEL[m.type]), tr(MATE_LABEL[m.type]))
      : tr("lineární motor potřebuje vazbu Vzdálenost, Drážka, Dráha, Souosost nebo Šroub – vazba „{0}“ je {1}", m.name ?? tr(MATE_LABEL[m.type]), tr(MATE_LABEL[m.type]));
  return null;
}

/** Ukotvené komponenty (jako v řešiči vazeb): příznak, vazba Ukotvit, jinak první komponenta. */
function fixedOf(doc: CadDoc): (id: string) => boolean {
  const comps = doc.components ?? [];
  const fixed = new Set(comps.filter((c) => c.fixed).map((c) => c.id));
  for (const m of doc.mates ?? []) if (m.type === "fixed" && !m.suppressed) fixed.add(m.a.compId);
  if (!fixed.size && comps[0]) fixed.add(comps[0].id);
  return (id) => fixed.has(id) || !comps.some((c) => c.id === id);
}

/**
 * Výpočet pohybové studie. `collide` = kontrola kolizí sestavy v poloze kroku (jádro), volá se jen při `study.collisions`.
 * `onStep` hlásí průběh; `cancel()` = true výpočet ukončí (vrátí hotové kroky).
 */
export async function runMotion(
  doc: CadDoc,
  geo: GeoProvider,
  study: MotionStudy,
  opts: {
    collide?: (d: CadDoc) => Promise<MotionClashes>;
    onStep?: (k: number, n: number, info?: { ms: number; solveMs: number; collideMs: number }) => void;
    cancel?: () => boolean;
    /** po každém kroku: vůle a spojitá kontrola úseku (předchozí krok → tento) s mezipolohami z řešiče (vlna 22, bod 6 – motion-clearance.ts) */
    between?: (row: MotionStep, prev: MotionStep | null, poseAt: PoseAt) => Promise<void>;
    /** vnitřní: časy krajních poloh navíc k rovnoměrným krokům (vlna 26 N22-02) – doplní si je první průchod sám */
    extremes?: number[];
  } = {},
): Promise<MotionResult> {
  // N22-02: první průchod bez kolizí najde krajní polohy mechanismu (úvrať kliky mezi kroky); jen když mohou vzniknout
  if (!opts.extremes && mayTurnBetween(doc, study)) {
    const pre = await runMotion(doc, geo, { ...study, collisions: false }, { extremes: [], cancel: opts.cancel, ...(opts.collide || opts.between ? {} : { onStep: opts.onStep }) });
    if (!pre.turns?.length && !(study.collisions && opts.collide) && !opts.between) return pre;
    return runMotion(doc, geo, study, { ...opts, extremes: pre.turns ?? [] });
  }
  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  const tStart = now();
  const comps = doc.components ?? [];
  const n = Math.max(1, Math.min(2000, Math.round(study.steps || 1)));
  const duration = study.duration > 0 ? study.duration : 1;
  // 1) výchozí stav: vyřešená sestava (zachytí i výchozí stav mechanických vazeb)
  const s0 = solveMates(doc, geo);
  const allMates = s0.mates ?? doc.mates ?? [];
  const phases = study.phases ?? [];
  // vazby, které některá fáze zapne, smí nést motor i podmínku, i když jsou v dokumentu potlačené
  const enabledLater = new Set(phases.flatMap((p) => p.enable ?? []));
  const usable = allMates.filter((m) => !m.suppressed || enabledLater.has(m.id)).map((m) => (m.suppressed ? { ...m, suppressed: false } : m));
  // motor na vazbě potlačené v dokumentu (a nezapnuté fází) = „vazba motoru je potlačená“, ne „v sestavě není“ (fáze 2)
  const forMotors = allMates.map((m) => (m.suppressed && enabledLater.has(m.id) ? { ...m, suppressed: false } : m));
  for (const mo of study.motors) {
    const p = motorProblem(mo, forMotors);
    if (p) throw new Error(tr("motor {0}: {1}", study.motors.indexOf(mo) + 1, p));
  }
  if (!study.motors.length) throw new Error(tr("pohybová studie nemá žádný motor – přidejte rotační nebo lineární motor"));
  for (const p of phaseProblems(study, allMates)) throw new Error(p);
  const g = memoGeo(geo);
  const poses = new Map<string, Pose>(s0.components.map((c) => [c.id, poseOf(c.placement)] as const));
  // 2) rozbalování úhlů: stav z předchozího kroku, nové hodnoty se zapíší jen při záznamu kroku
  let state = new Map<string, number>();
  let rec: Map<string, number> | null = null;
  const ctx = kinCtx(poses, g, (k, d) => {
    const prev = state.get(k);
    const v = prev === undefined ? wrap(d) : prev + wrap(d - prev);
    rec?.set(k, v);
    return v;
  });
  const isFixed = fixedOf(doc);
  // vazby v čase (fáze je zapínají / potlačují; zapnutá vazba zachytí nynější polohu) – definice podle id
  const defs = new Map(usable.map((m) => [m.id, m] as const));
  // ztracená reference plochy = vazba mimo pohyb (vlna 22, bod 20); motor na ní ohlásí motorProblem
  const off = new Set(allMates.filter((m) => m.suppressed || mateLost(m)).map((m) => m.id));
  const activeMates = () => allMates.filter((m) => !off.has(m.id)).map((m) => defs.get(m.id) ?? m);
  // motory: výchozí hodnota stupně volnosti (natočení vůči začátku, posuv) a vazba, kterou pohánějí; `start` = čas začátku
  // (null = motor fáze, která ještě nezačala); vazbu pohání motor, který na ní začal nejpozději (a už začal)
  const motors = study.motors.map((mo) => {
    const m = defs.get(mo.mate)!;
    const abs = motorIsAbsolute(mo, m);
    const v0 = dofValue(m, mo.kind, ctx);
    if (v0 === null) throw new Error(tr("motor {0}: chybí geometrie vazby „{1}“", study.motors.indexOf(mo) + 1, m.name ?? tr(MATE_LABEL[m.type])));
    const start: number | null = mo.phase ? null : motorStartTime(mo);
    return { mo, m, abs, v0, key: `motor:${mo.id}`, target: 0, start, prof: motorKeys(mo, duration, start ?? 0), started: false };
  });
  type Mo = (typeof motors)[number];
  let tNow = 0;
  const active = (x: Mo) => x.start !== null && x.start <= tNow + 1e-9 && !motors.some((y) => y !== x && y.m.id === x.m.id && y.start !== null && y.start > x.start! + 1e-12 && y.start <= tNow + 1e-9);
  const isDriven = (id: string) => motors.some((x) => x.abs && x.m.id === id && active(x));
  // členy kroku s prioritou (cad/motion-quasi.ts): tvrdé = vazby (u vazby, jejíž hodnotu motor přepisuje – Vzdálenost, Drážka
  // s polohou – jen její orientace, hodnota je pohon) a doraz Ln pružin; pohon = hodnota motoru; měkké = energie pružin (kvazistatika)
  // a preferovaná strana meze
  const hardOf = (m: Mate): number[] => {
    if (!isDriven(m.id)) return kinResidual(m, ctx) ?? [];
    // Drážka s polohou: motor řídí polohu, vedení ale zůstává mezi oběma konci drážky (QA3-B106 – dřív hodnota vazby = nynější
    // poloha, čep přejel konec o 30 mm a vše „splněno“); mimo konce motor stojí na mezi
    if (m.type === "slot") return kinResidual({ ...m, value: undefined }, ctx) ?? [];
    const v = dofValue(m, "linear", ctx);
    return kinResidual(v === null ? m : { ...m, value: v }, ctx) ?? [];
  };
  /** hodnota stupně volnosti motoru (hodnota vazby / posuv / natočení od výchozí polohy) v nynější poloze */
  const motorNow = (x: Mo): number | null => {
    const v = dofValue(x.m, x.mo.kind, ctx);
    if (v === null) return null;
    if (x.abs) return v;
    return x.mo.kind === "rotary" ? ctx.ang(x.key, v - x.v0) * DEG : v - x.v0;
  };
  const driveTerms: Term[] = motors.map((x) => ({
    id: x.abs ? x.m.id : x.key,
    on: mateComps(x.m),
    r: () => {
      const v = dofValue(x.m, x.mo.kind, ctx);
      if (v === null) return [0];
      // motor, který nepohání (ještě nezačal / vazbu převzal pozdější motor): žádný člen – úhel se ale dál rozbaluje
      if (!active(x)) {
        if (!x.abs && x.mo.kind === "rotary") ctx.ang(x.key, v - x.v0);
        return [0];
      }
      if (x.abs) return [v - x.target];
      if (x.mo.kind === "rotary") return [(ctx.ang(x.key, v - x.v0) - x.target / DEG) * L];
      return [v - x.v0 - x.target];
    },
  }));
  const comp = (id: string) => doc.components?.find((c) => c.id === id)?.name ?? id;
  const timing: MotionTiming = { ms: 0, solveMs: 0, collideMs: 0, slowStep: null, vars: 0, groups: 0 };
  /**
   * Model kroku pro nynější množinu vazeb a režim (fáze ho mění): shluk řešiče, tuhé skupiny ze zámků (jedna poloha na skupinu –
   * méně neznámých a přesně neměnná vzájemná poloha; skupina zamčená k ukotvenému dílu je pevná), neznámé, pružiny a členy.
   */
  const build = (mode: { mode: StudyMode; auto: boolean; why?: string }) => {
    const mates = activeMates();
    const quasi = mode.mode === "quasistatic";
    const seeds = new Set(mates.flatMap((m) => [m.a, m.b, m.c, m.d].flatMap((r) => (r ? [r.compId] : []))));
    const cl = kinCluster(mates, seeds, isFixed);
    const groups = rigidGroups(mates, comps.map((c) => c.id), isFixed);
    const inCluster = new Set(cl.vars);
    syncGroups(poses, groups, [...groups.fixedRoots].filter((r) => groups.members.get(r)!.some((m) => inCluster.has(m.id))));
    const roots = new Set<string>();
    for (const id of cl.vars) {
      const root = groups.rootOf.get(id) ?? id;
      if (!groups.fixedRoots.has(root) && !isFixed(root)) roots.add(root);
    }
    const groupIds = (root: string) => new Set([root, ...(groups.members.get(root) ?? []).map((m) => m.id)]);
    const vars = [...roots].map((id) => ({ id, pivot: pivotOf(id, cl.mates, ctx, groups.members.get(id)?.length ? groupIds(id) : undefined) }));
    const rootOf = (id: string) => groups.rootOf.get(id) ?? id;
    const moving = (id: string) => roots.has(rootOf(id));
    const springs = springTerms(doc, ctx).filter((sp) => sp.seats.some(moving) || moving(sp.id));
    const solvedMates = mates.filter((m) => !groups.tree.has(m.id)); // zámky kostry skupin jsou splněné z definice
    const terms = {
      hard: [...solvedMates.map((m) => mateTerm(m, ctx, () => hardOf(m))), ...springs.filter((sp) => sp.solid !== undefined).map(springStopTerm)],
      drive: driveTerms,
      soft: [...(quasi ? springs.map(springEnergyTerm) : []), ...preferTerms(mates, ctx)],
    };
    timing.vars = Math.max(timing.vars, vars.length * 6);
    timing.groups = Math.max(timing.groups, [...groups.members.values()].filter((m) => m.length).length);
    return { mates, quasi, mode, groups, vars, rootOf, moving, springs, solvedMates, terms, mateById: new Map(mates.map((m) => [m.id, m] as const)) };
  };
  // režim a úroveň (cad/motion-mode.ts): kvazistatika = rovnováha pružin v každém kroku; kinematika = jen vazby (+ preference)
  const mode0 = studyMode(doc, study);
  let M = build(mode0);
  // kvazistatika: díly, jejichž polohu v kroku 0 určuje rovnováha pružin (ne motor) – krok 0 jinde než sestava = ⚠ (kolo 6, oponent:
  // dřív jen díly mezí s preferencí; přidržovač, kterého pružina v kroku 0 posune o 5,5 mm z uložené polohy, prošel bez ⚠)
  const motorRoots0 = new Set(motors.flatMap((x) => [M.rootOf(x.m.a.compId), M.rootOf(x.m.b.compId)]));
  const springRoots0 = new Set(M.quasi ? M.springs.flatMap((sp) => [...sp.seats, sp.id].map(M.rootOf)).filter((r) => M.moving(r) && !motorRoots0.has(r)) : []);
  const motorOfTerm = (id: string) => motors.find((x) => (x.abs ? x.m.id : x.key) === id);
  /** odchylky konfliktní množiny v poloze konfliktu: vazby, dorazy pružin, motory (žádaná × dosažená hodnota) */
  const devsOf = (ids: string[], short: string[]): MateDev[] => {
    const out: MateDev[] = [];
    for (const id of short) {
      const x = motorOfTerm(id);
      if (!x) continue;
      const label = tr("motor {0}", motors.indexOf(x) + 1);
      const mi = motors.indexOf(x);
      if (x.abs) out.push({ ...mateDev({ ...x.m, value: x.target }, ctx, `${label}: ${mateName(x.m, comp)}`), id, motor: mi });
      else {
        const v = dofValue(x.m, x.mo.kind, ctx);
        const got = v === null ? NaN : x.mo.kind === "rotary" ? wrap(v - x.v0) * DEG : v - x.v0;
        out.push({ id, label, kind: "value", value: got, want: x.target, dev: got - x.target, unit: x.mo.kind === "rotary" ? "°" : "mm", motor: mi });
      }
    }
    for (const id of ids) {
      if (short.includes(id)) continue;
      const m = M.mateById.get(id);
      if (m) out.push(mateDev(m, ctx, mateName(m, comp)));
      else if (id.startsWith("spring:")) {
        const sp = M.springs.find((x) => `spring:${x.id}` === id);
        if (sp) out.push(springDev(sp, sp.name));
      }
    }
    return out;
  };
  /* ───── fáze (cad/motion-phases.ts): podmínky v poloze kroku, okamžik začátku, nastavení od začátku fáze ───── */
  const runs: PhaseRun[] = phases.map((ph, i) => ({ id: ph.id, name: ph.name, index: i, reached: false, mode: studyMode(doc, study, ph).mode, conflictSteps: 0, stopped: 0, invalid: 0 }));
  /** podmínka hodnoty fáze je „nabitá“ (smí spustit fázi); první fáze vždy, další podle stavu v okamžiku začátku předchozí */
  const armed = phases.map((_, i) => i === 0);
  const events: MotionEvent[] = [];
  let cur = -1;
  /** hodnota vazby podmínky: Vzdálenost / Drážka s polohou = hodnota vazby, jinak posuv / natočení od výchozí polohy */
  const mate0 = new Map<string, number>();
  const probeMates = new Map(allMates.filter((m) => !defs.has(m.id) && !mateLost(m)).map((m) => [m.id, m] as const));
  const mateNow = (id: string): number | null => {
    // potlačená vazba polohu neřídí, ale její hodnotu jde měřit (podmínka na „měřicí“ vazbě)
    const m = defs.get(id) ?? probeMates.get(id);
    if (!m) return null;
    // mez vzdálenosti / úhlu / drážka bez polohy: hodnota = mezera meze (limitGap) – dofValue ji pro tyto typy nevrací, podmínka
    // „vazba "Dosed" <= 0“ by jinak nikdy nenastala (vlna 22, bod 3 – kolo 6)
    if (isLimitMate(m)) return limitGap(m, ctx)?.g ?? null;
    const rot = m.type === "angle" || m.type === "hinge" || m.type === "limitAngle";
    const v = dofValue(m, rot ? "rotary" : "linear", ctx);
    if (v === null) return null;
    if (motorIsAbsolute({ kind: "linear" }, m) || m.type === "limitDistance") return v;
    if (!mate0.has(id)) return 0;
    return rot ? wrap(v - mate0.get(id)!) * DEG : v - mate0.get(id)!;
  };
  for (const m of [...usable, ...probeMates.values()]) {
    const rot = m.type === "angle" || m.type === "hinge" || m.type === "limitAngle";
    const v = dofValue(m, rot ? "rotary" : "linear", ctx);
    if (v !== null) mate0.set(m.id, v);
  }
  const probe = (t: number): CondProbe => ({
    t,
    mate: mateNow,
    motor: (id) => {
      const x = motors.find((y) => y.mo.id === id);
      return x ? motorNow(x) : null;
    },
  });
  /** konec poslední klíčové polohy motorů fáze `i` [s] (fáze bez podmínky začne, až dojedou) */
  const phaseMotorsEnd = (i: number): number | null => {
    const own = motors.filter((x) => x.mo.phase === phases[i]?.id);
    if (!own.length) return null;
    if (own.some((x) => x.start === null)) return Infinity;
    return Math.max(...own.map((x) => (x.prof.after.mode === "hold" ? x.prof.keys[x.prof.keys.length - 1].t : Infinity)));
  };
  /** nastavení platné před začátky fází v právě počítaném kroku – mezipoloha před začátkem fáze se počítá s ním, ne s novou fází */
  let before: { until: number; M: typeof M; motors: { start: number | null; prof: Mo["prof"] }[] }[] = [];
  /** začátek fáze `i` v kroku `k` v čase `t`: zapnout / potlačit vazby (zapnutá vazba zachytí nynější polohu), režim, motory fáze */
  const startPhase = (i: number, k: number, t: number) => {
    const ph = phases[i];
    before.push({ until: t, M, motors: motors.map((x) => ({ start: x.start, prof: x.prof })) });
    cur = i;
    runs[i].reached = true;
    runs[i].step = k;
    runs[i].t = t;
    events.push({ kind: "phase", id: ph.id, step: k, t });
    for (const id of ph.suppress ?? []) off.add(id);
    for (const id of ph.enable ?? []) {
      off.delete(id);
      const m = defs.get(id);
      if (!m) continue;
      // zapnutá vazba drží díly tak, jak právě jsou: zámek si vezme nynější vzájemnou polohu, Vzdálenost nynější mezeru
      const base: Mate = { ...m, suppressed: false, rel: undefined, phase: undefined };
      if (m.type === "distance") {
        const v = dofValue(m, "linear", ctx);
        if (v !== null) base.value = v;
      }
      defs.set(id, initMate(base, ctx));
    }
    for (const x of motors) if (x.mo.phase === ph.id && x.start === null) {
      x.start = t;
      x.prof = motorKeys(x.mo, duration, t);
    }
    M = build(studyMode(doc, study, ph));
    // podmínka hodnoty další fáze je HRANA: platí-li už teď (např. „ZDVIH ≥ 50“ v okamžiku sevření při 50), další fáze čeká,
    // až podmínka přestane platit a znovu začne – jinak by fáze nemohla trvat ani krok (návrat by začal hned se sevřením)
    const nx = phases[i + 1]?.start;
    if (nx && !("t" in nx)) armed[i + 1] = !condMet(nx, probe(t));
  };
  /* ───── mezikroky podle úhlu (vlna 26 N22-01, w26pohyb/motion-substeps.ts) ───── */
  const gains = motors.map((x) => turnPerUnit(x.mo.kind, x.m.id, usable));
  /** čas, ke kterému patří rozbalené úhly `state` / poslední vypočtená poloha `poses`; stav předchozího kroku studie (návrat) */
  let tState = 0;
  let tPose = 0;
  let stepState: { t: number; state: Map<string, number> } = { t: 0, state };
  /** rozbalené úhly v nynější poloze → stav pro další výpočet */
  const recordAngles = (t: number) => {
    rec = new Map();
    for (const x of M.terms.hard) x.r();
    for (const x of M.terms.drive) x.r();
    state = new Map([...state, ...rec]);
    rec = null;
    tState = t;
  };
  /** polohy mezikroků od posledního zapsaného kroku studie (čas → polohy) – skutečná dráha natočení (MotionStep.turned) */
  const legs = new Map<number, Record<string, Placement>>();
  const follow = chainFollower(doc); // KT28-18: články řetězu a řemenu po dráze
  let keepLegs = true;
  /** dopočítá polohy mezikroků před časem `t`, když se za krok něco otočí o víc než 90° (jinak nic nedělá) */
  const advanceTo = (t: number, solve: (t: number) => string) => {
    const run = motors.map((x, i) => ({ prof: x.prof, gain: x.start !== null && x.start < t ? gains[i] : 0 }));
    if (!substepTimes(tState, t, run).length) return;
    if (tPose > tState + 1e-12) recordAngles(tPose);
    for (const tm of substepTimes(tState, t, run)) {
      if (solve(tm) === "invalid") return;
      recordAngles(tm);
      if (keepLegs) legs.set(tm, Object.fromEntries([...poses].map(([id, P]) => [id, placementOf(P)])));
    }
  };
  const solveSub = (tm: number): string => {
    tNow = tm;
    motors.forEach((x) => (x.target = profileAt(x.prof, tm)));
    return solveStep(poses, M.vars, M.terms, { groups: M.groups, maxIter: 60, atLimit: (short) => (short.some((id) => motorOfTerm(id)?.mo.atLimit === "error") ? "error" : "stop") }).status;
  };
  /** výpočet polohy v čase `t` z nynějších poloh (krok `frac` = bitově stejné hodnoty motorů jako dřív) */
  const solveAt = (t: number, frac?: { k: number; n: number }) => {
    const before = new Map(poses);
    advanceTo(t, solveSub);
    tNow = t;
    // motor, který právě začíná (okno): hodnota vazby v okamžiku začátku proti začátku motoru (skok = ⚠ motion.start-jump)
    for (const x of motors)
      if (!x.started && active(x)) {
        x.started = true;
        const v = motorNow(x);
        const want = profileAt(x.prof, x.start!);
        if (t > 0 && v !== null && Math.abs(v - want) > JUMP_EPS) starts.push({ motor: motors.indexOf(x), step: frac?.k ?? -1, t: x.start!, value: v, from: want });
      }
    const vals = motors.map((x) => profileAt(x.prof, t, frac));
    motors.forEach((x, i) => (x.target = vals[i]));
    // krok s prioritou tvrdé ≫ motor ≫ měkké; motor na mezi: stop (stojí) / error (krok neplatný, poslední platná poloha)
    const out = solveStep(poses, M.vars, M.terms, {
      groups: M.groups,
      maxIter: 60,
      atLimit: (short) => (short.some((id) => motorOfTerm(id)?.mo.atLimit === "error") ? "error" : "stop"),
      describe: devsOf,
    });
    // neplatný krok zůstává na poloze před ním (ne na mezikroku)
    if (out.status === "invalid") for (const [id, P] of before) poses.set(id, P);
    tPose = t;
    return { out, vals };
  };
  /** poloha a čas předchozího kroku (zpřesnění okamžiku začátku fáze mezi kroky) */
  let prevPoses: Map<string, Pose> | null = null;
  let tPrev = 0;
  /**
   * časové podmínky / „po dojetí motorů“ před výpočtem kroku `k`: okamžik τ mezi předchozím a tímto krokem se spočítá přesně
   * (poloha v τ, teprve pak se zapnou / potlačí vazby – zámek zachytí polohu v okamžiku začátku fáze, ne v nejbližším kroku)
   */
  const timeAdvance = (k: number, t: number) => {
    for (let guard = 0; guard < phases.length && cur + 1 < phases.length; guard++) {
      const i = cur + 1;
      const c = phases[i].start;
      let tau: number | null = null;
      if (!c) {
        const endPrev = i === 0 ? 0 : phaseMotorsEnd(i - 1);
        // první fáze bez podmínky: od začátku; další: až dojedou motory předchozí fáze (bez motorů hned další krok)
        if (i === 0) tau = 0;
        else if (endPrev === null) tau = k > (runs[i - 1].step ?? 0) ? t : null;
        else tau = endPrev <= t + 1e-9 ? Math.max(endPrev, runs[i - 1].t ?? 0) : null;
      } else if ("t" in c) tau = c.t <= t + 1e-9 ? Math.max(c.t, runs[i - 1]?.t ?? 0) : null;
      if (tau === null) break;
      // i když τ padne přesně na krok (fáze od t = 0,5 s při kroku 0,5 s): poloha V τ, ne z předchozího kroku – QA3-U131 (dřív
      // potlačený kardan zachytil výstup z t = 0,417 s, s 72 kroky z 0,458 s; výsledek závisel na krokování)
      if (k > 0 && tau > tPrev + 1e-9 && tau <= t + 1e-9) solveAt(tau);
      startPhase(i, k, tau);
    }
  };
  const prevVal = new Map<number, { t: number; v: number }>();
  /**
   * podmínka hodnoty po výpočtu kroku `k`: splněná → okamžik τ se zpřesní sečnami mezi předchozím krokem a tímto (poloha v τ do
   * 0,001 mm / °), fáze začne v τ (zapnuté vazby zachytí polohu v τ) a krok `k` se spočítá znovu už s nastavením fáze; vrací true
   */
  const valueAdvance = (k: number, t: number): boolean => {
    let changed = false;
    for (let guard = 0; guard < phases.length && cur + 1 < phases.length; guard++) {
      const i = cur + 1;
      const c = phases[i].start;
      if (!c || "t" in c) break;
      const v = condValue(c, probe(t));
      if (v !== null) {
        const best = runs[i].value;
        runs[i].value = best === undefined ? v : c.op === "<=" ? Math.min(best, v) : Math.max(best, v);
      }
      if (!condMet(c, probe(t))) {
        if (v !== null) prevVal.set(i, { t, v });
        armed[i] = true;
        break;
      }
      if (!armed[i]) break; // platí už od začátku předchozí fáze – čeká na novou hranu
      let tau = t;
      const a0 = prevVal.get(i);
      if (a0 && v !== null && prevPoses && k > 0) {
        // nejdřívější okamžik splnění mezi krokem k−1 (nesplněno) a k (splněno): sečna, a kde sečna nepomůže (dotyk na mezi –
        // hodnota „sedne“ na 0 a dál se nemění, sečna míří na konec intervalu), půlení. Dřív jen sečna s koncem při |hodnota −
        // mez| < 0,001: u dotyku vyšel okamžik kroku k, ne okamžik dosednutí (oponent kola 6: 0,833 s místo ~0,81 s)
        const P0 = prevPoses;
        const at = (x: number) => {
          for (const [id, P] of P0) poses.set(id, P);
          state = stepState.state;
          tState = tPose = stepState.t;
          solveAt(x);
          return condValue(c, probe(x));
        };
        let a = a0;
        let b = { t, v };
        let solved = t;
        // cíl hledání: přesná hodnota podmínky, když ji krok k dosáhl (průběh hodnotu protne – motor, vazba v pohybu: okamžik
        // průchodu, poloha s hodnotou přesně na mezi, jako dřív); jinak (dotyk – hodnota sedí o zbytek řešiče nad mezí) první
        // okamžik v toleranci COND_MATE_TOL. Tolerance hledání by jinak posunula začátek o 0,001 před průchod a zapnutá vazba
        // (zachytí polohu v okamžiku začátku) by držela díl 0,001 mm vedle (korpus 67a)
        const exactTol = 1e-6 * Math.max(1, Math.abs(c.value));
        const exactAt = (val: number) => (c.op === "<=" ? val <= c.value + exactTol : val >= c.value - exactTol);
        const exact = exactAt(v);
        const met = (x: number, val: number | null) => val !== null && (exact ? exactAt(val) : condMet(c, probe(x)));
        const tolT = Math.max(1e-9, (b.t - a.t) * 1e-3);
        let triedA = false;
        let triedB = false;
        // kolikrát po sobě sečna posunula týž kraj: u dotyku (hodnota za okamžikem dosednutí stojí na mezi) sečna zůstává na straně
        // „splněno“ a kraj „nesplněno“ se nehne – po dvou takových krocích se půlí (Illinois); dřív 16 sečen skončilo ~0,3 ms pozdě
        let sameB = 0;
        for (let it = 0; it < 32 && b.t - a.t > tolT; it++) {
          const w = b.t - a.t;
          let x = crossTime(c, a, b);
          // sečna u kraje intervalu: jednou zkusit těsně u kraje (průchod přesně v kroku k / těsně za k−1), jinak půlit
          let edge = false;
          let bis = false;
          if (sameB >= 2) {
            bis = true;
            x = a.t + 0.5 * w;
          } else if (x >= b.t - 0.05 * w) {
            edge = !triedB;
            bis = triedB;
            x = triedB ? a.t + 0.5 * w : b.t - tolT;
            triedB = true;
          } else if (x <= a.t + 0.05 * w) {
            edge = !triedA;
            bis = triedA;
            x = triedA ? a.t + 0.5 * w : a.t + tolT;
            triedA = true;
          }
          const vm = at(x);
          solved = x;
          if (vm === null) break;
          if (!met(x, vm)) {
            a = { t: x, v: vm };
            sameB = 0;
          } else {
            b = { t: x, v: vm };
            sameB = bis ? 0 : sameB + 1;
            // průběh, který hodnotu protne: SEČNA zasáhne přesně – okamžik nalezen, ale jen když těsně před ním podmínka ještě neplatí
            // (průchod). Bod s hodnotou na mezi sám nic neříká: u dotyku hodnota na mezi „sedí“ celý zbytek intervalu a konec v prvním
            // takovém bodě dal začátek fáze o půl kroku pozdě (oponent kola 6: `Dosed <= 0` t = 0,812 s místo 0,807 s, slabší práh
            // začal nejpozději) – pak se hledá dál až na tolT
            if (!edge && !bis && Math.abs(vm - c.value) <= exactTol) {
              const x0 = Math.max(a.t, x - tolT);
              const v0 = at(x0);
              solved = x0;
              if (v0 !== null && !met(x0, v0)) break;
              if (v0 !== null) b = { t: x0, v: v0 };
            }
          }
        }
        tau = b.t;
        if (solved !== tau) at(tau);
        tau = Math.max(runs[i - 1]?.t ?? 0, tau);
      }
      runs[i].value = condValue(c, probe(tau)) ?? v ?? undefined;
      startPhase(i, k, tau);
      changed = true;
    }
    return changed;
  };
  const starts: MotorStart[] = [];
  const steps: MotionStep[] = [];
  let collision: MotionResult["collision"] = null;
  let conflictSteps = 0;
  let lastValid = 0;
  const trace = study.trace && poses.has(study.trace.compId) ? study.trace : undefined;
  const hasSprings = springComps(doc).length > 0;
  let undetermined: MotionUndetermined[] = [];
  /** úhly a čas kroku před právě hotovým krokem (mezipolohy se počítají od něj) */
  let betweenFrom: { t: number; state: Map<string, number> } | null = null;
  /**
   * mezipoloha v čase `tm` pro zjemnění úseku (vlna 22, bod 6): řešič z polohy `seed` (předchozí krok) s motory v čase `tm`, úhly
   * se rozbalují vůči stavu posledního kroku; stav řešiče (polohy, cíle motorů) se pak obnoví. Nesplněné vazby → null.
   */
  const poseAtTime = (tm: number, seed: Record<string, Placement>): ReturnType<PoseAt> => {
    const keep = new Map(poses);
    const targets = motors.map((x) => x.target);
    const tKeep = tNow;
    const keepAng = { state, tState, tPose };
    tNow = tm; // aktivní motory podle času mezipolohy (okna / fáze, vlna 22 bod 3)
    keepLegs = false;
    const nowM = M;
    const nowMotors = motors.map((x) => ({ start: x.start, prof: x.prof }));
    const old = before.find((c) => tm < c.until - 1e-9);
    if (old) {
      M = old.M;
      motors.forEach((x, i) => Object.assign(x, old.motors[i]));
    }
    try {
      for (const [id, pl] of Object.entries(seed)) if (poses.has(id)) poses.set(id, poseOf(pl));
      if (betweenFrom && substepTimes(betweenFrom.t, tKeep, motors.map((x, i) => ({ prof: x.prof, gain: gains[i] }))).length) {
        state = betweenFrom.state;
        tState = tPose = betweenFrom.t;
        advanceTo(tm, solveSub);
        tNow = tm;
      }
      const vals = motors.map((x) => profileAt(x.prof, tm, { k: (tm / duration) * n, n }));
      motors.forEach((x, i) => (x.target = vals[i]));
      // týž krok s prioritou jako krok studie (motion-quasi.ts solveStep, vlna 22 bod 8); mezipoloha jen ze splněného kroku
      const out = solveStep(poses, M.vars, M.terms, { groups: M.groups, maxIter: 60, atLimit: "error" });
      if (out.status !== "ok") return null;
      const place: Record<string, Placement> = {};
      for (const c of comps) {
        const P = poses.get(c.id);
        if (P) place[c.id] = placementOf(P);
      }
      follow(place, true);
      return { place, motors: vals, t: tm };
    } finally {
      M = nowM;
      motors.forEach((x, i) => Object.assign(x, nowMotors[i]));
      poses.clear();
      for (const [id, P] of keep) poses.set(id, P);
      motors.forEach((x, i) => (x.target = targets[i]));
      tNow = tKeep;
      ({ state, tState, tPose } = keepAng);
      keepLegs = true;
    }
  };
  /**
   * Nevedené tuhé skupiny (kolo 6): všechny vazby skupiny k ostatním jsou rovinné (Vzdálenost, Mez vzdálenosti, Kontakt, Zarovnat,
   * Rovnoběžně – obě strany roviny) se stejnou normálou → posuv v rovině a natočení kolem normály vazby neurčují. Rovnováha pružin
   * (kvazistatika) je tam bez dna: moment mimoosé pružiny dílem „ujede“ o metry a natočí ho. Po kroku se proto taková skupina vrátí
   * na polohu předchozího kroku + jen posuv ve směru normály (to vazby a pružiny určují) a změna se zapíše (⚠ motion.undetermined).
   */
  const PLANAR = new Set<Mate["type"]>(["distance", "limitDistance", "mate", "flush", "parallel"]);
  const unguidedRoots = (): Map<string, Vec3> => {
    const out = new Map<string, Vec3>();
    if (!M.quasi) return out;
    const byRoot = new Map<string, Mate[]>();
    for (const m of M.mates) {
      if (off.has(m.id)) continue;
      const ra = M.rootOf(m.a.compId);
      const rb = M.rootOf(m.b.compId);
      if (ra === rb) continue;
      for (const r of [ra, rb]) if (M.moving(r)) byRoot.set(r, [...(byRoot.get(r) ?? []), m]);
    }
    for (const [root, list] of byRoot) {
      let n: Vec3 | null = null;
      let ok = true;
      for (const m of list) {
        const ga = ctx.geo(m.a);
        const gb = ctx.geo(m.b);
        const PB = ctx.pose(m.b.compId);
        if (!PLANAR.has(m.type) || !ga || !gb || !PB || ga.kind !== "plane" || gb.kind !== "plane" || m.c || m.d) {
          ok = false;
          break;
        }
        const w = worldOf(PB, gb).normal;
        if (!n) n = w;
        else if (Math.abs(Math.abs(n[0] * w[0] + n[1] * w[1] + n[2] * w[2]) - 1) > 1e-6) {
          ok = false;
          break;
        }
      }
      if (ok && n) out.set(root, n);
    }
    return out;
  };
  const unguided = new Map<string, { springs: string[]; steps: [number, number]; d: number; deg: number }>();
  let lastPoses = new Map(poses); // poloha předchozího kroku (krok 0: výchozí poloha sestavy)
  // kotva nevedeného dílu: poloha, od které se měří posuv v rovině / natočení – od kroku, kdy se díl stal nevedeným (ne od
  // předchozího kroku: drift pod tolerancí v každém kroku by se jinak sčítal bez ⚠ – oponent kola 6)
  const anchors = new Map<string, Map<string, Pose>>();
  const holdUnguided = (k: number) => {
    const roots = unguidedRoots();
    for (const r of [...anchors.keys()]) if (!roots.has(r)) anchors.delete(r);
    for (const [root, n] of roots) {
      let base = anchors.get(root);
      if (!base) {
        base = new Map<string, Pose>();
        for (const id of [root, ...(M.groups.members.get(root) ?? []).map((x) => x.id)]) {
          const P = lastPoses.get(id);
          if (P) base.set(id, P);
        }
        anchors.set(root, base);
      }
      const A = base.get(root);
      const B = poses.get(root);
      if (!A || !B) continue;
      const dp: Vec3 = [B.p[0] - A.p[0], B.p[1] - A.p[1], B.p[2] - A.p[2]];
      const dn = dp[0] * n[0] + dp[1] * n[1] + dp[2] * n[2];
      const inPlane = Math.hypot(dp[0] - dn * n[0], dp[1] - dn * n[1], dp[2] - dn * n[2]);
      const deg = rotationAngleDeg(placementOf(A).rotation, placementOf(B).rotation);
      if (inPlane <= UNGUIDED_EPS && deg <= UNGUIDED_EPS) continue;
      // celá skupina: poloha kotvy posunutá jen ve směru normály (tuhá vzájemná poloha zůstává)
      for (const id of [root, ...(M.groups.members.get(root) ?? []).map((x) => x.id)]) {
        const a = base.get(id);
        if (!a) continue;
        poses.set(id, { R: a.R, p: [a.p[0] + dn * n[0], a.p[1] + dn * n[1], a.p[2] + dn * n[2]] });
      }
      const u = unguided.get(root) ?? { springs: M.springs.filter((sp) => sp.seats.some((id) => M.rootOf(id) === root) || M.rootOf(sp.id) === root).map((sp) => sp.name), steps: [k, k] as [number, number], d: 0, deg: 0 };
      u.steps[1] = k;
      u.d = Math.max(u.d, inPlane);
      u.deg = Math.max(u.deg, deg);
      unguided.set(root, u);
    }
  };
  // kolo 17f: řešič vazeb běží v prohlížeči na hlavním vlákně – po krocích předá řízení (překreslení, ukazatel průběhu, Zrušit)
  const breathe = yielder();
  // časová osa: rovnoměrné kroky + zlomy a krajní polohy pohonů, které mezi ně padnou (N22-02) – zdvih pak nezávisí na počtu kroků
  const times = motionTimes(n, duration, [...motors.filter((x) => !x.mo.phase).flatMap((x) => (x.prof.back ? [x.prof.duration / 2] : x.prof.keys.map((q) => q.t))), ...(opts.extremes ?? [])]);
  const N = times.length - 1;
  const states: { t: number; state: Map<string, number> }[] = [];
  for (let k = 0; k <= N; k++) {
    await breathe();
    if (opts.cancel?.()) break;
    const t = times[k].t;
    const frac = times[k].k === null ? undefined : { k: times[k].k!, n };
    const tStep = now();
    before = [];
    if (phases.length) timeAdvance(k, t);
    // motor s časovým oknem, který začíná mezi kroky: poloha těsně před jeho začátkem (ještě se starým pohonem) – skok začátku
    // (⚠ motion.start-jump) se pak měří v okamžiku začátku, ne v předchozím kroku
    if (k > 0) {
      const tPrevStep = times[k - 1].t;
      const due = motors.filter((x) => !x.started && x.start !== null && x.start > tPrevStep + 1e-9 && x.start < t - 1e-9).map((x) => x.start!);
      if (due.length) solveAt(Math.min(...due) - 1e-6);
    }
    let { out, vals } = solveAt(t, frac);
    // podmínky hodnot v poloze kroku: fáze začne v přesném okamžiku a krok se spočítá znovu s jejím nastavením
    // po přepočtu kroku s nastavením nové fáze se podmínka DALŠÍ fáze znovu posoudí v poloze kroku: hodnota, která podmínku nesplňuje,
    // ji „nabije“ (hrana) – dřív se posoudila jen v okamžiku začátku fáze mezi kroky a krok obratu se přeskočil (kolo 6)
    if (phases.length) for (let g = 0; g < phases.length && valueAdvance(k, t); g++) ({ out, vals } = solveAt(t, frac));
    // nevedený díl, který rovnováha pružin posunula v rovině / natočila: zpět na nejmenší změnu (kolo 6)
    holdUnguided(k);
    lastPoses = new Map(poses);
    timing.solveMs += now() - tStep;
    // díly volné v mezi (vazby jejich polohu neurčují): jednou na studii v poloze kroku 0
    if (k === 0) undetermined = findUndetermined();
    // záznam kroku: rozbalené úhly → stav pro další krok (vyhodnocení všech členů v poloze kroku zapíše rozbalené úhly motorů
    // a mechanických vazeb – Ozubení, Šroub, Hřeben – jako dřívější kontrola zbytků)
    rec = new Map();
    for (const t2 of M.terms.hard) t2.r();
    for (const t2 of M.terms.drive) t2.r();
    // nesplněné = pohony, které nedosáhly hodnoty, a vazby, které si odporují samy (`cause` mates). Vazby, které motor zastavily, ale
    // v poloze kroku SPLNĚNÉ jsou (pevná vzdálenost 24,5, mez na dorazu), nejsou „nesplněné“ – jsou jen „brání“ v motion.motor-limit (kolo 6)
    const conflicts = out.status === "ok" ? [] : [...new Set([...out.short.map((id) => (motorOfTerm(id)?.abs ? id : `motor:${motorOfTerm(id)?.mo.id ?? id}`)), ...(out.cause === "mates" ? out.blocking.filter((id) => M.mateById.get(id)?.type !== "fixed") : [])])];
    const reached = out.status === "stopped" ? motors.map((x) => motorNow(x) ?? NaN) : undefined;
    state = new Map([...state, ...rec]);
    rec = null;
    betweenFrom = k > 0 ? stepState : null;
    tState = tPose = t;
    stepState = { t, state };
    states.push(stepState);
    if (conflicts.length) conflictSteps++;
    if (out.status !== "invalid") lastValid = k;
    const place: Record<string, Placement> = {};
    for (const c of comps) {
      const P = poses.get(c.id);
      if (P) place[c.id] = placementOf(P);
    }
    for (const x of [...legs].sort((p, q) => p[0] - q[0])) if (x[0] < t) follow(x[1]);
    follow(place);
    const row: MotionStep = { i: k, t, motors: vals, place, conflicts, ...(times[k].k === null ? { extra: true } : {}) };
    const last = steps[steps.length - 1];
    if (last && legs.size && out.status !== "invalid") {
      const path = [last.place, ...[...legs].filter(([x]) => x > last.t && x < t).sort((a, b) => a[0] - b[0]).map((x) => x[1]), place];
      row.turned = Object.fromEntries(Object.keys(place).map((id) => [id, path.slice(1).reduce((a, q, i) => a + (path[i][id] && q[id] ? rotationAngleDeg(path[i][id].rotation, q[id].rotation) : 0), 0)] as const).filter((x) => x[1] > 1e-9));
    }
    legs.clear();
    const cm = condMateValues(study, mateNow);
    if (cm) row.condMates = cm;
    if (out.status !== "ok") {
      row.status = out.status;
      if (out.cause) row.cause = out.cause;
      if (out.info) row.devs = out.info as MateDev[];
      if (reached) row.reached = reached;
      if (out.status === "invalid") row.shows = lastValid;
    }
    if (cur >= 0) {
      row.phase = cur;
      const r = runs[cur];
      r.end = k;
      if (conflicts.length) r.conflictSteps++;
      if (out.status === "stopped") r.stopped++;
      if (out.status === "invalid") r.invalid++;
    }
    if (trace) row.trace = toWorld(poses.get(trace.compId)!, trace.point);
    // pružiny: délka sleduje vzdálenost dosedacích ploch v poloze kroku (kolize pak s pružinou v této délce)
    if (hasSprings) row.springs = springSteps(poseDoc(doc, place), g);
    let collideMs = 0;
    if (row.status !== "invalid" && study.collisions && opts.collide) {
      const tc = now();
      const clashes = await opts.collide(poseDoc(doc, place, row.springs));
      collideMs = now() - tc;
      timing.collideMs += collideMs;
      if (clashes.stats) {
        const a = (timing.clash ??= { pairs: 0, culled: 0, exact: 0, reused: 0, undetermined: 0 });
        for (const k2 of ["pairs", "culled", "exact", "reused", "undetermined"] as const) a[k2] += clashes.stats[k2] ?? 0;
        if (clashes.stats.meshed) a.meshed = (a.meshed ?? 0) + clashes.stats.meshed;
      }
      row.clashes = clashes.map((c) => ({ ...c })); // i cesty listů (podsestavy), místo a třída (vlna 22, bod 5)
      const hit = row.clashes.find((c) => isFault(c.cls)); // první SKUTEČNÁ kolize (šroub v závitu není kolize)
      if (hit && !collision) collision = { ...hit, step: k, t };
    }
    // vůle a spojitá kontrola úseku (k−1, k) – mezipolohy řešičem (vlna 22, bod 6)
    if (opts.between) {
      const prev = steps[steps.length - 1] ?? null;
      await opts.between(row, prev, (tm) => poseAtTime(tm, prev?.place ?? place));
    }
    steps.push(row);
    if (phases.length) {
      prevPoses = new Map(poses);
      tPrev = t;
    }
    const stepMs = now() - tStep;
    if (!timing.slowStep || stepMs > timing.slowStep.ms) timing.slowStep = { i: k, ms: stepMs };
    opts.onStep?.(k, N, { ms: stepMs, solveMs: stepMs - collideMs, collideMs });
  }
  /**
   * Meze, jejichž hodnotu ostatní vazby a motory neurčují (cad/motion-quasi.ts freeLimits) a které neurčuje ani preference, ani –
   * v kvazistatice – pružina dosedající na tentýž díl (tuhou skupinu): poloha dílu v mezi je jen „kde zůstal“. Seskupeno po dílech.
   */
  function findUndetermined(): MotionUndetermined[] {
    const cand = M.mates.filter((m) => isLimitMate(m) && !m.prefer && [m.a, m.b].some((r) => M.moving(r.compId)));
    if (!cand.length) return [];
    // preferovaná strana meze polohu dílu v jejím směru URČUJE (bod 2) – její hodnota patří k rovnostem; jinak by druhá mez téhož dílu
    // ve stejném směru (stírací deska visí na kotevní desce a dosedne na matrici) vyšla jako „neurčená“ (fáze 2)
    const preferred = M.mates.filter((m) => isLimitMate(m) && m.prefer);
    const eq = () => [...M.solvedMates.flatMap((m) => (isLimitMate(m) ? eqResidual(m, ctx) : hardOf(m))), ...driveTerms.flatMap((d) => d.r()), ...preferred.map((m) => limitGap(m, ctx)?.g ?? 0)];
    const free = new Set(freeLimits(poses, M.vars, eq, cand.map((m) => ({ id: m.id, g: () => limitGap(m, ctx)?.g ?? 0 })), M.groups));
    const by = new Map<string, MotionUndetermined>();
    for (const m of cand) {
      if (!free.has(m.id)) continue;
      const own = M.moving(m.a.compId) ? m.a.compId : m.b.compId;
      const root = M.rootOf(own);
      const touching = M.springs.filter((sp) => sp.seats.some((id) => M.rootOf(id) === root) || M.rootOf(sp.id) === root);
      if (M.quasi && touching.length) continue; // pružina polohu určuje (rovnováha)
      const u = by.get(root) ?? { comp: own, mates: [], springs: touching.map((sp) => sp.name) };
      u.mates.push(m.id);
      by.set(root, u);
    }
    return [...by.values()];
  }
  // N22-02: první průchod – úvratě výstupních dílů mezi kroky (klika, vačka): čas největší a nejmenší polohy zpřesněný řešičem
  const turns: number[] = [];
  if (opts.extremes && !opts.extremes.length && !opts.cancel?.() && steps.every((s) => !s.status) && !phases.length) {
    const roots = [...new Set(comps.filter((c) => M.moving(c.id)).map((c) => M.rootOf(c.id)))];
    // velká sestava: hledání má nejvýš TURN_MS, pak platí nejkrajnější nalezený krok (vlna 27 – dřív až 1 500 řešení, minuty)
    const turnPoses = new Map<string, Map<string, Vec3 | null> | null>();
    const turnEnd = now() + TURN_MS;
    turns.push(
      ...findTurns(steps, roots, (kBase, tm, id) => {
        const hit = turnPoses.get(`${kBase}|${tm}`);
        if (hit !== undefined) return hit?.get(id) ?? null;
        if (now() > turnEnd) return null;
        for (const [cid, pl] of Object.entries(steps[kBase].place)) if (poses.has(cid)) poses.set(cid, poseOf(pl));
        state = states[kBase].state;
        tState = tPose = states[kBase].t;
        // stejný čas se ptá každý díl v každé ose: poloha všech dílů z jednoho řešení
        const at = solveAt(tm).out.status === "ok" ? new Map(roots.map((r) => [r, poses.get(r) ? ([...poses.get(r)!.p] as Vec3) : null] as const)) : null;
        turnPoses.set(`${kBase}|${tm}`, at);
        return at?.get(id) ?? null;
      }),
    );
  }
  timing.ms = now() - tStart;
  markHeld(runs, armed, phases, cur);
  // krok 0 proti poloze dokumentu: skok výchozí polohy (kinematika s preferencí, kterou v sestavě drží pružina u druhé meze …)
  // jen díly mezí s preferovanou stranou (a jejich tuhé skupiny): kinematika je drží u preference, kterou v sestavě mohla přebít
  // rovnováha pružin – jinde je krok 0 vyřešená poloha vazeb (nevyřešený dokument řeší sestava, skok motoru motion.start-jump motoru)
  const prefRoots = new Set(M.mates.filter((m) => m.prefer && isLimitMate(m)).flatMap((m) => [M.rootOf(m.a.compId), M.rootOf(m.b.compId)]));
  const start0: NonNullable<MotionResult["start0"]> = [];
  for (const c of prefRoots.size || springRoots0.size ? comps : []) {
    const p = steps[0]?.place[c.id];
    const pref = prefRoots.has(M.rootOf(c.id));
    if (!p || (!pref && !springRoots0.has(M.rootOf(c.id)))) continue;
    const d = Math.hypot(p.position[0] - c.placement.position[0], p.position[1] - c.placement.position[1], p.position[2] - c.placement.position[2]);
    const deg = rotationAngleDeg(c.placement.rotation, p.rotation);
    if (d > START0_EPS || deg > START0_EPS) start0.push({ comp: c.id, d, deg, cause: pref ? "pref" : "springs" });
  }
  return {
    ...(turns.length ? { turns } : {}),
    steps,
    comps: comps.map((c) => ({ id: c.id, name: c.name })),
    motors: study.motors,
    collision,
    collisionsChecked: !!(study.collisions && opts.collide),
    conflictSteps,
    ...(s0.mates ? { mates: s0.mates } : {}),
    timing,
    motorInfo: motors.map((x) => ({ abs: x.abs, current: x.abs ? x.v0 : 0 })),
    // fáze s jiným režimem: úroveň studie = nejvyšší použitá (kvazistatika > kinematika); po fázích ji uvádí řádek každé fáze
    level: runs.some((r) => r.reached && r.mode !== mode0.mode) ? { level: runs.some((r) => r.reached && r.mode === "quasistatic") || mode0.mode === "quasistatic" ? "quasistatic" : mode0.mode } : levelOf(mode0),
    ...(undetermined.length ? { undetermined } : {}),
    ...(runs.length ? { phases: runs, events } : {}),
    ...(starts.length ? { starts } : {}),
    ...(start0.length ? { start0 } : {}),
    ...(unguided.size ? { unguided: [...unguided].map(([comp, u]) => ({ comp, ...u })) } : {}),
  };
}
/** tolerance posuvu v rovině [mm] / natočení [°] nevedeného dílu mezi kroky */
const UNGUIDED_EPS = 0.01;
/** nejdelší hledání úvratí mezi kroky [ms] */
const TURN_MS = 4000;
/** mez skoku výchozí polohy studie proti dokumentu (mm / °) – menší rozdíl je zaokrouhlení řešiče */
export const START0_EPS = 0.01;

/** Sestava s polohami komponent z kroku studie (zobrazení, kolize, export); `springs` = délky pružin v kroku. */
export function poseDoc(doc: CadDoc, place: Record<string, Placement>, springs?: Record<string, Pick<SpringStep, "length" | "offset"> & { seat?: number }> | null): CadDoc {
  return {
    ...doc,
    components: (doc.components ?? []).map((c) => {
      const p = place[c.id] ? { ...c, placement: place[c.id] } : c;
      const sp = springs?.[c.id];
      return sp && p.spring ? { ...p, spring: { ...p.spring, length: sp.length, offset: sp.offset, ...(sp.seat !== undefined ? { seat: sp.seat } : {}) } } : p;
    }),
  };
}

/** číslo do CSV (středník, desetinná čárka pro Excel) */
const num = (v: number, d = 4) => (Math.round(v * 10 ** d) / 10 ** d || 0).toString().replace(".", ",");
/** číslo do protokolu a popisu motoru: desetinná tečka v EN, čárka v CS / DE (souhrn dynamiky motion-dynamic-report.ts stejně) */
const txt = (v: number, d = 4) => {
  const s = (Math.round(v * 10 ** d) / 10 ** d || 0).toString();
  return getLang() === "en" ? s : s.replace(".", ",");
};

/**
 * Popis motoru: „lineární motor · ZDVIH „Deska A“ → „Rám“ · hodnota vazby 57,5 → 27,15 mm ↓ zdvih 30,35 mm · 15,175 mm/s · 2 s“ –
 * vždy začátek, konec (nebo výslovně „bez koncové hodnoty“), zdvih, směr a význam hodnot (hodnota vazby × posuv / natočení od
 * výchozí polohy); cad/motor-model.ts `motorMeaningText`. `duration` = délka studie (výchozí ze studie dokumentu).
 */
export function motorText(mo: MotionMotor, doc: CadDoc, duration = doc.motion?.duration ?? defaultStudy().duration): string {
  const m = doc.mates?.find((x) => x.id === mo.mate);
  const comp = (id?: string) => doc.components?.find((c) => c.id === id)?.name ?? "?";
  // motor fáze (vlna 22, bod 3): začne s fází – jmenovat ji
  const ph = mo.phase ? doc.motion?.phases?.find((p) => p.id === mo.phase) : undefined;
  const phase = mo.phase ? tr(" · začne s fází „{0}“", ph?.name ?? "?") : "";
  return `${mo.kind === "rotary" ? tr("rotační motor") : tr("lineární motor")} · ${m ? `${m.name ?? tr(MATE_LABEL[m.type])} „${comp(m.a.compId)}“ → „${comp(m.b.compId)}“` : tr("(vazba chybí)")} · ${motorMeaningText(mo, motorIsAbsolute(mo, m), duration)}${phase}`;
}

/**
 * Upozornění k motorům výsledku (⚠ s kódem – cad/motor-model.ts `motorNotes`): začátek jiný než aktuální hodnota vazby, motor
 * s rozsahem × rychlostí nedojede, mezera vazby pod nulou bez kontroly kolizí. Protokol je vypíše jako záznamy s kódem, panel
 * a `window.mcad.motion().summary` jako řádky souhrnu.
 */
export function motionMotorNotes(res: MotionResult, doc: CadDoc): MotorNote[] {
  const mates = res.mates ?? doc.mates ?? [];
  const duration = doc.motion?.duration ?? res.steps[res.steps.length - 1]?.t ?? 0;
  // dynamika: díly bez opory ve směru gravitace nejdřív (vlna 27 – w27hlaseni31/unsupported.ts)
  return [...dynQualityNotes(res), ...unsupportedNotes(res, doc), ...motorNotes({ motors: res.motors, duration, collisions: res.collisionsChecked }, mates, (m) => m.name ?? tr(MATE_LABEL[m.type]), res.motorInfo)];
}

/** Tabulka studie jako CSV (středník, desetinná čárka, BOM pro Excel): krok, čas, motory, poloha a natočení komponent, stopa, kolize. */
export function motionCsv(res: MotionResult, doc: CadDoc): string {
  const esc = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const head = [tr("Krok"), tr("Čas [s]"), ...res.motors.map((mo, i) => `${tr("Motor {0}", i + 1)} [${mo.kind === "rotary" ? "°" : "mm"}]`)];
  // sloupce podle instance (stejné názvy „název #k“ / „název [přezdívka]“ – jinak by se sloupce nedaly rozlišit)
  const key = (id: string, fallback: string) => (doc.components?.some((c) => c.id === id) ? instanceKey(doc, id) : fallback);
  for (const c of res.comps) head.push(...["X", "Y", "Z", "RX", "RY", "RZ"].map((a) => `${key(c.id, c.name)} ${a}`));
  const hasTrace = res.steps.some((s) => s.trace);
  if (hasTrace) head.push(tr("Stopa X"), tr("Stopa Y"), tr("Stopa Z"));
  if (res.collisionsChecked) head.push(tr("Kolize"));
  head.push(tr("Nesplněné vazby"));
  // pružiny na konci řádku (dřívější sloupce zůstávají na svých místech): délka a síla
  const springIds = [...new Set(res.steps.flatMap((s) => Object.keys(s.springs ?? {})))];
  for (const id of springIds) head.push(`${key(id, id)} L [mm]`, `${key(id, id)} F [N]`);
  const clrHead = clearanceCsvHead(res, doc); // vůle sledovaných dvojic na konci řádku (vlna 22, bod 6)
  head.push(...clrHead);
  const procHead = processCsvHead(res, doc); // procesní vrstva: stav výrobku a odebraný objem (vlna 22, bod 4)
  head.push(...procHead);
  const lines = res.steps.map((s, k) => {
    const row = [String(s.i), num(s.t, 6), ...s.motors.map((v) => num(v, 6))];
    for (const c of res.comps) {
      const p = s.place[c.id];
      row.push(...(p ? [...p.position, ...p.rotation].map((v) => num(v, 6)) : ["", "", "", "", "", ""]));
    }
    if (hasTrace) row.push(...(s.trace ? s.trace.map((v) => num(v, 6)) : ["", "", ""]));
    // dynamika kontroluje kolize jen v každém k-tém snímku – ostatní „nekontrolováno“ (prázdná buňka = bez kolize)
    if (res.collisionsChecked) row.push(clashCsvCell(doc, s)); // dvojice s instancí a třídou (clash-report.ts)
    row.push(String(s.conflicts.length));
    for (const id of springIds) {
      const sp = s.springs?.[id];
      row.push(sp ? num(sp.length, 6) : "", sp?.force !== undefined ? num(sp.force, 3) : "");
    }
    if (clrHead.length) row.push(...clearanceCsvCells(res, s.i));
    if (procHead.length) row.push(...processCsvCells(res, k));
    return row.map(esc).join(";");
  });
  // B111 / AS-527: kolize a změřená minima vůle mezi kroky dostanou řádek ve skutečném čase události.
  const { clearance, between } = clearanceOf(res);
  const hits = res.collisionsChecked ? between ?? [] : [];
  const events = hits.map((h) => {
    const cell = clashCsvCell(doc, { i: h.pos, t: h.t, motors: h.motors, clashes: h.clashes });
    const clash = tr("{0} – mezi kroky {1} a {2} (spojitá kontrola)", cell || `${leafLabel(doc, [h.a])} × ${leafLabel(doc, [h.b])}`, h.k0, h.k1);
    return { pos: h.pos, t: h.t, motors: h.motors, clash, clear: Array<string>(clrHead.length).fill("") };
  });
  for (const [i, pair] of (clearance?.pairs ?? []).slice(0, clrHead.length).entries()) {
    const m = pair.min;
    if (!m?.between || !m.exact) continue;
    const samePose = events.filter((e) => Math.abs(e.pos - m.pos) < 1e-9 && Math.abs(e.t - m.t) < 1e-9);
    if (samePose.length) {
      for (const e of samePose) e.clear[i] = num(m.d, 6);
      continue;
    }
    const clear = Array<string>(clrHead.length).fill("");
    clear[i] = num(m.d, 6);
    events.push({ pos: m.pos, t: m.t, motors: m.motors, clash: tr("nekontrolováno"), clear });
  }
  const ev = events.map((e) => {
    const row = [num(e.pos, 6), num(e.t, 6), ...res.motors.map((_, j) => (e.motors[j] !== undefined ? num(e.motors[j], 6) : ""))];
    for (let k = 0; k < res.comps.length * 6; k++) row.push("");
    if (hasTrace) row.push("", "", "");
    if (res.collisionsChecked) row.push(e.clash);
    row.push("");
    for (let k = 0; k < springIds.length * 2; k++) row.push("");
    row.push(...e.clear);
    for (let k = 0; k < procHead.length; k++) row.push("");
    return { t: e.t, line: row.map(esc).join(";") };
  });
  const all = [...res.steps.map((s, k) => ({ t: s.t, line: lines[k] })), ...ev].sort((a, b) => a.t - b.t).map((x) => x.line);
  return "﻿" + [head.map(esc).join(";"), ...all].join("\r\n") + "\r\n";
}

/** pod tímto úhlem [°] se komponenta za natáčenou nepovažuje (šum řešiče je řádově 1e-12°) */
export const ROT_EPS_DEG = 1e-4;
/**
 * Úhel [°] mezi dvěma natočeními zadanými Eulerovými úhly XYZ (jako `Placement.rotation`): 2·asin(‖R₁ − R₂‖_F / 2√2) – přesné i pro
 * malé úhly a nezávislé na zápisu (180 0 0 = −180 0 0 = 0 180 180).
 */
export function rotationAngleDeg(a: Vec3, b: Vec3): number {
  const A = rotMatrix(a);
  const B = rotMatrix(b);
  let f = 0;
  for (let i = 0; i < 9; i++) f += (A[i] - B[i]) ** 2;
  return (2 * Math.asin(Math.min(1, Math.sqrt(f) / (2 * Math.SQRT2))) * 180) / Math.PI;
}

/** Souhrn výsledku do protokolu: kroky, rozsah pohybu komponent, kolize, nesplněné vazby. */
/**
 * `o.collisionLines`: řádky kolizí podle tříd (clash-thread.ts, asm-agent-kin.ts) místo řádku „první kolize“; `o.notes: false` =
 * bez řádků upozornění k motorům (protokol textových příkazů je vypíše jako záznamy s kódem – ne dvakrát)
 */
/** „1 krok“ · „2–4 kroky“ · „5 kroků“ (vlna 22, bod 15 – dřív „4 kroků“) */
export function stepsWord(n: number): string {
  const a = Math.abs(n);
  return a === 1 ? tr("{0} krok", n) : a >= 2 && a <= 4 ? tr("{0} kroky", n) : tr("{0} kroků", n);
}

/**
 * Souhrnný řádek o vazbách studie a jeho kód (Q26-11): ⚠ řádek dřív neměl kód (v protokolu `msg.warn`, přísný režim STOP bez
 * možnosti výjimky, hlášení bez textu). „Vazby splněny“ jen tam, kde vazby polohu určují: díl volný v mezi = ⚠, ne výsledek.
 */
function constraintLine(res: MotionResult, doc: CadDoc): { text: string; code?: "motion.conflict-steps" | "motion.undetermined" | "motion.start-jump" | "motion.step-coarse" } {
  const nm = (id: string) => doc.components?.find((c) => c.id === id)?.name ?? id;
  if (res.conflictSteps) return { code: "motion.conflict-steps", text: tr("⚠ nesplněné vazby v {0} krocích (mechanismus se zasekl nebo motor překročil meze)", res.conflictSteps) };
  if (dynCoarse(res)) return { code: "motion.step-coarse", text: tr("⚠ výsledek dynamiky NEPLATÍ – krok výpočtu je na tuto rychlost příliš hrubý (motion.step-coarse)") };
  if (res.undetermined?.length || res.unguided?.length)
    return { code: "motion.undetermined", text: tr("⚠ vazby splněny ve všech krocích, ale polohu {0} neurčují – zobrazená poloha není fyzikální výsledek (motion.undetermined)", [...new Set([...(res.undetermined ?? []), ...(res.unguided ?? [])].map((u) => `„${nm(u.comp)}“`))].join(", ")) };
  // krok 0 jinde než sestava: vazby výsledku splněné jsou, ale pro jinou výchozí polohu, než ukazuje sestava (kolo 6)
  if (res.start0?.length) return { code: "motion.start-jump", text: tr("⚠ vazby splněny ve všech krocích, ale krok 0 je jinde než poloha v sestavě ({0}) – motion.start-jump", res.start0.map((u) => `„${nm(u.comp)}“`).join(", ")) };
  return { text: tr("Vazby splněny ve všech krocích") };
}
/** Q26-11: kódy řádků ⚠ souhrnu studie (přesný text řádku → kód) – souhrn vazeb a řádky ` ⚠ motion.conflict …` */
export function motionSummaryLineCodes(res: MotionResult, doc: CadDoc): Record<string, string> {
  const out: Record<string, string> = {};
  const c = constraintLine(res, doc);
  if (c.code) out[c.text] = c.code;
  for (const x of motionIssues(res, doc).slice(0, 4)) out[` ⚠ ${x.code} ${x.text}`] = x.code;
  return out;
}

/** „v 1 kroku“ / „v 4 krocích“ (6. pád; dřív „v 1 krocích“ v řádku stavu, kolo 7) – EN „in 1 step“ / „in 4 steps“ */
export function inStepsWord(n: number): string {
  return Math.abs(n) === 1 ? tr("v {0} kroku", n) : tr("v {0} krocích", n);
}

export function motionSummary(res: MotionResult, doc: CadDoc, o: { collisionLines?: string[]; notes?: boolean; detail?: boolean; head?: boolean } = {}): string[] {
  const out: string[] = [];
  const last = res.steps[res.steps.length - 1];
  const first = res.steps[0];
  // hlavička jen jednou: volající, který už vypsal definici studie („Pohybová studie: motorů N · kroků N · T s“), ji vypne (bod 15)
  if (o.head !== false) out.push(tr("Pohybová studie: {0} · {1} s · motory: {2}", stepsWord(res.steps.length - 1), txt(last?.t ?? 0, 3), res.motors.map((m) => motorText(m, doc)).join("; ")));
  // úroveň simulace v každém protokolu studie (vlna 22, bod 2): kinematika × kvazistatika × dynamika
  if (res.level) out.push(levelLine(res.level));
  // fáze (vlna 22, bod 3): rozsah kroků, začátek, režim a nesplněné vazby po fázích
  if (res.phases?.length) out.push(...phaseLines(res.phases, doc, { motors: res.motors, phases: doc.motion?.phases }, (i) => res.steps[i]?.t ?? 0).map((l) => ` ${l}`));
  // výchozí výstup = jeden řádek na tuhou skupinu (vlna 22, bod 15); po dílech jen na vyžádání (`pohyb detail`)
  if (first && last && !o.detail) {
    const nm = (id: string) => doc.components?.find((c) => c.id === id)?.name ?? res.comps.find((c) => c.id === id)?.name ?? id;
    out.push(...groupLines(rigidMotionGroups(res, doc), nm));
  }
  if (first && last && o.detail)
    for (const c of res.comps) {
      const pts = res.steps.map((s) => s.place[c.id]?.position).filter((p): p is Vec3 => !!p);
      if (!pts.length) continue;
      const span = [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k])));
      // natočení vůči VÝCHOZÍMU stavu (krok 0, jinak poloha v dokumentu) jako úhel mezi maticemi – Eulerovy úhly ±180° (otočení 180 0 0)
      // jsou tatáž poloha, porovnání po složkách by hlásilo „natáčí se“ i u čistého posuvu (B11)
      const init = first.place[c.id]?.rotation ?? doc.components?.find((x) => x.id === c.id)?.placement.rotation;
      const turn = init ? Math.max(0, ...res.steps.map((s) => (s.place[c.id] ? rotationAngleDeg(init, s.place[c.id].rotation) : 0))) : 0;
      const rot = turn > ROT_EPS_DEG;
      if (span.every((v) => v < 1e-6) && !rot) continue;
      out.push(tr(" {0}: rozsah pohybu X {1} · Y {2} · Z {3} mm{4} · konec {5}", c.name, txt(span[0], 3), txt(span[1], 3), txt(span[2], 3), rot ? `${tr(" · natáčí se")} ${txt(turn, 3)}°` : "", `[${last.place[c.id].position.map((v) => txt(v, 3)).join("; ")}]`));
    }
  if (res.collisionsChecked && o.collisionLines) out.push(...o.collisionLines);
  // bez řádků od volajícího (panel pohybu): kolize podle tříd z výsledku (dvojice zařazené při výpočtu – clash-motion.ts)
  else if (res.collisionsChecked) out.push(...motionClashSummary(res, doc, { every: (res as { dynamic?: { clashEvery?: number } }).dynamic?.clashEvery }).lines);
  // „Vazby splněny“ jen tam, kde vazby polohu určují: díl volný v mezi (kinematika ho nechává, kde byl) = ⚠, ne výsledek (bod 2)
  const nm = (id: string) => doc.components?.find((c) => c.id === id)?.name ?? id;
  out.push(...clearanceSummaryLines(res, doc)); // vůle sledovaných dvojic (vlna 22, bod 6 – clearance-report.ts)
  out.push(constraintLine(res, doc).text);
  if (res.steps.some((s) => s.springs)) out.push(...springMotionLines(doc, res.steps).map((l) => ` ${l}`)); // pružiny: délka, síla, doraz
  const issues = motionIssues(res, doc);
  for (const x of issues.slice(0, 4)) out.push(` ⚠ ${x.code} ${x.text}`);
  if (issues.length > 4) out.push(tr(" … a další úseky s nesplněnými vazbami: {0}", issues.length - 4));
  // motor na mezi, neřešitelné kroky, vazbami neurčená poloha (body 2 a 8) – protokol textových příkazů je vypíše jako záznamy s kódem
  if (o.notes !== false) for (const x of motionFindings(res, doc)) out.push(` ⚠ ${x.code} ${x.text}`);
  if (o.notes !== false) for (const x of motionMotorNotes(res, doc)) out.push(` ⚠ ${x.code} ${x.text}`);
  return out;
}

/** Nález studie s kódem (vlna 22, body 2 a 8): motor na mezi, neřešitelné kroky, vazbami neurčená poloha. */
export type MotionFinding = { code: "motion.motor-limit" | "motion.invalid" | "motion.undetermined" | "motion.phase-unreached" | "motion.start-jump"; args: string[]; text: string; steps?: [number, number]; /** ZV28-06: díly, drhnoucí dvojice a příkaz opravy */ jam?: Jam };

/** název vazby motoru `mi` (pořadí ve výsledku) pro text nálezu */
function motorMateName(res: MotionResult, doc: CadDoc, mi: number): string {
  const id = res.motors[mi]?.mate;
  const m = (res.mates ?? doc.mates ?? []).find((x) => x.id === id);
  return m ? (m.name ?? tr(MATE_LABEL[m.type])) : "?";
}

/**
 * Nejzazší hodnota, kterou motor `mi` žádal v úseku zastavení s0…s1 (ve směru, kterým ho mez zastavila), když leží mimo první a
 * poslední žádanou hodnotu úseku – profil, který za mezí dojel a couvl (zpětný zdvih), jinak null. Snímky úseku + profil motoru
 * mezi snímky (motor bez fáze; začátek motoru fáze výsledek nenese – jen snímky).
 */
function farthestWanted(res: MotionResult, mi: number, s0: MotionStep, s1: MotionStep): number | null {
  const reached = s0.reached?.[mi];
  if (reached === undefined || !Number.isFinite(reached)) return null;
  const dir = Math.sign(s0.motors[mi] - reached);
  if (!dir) return null;
  const vals = res.steps.filter((s) => s.i >= s0.i && s.i <= s1.i).map((s) => s.motors[mi]);
  const mo = res.motors[mi];
  const D = res.steps[res.steps.length - 1]?.t ?? 0;
  if (mo && !mo.phase && D > 0 && s1.t > s0.t) {
    const p = motorKeys(mo, D);
    for (const k of p.keys) if (k.t >= s0.t && k.t <= s1.t) vals.push(k.v);
    for (let j = 0; j <= 200; j++) vals.push(profileAt(p, s0.t + ((s1.t - s0.t) * j) / 200));
  }
  const far = dir > 0 ? Math.max(...vals) : Math.min(...vals);
  const tol = 1e-3;
  return Math.abs(far - s0.motors[mi]) > tol && Math.abs(far - s1.motors[mi]) > tol ? far : null;
}

/** nejvýš tolik odchylek v souhrnném řádku (všechny vypíše `pohyb krok N`) */
const DEV_SUMMARY = 3;

/**
 * Nálezy studie: ⚠ `motion.motor-limit` (motor stojí na mezi – úsek kroků, žádaná × dosažená hodnota, co brání, příčina), ⚠
 * `motion.invalid` (neřešitelné kroky – zobrazena poslední platná poloha, konfliktní vazby s odchylkami, příčina) a ⚠
 * `motion.undetermined` (díl volný v mezi – vazby jeho polohu neurčují). Jeden řádek na souvislý úsek kroků se stejným stavem;
 * odchylky souhrnně (nejvýš tři), všechny vypíše `pohyb krok N`.
 */
export function motionFindings(res: MotionResult, doc: CadDoc): MotionFinding[] {
  const out: MotionFinding[] = [];
  const unitOf = (i: number) => (res.motors[i]?.kind === "rotary" ? "°" : " mm");
  const sec = (v: number) => String(Math.round(v * 1000) / 1000 || 0);
  const span = (a: MotionStep, b: MotionStep) => (a.i === b.i ? `${a.i} (t = ${sec(a.t)} s)` : `${a.i}–${b.i} (t = ${sec(a.t)}–${sec(b.t)} s)`);
  const key = (s: MotionStep) => (s.status ? `${s.status}|${s.cause}|${[...s.conflicts].sort().join(",")}` : "");
  let i = 0;
  while (i < res.steps.length) {
    const s0 = res.steps[i];
    if (!s0.status) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < res.steps.length && key(res.steps[j + 1]) === key(s0)) j++;
    const s1 = res.steps[j];
    const devs = s0.devs ?? [];
    const other = devs.filter((d) => d.motor === undefined);
    const list = (ds: typeof devs) => (ds.length ? ds.slice(0, DEV_SUMMARY).map(devText).join("; ") + (ds.length > DEV_SUMMARY ? tr(" … a další {0} (pohyb krok {1})", ds.length - DEV_SUMMARY, s0.i) : "") : tr("(nezjištěno)"));
    const when = span(s0, s1);
    if (s0.status === "stopped") {
      const k = res.motors.findIndex((_m, mi) => s0.reached && Math.abs(s0.reached[mi] - s0.motors[mi]) > 1e-3);
      const mi = k >= 0 ? k : 0;
      const far = farthestWanted(res, mi, s0, s1);
      const want =
        (s0.motors[mi] === s1.motors[mi] ? `${txt(s0.motors[mi], 3)}${unitOf(mi)}` : `${txt(s0.motors[mi], 3)} → ${txt(s1.motors[mi], 3)}${unitOf(mi)}`) +
        // profil, který v úseku zastavení dojel dál a couvl (zpětný zdvih): nejzazší žádaná hodnota, ne jen první a poslední (oponent kola 6)
        (far !== null ? tr(" (nejdál {0})", `${txt(far, 3)}${unitOf(mi)}`) : "");
      const got = `${txt(s0.reached?.[mi] ?? NaN, 3)}${unitOf(mi)}`;
      // brání jiný motor (tentýž stupeň volnosti – jeho odchylka je v kroku): jméno motoru místo „(nezjištěno)“ (bod 10 – kolo 6)
      const rivals = other.length ? [] : devs.filter((d) => d.motor !== undefined && d.motor !== mi);
      // konec vedení samotné vazby motoru (Dráha po hraně, Drážka): jmenovat ho, ne „(nezjištěno)“ (QA3-U137)
      const own = (res.mates ?? doc.mates ?? []).find((x) => x.id === res.motors[mi]?.mate);
      const guideEnd = !other.length && !rivals.length && (own?.type === "path" || own?.type === "slot") ? (own.type === "path" ? tr("konec dráhy „{0}“ – motor dojel na konec zvolené hrany / křivky (dosažitelný posuv {1})", motorMateName(res, doc, mi), got) : tr("konec drážky „{0}“ – čep dojel na konec vedení (dosažitelný posuv {1})", motorMateName(res, doc, mi), got)) : null;
      const blockers = rivals.length ? rivals.slice(0, DEV_SUMMARY).map((d) => tr("motor {0} ({1}) – tentýž stupeň volnosti", d.motor! + 1, motorMateName(res, doc, d.motor!))).join("; ") : (guideEnd ?? list(other));
      const args = [String(mi + 1), when, blockers];
      out.push({
        code: "motion.motor-limit",
        args,
        steps: [s0.i, s1.i],
        // QA3-U136: dva motory na tomtéž stupni volnosti – poloha je kompromis obou požadavků (nejmenší čtverce), ne zastavení na mezi
        text: rivals.length
          ? oneStep(tr("motor {0} je v rozporu s jiným motorem v krocích {1}: žádáno {2}, dosaženo {3} – rozpor: {4}; příčina: dva motory žádají tentýž stupeň volnosti různě – poloha dílů je KOMPROMIS obou požadavků (žádný motor nedosáhne své hodnoty), ne zastavení na mezi; motory dejte na různé stupně volnosti, rozdělte jim časová okna, nebo nastavte na mezi chyba (neplatné kroky)", mi + 1, when, want, got, blockers))
          : oneStep(tr("motor {0} stojí na mezi v krocích {1}: žádáno {2}, dosaženo {3} – brání: {4}; příčina: motor žádá hodnotu, kterou tvrdé podmínky (meze, dorazy, pevné vazby) nedovolí – díly stojí v poslední dosažitelné poloze (motor na mezi: stop; neplatné kroky místo zastavení: pohyb motor … na mezi chyba)", mi + 1, when, want, got, blockers)),
      });
    } else {
      const shows = s0.shows ?? 0;
      const cause =
        s0.cause === "mates"
          ? tr("vazby si odporují i bez motoru – opravte nebo potlačte některou z nich (sestava vazba N potlačit | hodnota)")
          : tr("motor žádá hodnotu, kterou tvrdé podmínky nedovolí (motor na mezi: chyba; zastavení motoru: pohyb motor … na mezi stop)");
      out.push({
        code: "motion.invalid",
        args: [when, String(shows), list(devs)],
        steps: [s0.i, s1.i],
        text: tr("neřešitelné kroky {0} – zobrazena poslední platná poloha (krok {1}), žádný kompromis; konflikt: {2}; příčina: {3}", when, shows, list(devs), cause),
      });
    }
    const jam = jamAt(res, doc, s0);
    const own = out[out.length - 1];
    if (jam) Object.assign(own, { jam, text: own.text + jamText(jam) });
    i = j + 1;
  }
  const mates = res.mates ?? doc.mates ?? [];
  const nm = (id: string) => doc.components?.find((c) => c.id === id)?.name ?? id;
  const quasi = res.level?.level === "quasistatic";
  for (const u of res.undetermined ?? []) {
    const lim = u.mates
      .map((id) => mates.find((m) => m.id === id))
      .filter((m): m is Mate => !!m)
      .map((m) => {
        const no = mates.indexOf(m) + 1;
        const b = `⟨${m.min !== undefined ? txt(m.min, 3) : "−∞"}; ${m.max !== undefined ? txt(m.max, 3) : "∞"}⟩`;
        return tr("„{0}“ {1} (vazba {2})", m.name ?? tr(MATE_LABEL[m.type]), m.type === "slot" ? "" : b, no).replace("  ", " ");
      });
    const firstNo = (mates.findIndex((m) => m.id === u.mates[0]) + 1) || 1;
    const tail = quasi
      ? tr("bez pružiny a bez preferované strany zůstává, kde byla – sestava vazba {0} preferovat min|max", firstNo)
      : u.springs.length
        ? tr("kinematika ji nechává, kde byla (posune ji jen doraz meze) – pružina „{0}“ by ji tlačila: fyzikální poloha = pohyb kvazistatika (nebo sestava vazba {1} preferovat min|max)", u.springs[0], firstNo)
        : tr("kinematika ji nechává, kde byla (posune ji jen doraz meze), a výsledek závisí na předchozím pohybu – sestava vazba {0} preferovat min|max, nebo pružina a pohyb kvazistatika", firstNo);
    out.push({ code: "motion.undetermined", args: [nm(u.comp), lim.join(", ")], text: tr("poloha „{0}“ není vazbami určena (volná v mezi {1}) – {2}", nm(u.comp), lim.join(", "), tail) });
  }
  // nevedený díl, který moment pružiny posouval v rovině / natáčel: poloha drží nejmenší změnu – ne fyzikální výsledek (kolo 6)
  for (const u of res.unguided ?? []) {
    const when = u.steps[0] === u.steps[1] ? String(u.steps[0]) : `${u.steps[0]}–${u.steps[1]}`;
    const by = u.springs.length ? tr("moment pružiny „{0}“", u.springs[0]) : tr("rovnováha měkkých členů");
    out.push({
      code: "motion.undetermined",
      args: [nm(u.comp), when],
      steps: u.steps,
      text: oneStep(tr("díl „{0}“ není veden – {1} ho v krocích {2} posouval v rovině / natáčel (až {3} mm · {4}°); posuv v rovině a natočení vazby neurčují, poloha drží nejmenší změnu od předchozího kroku a v těchto směrech není fyzikální – přidejte vedení (souosost, zarovnání, drážka)", nm(u.comp), by, when, txt(u.d, 3), txt(u.deg, 3))),
    });
  }
  // fáze, které nenastaly, a motory, které začaly později se skokem (vlna 22, bod 3)
  if (res.phases?.length) for (const f of phaseFindings(res.phases, doc, { motors: res.motors, phases: doc.motion?.phases })) out.push(f);
  for (const x of res.starts ?? []) {
    const mo = res.motors[x.motor];
    const u = (v: number) => `${motorNum(v)}${mo?.kind === "rotary" ? "°" : " mm"}`;
    out.push({
      code: "motion.start-jump",
      args: [String(x.motor + 1), u(x.from), u(x.value)],
      steps: [x.step, x.step],
      text: tr("motor {0} začíná v {1} s (krok {2}) na {3}, vazba je v tu chvíli na {4} – díl přeskočí o {5}; začátek motoru nastavte na hodnotu v okamžiku začátku", x.motor + 1, motorNum(x.t, 3), x.step, u(x.from), u(x.value), u(Math.abs(x.value - x.from))),
    });
  }
  // krok 0 jinde než sestava: díl na začátku studie „přeskočí“ – výsledek nezačíná v poloze, kterou uživatel vidí (kolo 6)
  if (res.start0?.length) {
    const what = res.start0
      .slice(0, DEV_SUMMARY)
      .map((x) => `„${nm(x.comp)}“ ${x.d > START0_EPS ? `${txt(x.d, 3)} mm` : ""}${x.d > START0_EPS && x.deg > START0_EPS ? " · " : ""}${x.deg > START0_EPS ? `${txt(x.deg, 3)}°` : ""}`)
      .join(", ");
    const pref = mates.filter((m) => m.prefer && isLimitMate(m) && res.start0!.some((x) => x.cause !== "springs" && x.cause !== "motor" && (x.comp === m.a.compId || x.comp === m.b.compId)));
    const why = res.start0.some((x) => x.cause === "motor")
      ? tr("motor začíná jinde než hodnota vazby v sestavě – dynamika startuje z rovnováhy pružin v okamžiku začátku motoru, ne z uložené polohy; bez skoku: začátek motoru = hodnota vazby v sestavě")
      : !pref.length && res.start0.some((x) => x.cause === "springs")
        ? tr("uložená poloha není v rovnováze pružin – kvazistatika začíná v rovnováze (díl se v kroku 0 posune); přechodový děj z uložené polohy počítá pohyb dynamika")
        : pref.length
      ? tr("výpočet drží preferovanou stranu meze „{0}“ ({1}), v sestavě ji přebila rovnováha pružiny / vazby – kinematika pružinou netlačí; fyzikální poloha = pohyb kvazistatika, jinak sestava vazba {2} preferovat ne", pref[0].name ?? tr(MATE_LABEL[pref[0].type]), pref[0].prefer!, mates.indexOf(pref[0]) + 1)
      : tr("vazby sestavy v uložené poloze nesplněné nebo neurčené – sestava (přepočet) a pak pohyb spustit");
    out.push({ code: "motion.start-jump", args: ["0", what, String(res.start0.length)], steps: [0, 0], text: tr("krok 0 se liší od polohy v sestavě: {0} – studie nezačíná v poloze, kterou sestava ukazuje; {1}", what, why) });
  }
  return out;
}

/**
 * Tuhé skupiny pohybu pro jeden souhrnný řádek studie (zkouška 959, B6: „36 komp. 50 mm · 1 komp. 20 mm · 33 stojí“
 * místo rozsahu každé komponenty): komponenty s neměnnou vzájemnou polohou (cad/motion-groups.ts – tolerance, ne zaokrouhlení)
 * a bez natočení tvoří skupinu; `travel` = největší vzdálenost od výchozí polohy. Natáčející se komponenty se počítají zvlášť
 * (`rotating`). Skupiny podle počtu komponent sestupně, pak podle zdvihu.
 */
export function motionGroups(res: MotionResult, doc?: CadDoc): { moving: { n: number; travel: number }[]; still: number; rotating: number } {
  // tuhé skupiny s tolerancí (cad/motion-groups.ts) místo zaokrouhleného posunutí – jedna skupina se už nerozpadne na „58 + 1“
  const g = rigidMotionGroups(res, doc);
  const rot = g.moving.filter((x) => x.turn > ROT_EPS_DEG);
  const moving = g.moving.filter((x) => x.turn <= ROT_EPS_DEG).map((x) => ({ n: x.n, travel: x.travel }));
  return { moving, still: g.still.length, rotating: rot.reduce((s2, x) => s2 + x.n, 0) };
}

/** Popis vazby pro hlášení (uvnitř uvozovek klíče): „Mez vzdálenosti Stírací deska → Kotevní deska“; motor: „motor 1: Vzdálenost …“. */
function mateLabel(id: string, res: MotionResult, doc: CadDoc): string {
  const mates = res.mates ?? doc.mates ?? [];
  const nm = (cid: string) => doc.components?.find((c) => c.id === cid)?.name ?? cid;
  const label = (m: Mate) => `${m.name ?? tr(MATE_LABEL[m.type])} ${nm(m.a.compId)} → ${nm(m.b.compId)}`;
  if (id.startsWith("motor:")) {
    const k = res.motors.findIndex((m) => m.id === id.slice(6));
    const m = mates.find((x) => x.id === res.motors[k]?.mate);
    return tr("motor {0}", k + 1) + (m ? `: ${label(m)}` : "");
  }
  if (id.startsWith("spring:")) {
    const c = doc.components?.find((x) => x.id === id.slice(7));
    return tr("doraz pružiny „{0}“ (délka na doraz Ln)", c?.name ?? id.slice(7));
  }
  const m = mates.find((x) => x.id === id);
  return m ? label(m) : id;
}

/**
 * Nesplněné vazby po krocích pro protokol: ⚠ `motion.conflict` (viz `MotionIssue`) – jeden záznam na vazbu a souvislý úsek kroků,
 * v pořadí prvního kroku a pak pořadí vazby v dokumentu (motory za vazbami). Nezávisí na id vazeb (náhodná `uid()`), takže stejný
 * skript dá vždy stejný protokol. Prázdné, když jsou vazby splněné ve všech krocích.
 */
export function motionIssues(res: MotionResult, doc: CadDoc): MotionIssue[] {
  const mates = res.mates ?? doc.mates ?? [];
  const order = new Map<string, number>(mates.map((m, i) => [m.id, i]));
  res.motors.forEach((m, i) => order.set(`motor:${m.id}`, mates.length + i));
  const rank = (id: string) => order.get(id) ?? Number.MAX_SAFE_INTEGER;
  const byRank = (a: string, b: string) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0);
  const out: MotionIssue[] = [];
  let open = new Map<string, MotionIssue>();
  for (const s of res.steps) {
    const next = new Map<string, MotionIssue>();
    for (const id of [...new Set(s.conflicts)].sort(byRank)) {
      const cur = open.get(id);
      if (cur && cur.steps[1] === s.i - 1) {
        cur.steps[1] = s.i;
        cur.t[1] = s.t;
        next.set(id, cur);
        continue;
      }
      const x: MotionIssue = { code: "motion.conflict", level: "warn", step: s.i, steps: [s.i, s.i], t: [s.t, s.t], mate: id, args: ["", ""], text: "" };
      out.push(x);
      next.set(id, x);
    }
    open = next;
  }
  // čísla v argumentech s tečkou (gramatika protokolu, stejné ve všech jazycích); lokalizovaný je jen název druhu vazby a klíč
  const sec = (v: number) => String(Math.round(v * 1000) / 1000 || 0);
  for (const x of out) {
    const when = x.steps[0] === x.steps[1] ? `${x.steps[0]} (t = ${sec(x.t[0])} s)` : `${x.steps[0]}–${x.steps[1]} (t = ${sec(x.t[0])}–${sec(x.t[1])} s)`;
    x.args = [mateLabel(x.mate, res, doc), when];
    x.text = tr("pohyb porušuje vazbu „{0}“ v kroku {1}", x.args[0], x.args[1]);
  }
  return out;
}
