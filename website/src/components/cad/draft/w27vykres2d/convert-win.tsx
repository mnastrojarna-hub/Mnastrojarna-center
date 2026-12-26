"use client";
/** Okno Převést (DD27-09): otevřený výkres nebo víc souborů najednou → DXF / DWG / PDF; každý výsledek se zkontroluje zpětným čtením. */
import type { CadDoc } from "@/cad/types";
import { useRef, useState } from "react";
import { tr } from "@/cad/i18n";
import type { DraftModel } from "@/cad/draft/model";
import { DRAFT_IMPORT_ACCEPT, draftImport, type DraftExportVersion } from "@/cad/draft/io";
import { cn } from "@/lib/cn";
import { saveFile } from "@/lib/save-file";
import { CadIcon } from "../../cad-icons";
import { reportGuiError } from "../../gui-error-report";
import { Choices, Win2D, WIN_BTN, WIN_LABEL, WIN_OK, WIN_WARN } from "./win2d";

type To = "dwg" | "dxf" | "pdf";
type Row = { key: number; name: string; file: File | null; state: "wait" | "run" | "ok" | "warn" | "err"; from?: string; note?: string[]; out?: { name: string; data: Uint8Array; mime: string }; done?: boolean };
const VERS: [DraftExportVersion, () => string][] = [
  ["R2018", () => tr("2018 a novější")],
  ["R2013", () => "2013–2017"],
  ["R2010", () => "2010–2012"],
  ["R2007", () => "2007–2009"],
  ["R2004", () => "2004–2006"],
  ["R2000", () => "2000–2002"],
  ["R12", () => tr("R12, staré stroje a CAM")],
];
const base = (n: string) => n.replace(/\.[^.]+$/, "");
const size = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(b / 1024))} kB`);

export function ConvertWin({ model, doc, name, start, onClose }: { model: DraftModel; doc: CadDoc; name: string; start?: To; onClose: () => void }) {
  const [rows, setRows] = useState<Row[]>([{ key: 0, name, file: null, state: "wait" }]);
  const [to, setTo] = useState<To>(start ?? "dxf");
  const [ver, setVer] = useState<DraftExportVersion>("R2018");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const seq = useRef(1);
  const v = to === "dwg" && ver === "R12" ? "R2018" : ver;
  const reset = (l: Row[]) => l.map((r) => ({ key: r.key, name: r.name, file: r.file, state: "wait" as const }));
  const patch = (key: number, p: Partial<Row>) => setRows((l) => l.map((r) => (r.key === key ? { ...r, ...p } : r)));

  /** otevřený výkres ze zakázky nese v souboru štítek původu jako při tisku (cizí převáděné soubory ne) */
  const stamped = async (r: Row, n: string, data: Uint8Array): Promise<Uint8Array> => (r.file ? data : ((await (await import("@/cad/w26vyroba/draft-origin")).stampDraftFile(doc, n, data)).data as Uint8Array));
  const run = async () => {
    setBusy(true);
    for (const r of rows) {
      patch(r.key, { state: "run", note: undefined, out: undefined, done: false });
      await new Promise((res) => setTimeout(res, 30));
      try {
        const c = await import("@/cad/draft/w27vykres2d/convert");
        if (to === "pdf") {
          const src = r.file ? await draftImport(r.file.name, new Uint8Array(await r.file.arrayBuffer())) : null;
          const pdf = await (await import("@/cad/draft/w27vykres2d/auto-pdf")).autoPdf(src?.model ?? model, base(r.name));
          patch(r.key, { state: "ok", from: src ? `${src.format.toUpperCase()} ${src.version}` : undefined, note: [pdf.text], out: { name: `${base(r.name)}.pdf`, data: await stamped(r, `${base(r.name)}.pdf`, pdf.data), mime: "application/pdf" } });
          continue;
        }
        const x = r.file ? await c.convertFile(r.file.name, new Uint8Array(await r.file.arrayBuffer()), to, v) : { ...(await c.exportChecked(model, to, v, base(r.name))), from: undefined };
        patch(r.key, { state: x.check.ok ? "ok" : "warn", from: x.from, note: x.check.ok ? [tr("Zkontrolováno: {0} objektů, {1} vrstev, rozměry i texty souhlasí", x.check.entities[1], x.check.layers[1])] : x.check.lost, out: { name: x.file.name, data: await stamped(r, x.file.name, x.file.data), mime: x.file.mime } });
      } catch (e) {
        patch(r.key, { state: "err", note: [(e as Error).message] });
        reportGuiError("import.draft-io", e);
      }
    }
    setBusy(false);
  };
  const save = async (r: Row) => {
    if (r.out && (await saveFile(r.out.name, r.out.data as BlobPart, r.out.mime))) patch(r.key, { done: true });
  };
  const ready = rows.filter((r) => r.out);
  const saveAll = async () => {
    if (ready.length === 1) return save(ready[0]);
    const { writeZip } = await import("@/cad/formats/zip");
    const seen = new Set<string>();
    const files = ready.map((r) => {
      let n = r.out!.name;
      for (let i = 2; seen.has(n.toLowerCase()); i++) n = r.out!.name.replace(/(\.[^.]+)$/, `-${i}$1`);
      seen.add(n.toLowerCase());
      return { name: n, data: r.out!.data };
    });
    if (await saveFile(`${tr("prevedene-vykresy")}.zip`, writeZip(files) as BlobPart, "application/zip")) setRows((l) => l.map((r) => (r.out ? { ...r, done: true } : r)));
  };
  return (
    <Win2D
      id="convert"
      title={tr("Převést výkres")}
      icon="convert2d"
      onClose={onClose}
      footer={
        <>
          {ready.length > 0 && !busy ? (
            <>
              <button type="button" className={WIN_BTN} onClick={() => void run()} data-convert-again>
                {tr("Znovu")}
              </button>
              <button type="button" className={WIN_OK} onClick={() => void saveAll()} data-convert-save>
                {ready.length > 1 ? tr("Uložit vše ({0})", ready.length) : tr("Uložit {0}", ready[0].out!.name)}
              </button>
            </>
          ) : (
            <button type="button" className={WIN_OK} disabled={busy || !rows.length} onClick={() => void run()} data-convert-go>
              {busy ? tr("Převádím…") : tr("Převést na {0}", to.toUpperCase())}
            </button>
          )}
        </>
      }
    >
      <span className={WIN_LABEL}>{tr("Na jaký soubor")}</span>
      <Choices attr="to" value={to} onPick={(t) => (setTo(t), setRows(reset))} items={[{ id: "dxf", label: "DXF", sub: tr("laser, CNC, CAM") }, { id: "dwg", label: "DWG", sub: "AutoCAD" }, { id: "pdf", label: "PDF", sub: tr("tisk, e-mail") }]} />
      {to !== "pdf" && (
        <>
          <label className={WIN_LABEL} htmlFor="convert-ver">
            {tr("Pro verzi programu")}
          </label>
          <select id="convert-ver" data-convert-ver value={v} onChange={(e) => (setVer(e.target.value as DraftExportVersion), setRows(reset))} className="h-11 w-full rounded-lg border border-[#8a8788] bg-white px-2 text-[14px]">
            {VERS.filter(([id]) => to === "dxf" || id !== "R12").map(([id, l]) => (
              <option key={id} value={id}>
                {l()}
              </option>
            ))}
          </select>
        </>
      )}
      <span className={WIN_LABEL}>{tr("Výkresy")}</span>
      <ul className="space-y-1.5" data-convert-list>
        {rows.map((r) => (
          <li key={r.key} data-convert-row={r.state} className="rounded-lg border border-[#e0dcdd] p-2">
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate font-medium">{r.file ? r.file.name : tr("{0} (otevřený)", r.name)}</span>
              <span className="shrink-0 text-[12px] text-[#5a5859]">{r.state === "run" ? tr("převádím…") : r.out ? `${r.from ? `${r.from} → ` : ""}${size(r.out.data.length)}` : ""}</span>
              {!busy && rows.length > 1 && !r.out && (
                <button type="button" aria-label={tr("Odebrat")} onClick={() => setRows((l) => l.filter((x) => x.key !== r.key))} className="grid h-9 w-9 place-items-center rounded hover:bg-[#eeecec]">
                  <CadIcon name="x" className="h-3.5 w-3.5" />
                </button>
              )}
              {r.out && rows.length > 1 && (
                <button type="button" onClick={() => void save(r)} className="min-h-[36px] rounded-md border border-[#d3cfd0] px-2 text-[12.5px] hover:bg-[#f3f2f2]">
                  {tr("Uložit")}
                </button>
              )}
            </div>
            {r.note && (
              <div className={cn("mt-1.5 text-[12.5px] leading-snug", r.state === "warn" ? WIN_WARN : r.state === "err" ? "text-[#b91c1c]" : "text-[#14532d]")}>
                {r.state === "warn" && <b className="block">{tr("Tohle formát neunese:")}</b>}
                {r.note.slice(0, 8).map((n) => (
                  <p key={n}>{n}</p>
                ))}
              </div>
            )}
            {r.done && <p className="mt-1 text-[12.5px] font-semibold text-[#14532d]">{tr("Uloženo")}</p>}
          </li>
        ))}
      </ul>
      <button type="button" className={cn(WIN_BTN, "mt-2 w-full border-dashed")} disabled={busy} onClick={() => input.current?.click()} data-convert-add>
        {tr("Přidat další soubory DWG / DXF")}
      </button>
      <input
        ref={input}
        type="file"
        multiple
        accept={DRAFT_IMPORT_ACCEPT}
        className="hidden"
        data-convert-file
        onChange={(e) => {
          const fs = [...(e.target.files ?? [])];
          e.target.value = "";
          setRows((l) => [...reset(l), ...fs.map((f) => ({ key: seq.current++, name: f.name, file: f, state: "wait" as const }))]);
        }}
      />
      {to === "dwg" && <p className="mt-2 text-[12.5px] leading-snug text-[#5a5859]">{tr("DWG umíme zapsat pro AutoCAD 2000 až 2018 a novější. Kontroluje se zpětným čtením tady v programu. Když to příjemci nevadí, pošlete radši DXF.")}</p>}
    </Win2D>
  );
}
