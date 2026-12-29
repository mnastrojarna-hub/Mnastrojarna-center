"use client";
/**
 * Vlna 27 (RZ27-07) – průvodce stáčeným tvarem: výběr podle obrázku, rozměry, plech a šev, živý náhled tvaru i rozvinu,
 * velké okno vedle sebe (na telefonu pod sebou) a výstupy. Výstupy jdou stejnými příkazy jako v konzoli (`rozvin export …`).
 */
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { tr } from "@/cad/i18n";
import { develop, type Development } from "@/cad/w27rozvin/develop";
import { accuracyText, patternOf } from "@/cad/w27rozvin/pattern";
import { isSpin, reportText } from "@/cad/w27rozvin/report";
import { resolveShape, SHAPE_EXT, sketchOf } from "@/cad/w27rozvin/source";
import { commonChoices, commonParams, defaults, fmt, isRound, paramUsed, parsePoints, pointsText, roundParams, SHAPES, shapeChoices, shapeLabel, shapeParams, type EDef, type PDef, type ShapeId } from "@/cad/w27rozvin/spec";
import { extApiRef, registerExtUi, type ExtFormProps } from "../ext/registry";
import { reportGuiError } from "../gui-error-report";
import { Num, Seg, SketchPick } from "../props";
import { Btn } from "../ui";
import { BendView } from "./bend-view";
import { PatternView } from "./pattern-view";
import { ShapePic } from "./shape-pic";
import { noteBug } from "@/cad/w28hlaseni/quiet";

type Got = { dv: Development; err?: undefined } | { dv?: undefined; err: string };
/** chyba zadání = srozumitelný text; pád programu (jiný druh výjimky) se navíc hlásí */
function compute(data: Record<string, unknown>, sketch: ReturnType<typeof sketchOf>): Got {
  try {
    return { dv: develop(resolveShape(data, sketch)) };
  } catch (e) {
    if (e instanceof TypeError || e instanceof RangeError || e instanceof ReferenceError) {
      reportGuiError("model.shape-preview", e);
      return { err: tr("Náhled se nepovedl spočítat.") };
    }
    return { err: (e as Error).message };
  }
}

