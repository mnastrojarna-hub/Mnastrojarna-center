"use client";
/**
 * Exportovat celý projekt (vlna 28, PR28-01 až PR28-03): soupis sestav, dílů a výkresů se zaškrtávátky, hledáním a řazením,
 * formáty, průběh se zrušením a pokračováním. Okno jen sestaví příkaz `export celý projekt …` (cad/w28projekt/cmd.ts) a pustí
 * ho enginem, takže výsledek je stejný jako z konzole, příkazové řádky i z chatu.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { cadLocale, tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import { readResult, type PanelLine } from "@/cad/w26menu/panel-cmd";
import { branchKeys, type ItemType, type ProjectItem } from "@/cad/w28projekt/base";
import { pickText } from "@/cad/w28projekt/cmd";
import { projectItems, projectRows, type SortBy } from "@/cad/w28projekt/inventory";
import { onProjectProgress } from "@/cad/w28projekt/op";
import type { PackProgress } from "@/cad/w28projekt/pack";
import { cn } from "@/lib/cn";
import { reportGuiError } from "../gui-error-report";
import { Btn, inputCls, Modal } from "../ui";

export type RunText = (text: string, signal?: AbortSignal) => Promise<string>;
type Group = { id: "assembly" | "part" | "drawing"; label: string; types: ItemType[] };

const GROUPS = (): Group[] => [
  { id: "assembly", label: tr("Sestavy"), types: ["assembly"] },
  { id: "part", label: tr("Díly"), types: ["part"] },
  { id: "drawing", label: tr("Výkresy"), types: ["drawing", "draft"] },
];
const FORMATS = (): { f: string; label: string; of: Group["id"] }[] => [
  { f: "step", label: "STEP", of: "part" },
  { f: "stl", label: "STL", of: "part" },
  { f: "mncad", label: tr("Projekt .mncad"), of: "part" },
  { f: "pdf", label: "PDF", of: "drawing" },
  { f: "dxf", label: "DXF", of: "drawing" },
  { f: "dwg", label: "DWG", of: "drawing" },
  { f: "csv", label: tr("Kusovník CSV"), of: "assembly" },
];
const typeName = (t: ItemType) => (t === "assembly" ? tr("sestava") : t === "part" ? tr("díl") : t === "drawing" ? tr("výkres") : tr("2D výkres"));

function Check({ on, some, onChange, label, mark }: { on: boolean; some?: boolean; onChange: (v: boolean) => void; label: string; mark?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = !on && !!some;
  }, [on, some]);
  return <input ref={ref} type="checkbox" data-project-check={mark} aria-label={label} checked={on} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 shrink-0 accent-[#e03930] max-sm:h-5 max-sm:w-5" />;
}

export function ProjectExportDialog({ doc, run, onClose }: { doc: CadDoc; run: RunText; onClose: () => void }) {
  const items = useMemo(() => projectItems(doc), [doc]);
  const keys = useMemo(() => new Set(items.map((x) => x.key)), [items]);
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const [formats, setFormats] = useState<ReadonlySet<string>>(new Set(["step", "pdf", "csv", ...(items.some((x) => x.type === "draft") ? ["dxf"] : [])]));
  const [find, setFind] = useState("");
  const [sort, setSort] = useState<SortBy>("tree");
  const [show, setShow] = useState<ReadonlySet<Group["id"]>>(new Set(["assembly", "part", "drawing"]));
  const [prog, setProg] = useState<PackProgress | null>(null);
  const [busy, setBusy] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [out, setOut] = useState<{ lines: PanelLine[]; files: string[] } | null>(null);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => onProjectProgress((p) => p && setProg(p)), []);
  useEffect(() => () => stop.current?.abort(), []);

  const picked = useMemo(() => new Set([...keys].filter((k) => !off.has(k))), [keys, off]);
  const groups = GROUPS();
  const rows = projectRows(items, { find, sort, desc: sort === "changed", types: groups.filter((g) => show.has(g.id)).flatMap((g) => g.types) });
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
  const count = (types: ItemType[]) => {
    const all = [...new Set(items.filter((x) => types.includes(x.type)).map((x) => x.key))];
    return { all, on: all.filter((k) => picked.has(k)).length };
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
      setOut({ lines: r.lines.filter((l) => l.level === "error" || l.level === "warn"), files: r.files });
    } catch (e) {
      if (c.signal.aborted) return setStopped(true);
      reportGuiError("export.project", e);
      setOut({ lines: [{ level: "error", text: e instanceof Error ? e.message : String(e) }], files: [] });
    } finally {
      setBusy(false);
      stop.current = null;
    }
  };
  const branch = (x: ProjectItem) => (x.type === "assembly" ? branchKeys(items, x.path) : [x.key]);
  const pct = prog?.total ? Math.round((prog.done / prog.total) * 100) : 0;
  return (
    <Modal
      title={tr("Exportovat celý projekt")}
      icon="export"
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
          <div className="flex flex-wrap gap-2">
            <input data-project-find value={find} onChange={(e) => setFind(e.target.value)} placeholder={tr("Hledat název nebo číslo")} aria-label={tr("Hledat název nebo číslo")} className={cn(inputCls, "min-w-[160px] flex-1")} />
            <select data-project-sort value={sort} onChange={(e) => setSort(e.target.value as SortBy)} aria-label={tr("Řadit podle")} className={cn(inputCls, "!w-auto")}>
              <option value="tree">{tr("Podle stromu")}</option>
              <option value="name">{tr("Podle názvu")}</option>
              <option value="number">{tr("Podle čísla")}</option>
              <option value="type">{tr("Podle druhu")}</option>
              <option value="changed">{tr("Podle data změny")}</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            {groups.map((g) => {
              const n = count(g.types);
              if (!n.all.length) return null;
              return (
                <span key={g.id} className="flex items-center gap-2 max-sm:min-h-[40px]">
                  <Check mark={g.id} label={g.label} on={n.on === n.all.length} some={n.on > 0} onChange={(v) => pick(n.all, v)} />
                  <button type="button" data-project-show={g.id} aria-pressed={show.has(g.id)} title={tr("Zobrazit nebo skrýt v seznamu")} onClick={() => setShow((s) => (s.has(g.id) ? new Set([...s].filter((x) => x !== g.id)) : new Set([...s, g.id])))} className={cn("rounded px-1 font-medium", !show.has(g.id) && "text-[#8a95a3] line-through")}>
                    {g.label} {n.on}/{n.all.length}
                  </button>
                </span>
              );
            })}
          </div>
          <ul data-project-list className="max-h-[38vh] overflow-auto rounded border border-[#dfe5eb]">
            {rows.map((x) => {
              const b = branch(x);
              const on = b.filter((k) => picked.has(k)).length;
              return (
                <li key={x.path} data-project-row={x.name} className="flex items-center gap-2 border-b border-[#eef2f6] px-2 py-1 last:border-0 max-sm:min-h-[44px]" style={{ paddingLeft: 8 + (sort === "tree" && !find ? Math.min(x.depth, 8) * 16 : 0) }}>
                  <Check label={x.name} on={on === b.length} some={on > 0} onChange={(v) => pick(b, v)} />
                  <span className="min-w-0 flex-1 truncate" title={x.name}>
                    {x.name}
                    {x.count > 1 && <span className="text-[#6b7785]"> {x.count}×</span>}
                  </span>
                  {x.stale && <span className="shrink-0 text-[11.5px] text-amber-800">{tr("starší než model")}</span>}
                  {x.number && x.number !== x.name && <span className="shrink-0 text-[11.5px] text-[#6b7785] max-sm:hidden">{x.number}</span>}
                  {!!x.changed && <span className="shrink-0 text-[11.5px] text-[#6b7785] max-sm:hidden">{new Date(x.changed).toLocaleDateString(cadLocale())}</span>}
                  <span className="w-[62px] shrink-0 text-right text-[11.5px] text-[#6b7785]">{typeName(x.type)}</span>
                </li>
              );
            })}
            {!rows.length && <li className="px-3 py-4 text-center text-[#6b7785]">{tr("Nic neodpovídá hledání.")}</li>}
          </ul>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            {FORMATS().filter((f) => count(groups.find((g) => g.id === f.of)!.types).all.length || f.of === "part").map((f) => (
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
