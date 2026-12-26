"use client";

/**
 * Pohybová studie › Vůle a spojitost kontroly (vlna 22, bod 6 zprávy majitele – „Bez kolizí“ není kontrola provozní vůle).
 *
 *  - `ClearanceSettings`: kontrola kolizí i mezi kroky (spojitě) × jen v krocích (diskrétně), sledované dvojice komponent nebo
 *    „pohyblivé vůči ostatním“, limit nedostatečné vůle – mění `doc.motion.clearance` (cad/types.ts `MotionClearance`) stejně
 *    jako text `pohyb vůle …` / `pohyb kolize spojitě|diskrétně` (cad/agent-clearance.ts);
 *  - `ClearanceResult`: jak se kolize kontrolovaly (štítek spojitě / částečně / diskrétně – nikdy „bez kolizí“), nejmenší vůle
 *    s dvojicí, krokem a místem, tlačítko „Na minimum“, graf vůle po krocích s limitem a ukazatelem kroku;
 *  - úsečka nejbližších bodů v aktuálním kroku pro 3D okno i softwarový náhled (`clearanceGap` → cad-app → `gap`).
 *
 * Výpočet a texty jsou společné s protokolem (cad/motion-clearance.ts, cad/clearance-report.ts) – panel nic nepočítá sám.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { fmt } from "@/cad/agent-asm";
import { leafLabel } from "@/cad/clash-report";
import { clearanceSummaryLines, gapAt, invalidMotionSteps, sweepLabel, sweepOf, type GapGfx } from "@/cad/clearance-report";
import { tr } from "@/cad/i18n";
import { guiAdvice } from "@/cad/gui-advice";
import type { MotionResult } from "@/cad/motion";
import { clearanceOf, clearancePoints, REFINE_AUTO, REFINE_BUDGET, REFINE_DEPTH, refineAuto, refineBudgetDefault } from "@/cad/motion-clearance";
import { betweenLabel, clashMid, jumpStep, minMid, type MidPose } from "@/cad/motion-goto";
import type { CadDoc, MotionClearance, MotionStudy } from "@/cad/types";
import { cn } from "@/lib/cn";
import { CadIcon } from "./cad-icons";
import { Num } from "./props";

/* ───────── úsečka vůle pro 3D okno (sdílený stav jako poloha kroku) ───────── */

let gap: GapGfx | null = null;
const subs = new Set<() => void>();
export const clearanceGap = {
  get: () => gap,
  set(g: GapGfx | null) {
    if (g === gap || (g && gap && g.d === gap.d && g.p1.every((v, i) => v === gap!.p1[i]) && g.p2.every((v, i) => v === gap!.p2[i]) && g.label === gap.label)) return;
    gap = g;
    subs.forEach((f) => f());
  },
  subscribe(f: () => void) {
    subs.add(f);
    return () => void subs.delete(f);
  },
};
/** úsečka nejbližších bodů sledované vůle v zobrazeném kroku (null = nic) */
export function useClearanceGap(): GapGfx | null {
  return useSyncExternalStore(clearanceGap.subscribe, clearanceGap.get, () => null);
}

const cap = "mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#4a5664]";

/**
 * Q-P1 (w24r4): mez zjemnění spojité kontroly v nastavení studie – hloubka půlení úseku a mezipolohy celkem. Mimo rozsah
 * nebo necelé číslo = upozornění u pole, hodnota se neuloží (žádná tichá oprava).
 * RES10-XD-SPOJITE (w24r11): výchozí je automatické zjemnění (zaškrtnuté „Zjemnění automaticky“ – podle meze posunu, do hloubky
 * 20 s časovým limitem); odškrtnutím se uloží pevná mez (hloubka 6 jako dřív) a ukážou se pole – uložená hodnota platí, i když
 * se rovná výchozí (jinak by se studie vrátila k automatice).
 */
