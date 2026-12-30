"use client";
/**
 * TR28 – okno Ohýbaná trubka: průřez, dráha (klikáním, body, tabulka ohybů, skica), konce, díry, kontrola pro ohýbačku a výstupy.
 * Zapisuje jen data prvku; výstupy jdou stejnými příkazy jako v konzoli (`trubka rozvin …`).
 */
import { useMemo, useState } from "react";
import { fmt } from "@/cad/agent-asm";
import { tr } from "@/cad/i18n";
import { checkTube, type TubeFinding } from "@/cad/w28trubky/check";
import { parseLra, startOf, toLra, toXyz, type Lra } from "@/cad/w28trubky/lra";
import { parsePath, pathText, type PathPoint } from "@/cad/w28trubky/path";
import { cutEnds, tubePattern, type Which } from "@/cad/w28trubky/pattern";
import { bendRows, findingText, holeRows, springText, tubeText, xyz } from "@/cad/w28trubky/report";
import { BENT, endFields, endKey, endLabel, ENDS, parseHoles, SECTIONS, sectionLabel, type EndKind, type SectionKind, type TubeSpec, textOf } from "@/cad/w28trubky/spec";
import { noteBug } from "@/cad/w28hlaseni/quiet";
import { cn } from "@/lib/cn";
import { extApiRef, registerExtUi, type ExtFormProps } from "../ext/registry";
import { Field, Num, Seg, SketchPick } from "../props";
import { Btn, inputCls } from "../ui";
import { BigWindow, Outputs } from "../w27rozvin/shape-form";
import { PatternView } from "../w27rozvin/pattern-view";
import { ModeField } from "../w27tvary/mode-field";
import { specOf, startDraw } from "./points";
import { setTubeUi, useTubeUi } from "./store";

type D = Record<string, unknown>;
type Set = (p: D) => void;
const n = (v: unknown, def: number) => (typeof v === "number" && Number.isFinite(v) ? v : def);
const small = "grid h-10 w-10 shrink-0 place-items-center rounded border border-[#cfd6de] bg-white text-[15px] disabled:opacity-30 sm:h-8 sm:w-8";

function TubeForm({ f, doc, onChange, setFeature }: ExtFormProps) {
  const d = useMemo(() => f.data ?? {}, [f.data]);
  const got = useMemo(() => specOf(f, doc), [f, doc]);
  const shape = (SECTIONS as readonly string[]).includes(String(d.shape ?? "round")) ? (String(d.shape ?? "round") as SectionKind) : "round";
  const idx = doc.features.findIndex((x) => x.id === f.id);
  const sketches = doc.features.slice(0, idx < 0 ? undefined : idx).filter((x) => x.type === "sketch");
  const num = (key: string, label: string, def: number, o: { min?: number; max?: number; unit?: string; hint?: string } = {}) => (
    <Num key={key} label={label} value={n(d[key], def)} min={o.min} max={o.max} suffix={o.unit} hint={o.hint} bind={`${f.id}:data.${key}`} onChange={(v) => onChange({ [key]: v })} />
  );
  const pickShape = (s: SectionKind) => {
    if (s === shape) return;
    const w = n(d.w, n(d.outer, 30));
    const t = n(d.t, Math.max(0, (n(d.outer, 30) - n(d.inner, 26)) / 2));
    // rozměr a stěna se přenesou, ať trubka nezmizí
    if (s === "round") onChange({ shape: s, outer: w, inner: Math.max(0, w - 2 * t) });
    else onChange({ shape: s, w, t, ...(s === "rect" || s === "oval" ? { h: n(d.h, w / 2) } : {}), rc: s === "oval" ? undefined : n(d.rc, 0), holes: undefined, aEnd: plain(d.aEnd), bEnd: plain(d.bEnd) });
  };
  return (
    <div className="space-y-3" data-tube-form={shape}>
      <Seg label={tr("Průřez")} value={shape} options={SECTIONS.filter((s) => s !== "sketch" || sketches.length > 0 || shape === "sketch").map((s) => ({ v: s, l: sectionLabel(s) }))} onChange={pickShape} />
      {shape === "sketch" ? (
        <SketchPick label={tr("Průřez ze skici")} value={String(d.sectionId ?? "")} sketches={sketches} onChange={(v) => onChange({ sectionId: v || undefined })} />
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {shape === "round" ? [num("outer", tr("Vnější průměr"), 30, { min: 0.01 }), num("inner", tr("Vnitřní průměr"), 26, { min: 0, hint: tr("0 = plná tyč") })] : [
            num("w", tr("Šířka průřezu"), 30, { min: 0.01 }),
            shape !== "square" && num("h", tr("Výška průřezu"), 15, { min: 0.01 }),
            num("t", tr("Stěna"), 2, { min: 0, hint: tr("0 = plná tyč") }),
            shape !== "oval" && num("rc", tr("Poloměr rohu"), 0, { min: 0 }),
          ]}
        </div>
      )}
      <Path f={f} d={d} spec={got.spec} sketches={sketches} onChange={onChange} />
      {got.err && <p role="alert" data-tube-error className="rounded-lg bg-brand/10 p-2.5 text-[12.5px] text-brand-600">{got.err}</p>}
      <Ends f={f} d={d} round={shape === "round"} size={shape === "round" ? n(d.outer, 30) : Math.max(n(d.w, 30), n(d.h, 0))} onChange={onChange} />
      {shape === "round" && <Holes f={f} d={d} spec={got.spec} onChange={onChange} />}
      {got.spec && <Workshop f={f} doc={doc} spec={got.spec} num={num} d={d} onChange={onChange} />}
      <ModeField f={f} doc={doc} onChange={onChange} setFeature={setFeature} />
    </div>
  );
}
/** konec, který umí i hranatá trubka */
const plain = (e: unknown) => (e === "miter" || e === "cope" || e === "cap" ? e : undefined);

