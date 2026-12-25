"use client";
/**
 * Panel „Kontrola podle předlohy“ (vlna 24, R12 – balíky K2-2b a K2-5): tabulka soupisu předlohy s výsledkem protokolu 1 : 1
 * položku po položce, vedle obrázek předlohy (výkres DWG / DXF / PDF nebo fotografie / sken). Klik na řádek zvýrazní kótu na
 * kontrolním výkresu (list se přepne) a místo položky v předloze; klik do obrázku = místo vybrané položky. Ruční soupis
 * (fotografie): druh z nabídky, hodnota, čitelnost → „Přidat položku“. Filtr neshod. Tlačítka spouštějí tytéž příkazy jako
 * agent (`předloha soupis`, `předloha kontrolní výkres`, `předloha protokol [csv|pdf]`, `předloha položka …`) – člověk dostane
 * stejné kontroly, nic se mu nezakazuje; stav „pracovní – neověřeno“ je vidět v záhlaví.
 */
import { guiAdvice } from "@/cad/gui-advice"; // vlna 26 (AU26-07): tlačítko místo textového příkazu
import { useEffect, useMemo, useRef, useState } from "react";
import { extents } from "@/cad/draft/status";
import { drawEntities, fitView, installTextMeasure, toScreen, toWorld, type View } from "@/cad/draft/render";
import { tr } from "@/cad/i18n";
import { refState } from "@/cad/reference/gate";
import { KIND_ORDER, kindName, readName, statusName, type RefItem, type RefItemKind, type RefLegibility, type RefProtocolRow, type RefProtocolStatus } from "@/cad/reference/inventory";
import { classSummary, countCells } from "@/cad/reference/protocol";
import { controlSheetOf } from "@/cad/reference/print";
import { referenceStore } from "@/cad/reference/store";
import type { CadDoc } from "@/cad/types";
import { cn } from "@/lib/cn";
import { RefPairs } from "./w26pohyb/ref-pairs"; // vlna 26 N21-01
import { annRef } from "@/cad/w25e/ann-ids"; // vlna 25 kolo 5: stálá id kót

type Props = {
  doc: CadDoc;
  /** textový příkaz přes běh aplikace (stejná cesta jako konzole) → text výsledku */
  run: (text: string) => Promise<string>;
  /** zvýraznit kótu `annId` na listu `sheetId` (přepne list) */
  onShowAnn: (sheetId: string, annId: string) => void;
  onClose: () => void;
};

type Row = { id: string; kind: RefItemKind; value: string; read: RefLegibility; status?: RefProtocolStatus; actual?: string; ann?: string; annId?: string; note?: string; item?: RefItem };
type Filter = "all" | "bad" | "open";

const q = (s: string) => `"${s.replace(/"/g, "''").trim()}"`;
const n3 = (v: number) => String(Math.round(v * 1000) / 1000);
const STATUS_CLS: Record<RefProtocolStatus, string> = { match: "bg-emerald-50 text-emerald-800", mismatch: "bg-brand/10 text-brand", missing: "bg-brand/10 text-brand", illegible: "bg-steel-100 text-ink-700/70", unpaired: "bg-amber-50 text-amber-800" };
const TITLE_KEYS: { v: string; l: () => string }[] = [
  { v: "název", l: () => tr("název") },
  { v: "číslo", l: () => tr("číslo výkresu") },
  { v: "materiál", l: () => tr("materiál") },
  { v: "úprava", l: () => tr("úprava") },
];
const KIND_WORD: Record<RefItemKind, string> = { dim: "kóta", tol: "tolerance", rough: "drsnost", text: "text", ref: "odkaz", treat: "úprava", title: "razítko", bom: "kusovník", mass: "hmotnost" };
const READ_WORD: Record<RefLegibility, string> = { sure: "jisté", likely: "pravděpodobné", illegible: "nečitelné" };

/** obrázek fotografie / skenu: soupis, jinak podklad skici */
function photoOf(doc: CadDoc): { src: string; name: string } | null {
  if (doc.refList?.image) return { src: doc.refList.image.src, name: doc.refList.image.name };
  const u = Object.values(doc.underlays ?? {})[0];
  return u ? { src: u.src, name: u.name ?? tr("podklad skici") } : null;
}

