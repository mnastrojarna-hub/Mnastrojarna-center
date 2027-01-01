"use client";

import { NumField } from "./w25gui18/num-field"; // kolo 18 gui: vzorce v číselných polích
import { withClass, withDesignation } from "@/cad/material-designation";
import { classValue, MassFields, UnknownOption } from "./mass-fields";
import { MaterialNoteLine } from "./material-note";
import { cadLocale, tr } from "@/cad/i18n";
import { useEffect, useRef, useState } from "react";
import { moveAcrossBar, rollIndex, rollText } from "@/cad/rollback";
import { deleteAllowed } from "@/cad/settings";
import { askConfirm } from "./ask-dialog";
import { featureIcon, featureTone } from "@/cad/defaults";
import { configSnapshot, deleteVariable, renameVariable, resolveDoc, unbindParam, variableUses } from "@/cad/params";
import { levelsText } from "@/cad/feature-levels";
import { FeatureStateBadge, FeatureStateNote, featureStateAttrs } from "./feature-state";
import { uid, type BodyInfo, type CadDoc, type Config, type Feature, type FeatureStatus, type Variable } from "@/cad/types";
import { MATERIALS } from "@/lib/mesh-metrics";
import { cn } from "@/lib/cn";
import { CadIcon, type CadIconName, type Tone } from "./cad-icons";
import type { RMenuEntry } from "./ribbon";
import { useDisplayUnits } from "./use-display-units";
import { toggleBody, useHiddenBodies } from "./w27tvary/view";

export const FEATURE_TONE: Record<string, Tone> = {
  sketch: "sketch",
  extrude: "create",
  revolve: "create",
  sweep: "create",
  loft: "create",
  box: "create",
  cylinder: "create",
  sphere: "create",
  cone: "create",
  tube: "create",
  text: "create",
  hole: "cut",
  thread: "cut",
  split: "cut",
  fillet: "feature",
  chamfer: "feature",
  shell: "feature",
  draft: "feature",
  pattern: "pattern",
  mirror: "pattern",
  transform: "pattern",
  datum: "ref",
  import: "file",
  pushPull: "feature",
  deleteFace: "cut",
  offsetFace: "feature",
  thicken: "feature",
  rib: "create",
  spring: "create",
  combine: "pattern",
  splitBodies: "cut",
  copyBody: "pattern",
};

type Tab = "history" | "vars" | "configs";
/** záložka správce dílu (Historie / Proměnné / Stavy) – řízená zvenku tlačítky Nástroje › Proměnné a Stavy dílu */
export type ManagerTab = Tab;

