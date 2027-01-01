"use client";
/**
 * Okno 3D tisk (vlna 28, 3T28-01): podložka, poloha dílu, podpory barevně na modelu, stěny a díry, odhad materiálu a času a soubor
 * pro tisk. Pole se skládají do řádku `tisk …` (w28tisk/form.ts); z jádra se díl načte jednou, změna nastavení počítá jen ve vlákně.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cad } from "@/cad/client";
import { geometrySig } from "@/cad/engine/result-key";
import { getLang, tr } from "@/cad/i18n";
import type { CadDoc, Vec3 } from "@/cad/types";
import { keepForm, printFields, printLine, readForm, setOf, type Form, type PoseKind } from "@/cad/w28tisk/form";
import { COLORS } from "@/cad/w28tisk/job";
import { parsePrintLine, type PrintCmd } from "@/cad/w28tisk/parse";
import { askPrint, printIn, printPart, type PrintPart } from "@/cad/w28tisk/request";
import { PLASTICS, SETUP, TECHS, type Setup, type Tech } from "@/cad/w28tisk/tech";
import { techText } from "@/cad/w28tisk/text";
import { modelMap, plateMap, type PrintView } from "@/cad/w28tisk/view";
import { noteBug } from "@/cad/w28hlaseni/quiet";
import type { CompareView } from "./compare-dialog";
import { AnswerView, More, useAnswer } from "./motion-answer";
import { Num } from "./props";
import { ProofBox, VerdictBox } from "./sim-verdict";
import { Btn, Field, FloatPanel, selectCls } from "./ui";

const KEEP = "mcad.print3d";
const stored = (): Form => {
  try {
    return readForm(localStorage.getItem(KEEP));
  } catch (e) {
    noteBug(e, "print-panel.stored");
    return readForm(null);
  }
};
/** prohlížeč bez úložiště: nastavení platí do zavření okna */
const store = (text: string): void => {
  try {
    localStorage.setItem(KEEP, text);
  } catch (e) {
    noteBug(e, "print-panel.store");
  }
};
type Show = "model" | "plate" | "off";
const rgb = (k: number) => `rgb(${COLORS[k].map((v) => Math.round(255 * v)).join(" ")})`;