function RefineLimits({ c, steps, set }: { c: MotionClearance; steps: number; set: (p: MotionClearance) => void }) {
  const [bad, setBad] = useState<string | null>(null);
  const defBudget = refineBudgetDefault(steps);
  const auto = refineAuto(c);
  const put = (key: "depth" | "budget", v: number) => {
    const r = key === "depth" ? REFINE_DEPTH : REFINE_BUDGET;
    if (!Number.isInteger(v) || v < r.min || v > r.max) {
      setBad(key === "depth" ? tr("Hloubka zjemnění: celé číslo {0} až {1}", r.min, r.max) : tr("Mezipolohy: celé číslo {0} až {1}", r.min, r.max));
      return;
    }
    setBad(null);
    set({ [key]: v });
  };
  return (
    <div data-refine-limits className="grid grid-cols-2 gap-1.5">
      <label className="col-span-2 flex items-center gap-2 text-[11.5px]" title={tr("úsek se dělí, dokud mez posunu dílů neprokáže, že mezi polohami nedojde k průniku – do hloubky {0}, nejvýš {1} mezipoloh a {2} s", REFINE_AUTO.depth, REFINE_AUTO.budget, REFINE_AUTO.ms / 1000)}>
        <input
          type="checkbox"
          data-refine-auto
          className="accent-[#E03930]"
          checked={auto}
          onChange={(e) => {
            setBad(null);
            set(e.target.checked ? { depth: undefined, budget: undefined } : { depth: REFINE_DEPTH.def });
          }}
        />
        {tr("Zjemnění automaticky (podle meze posunu, časový limit {0} s)", REFINE_AUTO.ms / 1000)}
      </label>
      {!auto && (
        <>
          <Num label={tr("Hloubka zjemnění")} value={c.depth ?? REFINE_DEPTH.def} step={1} min={REFINE_DEPTH.min} suffix="" hint={tr("půlení úseku mezi kroky: 6 = 1/64 kroku, 10 = 1/1024")} onChange={(v) => put("depth", v)} />
          <Num label={tr("Mezipolohy celkem")} value={c.budget ?? defBudget} step={16} min={REFINE_BUDGET.min} suffix="" hint={tr("rozpočet mezipoloh za studii (výchozí 4 × kroky, nejméně 64)")} onChange={(v) => put("budget", v)} />
        </>
      )}
      {bad && (
        <p data-refine-bad className="col-span-2 text-[10.5px] text-brand-600">
          ⚠ {bad}
        </p>
      )}
    </div>
  );
}

