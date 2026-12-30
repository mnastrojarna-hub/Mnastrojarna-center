"use client";
/**
 * Okno „Bez výkresu“ (BD28-04): klepnu na plochu → vyberu význam → vidím barvu a legendu s počtem ploch. Všechno se zapisuje
 * textovým příkazem jako z konzole (`tolerance plocha …`, `barvy …`, `barevná tabulka …`), takže platí tatáž pravidla.
 * Návrhy programu jsou označené a neplatí, dokud je uživatel nepotvrdí.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { FaceLite } from "@/cad/agent";
import { cad } from "@/cad/client";
import { geometrySig } from "@/cad/engine/result-key";
import { tr } from "@/cad/i18n";
import type { CadDoc, GdtSymbol } from "@/cad/types";
import { findings, stops } from "@/cad/w28bezvykresu/check";
import { factsLine, nFaces, tableTitle } from "@/cad/w28bezvykresu/legend";
import { legendOf, paintStale } from "@/cad/w28bezvykresu/paint";
import { proposals } from "@/cad/w28bezvykresu/propose";
import { factWords, faceHead, tableScript } from "@/cad/w28bezvykresu/script";
import { sheetsBehind } from "@/cad/w28bezvykresu/sheet-state";
import { tableOf } from "@/cad/w28bezvykresu/sig";
import { factsOf, holeFaces } from "@/cad/w28bezvykresu/spec";
import { GDT_NAME, readTable, rowLabel, rowOf, TEMPLATE_IDS, templateName, type TemplateId } from "@/cad/w28bezvykresu/table";
import { TAG_GROUPS, tagGroupName, type TagGroup } from "@/cad/w28bezvykresu/tags";
import { evalNumText } from "@/cad/w25gui18/num-expr";
import { getNumScope } from "@/cad/w25gui18/num-scope";
import { reportGuiError } from "../gui-error-report";
import { FloatPanel } from "../ui";
import { FileColors } from "./file-colors";
import { ChangesSection } from "./changes-section";
import { MeasureSection } from "./measure-section";
import { TechSection } from "./tech-section";

const TPL_CMD: Record<TemplateId, string> = { toolshop: "nástrojárna", machining: "obrábění", empty: "prázdná" };
const TAP = "min-h-10 rounded-lg border px-2.5 py-1.5 text-[13px] leading-tight disabled:opacity-40 sm:min-h-8 sm:px-2 sm:py-1 sm:text-[12.5px]";
const CHIP = `${TAP} border-[#cfd6de] bg-white text-[#26303b] hover:bg-[#eef3f8]`;
const INPUT = "min-h-10 w-full min-w-0 rounded border border-[#cfd6de] bg-white px-2 py-1 text-[13px] sm:min-h-8 sm:text-[12.5px]";
const HEAD = "text-[11px] font-semibold uppercase tracking-wide text-[#5b6776]";
const GDT: GdtSymbol[] = ["flat", "pos", "perp", "par", "conc", "cyl", "runout", "straight", "circ", "sym", "angle", "truns"];
const num = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");

const Dot = ({ c, big }: { c?: string; big?: boolean }) => <span aria-hidden className={`${big ? "h-6 w-6" : "h-4 w-4"} inline-block shrink-0 rounded border border-black/25`} style={c ? { background: c } : { background: "repeating-linear-gradient(45deg,#fff 0 3px,#d3dae2 3px 6px)" }} />;

export function MbdPanel({ doc, sel, run, tags, onTags, onSelect, onClose }: { doc: CadDoc; tags: readonly TagGroup[]; onTags: (g: TagGroup[]) => void; sel: readonly number[]; run: (cmd: string) => Promise<string>; onSelect: (faces: number[]) => void; onClose: () => void }) {
  const [topo, setTopo] = useState<{ sig: string; faces: FaceLite[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  /** rozepsaná obecná tolerance; null = ukazuje se platná */
  const [gen, setGen] = useState<string | null>(null);
  /** odkaz z posledního balíčku – dá se zkopírovat i bez otevření legendy */
  const [link, setLink] = useState("");
  const [own, setOwn] = useState("");
  const [g, setG] = useState<{ s: GdtSymbol; v: string; d: string }>({ s: "flat", v: "", d: "" });
  const [row, setRowIn] = useState<{ when: string; /** null = navržená nepoužitá barva */ color: string | null }>({ when: "", color: null });
  const file = useRef<HTMLInputElement>(null);
  const [size] = useState(() => (typeof window === "undefined" ? { w: 340, phone: false } : { w: Math.min(350, window.innerWidth - 16), phone: window.innerWidth < 640 }));
  const sig = geometrySig(doc);

  useEffect(() => {
    let live = true;
    cad.topology({ ...doc, activeBody: undefined })
      .then((t) => live && setTopo({ sig, faces: t?.faces ?? [] }))
      .catch((e) => {
        if (!live) return;
        reportGuiError("model.mbd", e);
        setMsg({ ok: false, t: tr("Plochy dílu se nepodařilo načíst. Zavřete okno a otevřete ho znovu.") });
      });
    return () => {
      live = false;
    };
    // plochy závisí jen na geometrii; změna údajů je znovu nečte
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const faces = topo?.sig === sig ? topo.faces : null;
  const { facts } = useMemo(() => (faces ? factsOf(doc, faces) : { facts: new Map() }), [doc, faces]);
  const props = useMemo(() => (faces ? proposals(doc, faces, facts) : []), [doc, faces, facts]);
  const found = useMemo(() => (faces ? findings(doc, faces) : []), [doc, faces]);
  const open = stops(found).length;
  const general = [doc.mbd?.general?.tol, doc.mbd?.general?.ra].filter(Boolean).join(" ");
  const holes = useMemo(() => (faces ? holeFaces(doc, faces) : new Map()), [doc, faces]);
  const table = tableOf(doc);
  const newColor = row.color ?? freeColor(table.rows.map((r) => r.color));
  const on = !!doc.mbd?.on;
  const stale = paintStale(doc);
  const legend = useMemo(() => legendOf(doc), [doc]);
  const old = sheetsBehind(doc).length;

  const exec = async (cmd: string, good?: string): Promise<boolean> => {
    setBusy(true);
    try {
      const out = await run(cmd);
      const lines = out.split("\n").map((l) => l.trim());
      if (/ odkaz$/.test(cmd)) setLink(/https?:\/\/\S+#\S+/.exec(out)?.[0] ?? "");
      const bad = lines.find((l) => l.startsWith("✗"));
      setMsg(bad ? { ok: false, t: bad.replace(/^✗\s*(?:[^\s:]+ \d+:\s*)?/, "") } : { ok: true, t: good ?? (lines.find((l) => l.startsWith("✓")) ?? "").replace(/^✓\s*/, "") });
      return !bad;
    } catch (e) {
      reportGuiError("model.mbd", e);
      setMsg({ ok: false, t: tr("Nepodařilo se to uložit. Zkuste to znovu.") });
      return false;
    } finally {
      setBusy(false);
    }
  };
  // údaj bez zapnutých barev by nebylo vidět: první údaj z okna barvy zapne
  const paintOn = on ? "" : "\nbarvy podle tolerancí";
  const picked = sel.filter((i) => faces?.some((f) => f.index === i));
  const at = picked.map((i) => `F${i + 1}`).join(", ");
  const set = (words: string) => exec(`${faceHead()} ${at} ${words}${paintOn}`);

  const info = (i: number) => {
    const f = faces?.find((x) => x.index === i);
    const h = holes.get(i);
    const kind = f?.cyl ? `${f.cyl.inner ? tr("díra") : tr("čep")} Ø${num(2 * f.cyl.r)}` : f?.planar ? tr("rovina") : tr("plocha");
    return { f, h, kind };
  };
  const all = picked.map(info);
  const tapped = all.length > 0 && all.every((x) => x.h?.kind === "tapped");
  const inner = all.length > 0 && !tapped && all.every((x) => x.f?.cyl?.inner && !x.f.cyl.cone && x.h?.kind !== "tapped");
  const outer = all.length > 0 && all.every((x) => x.f?.cyl && !x.f.cyl.inner && !x.f.cyl.cone);
  const planar = all.length > 0 && all.every((x) => x.f?.planar);
  const nextDatum = "ABCDEFGHJKLMNPRSTUVWXYZ".split("").find((x) => !doc.functional?.some((m) => m.kind === "datum" && m.label === x)) ?? "Z";
  const thr = tapped ? String(all[0].h?.thread ?? "").split("-")[0] : "";
  const quick: { label: string; words: string }[] = [
    ...(inner ? ["H7", "H8", "H6", "G7", "N7"] : outer ? ["h6", "g6", "f7", "k6", "m6"] : []).map((z) => ({ label: z, words: z })),
    ...(tapped ? ["6H", "6G", "5H"].map((c) => ({ label: `${thr}-${c}`, words: `${thr}-${c}` })) : []),
    ...(planar ? [{ label: tr("Dosedací plocha"), words: "dosedací" }] : []),
    ...(planar && picked.length === 1 ? [{ label: tr("Základna {0}", nextDatum), words: `základna ${nextDatum}` }] : []),
    ...["0,8", "1,6", "3,2"].map((v) => ({ label: `Ra ${v}`, words: `Ra ${v}` })),
  ];
  const has = picked.some((i) => facts.has(i) && facts.get(i)!.marks.length);
  const pickedOwn = async () => {
    if (own.trim() && (await set(own.trim()))) setOwn("");
  };
  // hodnota tolerance smí být i vzorec; „Ø“ před ní (kruhové pole polohy) zůstane
  const addGtol = async () => {
    const dia = /^\s*[Øø⌀]\s*/.exec(g.v)?.[0] ?? "";
    const v = evalNumText(g.v.slice(dia.length), getNumScope(), { min: 0.0001 });
    if (!v.ok) return setMsg({ ok: false, t: v.error });
    const datum = g.d.trim().toUpperCase().split(/[\s|]+/).filter(Boolean).join("|");
    if (await set(factWords({ gtol: [{ symbol: g.s, value: `${dia ? "Ø" : ""}${String(Math.round(v.value * 1e4) / 1e4).replace(".", ",")}`, ...(datum ? { datum } : {}) }] }))) setG({ ...g, v: "" });
  };
  const saveGeneral = async () => {
    const t = (gen ?? "").trim();
    if (await exec(t ? `tolerance obecná ${t}` : "tolerance obecná zrušit")) setGen(null);
  };
  const loadFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const t = readTable(await f.text(), f.name);
      await exec(tableScript(t, "cs").join("\n"), tr("Tabulka „{0}“ je v dokumentu.", t.name));
    } catch (e) {
      setMsg({ ok: false, t: e instanceof Error ? e.message : String(e) }); // soubor není tabulka – důvod říká readTable
    }
  };

  return (
    <FloatPanel winId="mbd" title={tr("Bez výkresu")} icon="mbd" tone="tool" onClose={onClose} width={size.w}>
      <div data-mbd-panel data-mbd-state={!faces ? "loading" : stale ? "stale" : on ? "on" : "off"} data-mbd-proposals={props.length} className={`${size.phone ? "max-h-[44vh]" : "max-h-[72vh]"} space-y-3 overflow-y-auto pr-0.5 text-[12.5px]`}>
        <label className="flex min-h-10 cursor-pointer items-center gap-2 sm:min-h-8">
          <input type="checkbox" data-mbd-on role="switch" checked={on} disabled={busy} onChange={() => void exec(on ? "barvy podle tolerancí vyp" : "barvy podle tolerancí")} className="h-5 w-5 accent-[#E03930]" />
          <span className="font-medium text-[#26303b]">{tr("Obarvit plochy podle tolerancí")}</span>
        </label>
        {stale && (
          <div role="alert" data-mbd-stale className="flex flex-wrap items-center gap-2 rounded bg-amber-50 px-2 py-1.5 leading-snug text-[#7a4b00]">
            <span className="min-w-0 flex-1">{tr("Model nebo údaje se změnily, barvy proto nejsou vidět.")}</span>
            <button type="button" data-mbd-repaint disabled={busy} onClick={() => void exec("barvy podle tolerancí")} className={`${TAP} border-amber-400 bg-white font-medium`}>{tr("Obarvit znovu")}</button>
          </div>
        )}

        <section data-mbd-face={at}>
          <h4 className={HEAD}>{tr("Vybraná plocha")}</h4>
          {!faces ? (
            <p role="status" className="mt-1 text-[#5b6776]">{tr("Čtu plochy dílu…")}</p>
          ) : !picked.length ? (
            <p className="mt-1 leading-snug text-[#5b6776]">{tr("Klepněte na plochu v modelu a vyberte, co pro ni platí.")}</p>
          ) : (
            <div className="mt-1 space-y-2">
              {picked.slice(0, 4).map((i) => {
                const x = info(i);
                const r = rowOf(table, facts.get(i));
                return (
                  <p key={i} className="flex items-start gap-2 leading-snug">
                    <Dot c={r?.color} />
                    <span className="min-w-0"><b>F{i + 1}</b> {x.kind}{x.h ? ` · ${x.h.name}` : ""}<span data-mbd-facts={i + 1} className="block text-[#5b6776]">{factsLine(facts.get(i)) || tr("obecná tolerance")}</span></span>
                  </p>
                );
              })}
              {picked.length > 4 && <p className="text-[#5b6776]">{tr("a další: {0}", nFaces(picked.length - 4))}</p>}
              <div className="flex flex-wrap gap-1.5">
                {quick.map((q) => (
                  <button key={q.words} type="button" data-mbd-quick={q.words} disabled={busy} onClick={() => void set(q.words)} className={CHIP}>{q.label}</button>
                ))}
              </div>
              <form className="flex items-end gap-1.5" onSubmit={(e) => { e.preventDefault(); void addGtol(); }}>
                <label className="min-w-0 flex-[2]"><span className="text-[11px] text-[#5b6776]">{tr("Geometrická tolerance")}</span>
                  <select data-mbd-gdt value={g.s} onChange={(e) => setG({ ...g, s: e.target.value as GdtSymbol })} className={INPUT}>{GDT.map((s) => <option key={s} value={s}>{GDT_NAME[s]()}</option>)}</select></label>
                <label className="w-16"><span className="text-[11px] text-[#5b6776]">{tr("mm")}</span>
                  <input data-mbd-gdt-value inputMode="decimal" value={g.v} placeholder="0,02" onChange={(e) => setG({ ...g, v: e.target.value })} className={INPUT} /></label>
                <label className="w-14"><span className="text-[11px] text-[#5b6776]">{tr("k zákl.")}</span>
                  <input data-mbd-gdt-datum value={g.d} placeholder="A" onChange={(e) => setG({ ...g, d: e.target.value })} className={INPUT} /></label>
                <button type="submit" data-mbd-gdt-add disabled={busy || !g.v.trim()} className={CHIP}>{tr("Zadat")}</button>
              </form>
              <form className="flex items-end gap-1.5" onSubmit={(e) => { e.preventDefault(); void pickedOwn(); }}>
                <label className="min-w-0 flex-1"><span className="text-[11px] text-[#5b6776]">{tr("Jiný údaj slovy")}</span>
                  <input data-mbd-own value={own} placeholder={tr("např. ±0,02 nebo H7 Ra 0,8")} onChange={(e) => setOwn(e.target.value)} className={INPUT} /></label>
                <button type="submit" data-mbd-own-add disabled={busy || !own.trim()} className={CHIP}>{tr("Zadat")}</button>
              </form>
              {has && <button type="button" data-mbd-clear disabled={busy} onClick={() => void exec(`${faceHead()} zrušit ${at}`)} className={`${TAP} border-brand/50 bg-white text-brand-600`}>{tr("Smazat údaje vybrané plochy")}</button>}
            </div>
          )}
        </section>

        {msg?.t && <p role={msg.ok ? "status" : "alert"} data-mbd-msg={msg.ok ? "ok" : "error"} className={`rounded px-2 py-1 leading-snug ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-brand/10 text-brand-600"}`}>{msg.t}</p>}

        {faces && <FileColors doc={doc} faces={faces} busy={busy} exec={exec} onSelect={onSelect} />}

        {props.length > 0 && (
          <section data-mbd-proposals-list>
            <div className="flex items-center justify-between gap-2">
              <h4 className={HEAD}>{tr("Návrhy k potvrzení ({0})", props.length)}</h4>
              <button type="button" data-mbd-confirm-all disabled={busy} onClick={() => void exec(`barvy potvrdit vše${paintOn}`, tr("Návrhy jsou potvrzené."))} className={CHIP}>{tr("Potvrdit vše")}</button>
            </div>
            <p className="mt-0.5 leading-snug text-[#5b6776]">{tr("Zatím neplatí. Platit začnou, až je potvrdíte.")}</p>
            <ul className="mt-1 space-y-1">
              {props.map((p, i) => (
                <li key={p.key} data-mbd-proposal={p.key} className="flex items-center gap-1.5 rounded border border-dashed border-[#b9c4d0] px-2 py-1">
                  <button type="button" onClick={() => onSelect(p.faces)} title={tr("Ukázat plochu v modelu")} className="min-h-10 min-w-0 flex-1 text-left leading-snug sm:min-h-8"><b className="block font-medium">{p.label}</b><span className="block text-[11px] text-[#5b6776]">{p.why}</span></button>
                  <button type="button" data-mbd-confirm={i + 1} disabled={busy} aria-label={tr("Potvrdit návrh {0}", p.label)} title={tr("Potvrdit")} onClick={() => void exec(`barvy potvrdit ${i + 1}${paintOn}`)} className={`${TAP} min-w-10 border-emerald-500 bg-emerald-50 font-bold text-emerald-800`}>✓</button>
                  <button type="button" data-mbd-dismiss={i + 1} disabled={busy} aria-label={tr("Odmítnout návrh {0}", p.label)} title={tr("Odmítnout")} onClick={() => void exec(`barvy odmítnout ${i + 1}`)} className={`${CHIP} min-w-10`}>✕</button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {on && !stale && (
          <section data-mbd-legend>
            <h4 className={HEAD}>{tr("Legenda")}</h4>
            <ul className="mt-1">
              {legend.map((r) => (
                <li key={r.id}><button type="button" data-mbd-legend-row={r.when} data-mbd-legend-count={r.faces.length} onClick={() => onSelect(r.faces)} title={tr("Ukázat plochy v modelu")} className="flex min-h-10 w-full items-center gap-2 rounded px-1 text-left hover:bg-[#eef3f8] sm:min-h-8"><Dot c={r.color} big /><span className="min-w-0 flex-1">{rowLabel(r)}</span><span className="shrink-0 tabular-nums text-[#5b6776]">{nFaces(r.faces.length)}</span></button></li>
              ))}
            </ul>
          </section>
        )}
        {!!doc.functional?.length && (
          <section data-mbd-tag-groups>
            <h4 className={HEAD}>{tr("Popisky ve 3D")}</h4>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {TAG_GROUPS.map((x) => <button key={x} type="button" data-mbd-tag-group={x} aria-pressed={tags.includes(x)} onClick={() => onTags(tags.includes(x) ? tags.filter((y) => y !== x) : [...tags, x])} className={`${CHIP} aria-pressed:border-brand aria-pressed:bg-[#fdf0ef]`}>{tagGroupName(x)}</button>)}
            </div>
          </section>
        )}
        {old > 0 && (
          <div role="alert" data-mbd-sheets className="flex flex-wrap items-center gap-2 rounded bg-amber-50 px-2 py-1.5 leading-snug text-[#7a4b00]">
            <span className="min-w-0 flex-1">{tr("Výkres nese starší tolerance než model.")}</span>
            <button type="button" data-mbd-update-sheets disabled={busy} onClick={() => void exec("výkres aktualizovat tolerance vše", tr("Výkres je aktualizovaný."))} className={`${TAP} border-amber-400 bg-white font-medium`}>{tr("Aktualizovat výkres")}</button>
          </div>
        )}

        <section data-mbd-check={open}>
          <h4 className={HEAD}>{tr("Kontrola bez výkresu")}</h4>
          <form className="mt-1 flex items-end gap-1.5" onSubmit={(e) => { e.preventDefault(); void saveGeneral(); }}>
            <label className="min-w-0 flex-1"><span className="text-[11px] text-[#5b6776]">{tr("Obecná tolerance dílu")}</span>
              <input data-mbd-general value={gen ?? general} placeholder="ISO 2768-mK Ra 3,2" onChange={(e) => setGen(e.target.value)} className={INPUT} /></label>
            {!general && gen === null && <button type="button" data-mbd-general-default disabled={busy} onClick={() => void exec("tolerance obecná ISO 2768-mK Ra 3,2")} className={CHIP}>ISO 2768-mK, Ra 3,2</button>}
            {gen !== null && gen !== general && <button type="submit" data-mbd-general-set disabled={busy} className={CHIP}>{tr("Zadat")}</button>}
          </form>
          {faces && (
            <>
              <p role="status" className={`mt-1.5 rounded px-2 py-1 leading-snug ${open ? "bg-amber-50 text-[#7a4b00]" : "bg-emerald-50 text-emerald-800"}`}>{open ? tr("Zbývá vyřešit: {0}. Klepnutím ukážete plochu v modelu.", open) : tr("Dílna dostane v modelu všechno, co potřebuje.")}</p>
              <ul className="mt-1 space-y-1">
                {found.map((x) => (
                  <li key={x.key} data-mbd-finding={x.key} data-mbd-stop={x.stop ? 1 : 0}>
                    <button type="button" disabled={!x.faces.length} onClick={() => onSelect(x.faces)} className={`min-h-10 w-full rounded border-l-4 bg-[#f5f7fa] px-2 py-1 text-left leading-snug enabled:hover:bg-[#eef3f8] sm:min-h-8 ${x.stop ? "border-amber-500" : "border-[#b9c4d0]"}`}>{x.text}</button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <button type="button" data-mbd-check-run disabled={busy || !faces} onClick={() => void exec("bez výkresu kontrola", open ? tr("Zkontrolováno, zbývá vyřešit {0}.", open) : tr("Zkontrolováno, nic nechybí."))} className={CHIP}>{tr("Zkontrolovat bez výkresu")}</button>
            <button type="button" data-mbd-step disabled={busy || !faces || open > 0} title={open ? tr("Napřed vyřešte, co zbývá") : undefined} onClick={() => void exec("bez výkresu step", tr("Soubor STEP pro dílnu je hotový."))} className={CHIP}>{tr("Soubor pro dílnu (STEP)")}</button>
            <button type="button" data-mbd-pack disabled={busy || !faces || open > 0} title={open ? tr("Napřed vyřešte, co zbývá") : tr("STEP s barvami, tolerancemi a legendou uvnitř – žádný papír navíc")} onClick={() => void exec("bez výkresu balíček", tr("Balíček je hotový. Legenda je přímo v modelu."))} className={CHIP}>{tr("Balíček pro dílnu")}</button>
            <button type="button" data-mbd-pack-link disabled={busy || !faces || open > 0} title={open ? tr("Napřed vyřešte, co zbývá") : tr("Model se zašifruje a nahraje do úložiště odkazů; dílna ho otevře v mobilu i s legendou")} onClick={() => void exec("bez výkresu balíček odkaz", tr("Balíček je hotový. Odkaz otevře model i s legendou v mobilu."))} className={CHIP}>{tr("Balíček s odkazem do mobilu")}</button>
            <button type="button" data-mbd-pack-pdf disabled={busy || !faces || open > 0} title={open ? tr("Napřed vyřešte, co zbývá") : tr("Balíček a k němu jeden list s obrázkem, legendou a tabulkou děr")} onClick={() => void exec("bez výkresu balíček legenda", tr("Balíček a legenda v PDF jsou hotové."))} className={CHIP}>{tr("Přidat legendu v PDF")}</button>
          </div>
          {link && (
            <div className="mt-1.5 flex items-center gap-1.5">
              <input readOnly data-mbd-link value={link} aria-label={tr("Sdílený odkaz")} onFocus={(e) => e.target.select()} className={INPUT} />
              <button type="button" className={`${CHIP} shrink-0`} onClick={() => void navigator.clipboard.writeText(link).then(() => setMsg({ ok: true, t: tr("Odkaz zkopírován.") }), (e) => { reportGuiError("model.mbd", e); setMsg({ ok: false, t: tr("Odkaz se nepodařilo zkopírovat – označte ho a zkopírujte ručně.") }); })}>{tr("Kopírovat")}</button>
            </div>
          )}
        </section>

        {faces && <ChangesSection doc={doc} faces={faces} sel={picked} busy={busy} exec={exec} onSelect={onSelect} />}

        {faces && <TechSection doc={doc} faces={faces} sel={picked} busy={busy} exec={exec} onSelect={onSelect} />}

        {faces && <MeasureSection doc={doc} faces={faces} sel={picked} busy={busy} exec={exec} onSelect={onSelect} />}

        <details data-mbd-table className="rounded border border-[#e3e8ee]">
          <summary className="flex min-h-10 cursor-pointer items-center px-2 font-medium sm:min-h-8">{tr("Barevná tabulka: {0}", tableTitle(table))}</summary>
          <div className="space-y-2 p-2">
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATE_IDS.map((t) => <button key={t} type="button" data-mbd-template={t} disabled={busy} onClick={() => void exec(`barevná tabulka ${TPL_CMD[t]}`)} className={`${CHIP} ${table.base === t ? "border-[#1f6fd1] bg-[#eaf2fd]" : ""}`}>{templateName(t)}</button>)}
            </div>
            <ul className="space-y-1">
              {table.rows.map((r) => (
                <li key={r.when} data-mbd-row={r.when} className="flex items-center gap-1.5">
                  <ColorInput value={r.color} label={tr("Barva: {0}", rowLabel(r))} disabled={busy} onPick={(c) => void exec(`barevná tabulka řádek "${r.when}" ${c}`)} />
                  <span className="min-w-0 flex-1 leading-snug">{rowLabel(r)}</span>
                  <button type="button" data-mbd-row-del={r.when} disabled={busy} aria-label={tr("Smazat řádek {0}", rowLabel(r))} title={tr("Smazat")} onClick={() => void exec(`barevná tabulka smazat "${r.when}"`)} className={`${CHIP} min-w-10`}>✕</button>
                </li>
              ))}
            </ul>
            <form className="flex items-end gap-1.5" onSubmit={(e) => { e.preventDefault(); void exec(`barevná tabulka řádek "${row.when.replace(/"/g, "")}" ${newColor}`).then((ok) => ok && setRowIn({ when: "", color: null })); }}>
              <ColorInput value={newColor} label={tr("Barva nového řádku")} onPick={(color) => setRowIn({ ...row, color })} />
              <label className="min-w-0 flex-1"><span className="text-[11px] text-[#5b6776]">{tr("Nový význam")}</span>
                <input data-mbd-row-when value={row.when} placeholder={tr("např. H8, M8, Ra 0,8, rovinnost")} onChange={(e) => setRowIn({ ...row, when: e.target.value })} className={INPUT} /></label>
              <button type="submit" data-mbd-row-add disabled={busy || !row.when.trim()} className={CHIP}>{tr("Přidat")}</button>
            </form>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" data-mbd-firm-save disabled={busy} onClick={() => void exec("barevná tabulka uložit firma")} className={CHIP}>{tr("Uložit jako firemní")}</button>
              <button type="button" data-mbd-firm-load disabled={busy} onClick={() => void exec("barevná tabulka načíst firma")} className={CHIP}>{tr("Načíst firemní")}</button>
              <button type="button" data-mbd-file-save disabled={busy} onClick={() => void exec('barevná tabulka uložit "barevna-tabulka.json"')} className={CHIP}>{tr("Uložit do souboru")}</button>
              <button type="button" data-mbd-file-load disabled={busy} onClick={() => file.current?.click()} className={CHIP}>{tr("Načíst ze souboru")}</button>
              <input ref={file} type="file" accept=".json,application/json" className="hidden" data-mbd-file onChange={(e) => { void loadFile(e.target.files?.[0]); e.target.value = ""; }} />
            </div>
          </div>
        </details>
      </div>
    </FloatPanel>
  );
}

/** barva nejvzdálenější od barev v tabulce, aby šel nový význam rozeznat na pohled */
const FREE = ["#00a3e0", "#7ac943", "#ff4fd8", "#5b2a86", "#ff6f3c", "#004d61", "#b0e000", "#7f1d1d", "#5c6bc0", "#f7b2ad", "#00c9a7", "#3d3d3d", "#a0522d", "#c5a3ff"];
function freeColor(used: readonly string[]): string {
  const rgb = (c: string) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16));
  const gap = (c: string) => Math.min(...used.map((u) => Math.hypot(...rgb(u).map((v, k) => v - rgb(c)[k]))), 999);
  return FREE.reduce((a, b) => (gap(b) > gap(a) ? b : a));
}

/** výběr barvy zapíše až hotovou volbu (zavření výběru), ne každý pohyb v paletě */
function ColorInput({ value, label, disabled, onPick }: { value: string; label: string; disabled?: boolean; onPick: (c: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const cb = useRef(onPick);
  cb.current = onPick;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const done = () => cb.current(el.value);
    el.addEventListener("change", done); // nativní „change“ = potvrzená barva (React onChange hlásí i průběh)
    return () => el.removeEventListener("change", done);
  }, []);
  return <input ref={ref} key={value} type="color" defaultValue={value} aria-label={label} title={label} disabled={disabled} className="h-10 w-10 shrink-0 cursor-pointer rounded border border-[#cfd6de] bg-white p-0.5 sm:h-8 sm:w-8" />;
}