export function PrintPanel({ doc, faces, run, onView, onFit, onPick, onClose }: { doc: CadDoc; /** vybrané plochy modelu */ faces: number[]; run: (line: string) => unknown; onView: (v: CompareView | null) => void; onFit: (c: Vec3, r: number) => void; onPick: (faces: number[], at: Vec3 | null) => void; onClose: () => void }) {
  const [form, setForm] = useState<Form>(stored);
  const [show, setShow] = useState<Show>("model");
  const [graph, setGraph] = useState(false);
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const [width] = useState(() => (typeof window === "undefined" ? 400 : Math.min(400, window.innerWidth - 16)));
  const put = (p: Partial<Form>) => setForm((o) => ({ ...o, ...p }));
  const set = setOf(form);
  const change = (p: Partial<Setup>) => put({ set: { ...form.set, [form.tech]: { ...form.set[form.tech], ...p } } });
  useEffect(() => store(keepForm(form)), [form]);
  const sig = geometrySig(doc);
  const line = printLine(form);
  const cmd = useMemo((): PrintCmd => parsePrintLine(line)!, [line]);
  const part = useRef<{ sig: string; p: Promise<PrintPart> } | null>(null);
  const ask = useCallback(
    async (c: PrintCmd, signal: AbortSignal) => {
      if (part.current?.sig !== sig) {
        const p = printPart(cad, doc);
        const mine = { sig, p };
        part.current = mine;
        p.catch(() => part.current === mine && (part.current = null)); // nezdařené načtení se příště zkusí znovu
      }
      return askPrint({ q: printIn(await part.current!.p, c), lang: getLang(), width: width - 24 }, signal);
    },
    [doc, sig, width],
  );
  const a = useAnswer(cmd, `${line}#${sig}`, ask, "print-panel.solve");
  const view = a.view as PrintView | null;
  const shown = useRef(onView);
  shown.current = onView;
  const fit = useRef(onFit);
  fit.current = onFit;
  const fresh = !!view && !a.busy;
  useEffect(() => {
    if (!view || !fresh || show === "off") return shown.current(null);
    const m = show === "plate" && view.at.length ? plateMap(view, phone ? 1_500_000 : 3_000_000) : modelMap(view.map);
    shown.current({ ...m, ghosts: [] });
  }, [view, fresh, show, phone]);
  useEffect(() => () => shown.current(null), []);
  // přepnutí mezi dílem a podložkou ukáže celou scénu, samotná změna čísel pohledem nehýbe
  const look = (s: Show) => {
    setShow(s);
    if (!view || s === "off") return;
    if (s === "plate") fit.current([view.bed[0] / 2, view.bed[1] / 2, 0], Math.hypot(view.bed[0], view.bed[1]) / 2);
    else {
      const v = view.map.v;
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < v.length; i++) [lo[i % 3], hi[i % 3]] = [Math.min(lo[i % 3], v[i]), Math.max(hi[i % 3], v[i])];
      fit.current(lo.map((x, k) => (x + hi[k]) / 2) as Vec3, Math.hypot(...lo.map((x, k) => hi[k] - x)) / 2);
    }
  };
  const N = (label: string, suffix: string, v: number, on: (x: number) => void, o: { min?: number; max?: number; step?: number } = {}) => <Num key={label} label={label} suffix={suffix} length={false} min={0} step={1} value={v} onChange={on} {...o} />;
  const poses: [PoseKind, string][] = [["best", tr("najít nejlepší")], ["model", tr("jak je nakreslený")], ["face", tr("vybranou plochou dolů")], ...(["-Z", "+Z", "-Y", "+Y", "-X", "+X"] as const).map((k): [PoseKind, string] => [k, tr("osou {0} dolů", k.replace("-", "−"))]), ["turn", tr("natočit ručně")]];
  const bed = (k: number, v: number) => change({ bed: set.bed.map((x, i) => (i === k ? v : x)) as Setup["bed"] });
  const legend: [number, string][] = [[1, tr("na podložce")], ...(view?.seen.held ? [[3, tr("potřebuje podporu")] as [number, string]] : []), ...(view?.seen.bridged ? [[2, tr("přemostí se")] as [number, string]] : [])];
  const state = a.busy ? "busy" : a.err ? "error" : view?.verdict.state;
  return (
    <FloatPanel winId="print3d" title={tr("3D tisk")} icon="print3d" tone="tool" onClose={onClose} width={width}>
      <div data-print-panel data-print-state={state} data-print-line={line} data-print-copies={view?.at.length} className={phone ? "max-h-[50vh] overflow-y-auto pr-1" : "max-h-[70vh] overflow-y-auto pr-1"}>
        <Field label={tr("Technologie")}>
          <select data-print-tech className={selectCls} value={form.tech} onChange={(e) => put({ tech: e.target.value as Tech })}>
            {TECHS.map((t) => <option key={t} value={t}>{techText(t)}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-3 gap-x-2">
          {N(tr("Podložka X"), "mm", set.bed[0], (v) => bed(0, v), { min: 10, max: 5000, step: 10 })}
          {N(tr("Podložka Y"), "mm", set.bed[1], (v) => bed(1, v), { min: 10, max: 5000, step: 10 })}
          {N(tr("Výška"), "mm", set.bed[2], (v) => bed(2, v), { min: 10, max: 5000, step: 10 })}
        </div>
        <Field label={tr("Poloha dílu")}>
          <select data-print-pose className={selectCls} value={form.pose} onChange={(e) => put({ pose: e.target.value as PoseKind, face: faces[0] ?? form.face })}>
            {poses.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
        </Field>
        {form.pose === "face" && (
          <div className="mt-1 flex items-center justify-between gap-2 text-[12px]">
            <span>{tr("Dolů míří plocha F{0}", form.face + 1)}</span>
            <Btn className="!py-1 text-[12px]" disabled={!faces.length || faces[0] === form.face} onClick={() => put({ face: faces[0] })}>{faces.length ? tr("Použít F{0}", faces[0] + 1) : tr("Vyberte plochu v modelu")}</Btn>
          </div>
        )}
        {form.pose === "turn" && <div className="grid grid-cols-3 gap-x-2">{(["X", "Y", "Z"] as const).map((x, k) => N(tr("Kolem {0}", x), "°", form.turn[k], (v) => put({ turn: form.turn.map((o, i) => (i === k ? v : o)) as Form["turn"] }), { min: -360, max: 360, step: 5 }))}</div>}
        <div className="grid grid-cols-2 gap-x-2">
          {N(tr("Kusů"), "", form.copies, (v) => put({ copies: Math.max(1, Math.round(v)), most: false }), { min: 1, max: 1000 })}
          {N(tr("Přídavek na díry"), "mm", form.grow, (grow) => put({ grow }), { max: 2, step: 0.05 })}
        </div>
        <div className="mt-1 flex gap-1">
          <Btn className="flex-1 !py-1 text-[12px] max-sm:!py-2" onClick={() => put({ most: !form.most })}>{form.most ? tr("Jen {0} ks", form.copies) : tr("Naplnit podložku")}</Btn>
          <Btn className="flex-1 !py-1 text-[12px] max-sm:!py-2" disabled={form.grow === set.advise} onClick={() => put({ grow: set.advise })}>{tr("Obvyklý přídavek {0} mm", String(set.advise).replace(".", getLang() === "en" ? "." : ","))}</Btn>
        </div>
        {view && (
          <div className={`mt-2 ${a.busy ? "opacity-50" : ""}`}>
            <VerdictBox v={view.verdict} mark={{ "data-print-verdict": "" }} />
            <ProofBox proof={view.proof} />
            <div className="mt-1.5 flex gap-1" role="group" aria-label={tr("Zobrazení")}>
              {([["model", tr("Podpory na dílu")], ["plate", tr("Na podložce")], ["off", tr("Skrýt")]] as const).map(([k, t]) => (
                <button key={k} type="button" data-print-show={k} aria-pressed={show === k} disabled={k === "plate" && !view.at.length} onClick={() => look(k)} className={`min-h-8 flex-1 rounded border px-1 text-[12px] disabled:opacity-40 max-sm:min-h-[44px] ${show === k ? "border-brand bg-brand/10 font-medium" : "border-[#cfd6de]"}`}>{t}</button>
              ))}
            </div>
            {show !== "off" && <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px]">{legend.map(([k, t]) => <span key={k} className="flex items-center gap-1"><span aria-hidden className="inline-block h-3 w-3 rounded-sm" style={{ background: rgb(k) }} />{t}</span>)}</div>}
            <div data-print-picture className="mt-1.5 overflow-hidden rounded border border-[#dde3ea] bg-white [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: view.picture }} />
            {view.small.map((f, i) => <button key={i} type="button" data-print-small={f.k} title={tr("Ukázat v modelu")} onClick={() => { if (show === "plate") setShow("model"); onPick(f.faces, f.at); }} className="mt-1 w-full rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-left text-[12px]">{f.text}</button>)}
            <div className="mt-1.5 flex gap-1">
              {(["3mf", "stl"] as const).map((f) => <span key={f} data-print-save={f} className="flex-1"><Btn primary={f === "3mf"} className="w-full" disabled={a.busy || !view.at.length} onClick={() => void run(`${line} export ${f}`)}>{tr("Uložit {0}", f.toUpperCase())}</Btn></span>)}
            </div>
          </div>
        )}
        <More title={tr("Nastavení tisku")}>
          {form.tech === "fff" && (
            <Field label={tr("Materiál")}>
              <select data-print-plastic className={selectCls} value={form.plastic} onChange={(e) => put({ plastic: e.target.value, set: { ...form.set, fff: { ...form.set.fff, density: undefined } } })}>
                <option value="">{tr("podle hustoty")}</option>
                {Object.keys(PLASTICS).map((p) => <option key={p} value={p}>{p.toUpperCase()}</option>)}
              </select>
            </Field>
          )}
          {printFields(form.tech).map((f) => N(f.label, f.unit, Number((set[f.id] * f.k).toPrecision(8)), (v) => change({ [f.id]: f.id === "walls" ? Math.round(v) : v / f.k }), { min: f.min, max: f.max, step: f.step }))}
          <Btn className="col-span-2 mt-1 !py-1 text-[12px] max-sm:!py-2" disabled={!Object.values(form.set[form.tech] ?? {}).some((v) => v !== undefined)} onClick={() => put({ set: { ...form.set, [form.tech]: {} }, plastic: "" })}>{tr("Výchozí hodnoty ({0})", SETUP[form.tech].bed.join(" × "))}</Btn>
        </More>
        {view && (
          <More title={view.poses.title}>
            <div className="col-span-2 overflow-x-auto">
              <table data-print-poses className="w-full text-[11px] tabular-nums">
                <thead><tr>{view.poses.head.map((h, i) => <th key={h} className={`border-b border-[#dde3ea] px-1 py-1 font-semibold ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
                <tbody>{view.poses.rows.map((r, i) => <tr key={i} className="border-b border-[#edf1f5]">{r.map((c, k) => <td key={k} className={`px-1 py-1 ${k ? "whitespace-nowrap text-right" : "text-left"}`}>{c}</td>)}</tr>)}</tbody>
              </table>
            </div>
          </More>
        )}
        <AnswerView a={a} mark="print" line={`${line}${graph ? " graf" : ""}`} graph={graph} onGraph={setGraph} run={run} top />
      </div>
    </FloatPanel>
  );
}