/** Nastavení vůle a spojitosti kontroly (pod volbou kolizí v panelu studie). */
export function ClearanceSettings({ doc, study, onStudy }: { doc: CadDoc; study: MotionStudy; onStudy: (s: Partial<MotionStudy>) => void }) {
  const c: MotionClearance = study.clearance ?? {};
  const comps = useMemo(() => doc.components ?? [], [doc.components]);
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const set = (p: MotionClearance) => {
    const next: MotionClearance = { ...c, ...p };
    if (next.refine !== false) delete next.refine;
    if (!next.pairs || (Array.isArray(next.pairs) && !next.pairs.length)) delete next.pairs;
    if (next.limit === undefined) delete next.limit;
    if (next.depth === undefined) delete next.depth;
    if (next.budget === undefined) delete next.budget;
    onStudy({ clearance: Object.keys(next).length ? next : undefined });
  };
  const pairs = Array.isArray(c.pairs) ? c.pairs : [];
  const name = (id: string) => leafLabel(doc, [id]);
  const ia = a || comps[0]?.id || "";
  const ib = b || comps.find((x) => x.id !== ia)?.id || "";
  const add = () => {
    if (!ia || !ib || ia === ib || pairs.some((p) => (p.a === ia && p.b === ib) || (p.a === ib && p.b === ia))) return;
    set({ pairs: [...pairs, { a: ia, b: ib }] });
  };
  return (
    <div data-clearance-settings className="space-y-1.5 rounded border border-[#e3e8ee] p-2">
      <p className={cap}>{tr("Vůle a spojitost kontroly")}</p>
      {study.collisions && (
        <label className="flex items-center gap-2 text-[11.5px]">
          <input type="checkbox" data-motion-continuous className="accent-[#E03930]" checked={c.refine !== false} onChange={(e) => set({ refine: e.target.checked ? undefined : false })} />
          {tr("Kolize i mezi kroky (spojitě – zjemnění u kontaktu)")}
        </label>
      )}
      {study.collisions && c.refine !== false && <RefineLimits c={c} steps={study.steps} set={set} />}
      <div className="flex rounded-md bg-[#eef2f6] p-0.5" role="group" aria-label={tr("Sledovaná vůle")}>
        {(["none", "pairs", "moving"] as const).map((k) => {
          const on = k === "none" ? !c.pairs : k === "moving" ? c.pairs === "moving" : Array.isArray(c.pairs);
          return (
            <button
              key={k}
              type="button"
              data-clearance-mode={k}
              aria-pressed={on}
              onClick={() => set({ pairs: k === "none" ? undefined : k === "moving" ? "moving" : pairs.length ? pairs : ia && ib && ia !== ib ? [{ a: ia, b: ib }] : undefined })}
              className={cn("flex-1 rounded px-1 py-0.5 text-[10.5px]", on ? "bg-white shadow-sm" : "text-[#5b6776]")}
            >
              {k === "none" ? tr("Nesledovat") : k === "pairs" ? tr("Dvojice") : tr("Pohyblivé díly")}
            </button>
          );
        })}
      </div>
      {Array.isArray(c.pairs) && (
        <>
          <ul className="space-y-1" data-clearance-pairs>
            {pairs.map((p, i) => (
              <li key={`${p.a}-${p.b}`} data-clearance-pair={`${name(p.a)} × ${name(p.b)}`} className="flex items-center gap-1.5 rounded border border-[#d5dbe2] bg-white px-2 py-0.5 text-[11.5px]">
                <span className="min-w-0 flex-1 truncate">
                  „{name(p.a)}“ × „{name(p.b)}“
                </span>
                <button type="button" title={tr("Nesledovat dvojici")} onClick={() => set({ pairs: pairs.filter((_, k) => k !== i) })} className="text-[#6b7785] hover:text-brand">
                  <CadIcon name="trash" className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-1">
            {[ia, ib].map((v, k) => (
              <select key={k} data-clearance-comp={k ? "b" : "a"} aria-label={k ? tr("Komponenta B") : tr("Komponenta A")} value={v} onChange={(e) => (k ? setB : setA)(e.target.value)} className="min-w-0 flex-1 rounded border border-[#cfd6de] bg-white px-1 py-0.5 text-[11.5px]">
                {comps.map((x) => (
                  <option key={x.id} value={x.id}>
                    {name(x.id)}
                  </option>
                ))}
              </select>
            ))}
            <button type="button" data-clearance-add disabled={!ia || !ib || ia === ib} onClick={add} className="rounded border border-[#cfd6de] bg-white px-2 py-0.5 text-[11.5px] hover:bg-[#f3f6f9] disabled:opacity-50">
              {tr("Přidat")}
            </button>
          </div>
        </>
      )}
      {c.pairs && (
        <div data-clearance-limit>
          <Num label={tr("Nejmenší přípustná vůle (limit)")} value={c.limit ?? 0} step={0.01} min={0} onChange={(v) => set({ limit: v > 0 ? v : undefined })} />
        </div>
      )}
      <p className="text-[10.5px] leading-snug text-[#6b7785]">
        {c.pairs
          ? tr("Vůle = nejmenší vzdálenost dílů v každé poloze; u kontaktu se kroky zjemní (půlení, u posuvu přesná dráha). Pod limitem ⚠ s místem a krokem.")
          : tr("Nulový průnik není důkaz, že nic nedře – vůli ve vedení nebo u střižníku sledujte zde (dvojice nebo pohyblivé díly s limitem).")}
      </p>
    </div>
  );
}


/** Výsledek: spojitost kontroly, nejmenší vůle s místem a skokem na krok, graf vůle po krocích; úsečka vůle pro 3D okno. */
/** mezipoloha zobrazená místo kroku (QA3-U144) – společná s textem `pohyb přejít kolize | minimum` (cad/motion-goto.ts) */
export type { MidPose };

export function ClearanceResult({ res, doc, step, onStep, mid, onMid, chartWant }: { res: MotionResult; doc: CadDoc; step: number; onStep: (i: number) => void; mid?: MidPose | null; onMid?: (m: MidPose) => void; /** `pohyb graf vůle` (vlna 24, kolo 4): posunout graf vůle do pohledu */ chartWant?: number }) {
  const chartBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (chartWant) chartBox.current?.scrollIntoView?.({ block: "nearest" });
  }, [chartWant]);
  const ext = clearanceOf(res);
  const c = ext.clearance;
  const s = res.collisionsChecked ? sweepOf(res) : null;
  // úsečka nejbližších bodů v zobrazeném kroku (3D okno i náhled bez WebGL); v mezipoloze úsečka minima
  useEffect(() => {
    clearanceGap.set(mid?.gap ? { p1: mid.gap.p1, p2: mid.gap.p2, d: mid.gap.d, below: c?.limit != null && mid.gap.d < c.limit, min: true, label: `${tr("min")} ${fmt(mid.gap.d, 3)} mm` } : gapAt(res, doc, step));
  }, [res, doc, step, mid, c]);
  useEffect(() => () => clearanceGap.set(null), []);
  const lines = useMemo(() => clearanceSummaryLines(res, doc), [res, doc]);
  const best = c?.pairs.find((p) => p.min);
  const between = ext.between ?? [];
  if (!s && !c) return null;
  return (
    <div data-clearance-result className="space-y-1.5">
      {s && (
        <p data-motion-sweep={s.mode} className={cn("rounded px-2 py-1 text-[10.5px] leading-snug", s.mode === "continuous" ? "bg-[#eef3f8] text-[#2c4a66]" : "bg-[#fff4e5] text-[#8a5300]")}>
          {tr("Kontrola kolizí:")} {guiAdvice(sweepLabel(res))}
        </p>
      )}
      {s?.limits && (
        // Q-P1 (w24r4): nepotvrzené úseky na mezi zjemnění – mez je v nastavení výše (ne text); w24r11: u automatického zjemnění
        // časový limit, nebo díly mezi polohami téměř v dotyku
        <p data-refine-hit={`${s.limits.auto ? "auto:" : ""}${s.limits.depth}/${s.limits.budget}${s.limits.time ? `/${s.limits.time}s` : ""}`} className="rounded bg-[#fff4e5] px-2 py-1 text-[10.5px] leading-snug text-[#8a5300]">
          {!s.limits.auto
            ? tr("Mez zjemnění dosažena (hloubka {0}, mezipolohy {1}) – zvyšte „Hloubka zjemnění“ / „Mezipolohy celkem“ v nastavení vůle a spusťte studii znovu, nebo zjemněte kroky.", s.limits.depth, s.limits.budget)
            : s.limits.time
              ? tr("Automatické zjemnění skončilo na časovém limitu {0} s – zjemněte kroky, nebo odškrtněte „Zjemnění automaticky“ a zadejte pevnou mez (bez časového limitu).", s.limits.time)
              : tr("Díly jsou mezi polohami téměř v dotyku – mez posunu průnik nevyloučí ani v automatickém zjemnění (hloubka až {0}); zjemněte kroky nebo zkontrolujte vůli dvojice.", s.limits.depth)}
        </p>
      )}
      {between.map((h, i) => (
        <button key={i} type="button" data-clearance-between={`${h.k0}-${h.k1}`} onClick={() => {
            const m = clashMid(h);
            if (m && onMid) onMid(m);
            else onStep(h.k0);
          }} className="block w-full rounded bg-brand/10 px-2 py-1 text-left text-[11px] text-brand-600 hover:bg-brand/20">
          ⚠ {betweenLabel(h, doc)}
        </button>
      ))}
      {/* mezipoloha (QA3-U144) – i u samotné kolize mezi kroky bez sledované vůle */}
      {mid && (
        <p data-clearance-mid={mid.t} className="rounded bg-[#eef4fb] px-2 py-1 text-[10.5px] leading-snug text-[#24476b]">
          {tr("Zobrazena mezipoloha t = {0} s – {1}. Posuvník ukazuje krok {2}; posunutím se vrátíte na kroky.", fmt(mid.t, 3), mid.text, mid.k)}
        </p>
      )}
      {c && (
        <div data-clearance-min={best?.min ? fmt(best.min.d, 4) : ""} data-clearance-below={c.limit !== null && best?.min && best.min.d < c.limit ? "1" : "0"} className="space-y-1">
          <ul className="space-y-0.5 text-[11px] leading-snug text-[#4a5664]">
            {lines.map((l, i) => (
              <li key={i} className={cn(/⚠/.test(l) && "text-brand-600")}>
                {guiAdvice(l)}
              </li>
            ))}
          </ul>
          {best?.min && (
            // minimum mezi kroky s dohledanou polohou: skok do SKUTEČNÉ mezipolohy (QA3-U144), jinak na krok
            <button
              type="button"
              data-clearance-jump
              data-clearance-jump-mid={best.min.between && best.min.place ? best.min.t : undefined}
              onClick={() => {
                const m = best.min!;
                const mid = minMid(m);
                if (mid && onMid) onMid(mid);
                else onStep(jumpStep(m));
              }}
              className="rounded border border-[#cfd6de] bg-white px-2 py-0.5 text-[11px] hover:bg-[#f3f6f9]"
            >
              {best.min.between && best.min.place && onMid ? tr("Na minimum (t = {0} s, mezi kroky {1} a {2})", fmt(best.min.t, 3), best.min.between[0], best.min.between[1]) : tr("Na minimum (krok {0})", jumpStep(best.min))}
            </button>
          )}
          <div ref={chartBox} data-clearance-chart-want={chartWant || undefined}>
            <ClearanceChart res={res} step={step} />
          </div>
        </div>
      )}
    </div>
  );
}

const COLORS = ["#E03930", "#2563eb", "#059669", "#7c3aed", "#d97706"];

/** graf vůle po krocích: sledované dvojice (nejvýš 5 nejbližších), limit, ukazatel kroku */
function ClearanceChart({ res, step }: { res: MotionResult; step: number }) {
  const c = clearanceOf(res).clearance;
  if (!c) return null;
  const pairs = c.pairs.slice(0, 5).filter((p) => p.series.some((v) => v !== null && v !== undefined));
  if (!pairs.length) return null;
  const W = 320;
  const H = 100;
  const pad = { l: 40, r: 6, t: 6, b: 14 };
  const n = Math.max(1, res.steps.length - 1);
  // REG4-3-2: body kroků i zjemněné minimum mezi kroky (stejné body jako text `pohyb graf vůle`)
  const pts = pairs.map((p) => clearancePoints(p, res.steps));
  const invalid = invalidMotionSteps(res);
  const vals = pts.flatMap((l) => l.map((q) => q.v));
  let hi = Math.max(...vals, c.limit ?? 0);
  const lo = 0;
  if (hi - lo < 1e-9) hi = 1;
  const x = (i: number) => pad.l + (i / n) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  return (
    <svg data-clearance-chart viewBox={`0 0 ${W} ${H}`} className="w-full rounded border border-[#e3e8ee] bg-white" role="img" aria-label={tr("Vůle po krocích [mm]")}>
      <line x1={pad.l} x2={W - pad.r} y1={y(0)} y2={y(0)} stroke="#e3e8ee" />
      {c.limit !== null && <line data-clearance-limit-line x1={pad.l} x2={W - pad.r} y1={y(c.limit)} y2={y(c.limit)} stroke="#E03930" strokeDasharray="4 3" strokeWidth="0.8" />}
      <text x={pad.l - 3} y={pad.t + 8} textAnchor="end" fontSize="8" fill="#6b7785">
        {fmt(hi, 3)}
      </text>
      <text x={pad.l - 3} y={H - pad.b} textAnchor="end" fontSize="8" fill="#6b7785">
        0 mm
      </text>
      <text x={pad.l} y={H - 3} fontSize="8" fill="#6b7785">
        {tr("krok")} 0
      </text>
      <text x={W - pad.r} y={H - 3} textAnchor="end" fontSize="8" fill="#6b7785">
        {n}
      </text>
      {pairs.map((p, i) => (
        <path key={`${p.a}-${p.b}`} fill="none" stroke={COLORS[i % COLORS.length]} strokeWidth="1.3" d={pts[i].map((q, j, points) => {
          const prev = points[j - 1];
          const command = !prev || invalid.some((k) => prev.pos < k && k < q.pos) ? "M" : "L";
          return `${command}${x(q.pos).toFixed(1)},${y(Math.min(hi, q.v)).toFixed(1)}`;
        }).join(" ")} />
      ))}
      {pairs.flatMap((p, i) =>
        pts[i]
          .filter((q) => q.between)
          .map((q) => (
            <circle key={`${p.a}-${p.b}-${q.pos}`} data-clearance-chart-mid={q.v} data-clearance-chart-mid-t={q.t} cx={x(q.pos)} cy={y(Math.min(hi, q.v))} r="2.4" fill="white" stroke={COLORS[i % COLORS.length]} strokeWidth="1.2">
              <title>{tr("{0} (t = {1} s, zjemněno mezi kroky {2} a {3})", fmt(q.v, 4), fmt(q.t, 3), q.between![0], q.between![1])}</title>
            </circle>
          )),
      )}
      <line x1={x(step)} x2={x(step)} y1={pad.t} y2={H - pad.b} stroke="#272425" strokeWidth="0.8" strokeDasharray="2 2" />
    </svg>
  );
}
