"use client";
/**
 * Okno Materiály a převody (vlna 28, NM28-07): hledání podle kteréhokoli označení, filtr, porovnání vedle sebe, vložení do dílu,
 * razítka a kusovníku; převod tvrdosti a drsnosti. Počítá i píše stejně jako příkazy `materiál …` a `převod …` (w28material/).
 */
import { useMemo, useState } from "react";
import { tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import { convertHardness, type HardnessScale } from "@/cad/w28material/hardness";
import { convertTo, filterBy, find, ELEMENTS, library, stdLabel, STDS, type Filter, type Hit, type Mat, type PropKey, type Std } from "@/cad/w28material/library";
import { q } from "@/cad/w28material/parse";
import { PROCESSES } from "@/cad/w28material/roughness";
import { brief, calcLine, chemRows, compareRows, equivalentLines, evidence, groupLabel, GROUPS, hardnessAnswer, HARD_SCALES, heatRows, namesRows, otherRows, processLabel, PROP_LABEL, roughnessAnswer, sinterAnswer, sourcesOf, strengthRows, tri, usageNotes, type RoughIn } from "@/cad/w28material/text";
import { Num } from "./props";
import { Btn, Field, FloatPanel, inputCls, Segmented, selectCls } from "./ui";

type Tab = "mat" | "hard" | "rough";
const H = "mt-2.5 mb-1 text-[11px] font-semibold uppercase tracking-wide text-[#5b6776]";
const LINK = "min-h-9 text-[12px] font-medium text-brand underline underline-offset-2";

/** tabulka: první sloupec popisky; široká se posouvá uvnitř okna */
function Table({ head, rows, mark }: { head?: string[]; rows: string[][]; mark?: string }) {
  return (
    <div className="overflow-x-auto" {...(mark ? { [`data-${mark}`]: "" } : {})}>
      <table className="w-full text-[11.5px] tabular-nums">
        {head && <thead><tr>{head.map((h, i) => <th key={i} className="border-b border-[#dde3ea] px-1.5 py-1 text-left font-semibold">{h}</th>)}</tr></thead>}
        <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-[#edf1f5]">{r.map((c, k) => <td key={k} className={`px-1.5 py-1 align-top ${k ? "" : "text-[#5b6776]"}`}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
function Lines({ lines, ok, mark }: { lines: string[]; ok: boolean; mark: string }) {
  return (
    <div {...{ [`data-${mark}`]: ok ? "ok" : "none" }} className={`mt-2 rounded border px-2.5 py-2 text-[12px] leading-snug ${ok ? "border-[#dde3ea] bg-white" : "border-brand/30 bg-brand/5"}`}>
      {lines.map((l, i) => <p key={i} className={i ? "mt-1 text-[11.5px] text-[#5b6776]" : "text-[13px] font-semibold"}>{l.replace(/^✗ /, "")}</p>)}
    </div>
  );
}

function Detail({ mat, doc, run, onCompare, inCompare, onPick }: { mat: Mat; doc?: CadDoc; run: (line: string) => unknown; onCompare: () => void; inCompare: boolean; onPick: (m: Mat) => void }) {
  const [std, setStd] = useState<Std | "">("");
  const [name, setName] = useState(mat.std.WNr?.[0] && mat.kind === "metal" ? mat.name : mat.names[0] ?? mat.name);
  const [sent, setSent] = useState("");
  const [poro, setPoro] = useState(20);
  const [solid, setSolid] = useState(8.8);
  const asm = doc?.kind === "assembly";
  const strength = mat.kind === "metal" ? strengthRows(mat) : [];
  const eq = std ? convertTo(mat.std.WNr?.[0] ?? mat.name, std).filter((e) => e.from.mat === mat) : [];
  const sintered = mat.kind === "bearing" || mat.kind === "pm";
  const si = sintered ? sinterAnswer(solid, poro) : null;
  return (
    <div data-mat-detail={mat.name}>
      <p className="text-[15px] font-semibold">{mat.name}</p>
      <p className="text-[12px] text-[#5b6776]">{[groupLabel(mat.group), mat.kind === "metal" ? evidence(mat) : ""].filter(Boolean).join(" · ")}</p>
      <div className="mt-2 rounded border border-[#dde3ea] bg-[#f7f9fb] p-2">
        <Field label={tr("Označení do dílu, razítka a kusovníku")}>
          <select data-mat-name className={selectCls} value={name} onChange={(e) => (setSent(""), setName(e.target.value))}>
            {(mat.kind === "metal" ? STDS.flatMap((s) => (mat.std[s] ?? []).map((x) => [x, `${stdLabel(s)}: ${x}`])) : mat.names.map((x) => [x, x])).map(([v, l], i) => <option key={i} value={v}>{l}</option>)}
          </select>
        </Field>
        <div className="mt-1.5 flex flex-wrap gap-2">
          <Btn primary disabled={!doc || asm || sent === name} title={asm ? tr("V sestavě se materiál zadává jednotlivým dílům.") : undefined} onClick={() => (setSent(name), void run(`materiál použít ${q(name)}`))}>{sent === name ? tr("Vloženo do dílu") : tr("Vložit do dílu")}</Btn>
          <Btn onClick={onCompare}>{inCompare ? tr("Odebrat z porovnání") : tr("Přidat k porovnání")}</Btn>
        </div>
        {asm && <p className="mt-1 text-[11.5px] text-[#5b6776]">{tr("V sestavě se materiál zadává jednotlivým dílům.")}</p>}
      </div>
      {mat.kind === "metal" ? (
        <>
          <p className={H}>{tr("Označení v jiných normách")}</p>
          <Table mark="mat-names" rows={namesRows(mat)} />
          <div className="mt-1.5 flex items-center gap-2 text-[12px]">
            <span className="shrink-0">{tr("Převést na")}</span>
            <select data-mat-std aria-label={tr("Převést na")} className={selectCls} value={std} onChange={(e) => setStd(e.target.value as Std | "")}>
              <option value="">{tr("vyberte normu")}</option>
              {STDS.map((s) => <option key={s} value={s}>{stdLabel(s)}</option>)}
            </select>
          </div>
          {std && <Lines mark="mat-equivalent" {...equivalentLines(mat.name, std, eq)} />}
          <p className={H}>{tr("Pevnost podle stavu a tloušťky")}</p>
          {strength.length ? <Table mark="mat-strength" head={[tr("stav"), tr("tloušťka"), "Re MPa", "Rm MPa", "A %", "HB", ""]} rows={strength} /> : <p className="text-[12px] text-[#5b6776]">{tr("Údaj nemám – žádný čtený zdroj ho neuvádí.")}</p>}
          <p className="mt-1 text-[11.5px] text-[#5b6776]">{calcLine(mat)}</p>
        </>
      ) : mat.names.length > 1 ? <p className="mt-2 text-[12px]">{tr("jiné názvy: {0}", mat.names.filter((x) => x !== mat.name).join(", "))}</p> : null}
      <p className={H}>{tr("Vlastnosti")}</p>
      <Table mark="mat-props" rows={[...otherRows(mat), ...heatRows(mat)]} />
      {mat.chem.length > 0 && (<><p className={H}>{tr("Složení [%]")}</p><Table head={["", ...ELEMENTS]} rows={chemRows(mat)} /></>)}
      {usageNotes(mat).map((t, i) => <p key={i} className="mt-2 text-[12px] leading-snug">{t}</p>)}
      {mat.name === "POM-C" || mat.name === "POM-H" ? <button type="button" className={LINK} onClick={() => onPick(library().find((m) => m.name === (mat.name === "POM-C" ? "POM-H" : "POM-C"))!)}>{mat.name === "POM-C" ? "POM-H" : "POM-C"}</button> : null}
      {si && (
        <>
          <p className={H}>{tr("Hustota z pórovitosti")}</p>
          <div className="grid grid-cols-2 gap-x-2">
            <Num label={tr("Pórovitost")} suffix="%" length={false} min={0} max={59} value={poro} onChange={setPoro} />
            <Num label={tr("Hustota plného materiálu")} suffix="g/cm³" length={false} min={0.1} step={0.1} value={solid} onChange={setSolid} />
          </div>
          <Lines mark="mat-sinter" lines={si.lines} ok={si.ok} />
        </>
      )}
      <details className="mt-2 border-t border-[#edf1f5] pt-1.5">
        <summary className="cursor-pointer text-[12px] font-medium">{tr("Zdroje ({0})", sourcesOf(mat).length)}</summary>
        <ul className="mt-1 space-y-1 text-[11.5px]">{sourcesOf(mat).map((s) => <li key={s.url}><a className="text-brand underline underline-offset-2" href={s.url} target="_blank" rel="noreferrer">{s.title}</a></li>)}</ul>
      </details>
    </div>
  );
}

const LIMITS: [PropKey, "min" | "max"][] = [["re", "min"], ["rm", "min"], ["tmax", "min"], ["rho", "max"]];
function Materials({ doc, run }: { doc?: CadDoc; run: (line: string) => unknown }) {
  const [text, setText] = useState("");
  const [group, setGroup] = useState("");
  const [lim, setLim] = useState<Partial<Record<PropKey, number>>>({});
  const [open, setOpen] = useState<Mat | null>(null);
  const [cmp, setCmp] = useState<Mat[]>([]);
  const [side, setSide] = useState(false);
  const f = LIMITS.flatMap(([k, m]): Filter[] => (lim[k] ? [{ k, [m]: lim[k] }] : []));
  const on = text.trim() !== "" || group !== "" || f.length > 0;
  const hits = useMemo(() => {
    if (!on) return [];
    const all = text.trim() ? find(text, 400) : library().map((mat): Hit => ({ mat, name: mat.name, exact: false }));
    const keep = new Set(filterBy(all.map((h) => h.mat), f));
    return all.filter((h) => keep.has(h.mat) && (!group || h.mat.group === group));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- f je jen přepis lim
  }, [text, group, lim, on]);
  const toggle = (m: Mat) => setCmp((c) => (c.includes(m) ? c.filter((x) => x !== m) : c.length < 6 ? [...c, m] : c));
  const L = PROP_LABEL();
  const bar = cmp.length > 0 && (
    <div data-mat-compare-bar={cmp.length} className="sticky top-0 z-10 mb-2 flex flex-wrap items-center gap-1.5 rounded border border-[#dde3ea] bg-white px-2 py-1.5 text-[12px]">
      {cmp.map((m) => <button key={m.id} type="button" aria-label={tr("Odebrat {0} z porovnání", m.name)} className="min-h-8 rounded bg-[#eef2f6] px-2" onClick={() => toggle(m)}>{m.name} ×</button>)}
      <Btn primary disabled={cmp.length < 2} onClick={() => setSide((v) => !v)}>{side ? tr("Zpět") : tr("Porovnat")}</Btn>
    </div>
  );
  if (side && cmp.length > 1)
    return (
      <div>
        {bar}
        <Table mark="mat-compare" head={["", ...cmp.map((m) => m.name)]} rows={compareRows(cmp)} />
        <p className="mt-1.5 text-[11.5px] text-[#5b6776]">{tr("– = údaj nemám. Hodnoty platí pro uvedený stav a tloušťku; u plastů, karbidů a keramiky jsou typické, ne zaručené.")}</p>
        <Btn className="mt-2 w-full" onClick={() => void run(`materiál porovnat ${cmp.map((m) => m.std.WNr?.[0] ?? m.name).join("; ")}`)}>{tr("Zapsat do protokolu")}</Btn>
      </div>
    );
  if (open)
    return (
      <div>
        {bar}
        <button type="button" data-mat-back className={LINK} onClick={() => setOpen(null)}>{tr("‹ zpět na seznam")}</button>
        <Detail key={open.id} mat={open} doc={doc} run={run} onCompare={() => toggle(open)} inCompare={cmp.includes(open)} onPick={setOpen} />
      </div>
    );
  return (
    <div>
      {bar}
      <input data-mat-search type="search" autoComplete="off" className={inputCls} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("11 523, 1.2379, SUS304, 4140, POM-C…")} aria-label={tr("Hledat materiál podle označení v kterékoli normě")} />
      <Field label={tr("Skupina")}>
        <select data-mat-group className={selectCls} value={group} onChange={(e) => setGroup(e.target.value)}>
          <option value="">{tr("všechny")}</option>
          {GROUPS.map((g) => <option key={g} value={g}>{groupLabel(g)}</option>)}
        </select>
      </Field>
      <details className="mt-1">
        <summary className="cursor-pointer py-1 text-[12px] font-medium">{tr("Filtr podle vlastností (0 = nezadáno)")}</summary>
        <div className="grid grid-cols-2 gap-x-2">
          {LIMITS.map(([k, m]) => <Num key={k} label={`${L[k][0]} ${m === "min" ? tr("aspoň") : tr("nejvýš")}`} suffix={L[k][1]} length={false} min={0} step={k === "rho" ? 0.1 : 10} value={lim[k] ?? 0} onChange={(v) => setLim((o) => ({ ...o, [k]: v }))} />)}
        </div>
      </details>
      {on ? <p data-mat-count={hits.length} className="mt-1.5 text-[11.5px] text-[#5b6776]">{hits.length ? tr("nalezeno: {0}", hits.length) : tr("Nic takového v knihovně není. Neznámou hodnotu filtr nepustí.")}</p> : <p className="mt-2 text-[12px] text-[#5b6776]">{tr("Napište označení z výkresu v jakékoli normě, nebo vyberte skupinu. V knihovně je {0} materiálů.", library().length)}</p>}
      <ul className="mt-1 divide-y divide-[#edf1f5]">
        {hits.slice(0, 60).map((h) => (
          <li key={h.mat.id} className="flex items-stretch">
            <button type="button" data-mat-hit={h.mat.name} className="min-h-11 flex-1 px-1 py-1.5 text-left hover:bg-[#f3f6f9]" onClick={() => setOpen(h.mat)}>
              <span className="block text-[13px] font-semibold">{h.mat.name}{h.mat.std.WNr && h.mat.std.WNr[0] !== h.mat.name ? <span className="font-normal text-[#5b6776]"> {h.mat.std.WNr[0]}</span> : null}{h.name !== h.mat.name && h.name !== h.mat.std.WNr?.[0] ? <span className="font-normal text-[#5b6776]"> = {h.std ? `${stdLabel(h.std)} ` : ""}{h.name}</span> : null}</span>
              <span className="block text-[11.5px] text-[#5b6776]">{brief(h.mat)}</span>
            </button>
            <label className="flex min-w-11 items-center justify-center" title={tr("Porovnat")}><input type="checkbox" data-mat-check={h.mat.name} className="size-4" aria-label={tr("Přidat {0} k porovnání", h.mat.name)} checked={cmp.includes(h.mat)} onChange={() => toggle(h.mat)} /></label>
          </li>
        ))}
      </ul>
      {hits.length > 60 && <p className="mt-1 text-[11.5px] text-[#5b6776]">{tr("a dalších {0} – zpřesněte hledání", hits.length - 60)}</p>}
    </div>
  );
}

function Hardness({ run }: { run: (line: string) => unknown }) {
  const [scale, setScale] = useState<HardnessScale | "ShoreA" | "ShoreD">("HRC");
  const [v, setV] = useState(45);
  const [mat, setMat] = useState("");
  const hit = mat.trim() ? find(mat).find((h) => h.exact)?.mat : undefined;
  const r = hardnessAnswer(scale, v, hit, mat.trim() && !hit ? mat.trim() : undefined);
  const pick = (s: typeof scale) => {
    const x = scale !== "ShoreA" && scale !== "ShoreD" && s !== "ShoreA" && s !== "ShoreD" ? convertHardness(scale, v)?.[s] : undefined;
    setScale(s);
    if (x !== undefined) setV(x);
  };
  return (
    <div data-hard={r.ok ? "ok" : "none"} data-hard-values={JSON.stringify(r.values)}>
      <div className="grid grid-cols-2 gap-x-2">
        <Num label={tr("Hodnota")} suffix="" length={false} min={0} value={v} onChange={setV} />
        <Field label={tr("Stupnice")}>
          <select data-hard-scale className={selectCls} value={scale} onChange={(e) => pick(e.target.value as typeof scale)}>
            {HARD_SCALES.map((s) => <option key={s} value={s}>{s === "Rm" ? tr("pevnost MPa") : s}</option>)}
            <option value="ShoreA">Shore A</option>
            <option value="ShoreD">Shore D</option>
          </select>
        </Field>
      </div>
      <Field label={tr("Materiál (nepovinné)")} hint={tr("převod platí jen pro nelegované a nízkolegované oceli")}><input className={inputCls} value={mat} placeholder="42CrMo4" onChange={(e) => setMat(e.target.value)} /></Field>
      <Lines mark="hard-result" lines={r.lines} ok={r.ok} />
      <Btn className="mt-2 w-full" disabled={!r.ok} onClick={() => void run(`převod tvrdost ${v} ${scale === "Rm" ? "MPa" : scale}${mat.trim() ? ` materiál ${mat.trim()}` : ""}`)}>{tr("Zapsat do protokolu")}</Btn>
    </div>
  );
}

function Roughness({ run }: { run: (line: string) => unknown }) {
  const [k, setK] = useState<RoughIn["k"] | "uin">("Ra");
  const [v, setV] = useState(1.6);
  const [id, setId] = useState("grind");
  const whole = k === "N" || k === "tri" || k === "gost";
  const q0: RoughIn = k === "process" ? { k, id } : k === "N" || k === "tri" || k === "gost" ? { k, n: Math.round(v) } : k === "uin" ? { k: "Ra", v: v * 0.0254 } : { k, v };
  const r = roughnessAnswer(q0);
  const START: Record<string, number> = { Ra: 1.6, Rz: 10, Rq: 1.8, uin: 63, N: 7, tri: 2, gost: 7 };
  const line = k === "process" ? id : k === "N" ? `N${v}` : k === "tri" ? tri(v) : k === "gost" ? `třída ${v}` : k === "uin" ? `${v} uin` : `${k} ${v}`;
  return (
    <div data-rough={r.ok ? "ok" : "none"}>
      <div className="grid grid-cols-2 gap-x-2">
        <Field label={tr("Zadáno")}>
          <select data-rough-kind className={selectCls} value={k} onChange={(e) => (setK(e.target.value as typeof k), setV(START[e.target.value] ?? 1))}>
            <option value="Ra">Ra [µm]</option>
            <option value="Rz">Rz [µm]</option>
            <option value="uin">Ra [µin]</option>
            <option value="Rq">RMS / Rq [µm]</option>
            <option value="N">{tr("třída N1 až N12")}</option>
            <option value="tri">{tr("staré značky ∇")}</option>
            <option value="gost">{tr("třída GOST 1 až 14")}</option>
            <option value="process">{tr("způsob obrábění")}</option>
          </select>
        </Field>
        {k === "process" ? (
          <Field label={tr("Způsob")}><select className={selectCls} value={id} onChange={(e) => setId(e.target.value)}>{PROCESSES.map((p) => <option key={p.id} value={p.id}>{processLabel(p.id)}</option>)}</select></Field>
        ) : <Num label={tr("Hodnota")} suffix="" length={false} min={0} step={whole ? 1 : 0.1} value={v} onChange={(x) => setV(whole ? Math.round(x) : x)} />}
      </div>
      <Lines mark="rough-result" lines={r.lines} ok={r.ok} />
      <Btn className="mt-2 w-full" disabled={!r.ok} onClick={() => void run(`převod drsnost ${line}`)}>{tr("Zapsat do protokolu")}</Btn>
    </div>
  );
}

export function MaterialsPanel({ doc, run, onClose }: { doc?: CadDoc; run: (line: string) => unknown; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("mat");
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const [width] = useState(() => (typeof window === "undefined" ? 460 : Math.min(460, window.innerWidth - 16)));
  return (
    <FloatPanel winId="materials" title={tr("Materiály a převody")} tab={tr("Materiály")} icon="materials" tone="tool" onClose={onClose} width={width}>
      <div data-materials-panel={tab} className={phone ? "max-h-[62vh] overflow-y-auto pr-1" : "max-h-[72vh] overflow-y-auto pr-1"}>
        <Segmented size="sm" value={tab} options={[{ v: "mat", l: tr("Materiály") }, { v: "hard", l: tr("Tvrdost") }, { v: "rough", l: tr("Drsnost") }]} onChange={setTab} />
        {doc?.materialName && tab === "mat" && <p data-mat-current className="my-1.5 text-[11.5px] text-[#5b6776]">{tr("V dílu je: {0}", doc.materialName)}</p>}
        <div className="mt-2">{tab === "mat" ? <Materials doc={doc} run={run} /> : tab === "hard" ? <Hardness run={run} /> : <Roughness run={run} />}</div>
      </div>
    </FloatPanel>
  );
}
