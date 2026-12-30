"use client";
/**
 * Exportovat celý projekt (vlna 28, PR28-01 až PR28-03): soupis sestav, dílů a výkresů se zaškrtávátky, hledáním a řazením,
 * formáty, průběh se zrušením a pokračováním. Okno jen sestaví příkaz `export celý projekt …` (cad/w28projekt/cmd.ts) a pustí
 * ho enginem, takže výsledek je stejný jako z konzole, příkazové řádky i z chatu.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import { readResult, type PanelLine } from "@/cad/w26menu/panel-cmd";
import { pickText } from "@/cad/w28projekt/cmd";
import { projectItems } from "@/cad/w28projekt/inventory";
import { countItems, countText, lostText, wholeProject, type ProjectTabs } from "@/cad/w28projekt/whole";
import { onProjectProgress } from "@/cad/w28projekt/op";
import type { PackProgress } from "@/cad/w28projekt/pack";
import { cn } from "@/lib/cn";
import { reportGuiError } from "../gui-error-report";
import { Btn, Modal } from "../ui";
import { Check, GROUPS, ItemPicker, keysOf, type Group } from "./picker";

export type RunText = (text: string, signal?: AbortSignal) => Promise<string>;
const FORMATS = (): { f: string; label: string; of: Group["id"] }[] => [
  { f: "step", label: "STEP", of: "part" },
  { f: "stl", label: "STL", of: "part" },
  { f: "mcad", label: tr("Projekt .mcad"), of: "part" },
  { f: "pdf", label: "PDF", of: "drawing" },
  { f: "dxf", label: "DXF", of: "drawing" },
  { f: "dwg", label: "DWG", of: "drawing" },
  { f: "csv", label: tr("Kusovník CSV"), of: "assembly" },
];
export function ProjectExportDialog({ doc, tabs, run, onClose }: { doc: CadDoc; tabs?: ProjectTabs; run: RunText; onClose: () => void }) {
  const project = useMemo(() => (tabs ? wholeProject(doc, tabs) : null), [doc, tabs]); // týž soupis (a čísla #n) jako příkaz
  const items = useMemo(() => projectItems(project?.doc ?? doc), [project, doc]);
  const keys = useMemo(() => new Set(items.map((x) => x.key)), [items]);
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const [formats, setFormats] = useState<ReadonlySet<string>>(new Set(["step", "pdf", "csv", ...(items.some((x) => x.type === "draft") ? ["dxf"] : [])]));
  const [prog, setProg] = useState<PackProgress | null>(null);
  const [busy, setBusy] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [out, setOut] = useState<{ lines: PanelLine[]; files: string[]; full?: string } | null>(null);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => onProjectProgress((p) => p && setProg(p)), []);
  useEffect(() => () => stop.current?.abort(), []);

  const picked = useMemo(() => new Set([...keys].filter((k) => !off.has(k))), [keys, off]);
  const groups = GROUPS();
  const change = () => {
    setStopped(false);
    setOut(null);
  };
  const pick = (ks: readonly string[], on: boolean) => {
    change();
    setOff((o) => {
      const n = new Set(o);
      for (const k of ks) if (on) n.delete(k);
      else n.add(k);
      return n;
    });
  };
  const cmd = () => `export celý projekt ${picked.size === keys.size ? "" : `jen ${pickText(items, picked)} `}formáty ${[...formats].join(",")}`;
  const go = async () => {
    const c = (stop.current = new AbortController());
    setBusy(true);
    setOut(null);
    try {
      const r = readResult(await run(cmd(), c.signal), "");
      if (c.signal.aborted) return setStopped(true);
      setStopped(false);
      setOut({ lines: r.lines.filter((l) => l.level === "error" || l.level === "warn"), files: r.files, full: r.lines.filter((l) => l.level === "ok").at(-1)?.text });
    } catch (e) {
      if (c.signal.aborted) return setStopped(true);
      reportGuiError("export.project", e);
      setOut({ lines: [{ level: "error", text: e instanceof Error ? e.message : String(e) }], files: [] });
    } finally {
      setBusy(false);
      stop.current = null;
    }
  };
  const pct = prog?.total ? Math.round((prog.done / prog.total) * 100) : 0;
  return (
    <Modal
      title={tr("Exportovat celý projekt")}
      icon="export-project"
      tone="file"
      onClose={onClose}
      width="max-w-2xl"
      footer={
        <>
          {busy ? <Btn onClick={() => stop.current?.abort()}>{tr("Zrušit export")}</Btn> : <Btn onClick={onClose}>{tr("Zavřít")}</Btn>}
          <span data-project-go>
            <Btn primary disabled={busy || !picked.size || !formats.size} onClick={() => void go()}>
              {busy ? tr("Exportuji…") : stopped ? tr("Pokračovat") : tr("Exportovat ZIP")}
            </Btn>
          </span>
        </>
      }
    >
      <div data-project-dialog className="flex flex-col gap-3 text-[13px]">
        <fieldset disabled={busy} className="flex min-w-0 flex-col gap-3 disabled:opacity-60">
          <ItemPicker items={items} off={off} onPick={pick} />
          <p data-project-count className="text-[12px] text-[#4b5563]">{tr("Vybráno: {0}", countText(countItems(items.filter((x) => picked.has(x.key)))))}</p>
          {project && lostText(project) && <p className="rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-[12.5px] text-amber-900">{lostText(project)}</p>}
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            {FORMATS().filter((f) => keysOf(items, groups.find((g) => g.id === f.of)!.types).length || f.of === "part").map((f) => (
              <label key={f.f} className="flex cursor-pointer items-center gap-2 max-sm:min-h-[40px]">
                <Check mark={f.f} label={f.label} on={formats.has(f.f)} onChange={(v) => (change(), setFormats((s) => (v ? new Set([...s, f.f]) : new Set([...s].filter((z) => z !== f.f)))))} />
                {f.label}
              </label>
            ))}
          </div>
        </fieldset>
        {(busy || stopped) && (
          <div data-project-progress role="status">
            <div className="h-1.5 overflow-hidden rounded bg-[#e6ebf0]">
              <div className="h-full bg-brand transition-[width]" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-1 truncate text-[12px] text-[#5b6776]">
              {stopped ? tr("Zastaveno, hotovo {0} z {1}. Hotové soubory zůstaly připravené.", prog?.done ?? 0, prog?.total ?? 0) : prog ? `${prog.done}/${prog.total} · ${prog.name} ${prog.format.toUpperCase()}` : tr("Připravuji…")}
            </p>
          </div>
        )}
        {out && (
          <div data-project-result className="flex flex-col gap-1.5">
            {!!out.files.length && <p className="font-medium text-emerald-700">{tr("Hotovo: {0}", out.files.join(", "))}</p>}
            {out.files.length > 0 && out.full && <p data-project-full className="text-emerald-700">{out.full}</p>}
            {out.lines.map((l, i) => (
              <p key={i} className={cn("rounded border px-2 py-1.5 text-[12.5px]", l.level === "error" ? "border-brand/30 bg-brand/10 text-brand-600" : "border-amber-300 bg-amber-50 text-amber-900")}>
                {l.text}
              </p>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