function ShapeForm({ f, doc, onChange }: ExtFormProps) {
  const data = useMemo(() => f.data ?? {}, [f.data]);
  const s = (SHAPES as readonly string[]).includes(String(data.shape)) ? (data.shape as ShapeId) : "kuzel";
  const [open, setOpen] = useState(false);
  const later = useDeferredValue(data);
  const got = useMemo(() => compute(later, sketchOf(doc)), [later, doc]);
  const dv = got.dv;
  const pt = useMemo(() => (dv ? patternOf(dv, f.name) : null), [dv, f.name]);
  const method = String(data.method ?? shapeChoices(s).find((c) => c.key === "method")?.def ?? "");

  const num = (p: PDef) => (
    <div key={`${s}.${p.key}`}>
    <Num
      label={p.label}
      value={Number(data[p.key] ?? p.def)}
      min={p.min < 0 ? undefined : p.min}
      suffix={p.unit}
      step={p.int ? 1 : undefined}
      bind={`${f.id}:data.${p.key}`}
      check={(v) => (v < p.min || v > p.max ? tr("Zadejte {0} až {1}", fmt(p.min), fmt(p.max)) : p.int && !Number.isInteger(v) ? tr("Zadejte celé číslo") : null)}
      onChange={(v) => onChange({ [p.key]: v })}
    />
      {p.hint && <p data-num-hint className="mt-1.5 text-[11.5px] leading-snug text-[#5b6776]">{p.hint}</p>}
    </div>
  );
  const choice = (c: EDef) => (
    <div key={c.key} data-shape-choice={c.key}>
      <Seg label={c.label} value={String(data[c.key] ?? c.def)} options={c.options} onChange={(v) => onChange({ [c.key]: v })} />
    </div>
  );
  const dims = shapeParams(s).filter((p) => paramUsed({ ...defaults(s), ...data }, p.key));
  const round = isRound(s) ? roundParams().filter(() => method !== "spin") : [];
  const seamW = String(data.seam ?? "butt") !== "butt";
  const common = commonParams();
  const cp = (k: string) => num(common.find((p) => p.key === k)!);
  const cc = (k: string) => choice(commonChoices().find((c) => c.key === k)!);
  const pick = (n: ShapeId) => {
    if (n === s) return;
    // plech, šev a tabule zůstanou, rozměry jsou nové
    const keep = Object.fromEntries([...common.map((p) => p.key), ...commonChoices().map((c) => c.key)].filter((k) => k !== "lines" && data[k] !== undefined).map((k) => [k, data[k]]));
    const auto = SHAPES.some((x) => f.name.startsWith(shapeLabel(x))) || f.name.startsWith(tr("Stáčený tvar"));
    onChange({ ...defaults(n), ...keep, sketchId: undefined }, auto ? { name: f.name.replace(/^.*?(?=\s\d+$|$)/, shapeLabel(n)) } : undefined);
  };
  return (
    <div className="space-y-3" data-shape-form={s}>
      <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label={tr("Tvar")}>
        {SHAPES.map((x) => (
          <button key={x} type="button" role="radio" aria-checked={x === s} data-shape={x} title={shapeLabel(x)} onClick={() => pick(x)} className={cn("flex min-w-0 flex-col items-center rounded-lg border p-1", x === s ? "border-brand bg-brand/5 ring-1 ring-brand" : "border-[#e3e8ee] bg-white hover:bg-[#f3f6f9]")}>
            <ShapePic s={x} className="h-10 w-full" />
            <span className="mt-0.5 line-clamp-2 text-center text-[10px] leading-tight text-[#26303b]">{shapeLabel(x)}</span>
          </button>
        ))}
      </div>

      {dv && pt ? (
        <div className="rounded-lg border border-[#e3e8ee] p-2" data-shape-preview>
          <BendView dv={dv} className="h-52" />
          <button type="button" onClick={() => setOpen(true)} className="mt-2 block w-full" aria-label={tr("Rozvin ve velkém")}>
            <PatternView pt={pt} className="pointer-events-none h-32" />
          </button>
          <Accuracy dv={dv} />
          <Btn className="mt-2 w-full" onClick={() => setOpen(true)}>
            <span data-shape-open>{tr("Rozvin ve velkém a výstupy")}</span>
          </Btn>
        </div>
      ) : (
        <p role="alert" data-shape-error className="rounded-lg bg-brand/10 p-2.5 text-[12.5px] text-brand-600">{got.err}</p>
      )}

      {s === "vaza" && <Profile f={f} doc={doc} onChange={onChange} />}
      <div className="grid grid-cols-2 gap-2">{dims.map(num)}</div>
      {shapeChoices(s).map(choice)}
      {round.length > 0 && <div className="grid grid-cols-2 gap-2">{round.map(num)}</div>}

      <Box title={tr("Plech")}>
        <div className="grid grid-cols-2 gap-2">
          {cp("t")}
          {cp("k")}
        </div>
        {cc("ref")}
      </Box>
      {method !== "spin" && (
        <Box title={tr("Šev a čáry stáčení")}>
          {cc("seam")}
          <div className="grid grid-cols-2 gap-2">
            {seamW && cp("seamW")}
            {cp("lines")}
            {!isRound(s) && cp("parts")}
          </div>
          {!isRound(s) && cc("seamPos")}
          {!isRound(s) && data.seamPos === "angle" && <div className="grid grid-cols-2 gap-2">{cp("seamAngle")}</div>}
        </Box>
      )}
      <Box title={tr("Tabule plechu")}>
        <div className="grid grid-cols-2 gap-2">
          {cp("sheetW")}
          {cp("sheetH")}
        </div>
      </Box>
      <Seg label={tr("Těleso")} value={data.mode === "cut" ? "cut" : "new"} options={[{ v: "new", l: tr("Přidat") }, { v: "cut", l: tr("Odebrat") }]} onChange={(v) => onChange({ mode: v })} />
      {open && dv && pt && <PatternWindow name={f.name} dv={dv} onClose={() => setOpen(false)} />}
    </div>
  );
}

