"use client";
/**
 * Panel technických podmínek (vlna 26, N19-19a): seznam očíslovaných podmínek dílu nebo sestavy a jejich úprava. Zapisuje se
 * stejným příkazem jako z konzole a od agenta (`podmínka …`), takže platí tatáž pravidla. Je v modelu (plocha z výběru) i ve výkresu.
 */
import { useEffect, useState } from "react";
import { tr } from "@/cad/i18n";
import { techCommand } from "@/cad/w26vyroba/tech-parse";
import { techMarks, techPlace } from "@/cad/w26vyroba/tech-table";
import type { CadDoc } from "@/cad/types";
import { CadIcon } from "./cad-icons";
import { reportGuiError } from "./gui-error-report";
import { Btn } from "./ui";
import { NumField } from "./w25gui18/num-field";

type Form = { n?: number; at: string; face: number | null; text: string; operation: string; place: string; check: string };
const EMPTY: Form = { at: "", face: null, text: "", operation: "", place: "", check: "" };
const INPUT = "min-h-8 w-full rounded border border-[#cfd6de] bg-white px-2 py-1 text-[12.5px]";

export function TechPanel({ doc, run, face }: { doc: CadDoc; run: (cmd: string) => Promise<string>; face?: number | null }) {
  const [f, setF] = useState<Form | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const marks = techMarks(doc);
  const asm = doc.kind === "assembly";
  const set = (p: Partial<Form>) => setF((x) => ({ ...(x ?? EMPTY), ...p }));
  // plocha vybraná v modelu se nabídne rovnou jako místo nové podmínky
  useEffect(() => {
    if (face !== undefined && face !== null) setF((x) => (x && (x.n || x.at !== "face") && x.text ? x : { ...(x ?? EMPTY), at: "face", face: face + 1 }));
  }, [face]);
  const exec = async (cmd: string, good: string, done?: () => void) => {
    setBusy(true);
    try {
      const line = (await run(cmd)).split("\n").map((l) => l.trim()).find((l) => /^[✓✗→]/.test(l)) ?? "";
      const ok = !line.startsWith("✗");
      setMsg({ ok, t: ok ? good : line.replace(/^✗\s*(?:řádek \d+:\s*)?/, "") });
      if (ok) done?.();
    } catch (e) {
      reportGuiError("model.tech", e);
      setMsg({ ok: false, t: tr("Podmínku se nepodařilo uložit. Zkuste to znovu.") });
    } finally {
      setBusy(false);
    }
  };
  const nameOf = (id: string) => (asm ? doc.components?.find((c) => c.id === id)?.name : doc.features.find((x) => x.id === id)?.name) ?? "";
  const save = () => {
    if (!f) return;
    const at = f.at === "face" ? { face: (f.face ?? 1) - 1 } : f.at ? { feature: nameOf(f.at) } : {};
    void exec(techCommand({ kind: "cond", ...(f.n ? { n: f.n } : {}), ...at, text: f.text, operation: f.operation, place: f.place, check: f.check }), tr("Podmínka je uložená."), () => setF(null));
  };
  const edit = (i: number) => {
    const m = marks[i];
    setMsg(null);
    setF({ n: i + 1, at: m.face ? "face" : (m.feature ?? ""), face: m.face ? m.face.index + 1 : null, text: m.text ?? "", operation: m.operation ?? "", place: m.place ?? "", check: m.check ?? "" });
  };
  const items = asm ? (doc.components ?? []) : doc.features.filter((x) => !x.suppressed);
  const okForm = !!f?.text.trim() && (f.at !== "face" || f.face !== null);
  return (
    <div data-tech-panel data-tech-count={marks.length} className="space-y-2 text-[12px]">
      {marks.length ? (
        <ol className="space-y-1">
          {marks.map((m, i) => (
            <li key={m.id} data-tech-item={i + 1} className="flex items-start gap-1 rounded border border-[#e3e8ee] px-2 py-1.5">
              <span className="w-4 shrink-0 font-mono text-[11px] text-[#6b7785]">{i + 1}</span>
              <span className="min-w-0 flex-1 leading-snug">
                <span className="block break-words font-medium text-[#26303b]">{m.text}</span>
                <span className="block text-[11px] text-[#5b6776]">{techPlace(doc, m, i + 1, false)}{m.check ? ` · ${tr("kontrola: {0}", m.check)}` : ""}</span>
              </span>
              <button type="button" data-tech-edit={i + 1} title={tr("Upravit podmínku")} aria-label={tr("Upravit podmínku")} onClick={() => edit(i)} className="grid min-h-8 min-w-8 place-items-center rounded hover:bg-[#f3f6f9]"><CadIcon name="edit" className="h-5 w-5" /></button>
              <button type="button" data-tech-del={i + 1} disabled={busy} title={tr("Smazat podmínku")} aria-label={tr("Smazat podmínku")} onClick={() => void exec(techCommand({ kind: "condClear", n: i + 1 }), tr("Podmínka je smazaná."), () => setF(null))} className="grid min-h-8 min-w-8 place-items-center rounded hover:bg-[#f3f6f9]"><CadIcon name="trash" className="h-5 w-5" /></button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="leading-snug text-[#5b6776]">{tr("Zatím žádná. Sem patří povrch jednotlivých ploch, vyvážení, zkoušky, měření, protokoly nebo odkaz na výkres sestavy.")}</p>
      )}
      {f ? (
        <form data-tech-form onSubmit={(e) => { e.preventDefault(); if (okForm && !busy) save(); }} className="space-y-1.5 rounded border border-[#cfd6de] bg-[#f8fafc] p-2">
          <label className="block">
            <span className="text-[11px] text-[#5b6776]">{tr("Podmínka")}</span>
            <textarea data-tech-field="text" rows={2} maxLength={200} value={f.text} onChange={(e) => set({ text: e.target.value })} placeholder={tr("např. Povrch bez rysek a otlaků")} className={INPUT} />
          </label>
          <label className="block">
            <span className="text-[11px] text-[#5b6776]">{tr("Místo")}</span>
            <select data-tech-field="at" value={f.at} onChange={(e) => set({ at: e.target.value })} className={INPUT}>
              <option value="">{asm ? tr("celá sestava") : tr("celý díl")}</option>
              {!asm && <option value="face">{tr("plocha…")}</option>}
              {items.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </label>
          {f.at === "face" && (
            <label className="block">
              <span className="text-[11px] text-[#5b6776]">{tr("Číslo plochy (vyberte ji v modelu, nebo číslo napište)")}</span>
              <NumField data-tech-field="face" integer min={1} value={f.face} onValue={(v) => set({ face: v })} onEmpty={() => set({ face: null })} className={INPUT} />
            </label>
          )}
          {([["operation", tr("Operace (nepovinné)"), tr("např. broušení")], ["place", tr("Upřesnění místa (nepovinné)"), tr("např. dosedací plochy")], ["check", tr("Kontrola (nepovinné)"), tr("např. CMM, protokol")]] as const).map(([k, l, p]) => (
            <label key={k} className="block">
              <span className="text-[11px] text-[#5b6776]">{l}</span>
              <input data-tech-field={k} maxLength={80} value={f[k]} onChange={(e) => set({ [k]: e.target.value })} placeholder={p} className={INPUT} />
            </label>
          ))}
          <div className="flex gap-1.5 pt-1">
            <button type="submit" data-tech-save disabled={!okForm || busy} className="min-h-8 flex-1 rounded bg-brand px-3 py-1.5 text-[12.5px] font-medium text-white shadow hover:bg-brand-600 disabled:opacity-40">{f.n ? tr("Uložit podmínku {0}", f.n) : tr("Přidat podmínku")}</button>
            <Btn onClick={() => { setF(null); setMsg(null); }}>{tr("Zrušit")}</Btn>
          </div>
        </form>
      ) : (
        <button type="button" data-tech-new onClick={() => { setMsg(null); setF(face !== undefined && face !== null ? { ...EMPTY, at: "face", face: face + 1 } : EMPTY); }} className="flex min-h-8 w-full items-center justify-center gap-1.5 rounded border border-[#cfd6de] bg-white px-3 py-1.5 text-[12.5px] font-medium hover:bg-[#f3f6f9]">
          <CadIcon name="techCond" className="h-5 w-5" />
          {tr("Nová podmínka")}
        </button>
      )}
      {msg?.t && <p role="status" data-tech-msg={msg.ok ? "ok" : "error"} className={`rounded px-2 py-1 leading-snug ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-brand/10 text-brand-600"}`}>{msg.t}</p>}
    </div>
  );
}
