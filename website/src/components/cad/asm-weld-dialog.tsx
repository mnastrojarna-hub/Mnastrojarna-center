"use client";
/**
 * U12 (vlna 24, kolo 4, stopa ux2): Sestava › Značka svaru. Klik na hranu spoje komponenty A a na komponentu B (plocha, hrana
 * nebo vrchol) → volby značky ISO 2553 ze stejných dat jako prvek dílu Značka svaru (`weld.symbol`: typ, velikost, délka,
 * rozteč, po obvodu, montážní, druhá strana, oboustranný, metoda ISO 4063 z nabídky, poznámka) → OK pošle textový příkaz
 * `sestava svar #A #B hrana E… <volby>` (cad/asm-weld.ts) – tatáž cesta jako text, CLI a HTTP. Dotyk komponent a polohu hrany
 * ověří příkaz; chyba zůstane v dialogu. Seznam značek sestavy se smazáním. Velká tlačítka i na telefonu; na telefonu se
 * dialog během výběru v modelu sbalí na tlačítka výběru, aby prst dosáhl na díl (`data-weld-compact`).
 */
import { useContext, useMemo, useState } from "react";
import { asmWeldOptText, quoteText, WELD_DEFAULT } from "@/cad/asm-weld";
import { weldAngleOk, weldAngleRule } from "@/cad/asm-weld-check";
import { getExt } from "@/cad/ext/registry";
import { PROCESSES } from "@/cad/ext/weld-calc";
import { symbolData, symbolText } from "@/cad/ext/weld-symbol";
import { tr } from "@/cad/i18n";
import type { PickGeo } from "@/cad/geo-pick";
import { guiAdvice } from "@/cad/gui-advice";
import type { CadDoc } from "@/cad/types";
import { AsmPickButton, AsmPickContext } from "./asm-pick";
import { FloatPanel } from "./ui";
import { DecimalInput } from "./springs/decimal-input";

type EntPick = { compId: string; label: string; text: string };

/** řádek ✗ z výstupu běhu (bez značky a čísla řádku) – null = bez chyby */
export function runError(out: string): string | null {
  const l = out.split("\n").map((x) => x.trim()).find((x) => x.startsWith("✗"));
  return l ? guiAdvice(l.replace(/^✗\s*/, "").replace(/^\[?L?\d+\]?:?\s+/, "")) : null;
}

/** název dílu listu v podsestavě (`id/idDítěte`) – pro `E3@Díl` */
function leafName(doc: CadDoc, leaf: string): string | null {
  const ids = leaf.split("/");
  if (ids.length < 2) return null;
  let comps = doc.components ?? [];
  let name: string | null = null;
  for (const id of ids) {
    const c = comps.find((x) => x.id === id);
    if (!c) return null;
    name = c.name;
    comps = c.source.kind === "asm" ? (c.source.doc.components ?? []) : [];
  }
  return name;
}

const compNo = (doc: CadDoc, id: string) => (doc.components ?? []).findIndex((c) => c.id === id) + 1;

/** Text příkazu dialogu (sdílený s testem): `sestava svar #A #B [hrana E7] <volby>` */
export function asmWeldCommand(doc: CadDoc, a: { compId: string; label?: string }, b: string, sym: Record<string, unknown>, lang: "cs" | "en" | "de" = "cs"): string {
  const head = lang === "en" ? "assembly weld" : lang === "de" ? "baugruppe naht" : "sestava svar";
  const ent = a.label ? `${lang === "en" ? "edge" : lang === "de" ? "kante" : "hrana"} ${a.label}` : "";
  return [head, `#${compNo(doc, a.compId)}`, `#${compNo(doc, b)}`, ent, asmWeldOptText(sym, lang)].filter(Boolean).join(" ");
}

