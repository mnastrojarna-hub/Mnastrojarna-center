"use client";
/**
 * Vlna 26 (stopa vykres): strojařský list jedním tlačítkem. Panel volá TÝŽ textový příkaz jako agent (`výkres auto`,
 * `výkres hodnocení`, `výkres drsnost …`), takže list z menu a z příkazu je stejný; nález hodnocení se opraví klepnutím.
 */
import { useState } from "react";
import { tr } from "@/cad/i18n";
import { cn } from "@/lib/cn";
import { isProposal } from "@/cad/w26vykres/proposals";
import type { DrawingAnnotation } from "@/cad/types";
import { reportGuiError } from "./gui-error-report";
import { CadIcon } from "./cad-icons";

type Row = { pts: number; text: string; fix: string };
export type ScoreView = { total: number; head: string; rows: Row[] };

/** protokol příkazu → skóre a nálezy (řádky `scoreLines`, cad/w26vykres/score.ts) */
export function readScore(text: string): ScoreView | null {
  const lines = text.split("\n").map((l) => l.trim());
  let at = -1;
  lines.forEach((l, i) => {
    if (/:\s*\d+\/100\b/.test(l) && !/^ℹ/.test(l)) at = i;
  });
  if (at < 0) return null;
  const rows: Row[] = [];
  for (const l of lines.slice(at + 1)) {
    const m = /^−(\d+)\s+(.*?)\s+→\s+(.*)$/.exec(l);
    if (!m) break;
    rows.push({ pts: Number(m[1]), text: m[2], fix: m[3] });
  }
  const head = lines[at].replace(/^(?:[✓·!→]\s*)+/, "");
  return { total: Number(/(\d+)\/100/.exec(head)![1]), head, rows };
}
/** co z protokolu ukázat člověku, když příkaz neprošel */
const firstProblem = (t: string): string | null => t.split("\n").map((l) => l.trim()).find((l) => /^✗/.test(l)) ?? null;

/** řádky výsledku příkazu bez značek protokolu a bez čísla řádku */
export const resultLines = (t: string): string[] =>
  t
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => /^[✓→·ℹ⚠]/.test(l) && !/^[✓ℹ]\s*\S*:$/.test(l))
    .map((l) => l.replace(/^[✓→·ℹ⚠]\s*/, ""))
    .slice(0, 6);

const RA = ["0,4", "0,8", "1,6", "3,2", "6,3", "12,5"];
const FORMATS = ["", "A4", "A3", "A2", "A1"];