export function Manager({
  doc,
  status,
  activeId,
  sketchId,
  onSelect,
  onCommit,
  onContext,
  bodies,
  onActivateBody,
  bodyMenu,
  tab: tabProp,
  onTab,
  selectedIds,
  bodyHidden,
  onToggleBody,
  onMarkProfile,
  onShowInDrawing,
  onRoll,
  busy,
  onPlane,
}: {
  doc: CadDoc;
  /** klik na základní rovinu ve stromu založí skicu na ní (MO28-02); bez obsluhy je řádek jen popis */
  onPlane?: (name: "XY" | "XZ" | "YZ") => void;
  /**
   * posuvník stromu (kolo 18, cad/rollback.ts): nová poloha posuvníku = počet prvků nad ním (0 = nad prvním, délka = na konci).
   * Bez obsluhy se posuvník nekreslí (sestava, 2D výkres).
   */
  onRoll?: (k: number, viaKeys?: boolean) => void;
  /** model se právě přepočítává (posuvník ukáže průběh) */
  busy?: boolean;
  /** „Označit profil jako funkční“ u skici / prvku ze skici (vlna 22, bod 18 – kolo 7b): text `funkční profil "…"` přes engine */
  onMarkProfile?: (f: Feature) => void;
  /** vlna 27 (VM27-08): vybrat na výkrese kóty, které prvek řídí */
  onShowInDrawing?: (f: Feature) => void;
  /** řízená záložka (bez ní si ji správce drží sám) */
  tab?: Tab;
  onTab?: (t: Tab) => void;
  /** prvky vybrané v modelu (filtr výběru Prvek) – zvýrazní se ve stromu, úpravu otevře klik */
  selectedIds?: string[];
  /** skryté těleso dílu – ikona oka u názvu dílu ho znovu zobrazí */
  bodyHidden?: boolean;
  onToggleBody?: () => void;
  /** tělesa dílu z poslední stavby (víc než jedno → seznam těles s volbou aktivního) */
  bodies?: BodyInfo[];
  onActivateBody?: (name: string) => void;
  /** co jde s tělesem udělat (TV27-05) */
  bodyMenu?: (name: string) => RMenuEntry[];
  status: FeatureStatus[] | undefined;
  activeId: string | null;
  sketchId: string | null;
  onSelect: (f: Feature) => void;
  onCommit: (d: CadDoc) => void;
  onContext: (x: number, y: number, entries: RMenuEntry[]) => void;
}) {
  const hiddenBodies = useHiddenBodies();
  const [tabLocal, setTabLocal] = useState<Tab>("history");
  const tab = tabProp ?? tabLocal;
  const setTab = (t: Tab) => {
    setTabLocal(t);
    onTab?.(t);
  };
  const [renaming, setRenaming] = useState<string | null>(null);
  const resolved = resolveDoc(doc);
  const suppressedByConfig = new Set(doc.configs?.find((c) => c.id === doc.activeConfig)?.suppressed ?? []);

  const setFeatures = (features: Feature[]) => onCommit({ ...doc, features });
  const move = (id: string, d: -1 | 1) => {
    const i = doc.features.findIndex((f) => f.id === id);
    const j = i + d;
    if (i < 0 || j < 0 || j >= doc.features.length) return;
    setFeatures(moveAcrossBar(doc.features, i, j)); // posuvník stromu zůstane mezi ostatními prvky (rollback.ts)
  };
  // ── posuvník stromu (kolo 18): poloha, přetažení myší / prstem, klávesnice ──
  const roll = rollIndex(doc.features);
  const nFeat = doc.features.length;
  const listRef = useRef<HTMLDivElement>(null);
  // nový prvek je na konci – dlouhý strom se na něj posune sám (MO28-02)
  const seenCount = useRef(nFeat);
  useEffect(() => {
    const grew = nFeat === seenCount.current + 1;
    seenCount.current = nFeat;
    if (grew) [...(listRef.current?.querySelectorAll("[data-feature-row]") ?? [])].pop()?.scrollIntoView({ block: "nearest" });
  }, [nFeat]);
  /**
   * poloha posuvníku během přetažení (náhled; model se přepočítá až po puštění). Posuvník sám během tažení stojí na místě
   * (přesun prvku DOM by zrušil zachycení ukazatele) – cílovou mezeru ukazuje čárkovaná čára `data-rollbar-ghost`.
   */
  const [dragRoll, setDragRoll] = useState<number | null>(null);
  const dragRef = useRef<number | null>(null);
  const shownRoll = dragRoll ?? roll;
  /** svislá poloha mezery `k` v kontejneru stromu (pro čáru náhledu) */
  const gapTop = (k: number): number | null => {
    const box = listRef.current;
    if (!box) return null;
    const rows = [...box.querySelectorAll<HTMLElement>("[data-feature-row]")];
    if (!rows.length) return null;
    const top = box.getBoundingClientRect().top;
    const r = rows.map((x) => x.getBoundingClientRect());
    const y = k <= 0 ? r[0].top - 1 : k >= r.length ? r[r.length - 1].bottom + 1 : (r[k - 1].bottom + r[k].top) / 2;
    return y - top;
  };
  const beginDrag = () => {
    dragRef.current = roll;
    setDragRoll(roll);
    const move = (e: PointerEvent) => {
      const k = rollAt(e.clientY);
      if (k !== dragRef.current) {
        dragRef.current = k;
        setDragRoll(k);
      }
    };
    const end = (e: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      const k = e.type === "pointercancel" ? null : rollAt(e.clientY);
      dragRef.current = null;
      setDragRoll(null);
      if (k !== null && k !== roll) onRoll?.(k);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };
  /** index posuvníku podle svislé polohy ukazatele: počet řádků prvků, jejichž střed je nad ukazatelem */
  const rollAt = (clientY: number): number => {
    const rows = listRef.current ? [...listRef.current.querySelectorAll<HTMLElement>("[data-feature-row]")] : [];
    let k = 0;
    for (const r of rows) {
      const b = r.getBoundingClientRect();
      if (clientY > b.top + b.height / 2) k++;
    }
    return Math.max(0, Math.min(nFeat, k));
  };
  const rollMenu = (i: number): RMenuEntry[] =>
    onRoll
      ? [
          { divider: true },
          { id: "rollHere", label: tr("Vrátit sem (posuvník nad prvek)"), icon: "rollHere", onClick: () => onRoll(i) },
          { id: "rollAfter", label: tr("Vrátit za prvek (posuvník pod prvek)"), icon: "rollAfter", onClick: () => onRoll(i + 1) },
          ...(roll < nFeat ? [{ id: "rollEnd", label: tr("Posuvník na konec (dopočítat vše)"), icon: "rollEnd" as const, onClick: () => onRoll(nFeat) }] : []),
        ]
      : [];
  const rollBar = onRoll ? (
    <div
      key="__rollbar"
      data-rollbar={roll}
      data-rollbar-target={dragRoll ?? undefined}
      data-rollbar-dragging={dragRoll !== null || undefined}
      data-rollbar-busy={busy || undefined}
      role="slider"
      tabIndex={0}
      aria-label={tr("Posuvník stromu – model se staví jen po tuto čáru")}
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={nFeat}
      aria-valuenow={shownRoll}
      aria-valuetext={shownRoll >= nFeat ? tr("na konci – staví se všechny prvky") : (rollText(doc, shownRoll) ?? "")}
      title={tr("Posuvník stromu: přetažením vrátíte model do dřívějšího stavu (prvky pod čárou se nestaví, nejsou smazané). Šipky ↑ ↓, Home, End.")}
      className={cn("group/roll relative my-[3px] flex h-3 cursor-ns-resize touch-none select-none items-center outline-none", dragRoll !== null && "z-10")}
      onPointerDown={(e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        e.preventDefault();
        e.stopPropagation();
        (e.currentTarget as HTMLElement).focus();
        beginDrag();
      }}
      onKeyDown={(e) => {
        const k = e.key === "ArrowUp" ? roll - 1 : e.key === "ArrowDown" ? roll + 1 : e.key === "Home" ? 0 : e.key === "End" ? nFeat : null;
        if (k === null) return;
        e.preventDefault();
        const t = Math.max(0, Math.min(nFeat, k));
        if (t !== roll) onRoll(t, true); // šipky: souvislé posuny = jeden krok Zpět
      }}
    >
      <span className={cn("h-[3px] flex-1 rounded-full bg-brand shadow-[0_0_0_1px_rgba(224,57,48,0.15)] group-focus-visible/roll:shadow-[0_0_0_3px_rgba(224,57,48,0.35)]", busy && "animate-pulse")} />
      <span aria-hidden className="absolute left-0 grid h-3 w-5 place-items-center rounded-sm bg-brand text-[8px] leading-none text-white">≡</span>
    </div>
  ) : null;
  const featureMenu = (f: Feature): RMenuEntry[] => [
    { id: "edit", label: f.type === "sketch" ? tr("Upravit skicu") : tr("Upravit parametry"), icon: "edit", onClick: () => onSelect(f) },
    { id: "rename", label: tr("Přejmenovat"), icon: "rename", onClick: () => setRenaming(f.id) },
    { id: "supp", label: f.suppressed ? tr("Zapnout prvek") : tr("Potlačit prvek"), icon: "suppress", onClick: () => setFeatures(doc.features.map((x) => (x.id === f.id ? ({ ...x, suppressed: !x.suppressed } as Feature) : x))) },
    ...(onMarkProfile && (f.type === "sketch" || ("sketchId" in f && typeof (f as { sketchId?: unknown }).sketchId === "string")) ? [{ id: "fnprof", label: tr("Označit profil jako funkční"), icon: "functional" as const, onClick: () => onMarkProfile(f) }] : []),
    ...(onShowInDrawing ? [{ id: "in-drw", label: tr("Ukázat na výkrese"), icon: "drawing" as const, onClick: () => onShowInDrawing(f) }] : []),
    { id: "dup", label: tr("Duplikovat"), icon: "duplicate", onClick: () => {
      const i = doc.features.findIndex((x) => x.id === f.id);
      const copy = { ...structuredClone(f), id: uid(), name: `${f.name} (kopie)` } as Feature;
      const next = [...doc.features];
      next.splice(i + 1, 0, copy);
      setFeatures(next);
    } },
    { divider: true },
    { id: "up", label: tr("Posunout výš"), icon: "up", onClick: () => move(f.id, -1) },
    { id: "down", label: tr("Posunout níž"), icon: "down", onClick: () => move(f.id, 1) },
    { divider: true },
    { id: "del", label: tr("Smazat"), icon: "trash", tone: "cut", kbd: "Del", onClick: () => void deleteAllowed((m) => askConfirm(m, { danger: true }), tr("Smazat prvek „{0}“?", f.name)).then((ok) => ok && setFeatures(doc.features.filter((x) => x.id !== f.id))) },
    ...rollMenu(doc.features.findIndex((x) => x.id === f.id)),
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 border-b border-[#d5dbe2] bg-[#f3f6f9] text-[11.5px]">
        {(
          [
            ["history", tr("Historie"), "tree"],
            ["vars", tr("Proměnné"), "variables"],
            ["configs", tr("Stavy"), "configs"],
          ] as [Tab, string, CadIconName][]
        ).map(([t, l, i]) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn("flex flex-1 items-center justify-center gap-1.5 border-b-2 px-2 py-2 font-medium", tab === t ? "border-brand bg-white text-[#1f2933]" : "border-transparent text-[#5b6776] hover:text-[#1f2933]")}
          >
            <CadIcon name={i} className="h-5 w-5 shrink-0" />
            {l}
          </button>
        ))}
      </div>

      {tab === "history" && (
        <div className="min-h-0 flex-1 overflow-y-auto py-1">
          <div className="group flex items-center gap-2 px-3 py-1.5 text-[12px] font-semibold text-[#1f2933]">
            <CadIcon name="cube" tone="create" className={cn("h-6 w-6 shrink-0", bodyHidden && "opacity-40")} />
            <span className={cn("truncate", bodyHidden && "opacity-50")}>{doc.name}</span>
            {onToggleBody && (
              <button
                type="button"
                data-body-eye={bodyHidden ? "hidden" : "shown"}
                title={bodyHidden ? tr("Zobrazit těleso") : tr("Skrýt těleso")}
                aria-label={bodyHidden ? tr("Zobrazit těleso") : tr("Skrýt těleso")}
                onClick={onToggleBody}
                className={cn("ml-auto rounded p-0.5 font-normal hover:bg-[#e3e9f0]", bodyHidden ? "block text-brand" : "hidden text-[#6b7785] group-hover:block")}
              >
                <CadIcon name="eye" className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {onRoll && roll < nFeat && (
            <div data-rollbar-note className="mx-2 mb-1 flex items-center gap-2 rounded border border-brand/30 bg-brand/5 px-2 py-1 text-[11px] text-brand-600">
              <span className="min-w-0 flex-1">{tr("Model je vrácen {0} – prvky pod červenou čarou se nestaví.", rollText(doc) ?? "")}</span>
              <button type="button" data-rollbar-end onClick={() => onRoll(nFeat)} className="shrink-0 rounded bg-brand px-1.5 py-0.5 font-semibold text-white hover:bg-brand-600">
                {tr("Na konec")}
              </button>
            </div>
          )}
          <div ref={listRef} className="relative ml-5 border-l border-dashed border-[#cdd5de] pl-1">
            {(
              [
                ["XY", tr("Rovina XY")],
                ["XZ", tr("Rovina XZ")],
                ["YZ", tr("Rovina YZ")],
              ] as const
            ).map(([k, l]) => (
              <button key={k} type="button" data-tree-plane={k} disabled={!onPlane} onClick={() => onPlane?.(k)} title={onPlane && tr("Nová skica: {0}", l)} aria-label={tr("Nová skica: {0}", k) /* jiný název než volba „Rovina XY (půdorys)“ v nabídce Skica – jinak se tlačítka čtečce a agentovi pletou */} className="flex w-full items-center gap-2 rounded px-2 py-[3px] text-left text-[12.5px] text-[#6b7785] enabled:hover:bg-[#eef2f6] enabled:hover:text-[#1f2933]">
                <CadIcon name="datum" tone="ref" className="h-5 w-6 shrink-0" />
                {l}
              </button>
            ))}
            {bodies && bodies.length > 1 && (
              <div data-bodies className="my-1 border-y border-dashed border-[#cdd5de] py-1">
                <div className="px-2 py-[2px] text-[10.5px] font-semibold uppercase tracking-wide text-[#8a95a3]">{tr("Tělesa ({0})", bodies.length)}</div>
                {bodies.map((b) => (
                  <div key={b.name} className={cn("flex items-center rounded", b.active ? "font-semibold text-[#1f2933]" : "text-[#4a5664] hover:bg-[#eef2f6]", hiddenBodies.has(b.name) && "opacity-50")} onContextMenu={(e) => (e.preventDefault(), bodyMenu && onContext(e.clientX, e.clientY, bodyMenu(b.name)))}>
                    <button
                      type="button"
                      data-body-vis={b.name}
                      aria-pressed={!hiddenBodies.has(b.name)}
                      aria-label={hiddenBodies.has(b.name) ? tr("Zobrazit těleso {0}", b.name) : tr("Skrýt těleso {0}", b.name)}
                      title={hiddenBodies.has(b.name) ? tr("Zobrazit těleso") : tr("Skrýt těleso")}
                      onClick={() => toggleBody(b.name)}
                      className="grid h-7 w-7 shrink-0 place-items-center rounded hover:bg-[#dfe5eb] [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10"
                    >
                      <CadIcon name={hiddenBodies.has(b.name) ? "hideComp" : "showComp"} className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      data-body={b.name}
                      aria-pressed={b.active}
                      title={b.active ? tr("Aktivní těleso – pracují s ním nové prvky") : tr("Kliknutím se těleso stane aktivním – nové prvky budou pracovat s ním")}
                      onClick={() => !b.active && onActivateBody?.(b.name)}
                      className="flex min-w-0 flex-1 items-center gap-2 py-[3px] text-left text-[12px]"
                    >
                      <span className="truncate">{b.name}</span>
                      {b.active && <span className="rounded bg-[#e6f4ea] px-1 text-[10px] font-medium text-[#1e7a3c]">{tr("aktivní")}</span>}
                      <span className="ml-auto whitespace-nowrap font-mono text-[10.5px] font-normal text-[#8a95a3]">{(b.volume / 1000).toLocaleString(cadLocale(), { maximumFractionDigits: 2 })} cm³</span>
                    </button>
                    {bodyMenu && (
                      <button type="button" data-body-more={b.name} aria-label={tr("Co udělat s tělesem {0}", b.name)} title={tr("Přesunout, umístit, sloučit, odečíst…")} onClick={(e) => onContext(e.clientX, e.clientY, bodyMenu(b.name))} className="grid h-7 w-7 shrink-0 place-items-center rounded text-[17px] leading-none text-[#6b7785] hover:bg-[#dfe5eb] [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10">
                        ⋯
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            {doc.features.length === 0 && <p className="m-2 rounded border border-dashed border-[#cdd5de] p-3 text-[11.5px] leading-relaxed text-[#6b7785]">{tr("Historie je prázdná. Začněte skicou (karta Tvorba → Skica) nebo vložte primitivum.")}</p>}
            {doc.features.map((f, fi) => {
              const st = status?.find((s) => s.id === f.id);
              const rolledRow = fi >= shownRoll;
              const isActive = f.id === activeId || f.id === sketchId;
              const picked = !isActive && !!selectedIds?.includes(f.id);
              const off = f.suppressed || suppressedByConfig.has(f.id);
              return (
                <div key={f.id}>
                  {fi === roll && rollBar}
                  <div
                    data-feature-row={f.id}
                    data-feature-rolled={rolledRow || undefined}
                    data-feature-name={f.name}
                    {...featureStateAttrs(st)}
                    data-picked={picked || undefined}
                    className={cn("group flex cursor-default items-center gap-2 rounded px-2 py-[3px] text-[12.5px]", isActive ? "bg-[#e3e9f0] font-medium text-[#0b1f33] shadow-[inset_3px_0_0_#E03930]" : picked ? "bg-[#eaf2fb] text-[#0b1f33] ring-1 ring-inset ring-[#8fb3dc]" : "text-[#26303b] hover:bg-[#edf2f7]", (off || rolledRow) && "opacity-45", rolledRow && "italic")}
                    onClick={() => onSelect(f)}
                    onDoubleClick={() => setRenaming(f.id)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      onContext(e.clientX, e.clientY, featureMenu(f));
                    }}
                  >
                    <CadIcon name={featureIcon(f)} tone={((featureTone(f) as Tone | undefined) ?? FEATURE_TONE[f.type] ?? "create") as Tone} className="h-6 w-6 shrink-0" />
                    {renaming === f.id ? (
                      <input
                        autoFocus
                        title={tr("Nový název prvku – Enter potvrdí, Esc zruší")} defaultValue={f.name}
                        className="min-w-0 flex-1 rounded border border-brand px-1 text-[12.5px] outline-none"
                        onClick={(e) => e.stopPropagation()}
                        onBlur={(e) => {
                          setRenaming(null);
                          const name = e.target.value.trim();
                          if (name && name !== f.name) setFeatures(doc.features.map((x) => (x.id === f.id ? ({ ...x, name } as Feature) : x)));
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                          if (e.key === "Escape") setRenaming(null);
                        }}
                      />
                    ) : (
                      <span className="min-w-0 flex-1 truncate" title={levelsText(st) || undefined}>
                        {f.name}
                      </span>
                    )}
                    <FeatureStateBadge st={st} />
                    <button
                      type="button"
                      title={tr("Nabídka")}
                      className="hidden rounded px-1 text-[#6b7785] hover:bg-white group-hover:block"
                      onClick={(e) => {
                        e.stopPropagation();
                        onContext(e.clientX, e.clientY, featureMenu(f));
                      }}
                    >
                      ⋯
                    </button>
                  </div>
                  {isActive && <FeatureStateNote st={st} />}
                </div>
              );
            })}
            {nFeat > 0 && roll >= nFeat && rollBar}
            {dragRoll !== null && dragRoll !== roll && gapTop(dragRoll) !== null && (
              <div data-rollbar-ghost={dragRoll} aria-hidden className="pointer-events-none absolute left-1 right-0 z-10 border-t-2 border-dashed border-brand" style={{ top: gapTop(dragRoll)! }} />
            )}
            {(() => {
              // popisy a oblastní úpravy ploch v modelu (vlna 23, R2 / D7 – jeden zdroj: výkres je přebírá odkazem / čerchovanou čarou)
              const pmi = (doc.functional ?? []).filter((m) => (m.kind === "note" || m.kind === "treatment") && m.text);
              if (!pmi.length) return null;
              return (
                <div data-pmi-list className="my-1 border-t border-dashed border-[#cdd5de] pt-1">
                  <div className="px-2 py-[2px] text-[10.5px] font-semibold uppercase tracking-wide text-[#8a95a3]">{tr("Popisy ploch ({0})", pmi.length)}</div>
                  {pmi.map((m) => (
                    <div key={m.id} data-pmi={m.id} data-pmi-face={m.face?.index !== undefined ? `F${m.face.index + 1}` : "F?"} title={m.kind === "note" ? tr("Místní popis plochy v modelu – výkres ho kreslí odkazem se šipkou / tečkou na plochu") : tr("Oblastní úprava plochy v modelu – výkres ji kreslí tlustou čerchovanou čarou s kótou rozsahu")} className="flex items-center gap-2 px-2 py-[3px] text-[12px] text-[#4a5664]">
                      <CadIcon name="datum" tone="ref" className="h-3.5 w-3.5" />
                      <span className="font-mono text-[10.5px] text-[#8a95a3]">{m.face?.index !== undefined ? `F${m.face.index + 1}` : "F?"}</span>
                      <span className="truncate">{m.kind === "note" ? m.text : `${m.what === "surface" ? tr("povrchová") : tr("tepelná")}: ${m.text}`}</span>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {tab === "vars" && <Variables doc={doc} values={resolved.values} errors={resolved.errors} onCommit={onCommit} />}
      {tab === "configs" && <Configs doc={doc} values={resolved.values} onCommit={onCommit} />}

      <div className="shrink-0 space-y-2 border-t border-[#d5dbe2] bg-[#f7f9fb] p-3">
        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#6b7785]">{tr("Materiál")}</span>
          <select value={classValue(doc)} onChange={(e) => onCommit(withClass(doc, e.target.value))} className="w-full rounded border border-[#cfd6de] bg-white px-2 py-1 text-[12.5px]">
            <UnknownOption doc={doc} />
            {MATERIALS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label} ({x.density} {tr("g/cm³)")}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#6b7785]">{tr("Označení materiálu (razítko)")}</span>
          <input
            type="text"
            key={`mn-${doc.materialName ?? ""}`}
            defaultValue={doc.materialName ?? ""}
            placeholder={MATERIALS.find((x) => x.id === doc.material)?.label ?? tr("Ocel")}
            title={tr("Volný text do razítka výkresu, např. ČSN 11 423 nebo 1.0503 – pozná-li se z něj třída (ocel, nerez, hliník…), nastaví i hustotu; jinak hustota zůstává podle třídy výše (⚠); přenáší se odkazem i souborem")}
            aria-label={tr("Označení materiálu do razítka")}
            onBlur={(e) => {
              // jedno pravidlo s textovým příkazem `materiál …` (material-designation.ts, vlna 22 kolo 6)
              const next = withDesignation(doc, e.target.value);
              if (next !== doc && (next.materialName !== doc.materialName || next.material !== doc.material || next.density !== doc.density)) onCommit(next);
            }}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            className="w-full rounded border border-[#cfd6de] bg-white px-2 py-1 text-[12.5px] outline-none focus:border-brand"
          />
          <MaterialNoteLine doc={doc} />
        </label>
        <MassFields doc={doc} onChange={onCommit} />
        {(doc.configs?.length ?? 0) > 0 && (
          <label className="block">
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#6b7785]">{tr("Aktivní stav")}</span>
            <select value={doc.activeConfig ?? ""} onChange={(e) => onCommit({ ...doc, activeConfig: e.target.value || null })} className="w-full rounded border border-[#cfd6de] bg-white px-2 py-1 text-[12.5px]">
              <option value="">{tr("Výchozí")}</option>
              {doc.configs!.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </div>
  );
}

const fmt = (n: number | undefined) => (n == null || !Number.isFinite(n) ? "—" : (Math.round(n * 1e4) / 1e4).toLocaleString(cadLocale()));

/**
 * QA3-B45 (vlna 24 r4): proměnné jsou čísla bez jednotky a výrazy počítají v jednotkách modelu (délky mm, úhly °) – jedna
 * proměnná může řídit délku, úhel i počet. Při palcích v Nastavení to panel řekne výslovně (omezený rozsah volby jednotek
 * je označený, ne tichý); pole parametrů, skicář, měření a stavový řádek palce používají.
 */
function VarUnitsNote() {
  const du = useDisplayUnits();
  if (du.units !== "inch") return null;
  return (
    <p data-vars-units-note className="mx-1 mb-2 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] leading-snug text-amber-900">
      {tr("Výrazy a hodnoty proměnných jsou v jednotkách modelu – délky v mm, úhly ve stupních (1 in = 25,4 mm). Palce z Nastavení platí pro pole parametrů, skicář, měření a stavový řádek, ne pro proměnné.")}
    </p>
  );
}

function Variables({ doc, values, errors, onCommit }: { doc: CadDoc; values: Record<string, number>; errors: string[]; onCommit: (d: CadDoc) => void }) {
  const vars = doc.variables ?? [];
  const set = (next: Variable[]) => onCommit({ ...doc, variables: next });
  const bindings = Object.entries(doc.bindings ?? {});
  const cfg = doc.activeConfig ? doc.configs?.find((c) => c.id === doc.activeConfig) : undefined;
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-2 text-[12px]">
      <p className="px-1 pb-2 leading-relaxed text-[#6b7785]">
        {tr("Proměnné řídí rozměry modelu. V poli parametru napište název proměnné nebo výraz (např.")}{" "}<code className="rounded bg-[#eef2f6] px-1">=d/2+3</code>).
      </p>
      <VarUnitsNote />
      <table className="w-full border-collapse">
        <thead>
          <tr className="text-left text-[10px] uppercase tracking-wider text-[#8a95a3]">
            <th className="px-1 pb-1 font-semibold">{tr("Název")}</th>
            <th className="px-1 pb-1 font-semibold">{tr("Výraz")}</th>
            <th className="px-1 pb-1 text-right font-semibold">{tr("Hodnota")}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {vars.map((v, i) => (
            <tr key={i} className="border-t border-[#edf1f5]">
              <td className="p-0.5">
                <input
                  defaultValue={v.name}
                  key={v.name}
                  onBlur={(e) => {
                    const name = e.target.value.trim().replace(/[^\p{L}\p{N}_]/gu, "_");
                    if (!name || name === v.name) return;
                    // B41: přejmenování přepíše i výrazy a vazby, které proměnnou používají
                    try {
                      onCommit(renameVariable(doc, v.name, name));
                    } catch (err) {
                      e.target.value = v.name;
                      window.alert((err as Error).message);
                    }
                  }}
                  onKeyDown={(e) => {
                    // Enter potvrdí (jako u výrazu), Esc vrátí původní název
                    const el = e.target as HTMLInputElement;
                    if (e.key === "Escape") el.value = v.name;
                    if (e.key === "Enter" || e.key === "Escape") el.blur();
                  }}
                  aria-label={tr("Název proměnné")}
                  className="w-full rounded border border-transparent px-1 py-0.5 font-mono hover:border-[#cfd6de] focus:border-brand focus:outline-none"
                />
              </td>
              <td className="p-0.5">
                <input
                  defaultValue={v.expr}
                  key={v.expr}
                  onBlur={(e) => e.target.value !== v.expr && set(vars.map((x, k) => (k === i ? { ...x, expr: e.target.value } : x)))}
                  onKeyDown={(e) => {
                    const el = e.target as HTMLInputElement;
                    if (e.key === "Escape") el.value = v.expr;
                    if (e.key === "Enter" || e.key === "Escape") el.blur();
                  }}
                  aria-label={tr("Výraz proměnné")}
                  className="w-full rounded border border-transparent px-1 py-0.5 font-mono hover:border-[#cfd6de] focus:border-brand focus:outline-none"
                />
              </td>
              <td className="whitespace-nowrap p-0.5 text-right font-mono text-[#0e7490]">
                {fmt(values[v.name])}
                {/* QA3-U45: hodnotu přepisuje aktivní stav dílu – výraz teď neplatí */}
                {cfg && cfg.values[v.name] != null && (
                  <span data-var-override className="ml-1 rounded bg-amber-100 px-1 text-[10px] font-sans text-amber-800" title={tr("Hodnotu přepisuje aktivní stav dílu „{0}“ – výraz teď neplatí. Upravte ji na kartě Stavy (smazáním hodnoty ve stavu začne platit výraz).", cfg.name)}>
                    {tr("stav „{0}“", cfg.name)}
                  </span>
                )}
              </td>
              <td className="p-0.5 text-right">
                <button type="button" title={tr("Smazat")} onClick={() => {
                    // NAV-04: použitou proměnnou nesmazat potichu – dotaz a dosazení poslední hodnoty
                    const uses = variableUses(doc, v.name);
                    if (uses.length && !window.confirm(tr("Proměnnou „{0}“ používá: {1}. Smazat ji a do těchto míst dosadit její poslední hodnotu {2}?", v.name, uses.join(", "), fmt(values[v.name])))) return;
                    onCommit(deleteVariable(doc, v.name));
                  }} className="rounded p-0.5 text-[#8a95a3] hover:text-brand">
                  <CadIcon name="trash" className="h-3.5 w-3.5" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button
        type="button"
        onClick={() => {
          let k = vars.length + 1;
          while (vars.some((v) => v.name === `d${k}`)) k++;
          set([...vars, { name: `d${k}`, expr: "10" }]);
        }}
        className="mt-2 w-full rounded border border-dashed border-[#b9c3cd] py-1.5 text-[12px] text-[#26303b] hover:border-brand hover:text-brand"
      >
        {tr("+ Přidat proměnnou")}
      </button>
      {errors.length > 0 && (
        <div className="mt-2 space-y-1">
          {errors.map((e, i) => (
            <p key={i} className="rounded bg-brand/10 px-2 py-1 text-[11px] text-brand-600">
              {e}
            </p>
          ))}
        </div>
      )}
      {bindings.length > 0 && (
        <div className="mt-4">
          <p className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#8a95a3]">{tr("Vazby parametrů")}</p>
          {bindings.map(([k, expr]) => {
            const [fid, path] = k.split(":");
            const f = doc.features.find((x) => x.id === fid);
            return (
              <div key={k} className="flex items-center gap-2 border-t border-[#edf1f5] px-1 py-1">
                <span className="min-w-0 flex-1 truncate text-[#26303b]">
                  {f?.name ?? "?"} · <span className="text-[#6b7785]">{path}</span>
                </span>
                <code className="rounded bg-[#eef2f6] px-1 font-mono text-[11px] text-[#0e7490]">{expr}</code>
                <button
                  type="button"
                  title={tr("Zrušit vazbu")}
                  onClick={() => {
                    onCommit(unbindParam(doc, k)); // NAV-07: ponechá aktuální vyhodnocenou hodnotu
                  }}
                  className="text-[#8a95a3] hover:text-brand"
                >
                  <CadIcon name="x" className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Configs({ doc, values, onCommit }: { doc: CadDoc; values: Record<string, number>; onCommit: (d: CadDoc) => void }) {
  const configs = doc.configs ?? [];
  const [open, setOpen] = useState<string | null>(doc.activeConfig ?? null);
  const set = (next: Config[], active = doc.activeConfig) => onCommit({ ...doc, configs: next, activeConfig: active });
  const vars = doc.variables ?? [];
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-2 text-[12px]">
      <p className="px-1 pb-2 leading-relaxed text-[#6b7785]">{tr("Stavy (konfigurace) jsou varianty dílu: jiné hodnoty proměnných a potlačené prvky – např. „M8“, „M10“, „bez děr“.")}</p>
      <label className={cn("mb-1 flex cursor-pointer items-center gap-2 rounded px-2 py-1.5", !doc.activeConfig ? "bg-[#dbe7f5]" : "hover:bg-[#edf2f7]")}>
        <input type="radio" checked={!doc.activeConfig} onChange={() => onCommit({ ...doc, activeConfig: null })} className="accent-[#E03930]" />
        <span className="font-medium">{tr("Výchozí")}</span>
      </label>
      {configs.map((c) => (
        <div key={c.id} className="mb-1 rounded border border-[#e3e8ee]">
          <div className={cn("flex items-center gap-2 px-2 py-1.5", doc.activeConfig === c.id && "bg-[#dbe7f5]")}>
            <input type="radio" title={tr("Přepnout díl do tohoto stavu")} checked={doc.activeConfig === c.id} onChange={() => onCommit({ ...doc, activeConfig: c.id })} className="accent-[#E03930]" />
            <input
              title={tr("Název stavu dílu")} defaultValue={c.name}
              onBlur={(e) => e.target.value.trim() && e.target.value !== c.name && set(configs.map((x) => (x.id === c.id ? { ...x, name: e.target.value.trim() } : x)))}
              className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 font-medium hover:border-[#cfd6de] focus:border-brand focus:outline-none"
            />
            <button type="button" onClick={() => setOpen(open === c.id ? null : c.id)} className="text-[#6b7785] hover:text-[#1f2933]" title={tr("Upravit")}>
              <CadIcon name={open === c.id ? "chevronDown" : "chevronRight"} className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => set(configs.filter((x) => x.id !== c.id), doc.activeConfig === c.id ? null : doc.activeConfig)} className="text-[#8a95a3] hover:text-brand" title={tr("Smazat stav")}>
              <CadIcon name="trash" className="h-3.5 w-3.5" />
            </button>
          </div>
          {open === c.id && (
            <div className="space-y-2 border-t border-[#e3e8ee] p-2">
              {vars.length === 0 && <p className="text-[11px] text-[#8a95a3]">{tr("Nejdřív založte proměnné (karta Proměnné).")}</p>}
              {vars.map((v) => (
                <label key={v.name} className="flex items-center gap-2">
                  <span className="w-20 truncate font-mono">{v.name}</span>
                  <NumField
                    value={c.values[v.name]}
                    placeholder={fmt(values[v.name])}
                    live={false}
                    onValue={(n) => set(configs.map((x) => (x.id === c.id ? { ...x, values: { ...x.values, [v.name]: n } } : x)))}
                    onEmpty={() => {
                      const vals = { ...c.values };
                      delete vals[v.name];
                      set(configs.map((x) => (x.id === c.id ? { ...x, values: vals } : x)));
                    }}
                    className="w-full rounded border border-[#cfd6de] px-1.5 py-0.5 font-mono focus:border-brand focus:outline-none"
                  />
                </label>
              ))}
              {doc.features.length > 0 && (
                <div>
                  <p className="pb-1 pt-1 text-[10px] font-semibold uppercase tracking-wider text-[#8a95a3]">{tr("Potlačené prvky")}</p>
                  <div className="max-h-40 space-y-0.5 overflow-y-auto">
                    {doc.features.map((f) => (
                      <label key={f.id} className="flex items-center gap-2 text-[11.5px]">
                        <input
                          type="checkbox"
                          className="accent-[#E03930]"
                          checked={c.suppressed.includes(f.id)}
                          onChange={(e) => set(configs.map((x) => (x.id === c.id ? { ...x, suppressed: e.target.checked ? [...x.suppressed, f.id] : x.suppressed.filter((s) => s !== f.id) } : x)))}
                        />
                        {f.name}
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ))}
      <button
        type="button"
        onClick={() => {
          const id = uid();
          const snapshot = configSnapshot(vars, values); // QA3-U45: odvozené proměnné si výraz ponechají
          set([...configs, { id, name: tr("Stav {0}", configs.length + 1), values: snapshot, suppressed: [] }], id);
          setOpen(id);
        }}
        className="mt-2 w-full rounded border border-dashed border-[#b9c3cd] py-1.5 text-[12px] text-[#26303b] hover:border-brand hover:text-brand"
      >
        {tr("+ Nový stav z aktuálních hodnot")}
      </button>
    </div>
  );
}