function Box({ title, children, open, tag }: { title: string; children: React.ReactNode; open?: boolean; tag: string }) {
  return (
    <details open={open} data-tube-box={tag} className="rounded-lg border border-[#e3e8ee] bg-[#f8fafc] p-2.5 [&[open]>summary]:mb-2">
      <summary className="min-h-6 cursor-pointer text-[12.5px] font-semibold text-[#26303b]">{title}</summary>
      <div className="space-y-2">{children}</div>
    </details>
  );
}

function Path({ f, d, spec, sketches, onChange }: { f: ExtFormProps["f"]; d: D; spec?: TubeSpec; sketches: ExtFormProps["doc"]["features"]; onChange: Set }) {
  const ui = useTubeUi(f.id);
  const [own, setOwn] = useState<"xyz" | "lra">("xyz");
  const view = d.pathId ? "sketch" : own;
  const pts = useMemo((): PathPoint[] => {
    if (spec) return spec.pts;
    try {
      return parsePath(textOf(d.path));
    } catch (e) {
      noteBug(e, "tube.path");
      return [];
    }
  }, [spec, d.path]);
  const R = n(d.radius, 0);
  const put = (p: PathPoint[]) => onChange({ path: pathText(p), pathId: undefined });
  const add = (i: number) => {
    const [a, b] = [pts[i].p, pts[i + 1]?.p ?? pts[i - 1]?.p ?? [0, 0, 0]];
    // za poslední bod se pokračuje rovně, mezi body doprostřed
    const p = a.map((x, k) => Math.round((pts[i + 1] ? (x + b[k]) / 2 : 2 * x - b[k]) * 100) / 100) as PathPoint["p"];
    put([...pts.slice(0, i + 1), { p }, ...pts.slice(i + 1)]);
    setTubeUi(f.id, { sel: i + 1 });
  };
  return (
    <section className="space-y-2 rounded-lg border border-[#e3e8ee] bg-[#f8fafc] p-2.5" data-tube-path={view}>
      <Seg
        label={tr("Kudy trubka vede")}
        value={view}
        options={[{ v: "xyz", l: tr("Body") }, { v: "lra", l: tr("Tabulka ohybů") }, ...(sketches.length || view === "sketch" ? [{ v: "sketch", l: tr("Ze skici") }] : [])]}
        onChange={(v) => {
          if (v === "sketch") return onChange({ pathId: sketches[sketches.length - 1]?.id });
          setOwn(v as "xyz");
          // ze skici na body: dosavadní dráha se převezme do tabulky
          if (d.pathId) onChange({ pathId: undefined, ...(spec ? { path: pathText(spec.pts) } : {}) });
        }}
      />
      <Num label={tr("Poloměr ohybu")} value={R} min={0.01} bind={`${f.id}:data.radius`} onChange={(v) => onChange({ radius: v })} hint={tr("na ose trubky")} />
      {view === "sketch" && <SketchPick label={tr("Dráha ze skici")} value={String(d.pathId ?? "")} sketches={sketches} onChange={(v) => onChange({ pathId: v || undefined })} />}
      {view === "xyz" && (
        <>
          <Btn primary className="min-h-10 w-full" onClick={() => (ui.draw ? setTubeUi(f.id, { draw: false, draft: null, err: "" }) : startDraw(f.id))}>
            <span data-tube-draw-start>{ui.draw ? tr("Ukončit klikání bodů") : tr("Klikat body ve 3D")}</span>
          </Btn>
          <p className="text-[11.5px] leading-snug text-[#5b6776]">{tr("Bod = místo, kde se protnou osy dvou rovných kusů. Bod posunete i šipkami v modelu.")}</p>
          {pts.map((q, i) => (
            <div key={i} data-tube-row={i} className={cn("rounded-lg border bg-white p-1.5", ui.sel === i ? "border-brand" : "border-[#e3e8ee]")} onFocusCapture={() => ui.sel !== i && setTubeUi(f.id, { sel: i })}>
              <div className="grid grid-cols-3 gap-1.5">
                {(["X", "Y", "Z"] as const).map((x, k) => (
                  <Num key={x} label={`${x}${i + 1}`} value={q.p[k]} suffix="" length onChange={(v) => put(pts.map((o, j) => (j === i ? { ...o, p: o.p.map((c, m) => (m === k ? v : c)) as PathPoint["p"] } : o)))} />
                ))}
              </div>
              <div className="mt-1.5 flex items-center gap-1.5">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#26303b] text-[11px] font-bold text-white">{i + 1}</span>
                {i > 0 && i < pts.length - 1 ? (
                  q.r === undefined ? (
                    <button type="button" data-tube-own-r={i} onClick={() => put(pts.map((o, j) => (j === i ? { ...o, r: R } : o)))} className="min-h-10 min-w-0 flex-1 truncate rounded border border-dashed border-[#cfd6de] px-2 text-left text-[12px] text-[#5b6776] sm:min-h-8">{tr("R{0} – změnit jen tady", fmt(R))}</button>
                  ) : (
                    <div className="flex min-w-0 flex-1 items-end gap-1">
                      <div className="min-w-0 flex-1"><Num label={tr("Poloměr ohybu {0}", i)} value={q.r} min={0.01} onChange={(v) => put(pts.map((o, j) => (j === i ? { ...o, r: v } : o)))} /></div>
                      <button type="button" className={small} title={tr("Vrátit společný poloměr")} aria-label={tr("Vrátit společný poloměr")} onClick={() => put(pts.map((o, j) => (j === i ? { p: o.p } : o)))}>↺</button>
                    </div>
                  )
                ) : <span className="min-w-0 flex-1 text-[12px] text-[#5b6776]">{i ? tr("konec trubky") : tr("začátek trubky")}</span>}
                <button type="button" data-tube-add={i} className={small} aria-label={tr("Přidat bod za bod {0}", i + 1)} title={tr("Přidat bod za bod {0}", i + 1)} onClick={() => add(i)}>+</button>
                <button type="button" data-tube-del={i} className={small} disabled={pts.length <= 2} aria-label={tr("Smazat bod {0}", i + 1)} title={tr("Smazat bod {0}", i + 1)} onClick={() => (put(pts.filter((_, j) => j !== i)), setTubeUi(f.id, { sel: null }))}>×</button>
              </div>
            </div>
          ))}
          <details>
            <summary className="cursor-pointer text-[12px] text-[#5b6776]">{tr("Vložit body jako text")}</summary>
            <TextLine label={tr("Body dráhy")} value={textOf(d.path)} hint="0 0 0; 0 0 200; 200 0 200 r60" onDone={(v) => onChange({ path: v, pathId: undefined })} />
          </details>
        </>
      )}
      {view === "lra" && spec && <LraTable spec={spec} put={put} />}
    </section>
  );
}
function TextLine({ label, value, hint, onDone }: { label: string; value: string; hint?: string; onDone: (v: string) => void }) {
  return (
    <Field label={label}>
      <input key={value} aria-label={label} defaultValue={value} placeholder={hint} className={inputCls} onBlur={(e) => e.target.value !== value && onDone(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
      {hint && <span className="mt-1 block text-[11px] text-[#5b6776]">{tr("například: {0}", hint)}</span>}
    </Field>
  );
}
/** L = posuv, R = natočení, A = úhel; přepis tabulky přepočítá body od stejného začátku */
function LraTable({ spec, put }: { spec: TubeSpec; put: (p: PathPoint[]) => void }) {
  const [err, setErr] = useState("");
  const lra = toLra(spec.path);
  const r2 = (v: number) => Math.round(v * 1e4) / 1e4;
  const save = (x: Lra) => {
    try {
      put(toXyz(x, startOf(spec.path), spec.radius));
      setErr("");
    } catch (e) {
      noteBug(e, "tube.lra");
      setErr((e as Error).message);
    }
  };
  const row = (i: number, p: Partial<Lra["rows"][number]>) => save({ ...lra, rows: lra.rows.map((r, k) => (k === i ? { ...r, ...p } : r)) });
  return (
    <div className="space-y-1.5" data-tube-lra={lra.rows.length}>
      <p className="text-[11.5px] leading-snug text-[#5b6776]">{tr("Posuv = rovný kus před ohybem, natočení = o kolik otočit trubku proti předchozímu ohybu, úhel = o kolik ohnout.")}</p>
      {lra.rows.map((r, i) => (
        <div key={i} data-lra-row={i} className="rounded-lg border border-[#e3e8ee] bg-white p-1.5">
          <div className="grid grid-cols-2 gap-1.5">
            <Num label={tr("Posuv {0}", i + 1)} value={r2(r.l)} min={0} onChange={(v) => row(i, { l: v })} />
            <Num label={tr("Natočení {0}", i + 1)} value={r2(r.r)} suffix="°" onChange={(v) => row(i, { r: v })} />
            <Num label={tr("Úhel {0}", i + 1)} value={r2(r.a)} min={0.01} max={340} suffix="°" onChange={(v) => row(i, { a: v })} />
            <Num label={tr("Poloměr {0}", i + 1)} value={r2(r.R)} min={0.01} onChange={(v) => row(i, { R: v })} />
          </div>
          <div className="mt-1.5 flex justify-end gap-1.5">
            <button type="button" className={small} aria-label={tr("Smazat ohyb {0}", i + 1)} title={tr("Smazat ohyb {0}", i + 1)} onClick={() => save({ ...lra, rows: lra.rows.filter((_, k) => k !== i) })}>×</button>
          </div>
        </div>
      ))}
      <Num label={tr("Rovný konec")} value={r2(lra.last)} min={0} onChange={(v) => save({ ...lra, last: v })} />
      <Btn className="min-h-10 w-full" onClick={() => save({ rows: [...lra.rows, { l: lra.last, r: 0, a: 90, R: spec.radius }], last: Math.max(lra.last, 2 * spec.sec.w) })}><span data-lra-add>{tr("Přidat ohyb na konec")}</span></Btn>
      <details>
        <summary className="cursor-pointer text-[12px] text-[#5b6776]">{tr("Vložit tabulku jako text")}</summary>
        <TextLine
          label={tr("Tabulka ohybů")}
          value={[...lra.rows.map((r) => `${r2(r.l)} ${r2(r.r)} ${r2(r.a)} r${r2(r.R)}`), r2(lra.last)].join("; ")}
          hint="140 0 90; 80 90 45 r40; 120"
          onDone={(v) => {
            try {
              save(parseLra(v, spec.radius));
            } catch (e) {
              noteBug(e, "tube.lra-text");
              setErr((e as Error).message);
            }
          }}
        />
      </details>
      {err && <p role="alert" className="rounded bg-brand/10 px-2 py-1 text-[12px] text-brand-600">{err}</p>}
    </div>
  );
}

function Ends({ f, d, round, size, onChange }: { f: ExtFormProps["f"]; d: D; round: boolean; size: number; onChange: Set }) {
  const kinds = ENDS.filter((e) => round || e === "flat" || plain(e));
  const used = (["a", "b"] as const).some((s) => String(d[`${s}End`] ?? "flat") !== "flat");
  return (
    <Box title={tr("Konce trubky")} tag="ends" open={used}>
      {(["a", "b"] as const).map((s) => {
        const kind = String(d[`${s}End`] ?? "flat") as EndKind;
        const name = s === "a" ? tr("Začátek (bod 1)") : tr("Konec (poslední bod)");
        return (
          <div key={s} data-tube-end-side={s} className="space-y-2">
            <Field label={name}>
              <select aria-label={name} className={cn(inputCls, "min-h-10 sm:min-h-0")} value={kind} onChange={(e) => {
                const v = e.target.value as EndKind;
                onChange({ [`${s}End`]: v === "flat" ? undefined : v, ...Object.fromEntries(endFields(v, size).map((x) => [endKey(s, x.key), x.def])) });
              }}>
                {kinds.map((e) => <option key={e} value={e}>{endLabel(e)}</option>)}
              </select>
            </Field>
            {kind !== "flat" && (
              <div className="grid grid-cols-2 gap-2">
                {endFields(kind, size).map((x) => (
                  <Num key={x.key} label={x.label} value={n(d[endKey(s, x.key)], x.def)} min={x.min} max={x.max} suffix={x.unit} hint={x.hint} bind={`${f.id}:data.${endKey(s, x.key)}`} onChange={(v) => onChange({ [endKey(s, x.key)]: v })} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </Box>
  );
}

function Holes({ f, d, spec, onChange }: { f: ExtFormProps["f"]; d: D; spec?: TubeSpec; onChange: Set }) {
  const list = useMemo(() => {
    try {
      return parseHoles(textOf(d.holes));
    } catch (e) {
      noteBug(e, "tube.holes");
      return [];
    }
  }, [d.holes]);
  const put = (h: typeof list) => onChange({ holes: h.length ? h.map((x) => `${x.d} ${x.at} ${x.phi}${x.through ? " skrz" : ""}`).join("; ") : undefined });
  const one = (i: number, p: Partial<(typeof list)[number]>) => put(list.map((h, k) => (k === i ? { ...h, ...p } : h)));
  const pos = spec ? holeRows(spec) : [];
  return (
    <Box title={tr("Díry")} tag="holes" open={list.length > 0}>
      {list.map((h, i) => (
        <div key={`${f.id}.${i}`} data-tube-hole={i} className="rounded-lg border border-[#e3e8ee] bg-white p-1.5">
          <div className="grid grid-cols-2 gap-1.5">
            <Num label={tr("Průměr díry {0}", i + 1)} value={h.d} min={0.1} onChange={(v) => one(i, { d: v })} />
            <Num label={tr("Od začátku po ose {0}", i + 1)} value={h.at} min={0} onChange={(v) => one(i, { at: v })} />
            <Num label={tr("Úhel kolem trubky {0}", i + 1)} value={h.phi} suffix="°" onChange={(v) => one(i, { phi: v })} />
            <label className="flex min-h-10 items-center gap-2 self-end text-[12.5px] text-[#26303b]"><input type="checkbox" checked={h.through} onChange={(e) => one(i, { through: e.target.checked })} className="h-4 w-4 accent-[#E03930]" />{tr("Skrz obě stěny")}</label>
          </div>
          <div className="mt-1 flex items-center gap-2 text-[11.5px] text-[#5b6776]">
            <span className="min-w-0 flex-1">{pos[i] ? `${tr("po ohnutí: {0}", xyz(pos[i].p))}${pos[i].bend ? ` · ${tr("v ohybu {0}", pos[i].bend)}` : ""}` : ""}</span>
            <button type="button" className={small} aria-label={tr("Smazat díru {0}", i + 1)} title={tr("Smazat díru {0}", i + 1)} onClick={() => put(list.filter((_, k) => k !== i))}>×</button>
          </div>
        </div>
      ))}
      <Btn className="min-h-10 w-full" onClick={() => put([...list, { d: Math.max(1, Math.round(n(d.outer, 30) / 4)), at: Math.round(Math.min(50, (spec?.path.length ?? 100) / 4)), phi: 0, through: false }])}><span data-tube-hole-add>{tr("Přidat díru")}</span></Btn>
      {list.length > 0 && <p className="text-[11.5px] leading-snug text-[#5b6776]">{tr("Úhel 0° je na vnější straně prvního ohybu.")}</p>}
    </Box>
  );
}

const TONE = { bad: "bg-brand/10 text-brand-600", warn: "bg-amber-50 text-amber-900", info: "bg-white text-[#5b6776]" };
function Finding({ g }: { g: TubeFinding }) {
  return (
    <details data-tube-finding={g.id} data-level={g.level} className={cn("rounded px-2 py-1.5 text-[12px] leading-snug", TONE[g.level])}>
      <summary className="cursor-pointer font-medium">{g.what}</summary>
      <p className="mt-1">{g.why}.</p>
      <p className="mt-1"><b>{tr("Rada")}:</b> {g.fix}.</p>
      <p className="mt-1 text-[11px] opacity-80">{tr("zdroj")}: {g.src}</p>
    </details>
  );
}

type NumFn = (key: string, label: string, def: number, o?: { min?: number; max?: number; unit?: string; hint?: string }) => React.ReactNode;
function Workshop({ f, doc, spec, num, d, onChange }: { f: ExtFormProps["f"]; doc: ExtFormProps["doc"]; spec: TubeSpec; num: NumFn; d: D; onChange: Set }) {
  const [open, setOpen] = useState(false);
  const { findings, bender: b } = useMemo(() => checkTube(spec, doc), [spec, doc]);
  const real = findings.filter((g) => g.level !== "info");
  return (
    <>
      <section className="space-y-2 rounded-lg border border-[#e3e8ee] bg-[#f8fafc] p-2.5" data-tube-check={real.length}>
        <p className="text-[12.5px] font-semibold text-[#26303b]">{tr("Pro dílnu")}</p>
        <p className="text-[12.5px] text-[#26303b]">{tr("Uříznout")}: <b data-tube-blank={b.blank.toFixed(3)}>{fmt(b.blank)} mm</b></p>
        {real.length === 0 && <p className="rounded bg-[#e7f6ec] px-2 py-1 text-[12px] font-medium text-[#166534]">{tr("V zadaných mezích jde ohnout.")}</p>}
        {real.map((g, i) => <Finding key={i} g={g} />)}
        <Btn primary className="min-h-10 w-full" onClick={() => setOpen(true)}><span data-tube-out-open>{tr("Tabulka ohybů, rozvin a výstupy")}</span></Btn>
      </section>
      <Box title={tr("Ohýbačka a vlastní zkoušky")} tag="machine">
        <div className="grid grid-cols-2 gap-2">
          {num("allowA", tr("Přídavek na začátku"), 0, { min: 0 })}
          {num("allowB", tr("Přídavek na konci"), 0, { min: 0 })}
          {num("clamp", tr("Délka čelisti"), 0, { min: 0, hint: tr("0 = dva průměry") })}
          {num("minRD", tr("Nejmenší poloměr / průměr"), 3, { min: 0.5, unit: "× D" })}
          {num("stock", tr("Délka tyče"), 6000, { min: 0, hint: tr("0 = nehlídat") })}
          {num("tMin", tr("Nejmenší stěna po ohnutí"), 0, { min: 0, hint: tr("0 = nehlídat") })}
          {num("stretch", tr("Prodloužení oblouků"), 0, { min: 0, max: 20, unit: "%" })}
          {num("ovMax", tr("Dovolená ovalita"), 8, { min: 0, unit: "%" })}
          {num("ovTest", tr("Naměřená ovalita"), 0, { min: 0, unit: "%" })}
          {num("floor", tr("Osa ohýbačky nad podlahou"), 0, { min: 0, hint: tr("0 = nehlídat") })}
          {num("bed", tr("Poloviční šířka stroje za hlavou"), 0, { min: 0, hint: tr("0 = nehlídat") })}
        </div>
        <TextLine label={tr("Zkouška odpružení")} value={textOf(d.sbTest)} hint="90 87; 45 43" onDone={(v) => onChange({ sbTest: v || undefined })} />
        <p className="text-[11.5px] leading-snug text-[#5b6776]">{tr("Zkouška: nejdřív úhel nastavený na stroji, potom naměřený na trubce.")}</p>
      </Box>
      {open && <TubeWindow name={f.name} doc={doc} spec={spec} onClose={() => setOpen(false)} />}
    </>
  );
}

function TubeWindow({ name, doc, spec, onClose }: { name: string; doc: ExtFormProps["doc"]; spec: TubeSpec; onClose: () => void }) {
  const ends = cutEnds(spec);
  const [which, setWhich] = useState<Which>(ends.length ? "ends" : "all");
  const [csv, setCsv] = useState("");
  const { findings, bender: b } = useMemo(() => checkTube(spec, doc), [spec, doc]);
  const pt = useMemo(() => {
    try {
      return { pt: tubePattern(spec, name, which) };
    } catch (e) {
      noteBug(e, "tube.pattern");
      return { err: (e as Error).message };
    }
  }, [spec, name, which]);
  const q = name.replace(/"/g, "");
  const th = "px-1 py-1.5 sm:px-2 text-right font-medium";
  return (
    <BigWindow
      title={tr("Trubka: {0}", name)}
      onClose={onClose}
      footer={
        <div className="space-y-2">
          <Outputs command={(w) => `trubka rozvin ${w} ${which === "ends" ? "konce" : "celá"} "${q}"`} />
          <div className="flex flex-wrap items-center gap-2">
            <Btn onClick={() => void extApiRef.current?.().runText?.(`trubka csv "${q}"`).then((t) => setCsv((/✓\s*(?:L\d+\s*)?(.*)/.exec(t)?.[1] ?? t).trim()))}><span data-out="csv">{tr("Tabulka ohybů (CSV)")}</span></Btn>
            {csv && <span role="status" className="text-[12px] text-[#166534]">{csv}</span>}
          </div>
        </div>
      }
    >
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <div className="overflow-x-auto rounded-lg border border-[#e3e8ee]">
            <table className="w-full whitespace-nowrap text-[12.5px] tabular-nums text-[#26303b]" data-tube-table>
              <thead className="bg-[#f3f6f9]"><tr>{["č.", tr("posuv"), tr("natočení"), tr("úhel"), tr("nastavit"), tr("poloměr"), tr("oblouk")].map((x) => <th key={x} className={th}>{x}</th>)}</tr></thead>
              <tbody>
                {bendRows(b).map((r) => <tr key={r.n} className="border-t border-[#e3e8ee]">{[r.n, r.l, `${r.r}°`, `${r.a}°`, `${r.set}°`, r.R, r.arc].map((x, i) => <td key={i} className="px-1 py-1.5 sm:px-2 text-right">{x}</td>)}</tr>)}
                <tr className="border-t border-[#e3e8ee]"><td className="px-1 py-1.5 sm:px-2 text-right">{tr("konec")}</td><td className="px-1 py-1.5 sm:px-2 text-right">{fmt(b.feed.last)}</td><td colSpan={5} /></tr>
              </tbody>
            </table>
          </div>
          <p className="text-[12px] text-[#5b6776]">{springText(b)}</p>
          <div className="space-y-1.5">{findings.map((g, i) => <Finding key={i} g={g} />)}</div>
          <details className="text-[12px] text-[#26303b]">
            <summary className="cursor-pointer font-medium">{tr("Údaje pro dílnu")}</summary>
            <pre className="mt-1 whitespace-pre-wrap font-sans leading-relaxed">{[...tubeText(spec, name, doc), ...findings.map(findingText)].join("\n")}</pre>
          </details>
        </div>
        <div className="min-w-0">
          <Seg value={which === "ends" ? "ends" : "all"} options={[...(ends.length ? [{ v: "ends" as const, l: tr("Šablony konců") }] : []), { v: "all" as const, l: tr("Celý plášť") }]} onChange={(v) => setWhich(v)} />
          {pt.pt ? <PatternView pt={pt.pt} big className="mt-2 h-[52vh] lg:h-[62vh]" /> : <p role="alert" className="mt-2 rounded bg-brand/10 p-2 text-[12.5px] text-brand-600">{pt.err}</p>}
        </div>
      </div>
    </BigWindow>
  );
}
registerExtUi(BENT, { Form: TubeForm });