function Box({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2 rounded-lg border border-[#e3e8ee] bg-[#f8fafc] p-2.5">
      <p className="text-[12px] font-semibold text-[#26303b]">{title}</p>
      {children}
    </section>
  );
}
export function Accuracy({ dv }: { dv: Development }) {
  return (
    <div className="mt-1.5 space-y-1 text-[12px]" data-shape-exact={dv.exact ? "1" : "0"} data-shape-dev={dv.dev.toFixed(4)}>
      <p className={cn("rounded px-2 py-1 font-medium", dv.exact ? "bg-[#e7f6ec] text-[#166534]" : "bg-amber-50 text-amber-900")}>{accuracyText(dv.exact, dv.dev, isSpin(dv))}.</p>
      {dv.parts.map((p, i) => (
        <p key={i} className="text-[#26303b]">
          {p.name}
          {p.count > 1 ? ` ${p.count}×` : ""}: <b>{fmt(p.w, 1)} × {fmt(p.h, 1)} mm</b>
        </p>
      ))}
      {dv.warnings.map((w) => (
        <p key={w} data-shape-warning className="rounded bg-amber-50 px-2 py-1 text-amber-900">{w}</p>
      ))}
    </div>
  );
}

/** tabulka výška × průměr (váza), nebo profil ze skici */
function Profile({ f, doc, onChange }: Pick<ExtFormProps, "f" | "doc" | "onChange">) {
  const d = f.data ?? {};
  const idx = doc.features.findIndex((x) => x.id === f.id);
  const sketches = doc.features.slice(0, idx < 0 ? undefined : idx).filter((x) => x.type === "sketch");
  const rows = useMemo(() => {
    try {
      return parsePoints(d.points ?? defaults("vaza").points);
    } catch (bug0) {
      noteBug(bug0, "shape-form.rows");
      return [] as [number, number][];
    }
  }, [d.points]);
  const put = (r: [number, number][]) => onChange({ points: pointsText(r) });
  const add = (i: number) => {
    const [a, b] = [rows[i], rows[i + 1]];
    const n: [number, number] = b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : a ? [a[0] + 50, a[1]] : [0, 100];
    put([...rows.slice(0, i + 1), n, ...rows.slice(i + 1)]);
  };
  return (
    <Box title={tr("Průměry podle výšky (odspodu)")}>
      {sketches.length > 0 && <SketchPick label={tr("Nebo profil ze skici")} value={String(d.sketchId ?? "")} sketches={sketches} onChange={(v) => onChange({ sketchId: v || undefined })} />}
      {!d.sketchId && (
        <div className="space-y-1.5" data-shape-table>
          {rows.map((r, i) => (
            <div key={i} className="flex items-end gap-1.5" data-shape-row={i}>
              <div className="min-w-0 flex-1">
                <Num label={i ? "" : tr("Výška")} value={r[0]} min={0} onChange={(v) => put(rows.map((q, k) => (k === i ? [v, q[1]] : q)))} />
              </div>
              <div className="min-w-0 flex-1">
                <Num label={i ? "" : tr("Průměr")} value={r[1]} min={0} onChange={(v) => put(rows.map((q, k) => (k === i ? [q[0], v] : q)))} />
              </div>
              <button type="button" data-row-add={i} aria-label={tr("Přidat řádek pod")} title={tr("Přidat řádek pod")} onClick={() => add(i)} className="grid h-9 w-8 shrink-0 place-items-center rounded border border-[#cfd6de] bg-white text-[15px]">+</button>
              <button type="button" data-row-del={i} aria-label={tr("Smazat řádek")} title={tr("Smazat řádek")} disabled={rows.length <= 2} onClick={() => put(rows.filter((_, k) => k !== i))} className="grid h-9 w-8 shrink-0 place-items-center rounded border border-[#cfd6de] bg-white text-[15px] disabled:opacity-30">×</button>
            </div>
          ))}
        </div>
      )}
    </Box>
  );
}

const PAPERS = ["A4", "A3", "A2", "A1", "A0"];

/** výstupy rozvinu: stejné příkazy jako v konzoli, takže i stejné hlášení chyb */
export function Outputs({ command }: { command: (what: string) => string }) {
  const [paper, setPaper] = useState("A4");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = async (what: string) => {
    const api = extApiRef.current?.();
    if (!api?.runText || busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const out = await api.runText(command(what));
      const bad = out.split("\n").filter((l) => /^\s*✗/.test(l));
      const good = out.split("\n").filter((l) => /^\s*✓/.test(l));
      setMsg({ ok: !bad.length, text: (bad.length ? bad : good).map((l) => l.replace(/^\s*[✓✗]\s*(?:L\d+\s*)?/, "")).join(" ") });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div data-shape-out={busy ? "busy" : msg ? (msg.ok ? "ok" : "error") : ""}>
      <div className="flex flex-wrap items-center gap-2">
        <Btn disabled={busy} onClick={() => void run("export dxf")}><span data-out="dxf">{tr("DXF")}</span></Btn>
        <Btn disabled={busy} onClick={() => void run("export svg")}><span data-out="svg">{tr("SVG")}</span></Btn>
        <span className="inline-flex items-center gap-1">
          <Btn disabled={busy} onClick={() => void run(`export pdf ${paper}`)}><span data-out="pdf">{tr("PDF 1:1")}</span></Btn>
          <select aria-label={tr("Papír pro PDF")} value={paper} onChange={(e) => setPaper(e.target.value)} className="min-h-9 rounded border border-[#cfd6de] bg-white px-1.5 text-[12.5px]">
            {PAPERS.map((p) => <option key={p}>{p}</option>)}
          </select>
        </span>
        <Btn disabled={busy} onClick={() => void run("výkres")}><span data-out="drawing">{tr("Výkres s kótami")}</span></Btn>
      </div>
      {msg && <p role="status" className={cn("mt-2 rounded px-2 py-1 text-[12px]", msg.ok ? "bg-[#e7f6ec] text-[#166534]" : "bg-brand/10 text-brand-600")}>{msg.text}</p>}
    </div>
  );
}

/** velké okno přes celou plochu; Esc a křížek zavřou jen je, ne rozdělaný prvek */
export function BigWindow({ title, onClose, children, footer }: { title: string; onClose: () => void; children: React.ReactNode; footer: React.ReactNode }) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      e.preventDefault();
      close.current();
    };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, []);
  return createPortal(
    <div className="fixed inset-0 z-[70] flex bg-[#1b191a]/40 p-3 max-sm:p-0" data-modal-backdrop>
      <div role="dialog" aria-modal="true" aria-label={title} data-shape-window className="cad-pop mx-auto flex h-full w-full max-w-[1500px] flex-col rounded-xl border border-[#cfd6de] bg-white max-sm:rounded-none">
        <div className="flex items-center gap-2 border-b border-[#e3e8ee] bg-[#f7f9fb] px-4 py-2 sm:rounded-t-xl">
          <p className="min-w-0 flex-1 truncate text-[14px] font-semibold text-[#26303b]">{title}</p>
          <button type="button" data-shape-window-close onClick={onClose} className="min-h-9 rounded border border-[#cfd6de] bg-white px-3 text-[12.5px] font-medium text-[#26303b] hover:bg-[#f3f6f9]">{tr("Zavřít")}</button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">{children}</div>
        <div className="border-t border-[#e3e8ee] bg-[#f7f9fb] px-4 py-2.5 sm:rounded-b-xl">{footer}</div>
      </div>
    </div>,
    document.body,
  );
}