export function DrawingAutoPanel({ run, ann, generalRa, hasSheetEdits, onTitle, onSheet, assembly }: { /** `výkres auto` nakreslil list (první řádek hodnocení) */ onSheet?: (head: string) => void; /** list sestavy: připojení výkresů dílů a kontrolní náhled (N22-08) */ assembly?: boolean; run: (cmd: string) => Promise<string>; ann: readonly DrawingAnnotation[]; /** obecná drsnost v razítku */ generalRa: string; /** list už nese ruční kóty nebo poznámky */ hasSheetEdits: boolean; /** ukázat pole razítka, kterých se nález týká */ onTitle: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [score, setScore] = useState<ScoreView | null>(null);
  const [msg, setMsg] = useState<{ bad: boolean; text: string } | null>(null);
  const [fmt, setFmt] = useState("");
  const proposals = ann.filter(isProposal);
  /** řádky výsledku příkazu sestavy (co je připojené, co chybí) */
  const [info, setInfo] = useState<string[] | null>(null);
  const go = async (cmd: string, rate = false, tell = false) => {
    if (busy) return;
    setBusy(cmd);
    setMsg(null);
    setInfo(null);
    try {
      let t = await run(cmd);
      const bad = firstProblem(t);
      if (!bad && rate) t = await run("výkres hodnocení");
      const s = readScore(t);
      if (s) setScore(s);
      if (!bad && cmd.startsWith("výkres auto")) onSheet?.(s?.head ?? tr("List je hotový"));
      if (tell && !bad) setInfo(resultLines(t));
      if (bad) setMsg({ bad: true, text: bad });
    } catch (e) {
      reportGuiError("drawing.auto", e);
      setMsg({ bad: true, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  };
  const btn = "rounded-md border px-2 py-1.5 text-[12px] disabled:opacity-50 max-sm:min-h-[40px]";
  return (
    <section data-w26-auto className="space-y-2 border-b border-ink-700/10 px-4 py-3">
      <div className="flex gap-1.5">
        <button type="button" data-drawing-auto disabled={!!busy} onClick={() => void go(`výkres auto${fmt ? ` ${fmt}` : ""}`)} className={cn(btn, "flex-1 border-brand bg-brand font-semibold text-white hover:bg-brand/90")}>
          {busy?.startsWith("výkres auto") ? tr("Kreslím list…") : tr("Výkres auto")}
        </button>
        <select data-drawing-auto-format aria-label={tr("Formát listu pro Výkres auto")} value={fmt} onChange={(e) => setFmt(e.target.value)} className={cn(btn, "w-[92px] border-ink-700/15 bg-white")}>
          {FORMATS.map((f) => (
            <option key={f} value={f}>
              {f || tr("Nejmenší")}
            </option>
          ))}
        </select>
      </div>
      <p className="text-[10.5px] leading-snug text-ink-700/55">
        {tr("Sám zvolí pohledy, formát, měřítko, řez, detaily, kóty i drsnost podle tolerancí.")}
        {hasSheetEdits ? ` ${tr("Vlastní kóty a poznámky na listu zůstanou.")}` : ""}
      </p>
      {proposals.length > 0 && (
        <div data-w26-proposals className="rounded-md border border-amber-500/40 bg-amber-50 px-2 py-1.5 text-[11.5px]">
          <p>{tr("Navržená drsnost k potvrzení: {0}", proposals.map((p) => p.ra.replace(/\s*\?\s*$/, "")).join(", "))}</p>
          <button type="button" data-w26-confirm disabled={!!busy} onClick={() => void go("výkres drsnost potvrdit")} className={cn(btn, "mt-1 w-full border-amber-600/50 bg-white font-semibold")}>
            {tr("Potvrdit návrhy")}
          </button>
        </div>
      )}
      <label className="flex items-center gap-2 text-[11.5px]">
        <span className="flex-1 text-ink-700/70">{tr("Obecná drsnost u razítka")}</span>
        <select data-w26-ra value={RA.find((r) => generalRa.replace(".", ",").includes(`Ra ${r}`)) ?? ""} disabled={!!busy} onChange={(e) => e.target.value && void go(`výkres drsnost Ra ${e.target.value}`)} className={cn(btn, "w-[92px] border-ink-700/15 bg-white")}>
          <option value="">{tr("nevybráno")}</option>
          {RA.map((r) => (
            <option key={r} value={r}>
              Ra {r}
            </option>
          ))}
        </select>
      </label>
      <button type="button" data-w26-score-run disabled={!!busy} onClick={() => void go("výkres hodnocení")} className={cn(btn, "w-full border-ink-700/15 hover:bg-steel-100")}>
        {busy === "výkres hodnocení" ? tr("Měřím list…") : tr("Ohodnotit list (0–100)")}
      </button>
      <div data-w26-asm={assembly ? "" : undefined} className={cn("grid gap-1.5", assembly && "grid-cols-2")}>
        {assembly && (
          <button type="button" data-w26-attach title={tr("Ke kopiím dílů v sestavě připojí platné výkresy ze záložek – jen když geometrie dílu souhlasí")} disabled={!!busy} onClick={() => void go("výkres připojit díly", false, true)} className={cn(btn, "flex flex-col items-center gap-0.5 border-ink-700/15 hover:bg-steel-100")}>
            <CadIcon name="drawingAttach" className="h-8 w-8" />
            {tr("Připojit výkresy dílů")}
          </button>
        )}
        <button type="button" data-w26-preview title={assembly ? tr("PDF sestavy s razítkem „jen pro kontrolu“ a seznamem dílů bez platného výkresu – není pro výrobu") : tr("PDF dílu s razítkem „jen pro kontrolu“ a úplným seznamem toho, co výkresu chybí – není pro výrobu")} disabled={!!busy} onClick={() => void go("výkres náhled kontrolní", false, true)} className={cn(btn, "flex flex-col items-center gap-0.5 border-ink-700/15 hover:bg-steel-100")}>
            <CadIcon name="drawingCheck" className="h-8 w-8" />
            {tr("Náhled jen pro kontrolu")}
          </button>
      </div>
      {info && (
        <ul data-w26-info className="space-y-0.5 rounded-md bg-steel-100 px-2 py-1.5 text-[11.5px] leading-snug">
          {info.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}
      {msg && (
        <p role="alert" data-w26-msg className="rounded-md bg-brand/10 px-2 py-1.5 text-[11.5px] text-brand">
          {msg.text}
        </p>
      )}
      {score && (
        <div data-w26-score={score.total} className="space-y-1.5 text-[11.5px]">
          <p>
            <strong className={cn("text-[15px]", score.total >= 95 ? "text-emerald-700" : score.total >= 90 ? "text-amber-700" : "text-brand")}>{score.total}/100</strong> {score.rows.length ? tr("· nálezů {0}", score.rows.length) : tr("· bez nálezu")}
          </p>
          {score.rows.map((r) => {
            const fill = r.fix.includes("…"); // chybí údaj, který zná jen člověk
            return (
              <div key={r.text} data-w26-loss className="flex items-start gap-2 rounded-md border border-ink-700/10 px-2 py-1.5">
                <span className="flex-1 leading-snug">
                  −{r.pts} {r.text}
                </span>
                <button type="button" data-w26-fix={r.fix} title={r.fix} disabled={!!busy} onClick={() => (fill ? onTitle() : void go(r.fix, !r.fix.startsWith("výkres auto")))} className={cn(btn, "shrink-0 border-brand/50 font-semibold text-brand hover:bg-brand/5")}>
                  {fill ? tr("Vyplnit") : tr("Opravit")}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