export function useAsmWeld(o: { doc: CadDoc; isAsm: boolean; run: (text: string) => Promise<string>; flash: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  const comps = o.doc.components ?? [];
  return {
    open,
    cancel: () => setOpen(false),
    dialog: open && o.isAsm ? <AsmWeldDialog doc={o.doc} run={o.run} flash={o.flash} onClose={() => setOpen(false)} /> : null,
    ribbonItem: { id: "asmWeld", label: tr("Značka svaru"), icon: "weld-symbol" as const, tone: "ref" as const, active: open, disabled: !o.isAsm || comps.length < 2, why: tr("Sestava potřebuje aspoň dva díly."), onClick: () => setOpen((v) => !v), hint: tr("ISO 2553 – klik na hranu spoje a na druhou komponentu; výkres sestavy značku nakreslí") },
  };
}

function AsmWeldDialog({ doc, run, flash, onClose }: { doc: CadDoc; run: (text: string) => Promise<string>; flash: (t: string) => void; onClose: () => void }) {
  const comps = doc.components ?? [];
  const def = getExt("weld.symbol");
  const params = (def?.params ?? []).filter((p) => p.key !== "edges");
  const [a, setA] = useState<EntPick | null>(null);
  const [aComp, setAComp] = useState<string>("");
  const [b, setB] = useState<string>("");
  const [sym, setSym] = useState<Record<string, unknown>>(() => WELD_DEFAULT());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const phone = typeof window !== "undefined" && window.innerWidth < 640;
  // telefon: během výběru v modelu jen tlačítka výběru – zbytek dialogu by zakryl díl, na který se má klepnout
  const pickCtx = useContext(AsmPickContext);
  const compact = phone && !!pickCtx?.target;
  const aId = a?.compId ?? aComp;
  const name = (id: string) => comps.find((c) => c.id === id)?.name ?? "?";
  const [bad, setBad] = useState<Record<string, boolean>>({});
  const noteBad = typeof sym.note === "string" && !!sym.note && !quoteText(sym.note);
  const invalid = noteBad || Object.values(bad).some(Boolean);
  // stejný spoj už má značku (dvojice komponent + hrana) – příkaz by skončil ✗; v dialogu rovnou s cestou v seznamu
  const dup = aId && b ? (doc.asmWelds ?? []).findIndex((w) => ((w.a === aId && w.b === b) || (w.a === b && w.b === aId)) && (w.ref ?? "") === (a?.label ?? "")) : -1;
  const cmd = aId && b && aId !== b && !invalid && dup < 0 ? asmWeldCommand(doc, a ?? { compId: aId }, b, sym) : null;
  const preview = useMemo(() => symbolText(symbolData(sym)), [sym]);
  const welds = doc.asmWelds ?? [];
  const set = (k: string, v: unknown) => setSym((s) => ({ ...s, [k]: v }));
  const pickA = (g: PickGeo) => {
    const part = g.leaf && g.leaf !== g.compId ? leafName(doc, g.leaf) : null;
    setA({ compId: g.compId, label: `E${g.index + 1}${part ? `@${part}` : ""}`, text: g.text });
    setAComp("");
    if (b === g.compId) setB("");
    setMsg(null);
  };
  const pickB = (g: PickGeo) => {
    if (g.compId === aId) return tr("Komponenta B musí být jiná než komponenta A – klikněte na druhý díl spoje.");
    setB(g.compId);
    setMsg(null);
  };
  const ok = async () => {
    if (!cmd) return;
    setBusy(true);
    try {
      const out = await run(cmd);
      const err = runError(out);
      if (err) {
        setMsg({ ok: false, text: err });
        return;
      }
      const line = String(out).split("\n").map((l) => l.trim()).find((l) => l.startsWith("✓"));
      setMsg({ ok: true, text: line ? line.replace(/^✓\s*/, "").replace(/^\[?L?\d+\]?:?\s+/, "") : tr("Značka svaru přidána.") });
      flash(tr("Značka svaru přidána – výkres sestavy ji nakreslí."));
      setA(null);
      setB("");
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const del = async (i: number) => {
    try {
      const err = runError(await run(`sestava svar ${i + 1} smazat`));
      setMsg(err ? { ok: false, text: err } : null);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  };
  const field = "w-full rounded border border-[#cfd6de] bg-white px-2 py-1.5 text-[12.5px]";
  return (
    <FloatPanel title={tr("Značka svaru – sestava")} icon="weld-symbol" tone="ref" width={phone ? Math.min(360, window.innerWidth - 16) : 360} initial={{ x: phone ? 8 : 380, y: phone ? 8 : 56 }} onClose={onClose}>
      <div data-asm-weld data-weld-compact={compact ? "1" : undefined} className="max-h-[62vh] space-y-2.5 overflow-y-auto text-[12px]">
        <p className={compact ? "hidden" : "text-[11.5px] text-[#4a5664]"}>{tr("1. Klikněte na hranu spoje komponenty A, 2. na druhou komponentu B. Značka ISO 2553 se váže na spoj a výkres sestavy ji nakreslí šipkou.")}</p>
        <div className="grid grid-cols-1 gap-1.5">
          <AsmPickButton pick="weld-a" want="edge" label={tr("Hrana spoje (komponenta A)")} onPick={pickA} className="min-h-[38px] text-[12.5px]">
            {tr("1. Hrana spoje (A)")}
          </AsmPickButton>
          {compact ? null : a ? (
            <p data-weld-a={a.label} className="rounded bg-[#eef2f6] px-2 py-1 text-[11.5px]">
              {tr("A: „{0}“ · hrana {1} – {2}", name(a.compId), a.label, a.text)}
            </p>
          ) : (
            <label className="flex items-center gap-2 text-[11.5px] text-[#4a5664]">
              <span className="shrink-0">{tr("nebo jen komponenta A:")}</span>
              <select data-weld-a-comp value={aComp} onChange={(e) => setAComp(e.target.value)} className={field}>
                <option value="">{tr("— vyberte —")}</option>
                {comps.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
          )}
          <AsmPickButton pick="weld-b" want="point" label={tr("Komponenta B")} onPick={pickB} className="min-h-[38px] text-[12.5px]">
            {tr("2. Komponenta B")}
          </AsmPickButton>
          <label className={compact ? "hidden" : "flex items-center gap-2 text-[11.5px] text-[#4a5664]"}>
            <span className="shrink-0">B:</span>
            <select data-weld-b-comp value={b} onChange={(e) => setB(e.target.value)} className={field}>
              <option value="">{tr("— klikněte nebo vyberte —")}</option>
              {comps.filter((c) => c.id !== aId).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
        </div>
        {/* skryté (ne odebrané) – rozepsaná čísla a jejich chyby zůstanou */}
        <div className={compact ? "hidden" : "space-y-2.5"}>
        <div className="grid grid-cols-2 gap-x-2 gap-y-1.5" data-weld-fields>
          {params.map((p) => {
            const v = sym[p.key];
            if (p.kind === "enum")
              return (
                <label key={p.key} className="col-span-2 space-y-0.5">
                  <span className="text-[11px] text-[#4a5664]">{p.label}</span>
                  <select data-weld-field={p.key} value={String(v ?? "")} onChange={(e) => set(p.key, e.target.value)} className={field}>
                    {(p.options ?? []).map((x) => (
                      <option key={String(x.v)} value={String(x.v)}>{x.l}</option>
                    ))}
                  </select>
                </label>
              );
            if (p.kind === "bool")
              return (
                <label key={p.key} className="flex min-h-[32px] items-center gap-2 text-[12px]">
                  <input type="checkbox" data-weld-field={p.key} checked={!!v} onChange={(e) => set(p.key, e.target.checked)} className="h-4 w-4" />
                  {p.label}
                </label>
              );
            if (p.kind === "number")
              return (
                <label key={p.key} className="space-y-0.5">
                  <span className="text-[11px] text-[#4a5664]">{p.label}</span>
                  <DecimalInput data-weld-field={p.key} value={typeof v === "number" ? v : 0} valid={(x) => (p.key === "angle" ? weldAngleOk(x, sym.kind, true) : x >= 0)} onValue={(x) => x !== null && set(p.key, x)} onBadText={(e) => setBad((m) => ({ ...m, [p.key]: e }))} className={field} />
                  {/* VER6-SVAR-UHEL: mez úhlu podle typu značky (táž jako text a jádro) – hned u pole, OK zůstane zakázané */}
                  {p.key === "angle" && bad.angle && <span data-weld-angle-rule className="block text-[11px] text-[#b91c1c]">{weldAngleRule(sym.kind, true)}</span>}
                </label>
              );
            if (p.key === "process")
              return (
                <label key={p.key} className="col-span-2 space-y-0.5">
                  <span className="text-[11px] text-[#4a5664]">{p.label}</span>
                  <select data-weld-field="process" value={String(v ?? "")} onChange={(e) => set("process", e.target.value)} className={field}>
                    <option value="">{tr("— neuvedena —")}</option>
                    {PROCESSES.map((x) => (
                      <option key={x.v} value={x.v}>{x.l}</option>
                    ))}
                  </select>
                </label>
              );
            return (
              <label key={p.key} className="col-span-2 space-y-0.5">
                <span className="text-[11px] text-[#4a5664]">{p.label}</span>
                <input type="text" data-weld-field={p.key} value={String(v ?? "")} onChange={(e) => set(p.key, e.target.value)} className={field} />
                {p.key === "note" && noteBad && <span className="text-[11px] text-[#b91c1c]">{tr("Poznámka nesmí obsahovat oba druhy uvozovek (\" i „“).")}</span>}
              </label>
            );
          })}
        </div>
        <p className="rounded border border-[#e3e8ee] bg-[#f8fafc] px-2 py-1 text-[11.5px]" data-weld-preview>
          {tr("Značka: {0}", preview)}
        </p>
        {dup >= 0 && (
          <p data-weld-dup={dup + 1} className="rounded bg-[#fff7e6] px-2 py-1 text-[11.5px] text-[#8a5300]">
            {tr("Tento spoj už má značku č. {0} – smažte ji v seznamu níže a přidejte novou.", dup + 1)}
          </p>
        )}
        {msg && (
          <p data-weld-result={msg.ok ? "ok" : "error"} className={msg.ok ? "rounded bg-[#ecfdf3] px-2 py-1 text-[11.5px] text-[#166534]" : "rounded bg-[#fef2f2] px-2 py-1 text-[11.5px] text-[#b91c1c]"}>
            {msg.text}
          </p>
        )}
        <div className="flex gap-2">
          <button type="button" data-weld-ok disabled={!cmd || busy} onClick={() => void ok()} title={cmd ?? tr("Vyberte komponentu A (hranu spoje) a komponentu B.")} className="min-h-[40px] flex-1 rounded bg-brand px-3 py-2 text-[13px] font-semibold text-white disabled:opacity-40">
            {busy ? tr("Ověřuji spoj…") : tr("Přidat značku")}
          </button>
          <button type="button" onClick={onClose} className="min-h-[40px] rounded border border-[#cfd6de] px-3 py-2 text-[12.5px]">
            {tr("Zavřít")}
          </button>
        </div>
        {welds.length > 0 && (
          <div data-weld-list={welds.length} className="space-y-1 border-t border-[#e3e8ee] pt-2">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#4a5664]">{tr("Značky svarů sestavy ({0})", welds.length)}</p>
            {welds.map((w, i) => (
              <div key={w.id} data-weld-row={i + 1} className="flex items-center gap-2 rounded bg-[#f8fafc] px-2 py-1">
                <span className="min-w-0 flex-1 text-[11.5px]">
                  {i + 1}. {w.name ?? tr("Svar {0}", i + 1)} · {name(w.a)} × {name(w.b)} · {symbolText(symbolData(w.sym))}
                  {w.ref ? ` · ${w.ref}` : ""}
                </span>
                <button type="button" data-weld-del={i + 1} onClick={() => void del(i)} className="min-h-[32px] rounded border border-[#f3c2c2] px-2 text-[11.5px] text-[#b91c1c]" aria-label={tr("Smazat značku {0}", i + 1)}>
                  {tr("Smazat")}
                </button>
              </div>
            ))}
          </div>
        )}
        </div>
      </div>
    </FloatPanel>
  );
}