function PatternWindow({ name, dv, onClose }: { name: string; dv: Development; onClose: () => void }) {
  const [only, setOnly] = useState<number | undefined>(undefined);
  const part = only !== undefined && only < dv.parts.length ? only : undefined;
  const pt = useMemo(() => {
    const p = patternOf(dv, name);
    return part === undefined ? p : { ...p, parts: [p.parts[part]] };
  }, [dv, name, part]);
  const chip = (on: boolean) => cn("min-h-8 rounded-full border px-3 text-[12px]", on ? "border-brand bg-brand/10 font-semibold text-brand-600" : "border-[#cfd6de] bg-white text-[#26303b]");
  return (
    <BigWindow title={tr("Rozvin: {0}", name)} onClose={onClose} footer={<Outputs command={(w) => `rozvin ${w} "${name.replace(/"/g, "")}"`} />}>
      {dv.parts.length > 1 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          <button type="button" className={chip(part === undefined)} onClick={() => setOnly(undefined)}>{tr("Všechny díly")}</button>
          {dv.parts.map((p, i) => (
            <button key={i} type="button" data-shape-part={i} className={chip(part === i)} onClick={() => setOnly(i)}>{p.name}</button>
          ))}
        </div>
      )}
      <div className="grid gap-3 lg:grid-cols-2">
        <BendView dv={dv} only={part} big className="h-[44vh] lg:h-[62vh]" />
        <PatternView pt={pt} big className="h-[52vh] lg:h-[62vh]" />
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Accuracy dv={dv} />
        <details className="text-[12px] text-[#26303b]">
          <summary className="cursor-pointer font-medium">{tr("Údaje pro dílnu")}</summary>
          <pre data-shape-report className="mt-1 whitespace-pre-wrap font-sans leading-relaxed">{reportText(dv, name).join("\n")}</pre>
        </details>
      </div>
    </BigWindow>
  );
}
registerExtUi(SHAPE_EXT, { Form: ShapeForm });