const readFileAsDataUrl = (f: File) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(f);
  });

export function ReferencePanel({ doc, run, onShowAnn, onClose }: Props) {
  const inv = doc.refList;
  const st = useMemo(() => refState(doc), [doc]);
  const control = useMemo(() => controlSheetOf(doc), [doc]);
  const p = inv?.protocol;
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<string[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [sel, setSel] = useState<string | null>(null);
  // nová ruční položka (fotografie / sken): druh z nabídky, hodnota, čitelnost
  const [kind, setKind] = useState<RefItemKind>("dim");
  const [val, setVal] = useState("");
  const [tol, setTol] = useState("");
  const [tkey, setTkey] = useState(TITLE_KEYS[0].v);
  const [bom, setBom] = useState({ pos: "1", name: "", qty: "1", material: "" });
  const [read, setRead] = useState<RefLegibility>("sure");
  const [edit, setEdit] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const rows: Row[] = useMemo(() => {
    const items = inv?.items ?? [];
    const byId = new Map(items.map((x) => [x.id, x]));
    const pr = new Map((p?.rows ?? []).map((r) => [r.id, r]));
    return items.map((it) => {
      const r: RefProtocolRow | undefined = pr.get(it.id);
      return { id: it.id, kind: it.kind, value: it.value, read: it.read, item: byId.get(it.id), ...(r ? { status: r.status, actual: r.actual, ann: r.ann, annId: r.annId, note: r.note } : {}) };
    });
  }, [inv, p]);
  const bad = rows.filter((r) => r.status === "mismatch" || r.status === "missing" || r.status === "unpaired");
  const open = rows.filter((r) => !r.status || r.status === "mismatch" || r.status === "missing" || r.status === "unpaired");
  const shown = filter === "bad" ? bad : filter === "open" ? open : rows;
  const cur = rows.find((r) => r.id === sel) ?? null;
  useEffect(() => setEdit(cur?.value ?? ""), [cur?.id, cur?.value]);

  const act = async (text: string, after?: (doc?: string) => void) => {
    setBusy(true);
    try {
      const t = await run(text);
      setOut(t.split("\n").filter((l) => l.trim() && !/^MNCAD\//.test(l)).slice(0, 12));
      after?.(t);
    } catch (e) {
      setOut([`✗ ${e instanceof Error ? e.message : String(e)}`]);
    } finally {
      setBusy(false);
    }
  };

  const pick = (r: Row) => {
    setSel(r.id);
    const annId = r.annId ?? r.item?.bind;
    if (control && annId && control.annotations.some((a) => a.id === annId)) onShowAnn(control.id, annId);
  };

  const add = () => {
    const v = val.trim();
    let text = `předloha položka ${KIND_WORD[kind]}`;
    if (kind === "title") text += ` ${tkey} ${q(v)}`;
    else if (kind === "bom") text += ` ${q(bom.pos || "1")} ${q(bom.name)} ${bom.qty || "1"}${bom.material.trim() ? ` materiál ${q(bom.material)}` : ""}`;
    else text += ` ${q(v)}`;
    if (kind === "dim" && tol.trim()) text += ` tolerance ${q(tol)}`;
    if (read !== "sure") text += ` ${READ_WORD[read]}`;
    void act(text, () => {
      setVal("");
      setTol("");
    });
  };

  // místo vybrané položky: klik do obrázku předlohy (souřadnice výkresu, u fotografie podíl šířky a výšky)
  const place = (at: [number, number]) => {
    if (!cur) return;
    void act(`předloha položka ${cur.id} místo ${n3(at[0])} ${n3(at[1])}`);
  };

  const dims = control ? control.annotations.map((a, i) => ({ a, i })).filter(({ a }) => a.type === "dim") : [];
  const state = !st.need ? "none" : st.ok ? "ok" : "work";

  return (
    <div data-ref-panel data-ref-state={state} className="fixed inset-x-2 bottom-2 top-14 z-[60] flex flex-col overflow-hidden rounded-lg border border-[#cfd6de] bg-white text-[12px] shadow-2xl sm:left-auto sm:w-[600px]">
      <div className="flex items-center gap-2 border-b border-[#e3e8ee] bg-gradient-to-b from-[#f7f9fb] to-[#eef2f6] px-3 py-2">
        <p className="flex-1 text-[13px] font-semibold">{tr("Kontrola podle předlohy")}</p>
        <span data-ref-badge className={cn("rounded px-2 py-0.5 text-[11px] font-bold", state === "ok" ? "bg-emerald-600 text-white" : state === "work" ? "bg-brand text-white" : "bg-steel-100 text-ink-700/70")}>
          {state === "ok" ? tr("OVĚŘENO") : state === "work" ? tr("PRACOVNÍ – NEOVĚŘENO") : tr("bez předlohy")}
        </span>
        <button type="button" onClick={onClose} className="rounded px-2 py-0.5 text-[13px] text-[#6b7785] hover:bg-[#e3e9f0]" aria-label={tr("Zavřít")}>
          ×
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {st.why && <p data-ref-why className="mb-2 rounded border border-brand/30 bg-brand/5 px-2 py-1 leading-snug text-ink-800">{guiAdvice(st.why)}</p>}
        {/* kroky překreslení 1 : 1 – velká tlačítka (i na telefonu) */}
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          <button type="button" data-ref-act="attach" disabled={busy} onClick={() => fileRef.current?.click()} className="rounded-md border border-[#cfd6de] bg-white px-2 py-2 font-medium hover:bg-[#f3f6f9] disabled:opacity-40" title={tr("Výkres zákazníka DWG / DXF / PDF nebo fotografie / sken (JPG, PNG)")}>
            {tr("Připojit předlohu…")}
          </button>
          <button type="button" data-ref-act="inventory" disabled={busy || !doc.reference} onClick={() => void act("předloha soupis")} className="rounded-md border border-[#cfd6de] bg-white px-2 py-2 font-medium hover:bg-[#f3f6f9] disabled:opacity-40" title={doc.reference ? tr("Soupis všech položek předlohy (kóty, tolerance, drsnosti, texty, razítko, kusovník, hmotnost)") : tr("Soupis z výkresu potřebuje připojený DWG / DXF / PDF – u fotografie zapište položky níže")}>
            {tr("1. Soupis z předlohy")}
          </button>
          <button type="button" data-ref-act="control" disabled={busy || !inv} onClick={() => void act("předloha kontrolní výkres")} className="rounded-md border border-[#cfd6de] bg-white px-2 py-2 font-medium hover:bg-[#f3f6f9] disabled:opacity-40" title={tr("List „Kontrolní výkres“ s týmiž kótami na týchž místech modelu (hodnota z geometrie)")}>
            {tr("2. Kontrolní výkres")}
          </button>
          <button type="button" data-ref-act="protocol" disabled={busy || !inv?.items.length} onClick={() => void act("předloha protokol")} className="rounded-md bg-brand px-2 py-2 font-semibold text-white shadow hover:bg-brand-600 disabled:opacity-40" title={tr("Porovnat položku po položce: SHODA / NESHODA / CHYBÍ / NEČITELNÉ V PŘEDLOZE")}>
            {tr("3. Protokol 1 : 1")}
          </button>
          <button type="button" data-ref-act="csv" disabled={busy || !inv?.items.length} onClick={() => void act("předloha protokol csv")} className="rounded-md border border-[#cfd6de] bg-white px-2 py-2 font-medium hover:bg-[#f3f6f9] disabled:opacity-40">
            {tr("Protokol CSV")}
          </button>
          <button type="button" data-ref-act="pdf" disabled={busy || !inv?.items.length} onClick={() => void act("předloha protokol pdf")} className="rounded-md border border-[#cfd6de] bg-white px-2 py-2 font-medium hover:bg-[#f3f6f9] disabled:opacity-40">
            {tr("Protokol PDF")}
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".dxf,.dwg,.pdf,.jpg,.jpeg,.png,.webp,image/*"
          className="hidden"
          data-ref-file
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            const data = await readFileAsDataUrl(f);
            void act(`předloha ${q(f.name)} ${data}`);
          }}
        />
        {out.length > 0 && (
          <div data-ref-out className="mt-2 max-h-28 overflow-y-auto rounded border border-[#e3e8ee] bg-[#f7f9fb] px-2 py-1 font-mono text-[10.5px] leading-snug">
            {out.map((l, i) => (
              <p key={i} className={cn(/^\s*(✗|≠)/.test(l) ? "text-brand" : /^\s*⚠/.test(l) ? "text-amber-700" : /^\s*✓/.test(l) ? "text-emerald-700" : "text-ink-700/80")}>
                {guiAdvice(l)}
              </p>
            ))}
          </div>
        )}

        {doc.reference && doc.kind !== "draft" && <RefPairs doc={doc} busy={busy} act={act} />}
        <RefImage doc={doc} rows={rows} sel={cur} onPlace={place} />

        {/* tabulka položek: stav protokolu, klik = kóta na kontrolním výkresu + místo v předloze */}
        <div className="mt-2 flex items-center gap-2">
          <p className="flex-1 font-semibold">
            {tr("Soupis: {0} položek", rows.length)}
            {p && (
              <span className="ml-1 font-normal text-ink-700/70">
                · {countCells(p).join(" · ")}
              </span>
            )}
          </p>
          <div className="flex rounded-md bg-[#eef2f6] p-0.5" data-ref-filter={filter}>
            {(
              [
                ["all", tr("Vše")],
                ["bad", tr("Neshody ({0})", bad.length)],
                ["open", tr("Neověřené ({0})", open.length)],
              ] as [Filter, string][]
            ).map(([k, l]) => (
              <button key={k} type="button" data-ref-filter-opt={k} onClick={() => setFilter(k)} className={cn("rounded px-2 py-0.5 text-[11px] font-medium", filter === k ? "bg-white shadow-sm" : "text-[#5b6776]")}>
                {l}
              </button>
            ))}
          </div>
        </div>
        {rows.length === 0 ? (
          <p className="mt-1 text-ink-700/60">{doc.reference ? tr("Soupis zatím není – tlačítko 1. Soupis z předlohy.") : tr("Soupis zatím není – položky z fotografie / skenu zapište níže (druh, hodnota, čitelnost), místo pak klikem do obrázku.")}</p>
        ) : (
          <div className="mt-1 overflow-x-auto">
            <table className="w-full border-collapse text-[11.5px]">
              <thead>
                <tr className="border-b border-[#e3e8ee] text-left text-ink-700/60">
                  <th className="px-1 py-0.5">{tr("ID")}</th>
                  <th className="px-1 py-0.5">{tr("Druh")}</th>
                  <th className="px-1 py-0.5">{tr("Předloha")}</th>
                  <th className="px-1 py-0.5">{tr("Výkres")}</th>
                  <th className="px-1 py-0.5">{tr("Stav")}</th>
                  <th className="px-1 py-0.5">{tr("Kóta")}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr
                    key={r.id}
                    data-ref-row={r.id}
                    data-ref-status={r.status ?? "none"}
                    data-ref-ann={r.annId ?? r.item?.bind ?? undefined}
                    onClick={() => pick(r)}
                    className={cn("cursor-pointer border-b border-[#f0f3f6] hover:bg-[#f3f6f9]", sel === r.id && "bg-blue-50 ring-1 ring-blue-300")}
                    title={r.note ?? ""}
                  >
                    <td className="px-1 py-1 font-mono">{r.id}</td>
                    <td className="px-1 py-1 text-ink-700/70">{kindName(r.kind)}</td>
                    <td className="px-1 py-1">
                      {r.value}
                      {r.read !== "sure" && <span className="ml-1 text-[10px] text-amber-700">({readName(r.read)})</span>}
                    </td>
                    <td className="px-1 py-1">{r.actual ?? ""}</td>
                    <td className="px-1 py-1">{r.status ? <span className={cn("rounded px-1 text-[10.5px] font-semibold", STATUS_CLS[r.status])}>{statusName(r.status)}</span> : <span className="text-ink-700/40">—</span>}</td>
                    <td className="px-1 py-1 font-mono text-ink-700/70">{r.ann ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {p && classSummary(p) && <p data-ref-classes className="mt-1 text-[11px] text-ink-700/70">{classSummary(p)}</p>}
          </div>
        )}

        {/* vybraná položka: poznámka protokolu, úpravy jedním klikem, přiřazení kóty kontrolního výkresu */}
        {cur && (
          <div data-ref-sel={cur.id} className="mt-2 rounded-md border border-blue-200 bg-blue-50/60 p-2">
            <p className="font-semibold">
              {cur.id} · {kindName(cur.kind)} {cur.value}
              {cur.status && <span className={cn("ml-2 rounded px-1 text-[10.5px]", STATUS_CLS[cur.status])}>{statusName(cur.status)}</span>}
            </p>
            {cur.note && <p className="mt-0.5 text-ink-700/80">{cur.note}</p>}
            <p className="mt-0.5 text-[11px] text-ink-700/60">{tr("Místo položky: klikněte do obrázku předlohy výše.")}</p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {(["sure", "likely", "illegible"] as RefLegibility[]).map((k) => (
                <button key={k} type="button" data-ref-read={k} disabled={busy || cur.read === k} onClick={() => void act(`předloha položka ${cur.id} ${READ_WORD[k]}`)} className={cn("rounded border px-2 py-1 text-[11px]", cur.read === k ? "border-blue-300 bg-white font-semibold" : "border-[#cfd6de] bg-white hover:bg-[#f3f6f9]")}>
                  {readName(k)}
                </button>
              ))}
              <button type="button" data-ref-del disabled={busy} onClick={() => void act(`předloha položka ${cur.id} smazat`, () => setSel(null))} className="rounded border border-brand/40 px-2 py-1 text-[11px] text-brand hover:bg-brand/5">
                {tr("Smazat položku")}
              </button>
            </div>
            <div className="mt-1.5 flex items-center gap-1.5">
              <input value={edit} onChange={(e) => setEdit(e.target.value)} className="min-w-0 flex-1 rounded border border-[#cfd6de] px-2 py-1" aria-label={tr("Hodnota položky")} />
              <button type="button" data-ref-value disabled={busy || !edit.trim() || edit.trim() === cur.value} onClick={() => void act(`předloha položka ${cur.id} hodnota ${q(edit)}`)} className="rounded border border-[#cfd6de] bg-white px-2 py-1 text-[11px] hover:bg-[#f3f6f9] disabled:opacity-40">
                {tr("Opravit hodnotu")}
              </button>
            </div>
            {cur.kind === "dim" && control && (
              <label className="mt-1.5 flex items-center gap-1.5 text-[11px]">
                <span className="shrink-0">{tr("Kóta kontrolního výkresu:")}</span>
                <select
                  data-ref-bind
                  value={cur.item?.bind ? annRef(control.annotations, control.annotations.findIndex((a) => a.id === cur.item!.bind)) : ""}
                  disabled={busy || !dims.length}
                  onChange={(e) => e.target.value && void act(`předloha položka ${cur.id} kóta ${e.target.value}`)}
                  className="min-w-0 flex-1 rounded border border-[#cfd6de] bg-white px-1 py-1"
                >
                  <option value="">{dims.length ? tr("— vyberte kótu —") : tr("na kontrolním výkresu nejsou kóty")}</option>
                  {dims.map(({ a, i }) => (
                    <option key={a.id} value={annRef(control.annotations, i)}>
                      {`${annRef(control.annotations, i)} · ${a.type === "dim" ? `${a.kind} ${a.view}` : ""}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}

        {/* ruční položka soupisu (fotografie, sken, nečitelná předloha) */}
        <div data-ref-add className="mt-2 rounded-md border border-[#e3e8ee] p-2">
          <p className="mb-1 font-semibold">{tr("Přidat položku soupisu (ručně)")}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <select data-ref-kind value={kind} onChange={(e) => setKind(e.target.value as RefItemKind)} className="rounded border border-[#cfd6de] bg-white px-1 py-1" aria-label={tr("Druh položky")}>
              {KIND_ORDER.map((k) => (
                <option key={k} value={k}>
                  {kindName(k)}
                </option>
              ))}
            </select>
            {kind === "title" && (
              <select value={tkey} onChange={(e) => setTkey(e.target.value)} className="rounded border border-[#cfd6de] bg-white px-1 py-1" aria-label={tr("Pole razítka")}>
                {TITLE_KEYS.map((t) => (
                  <option key={t.v} value={t.v}>
                    {t.l()}
                  </option>
                ))}
              </select>
            )}
            {kind === "bom" ? (
              <>
                <input value={bom.pos} onChange={(e) => setBom({ ...bom, pos: e.target.value })} className="w-12 rounded border border-[#cfd6de] px-1 py-1" placeholder={tr("pozice")} aria-label={tr("pozice")} />
                <input value={bom.name} onChange={(e) => setBom({ ...bom, name: e.target.value })} className="min-w-0 flex-1 rounded border border-[#cfd6de] px-1 py-1" placeholder={tr("název")} aria-label={tr("název")} />
                <input value={bom.qty} onChange={(e) => setBom({ ...bom, qty: e.target.value })} className="w-12 rounded border border-[#cfd6de] px-1 py-1" placeholder={tr("počet")} aria-label={tr("počet")} />
                <input value={bom.material} onChange={(e) => setBom({ ...bom, material: e.target.value })} className="w-24 rounded border border-[#cfd6de] px-1 py-1" placeholder={tr("materiál")} aria-label={tr("materiál")} />
              </>
            ) : (
              <input data-ref-val value={val} onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} className="min-w-0 flex-1 rounded border border-[#cfd6de] px-2 py-1" placeholder={kind === "dim" ? tr("např. 40, Ø20, 4× Ø8, R5") : kind === "tol" ? tr("např. H7, ±0,1") : kind === "rough" ? tr("např. Ra 3,2") : kind === "mass" ? tr("např. 1,43") : tr("text z předlohy")} aria-label={tr("Hodnota položky")} />
            )}
            {kind === "dim" && <input value={tol} onChange={(e) => setTol(e.target.value)} className="w-20 rounded border border-[#cfd6de] px-1 py-1" placeholder={tr("tolerance")} aria-label={tr("tolerance")} />}
            <select data-ref-legible value={read} onChange={(e) => setRead(e.target.value as RefLegibility)} className="rounded border border-[#cfd6de] bg-white px-1 py-1" aria-label={tr("Čitelnost")}>
              {(["sure", "likely", "illegible"] as RefLegibility[]).map((k) => (
                <option key={k} value={k}>
                  {readName(k)}
                </option>
              ))}
            </select>
            <button type="button" data-ref-add-btn disabled={busy || (kind === "bom" ? !bom.pos.trim() : !val.trim() && read !== "illegible")} onClick={add} className="rounded-md bg-ink-900 px-3 py-1 font-semibold text-white hover:bg-ink-800 disabled:opacity-40">
              {tr("Přidat položku")}
            </button>
          </div>
        </div>
        <p className="mt-2 text-[11px] leading-snug text-ink-700/60">
          {tr("Postup: připojte předlohu → soupis (z výkresu automaticky, z fotografie ručně) → vymodelujte díl → kontrolní výkres → protokol. Hotovo je jen při SHODA nebo NEČITELNÉ u všech položek; jinak má výkres i protokol stav „pracovní – neověřeno“.")}
        </p>
      </div>
    </div>
  );
}

/** obrázek předlohy: výkres DWG / DXF / PDF (jádro předlohy v paměti) nebo fotografie; značky míst položek, klik = místo */
function RefImage({ doc, rows, sel, onPlace }: { doc: CadDoc; rows: Row[]; sel: Row | null; onPlace: (at: [number, number]) => void }) {
  const st = doc.reference ? referenceStore.get(doc.reference.id) : null;
  const photo = !doc.reference ? photoOf(doc) : null;
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const view = useRef<View | null>(null);
  const [w, setW] = useState(560);
  const H = 240;
  useEffect(() => {
    const el = wrap.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setW(Math.max(200, Math.floor(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const c = canvas.current;
    if (!c || !st) return;
    installTextMeasure();
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    c.width = Math.round(w * dpr);
    c.height = Math.round(H * dpr);
    const g = c.getContext("2d");
    if (!g) return;
    // výřez: list vybrané položky, jinak všechny listy (rámečky), jinak obálka entit
    const sheetOf = (n?: number) => st.extract.sheets.find((s) => s.n === n)?.frame;
    const frames = st.extract.sheets.map((s) => s.frame);
    const box = sheetOf(sel?.item?.sheet) ?? (frames.length ? { x0: Math.min(...frames.map((f) => f.x0)), y0: Math.min(...frames.map((f) => f.y0)), x1: Math.max(...frames.map((f) => f.x1)), y1: Math.max(...frames.map((f) => f.y1)) } : extents(st.model, st.model.entities));
    if (!box) return;
    const v = fitView(box, c.width, c.height, dpr, 0.03);
    view.current = v;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, c.width, c.height);
    drawEntities(g, st.model, st.model.entities, null, v, { dark: false, lwdisplay: false });
    for (const r of rows) {
      const at = r.item?.at;
      if (!at || r.item?.atRel) continue;
      const [x, y] = toScreen(v, at);
      const on = sel?.id === r.id;
      g.beginPath();
      g.arc(x, y, (on ? 9 : 4) * dpr, 0, Math.PI * 2);
      g.lineWidth = (on ? 2.5 : 1.5) * dpr;
      g.strokeStyle = on ? "#E03930" : r.status === "mismatch" || r.status === "missing" ? "#E03930" : r.status === "match" ? "#059669" : "#2563eb";
      g.stroke();
    }
  }, [st, rows, sel, w]);
  if (!doc.reference && !photo)
    return <p className="mt-2 rounded border border-dashed border-[#cfd6de] px-2 py-3 text-center text-ink-700/60">{tr("Obrázek předlohy: připojte výkres DWG / DXF / PDF nebo fotografii / sken (tlačítko Připojit předlohu…).")}</p>;
  if (doc.reference && !st)
    return <p className="mt-2 rounded border border-dashed border-[#cfd6de] px-2 py-3 text-center text-ink-700/60">{tr("Soubor předlohy „{0}“ není v této relaci načtený – připojte ho znovu (Připojit předlohu…); soupis a protokol v dokumentu zůstávají.", doc.reference.name)}</p>;
  return (
    <div ref={wrap} className="mt-2" data-ref-img={doc.reference ? "drawing" : "photo"}>
      <p className="mb-0.5 text-[11px] text-ink-700/60">{sel ? tr("Klikněte do předlohy = místo položky {0}", sel.id) : tr("Předloha – vyberte řádek tabulky; klik do obrázku pak určí místo položky.")}</p>
      {st ? (
        <canvas
          ref={canvas}
          style={{ width: w, height: H }}
          className={cn("block rounded border border-[#e3e8ee]", sel ? "cursor-crosshair" : "cursor-default")}
          onClick={(e) => {
            const v = view.current;
            if (!v || !sel) return;
            const b = e.currentTarget.getBoundingClientRect();
            const dpr = v.dpr;
            onPlace(toWorld(v, [(e.clientX - b.left) * dpr, (e.clientY - b.top) * dpr]) as [number, number]);
          }}
        />
      ) : (
        <div
          className={cn("relative inline-block max-w-full overflow-hidden rounded border border-[#e3e8ee]", sel ? "cursor-crosshair" : "cursor-default")}
          onClick={(e) => {
            if (!sel) return;
            const b = e.currentTarget.getBoundingClientRect();
            onPlace([Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), Math.min(1, Math.max(0, (e.clientY - b.top) / b.height))]);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL fotografie předlohy */}
          <img src={photo!.src} alt={photo!.name} className="block max-h-[320px] max-w-full select-none" draggable={false} />
          {rows.map((r) =>
            r.item?.at && r.item.atRel ? (
              <span
                key={r.id}
                data-ref-marker={r.id}
                className={cn("pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2", sel?.id === r.id ? "h-5 w-5 border-brand" : r.status === "match" ? "h-2.5 w-2.5 border-emerald-600" : r.status ? "h-2.5 w-2.5 border-brand" : "h-2.5 w-2.5 border-blue-600")}
                style={{ left: `${r.item.at[0] * 100}%`, top: `${r.item.at[1] * 100}%` }}
              />
            ) : null,
          )}
        </div>
      )}
    </div>
  );
}
