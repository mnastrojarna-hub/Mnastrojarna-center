"use client";

import { guiAdvice } from "@/cad/gui-advice"; // vlna 26 (AU26-07)
import { evalNumText } from "@/cad/w25gui18/num-expr"; // kolo 18 gui: vzorce v číselných polích
import { getNumScope } from "@/cad/w25gui18/num-scope";
import { tr } from "@/cad/i18n";
import { memo, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ORIGIN, isAtOrigin } from "@/cad/w28klikani/at-origin";
import { patternAxisOf } from "@/cad/w28klikani/axis-default";
import { hidePattern, patternOf, releasePattern, removePattern, treeRows, type PatternInfo, type TreeRow } from "@/cad/w28klikani/comp-pattern";
import { AsmPatternRow } from "./w28klikani/pattern-row";
import { groupComponents, groupKey, groupLabel } from "@/cad/asm-groups";
import { defaultMoldBase, MOLD_SIZES, moldBaseIssues, moldBaseNotes, patternIssue, type BomRow, type CompPattern, type MirrorMode, type MoldBaseParams } from "@/cad/assembly";
import { cad } from "@/cad/client";
import {
  MATE_LABEL,
  faceAreas,
  faceLabel,
  faceRow,
  hasFixedMate,
  lostSides,
  mateFaceKind,
  mateLost,
  mateNeedsValue,
  patchMate,
  releaseComponent,
  removeMate,
  snapDir,
  sortFaceRows,
  toggleFixedMate,
  type FaceRow,
  type MateMode,
  type MateStatus,
  type PartFace,
  type PendingMate,
} from "@/cad/mates";
import { uid, type AsmComponent, type CadDoc, type ComponentSource, type Mate, type MateRef, type PlaneName, type Vec3 } from "@/cad/types";
import { recolor } from "@/cad/asm-color";
import { bomMass } from "@/cad/w26vykres/asm-mass";
import { MassFields } from "./mass-fields";
import { MATERIALS, fmtNum } from "@/lib/mesh-metrics";
import { cn } from "@/lib/cn";
import { flattenLeaves, matrixToPlacement, moreRowsThan } from "./asm-flatten";
import { partLabel } from "@/cad/leaf-ref";
import { KinMateButtons, KinMatePicker, kinPrompt } from "./asm-mates-kin";
import { AsmInstanceProps } from "./asm-spring-props";
import { lostSpringComps, springLostSides, springLostSideTexts, springRemoveCmd, withoutSpringOf } from "@/cad/spring-lost";
import { AsmSupplyFields, type PartLookup } from "./asm-supply";
import { CompPlacePick } from "./asm-place-pick";
import { kindsIn, supplySection, supplyWord } from "@/cad/bom-model";
import { renameProblem } from "@/cad/agent-asm";
import { KIN_SPEC, isKinMode, kinHasLimits, kinHasValue, kinLimitsIssue, kinRefIssue, kinValueIssue, mateHasFlip } from "@/cad/mate-spec";
import { CadIcon } from "./cad-icons";
import { NearRows } from "./w28velke/near-rows";
import { AsmFreedom } from "./w26m1-freedom";
import type { Freedom } from "@/cad/w26m1/volnosti";
import { LightChip, LightProp } from "./w26vykon-light";
import { DirVecField } from "./dir-vec-field";
import { ExactVec, Num, Vec } from "./props";
import type { RMenuEntry } from "./ribbon";
import type { SelItem } from "./selection";
import { reportGuiError } from "./gui-error-report";
import { quiet } from "@/cad/w28hlaseni/quiet"; // vlna 25 kolo 4 (gui, A19): chyby akcí GUI → hlášení

import { GearSenseRow, type LoadGears } from "./w28pohyb/gear-sense-row";
export type { MateMode, PendingMate } from "@/cad/mates";

/** Strom sestavy (levý panel) – komponenty seskupené podle skupin kusovníku. */
export function AsmTree({
  doc,
  selected,
  onSelect,
  onCommit,
  onContext,
  onSelectMany,
  menuFor,
  mateStatus,
  mateState,
  onResolve,
  picked,
  onRepick,
  onRepickSpring,
  repickMate,
  onRun,
  onFreedom,
  onGears,
}: {
  doc: CadDoc;
  selected: string | null;
  /** výběr ve stromu; `add` = Ctrl / ⌘ / Shift + klik (přidat k výběru / ubrat z něj) */
  onSelect: (id: string | null, add?: boolean) => void;
  onCommit: (d: CadDoc) => void;
  onContext: (x: number, y: number, entries: RMenuEntry[]) => void;
  menuFor: (c: AsmComponent) => RMenuEntry[];
  /** výběr více komponent najednou (všechny kusy pole) */
  onSelectMany?: (ids: string[]) => void;
  /** další vybrané komponenty (Ctrl+klik ve stromu nebo v modelu) – zvýraznění řádků */
  picked?: readonly string[];
  /** stav trvalých vazeb (z řešiče) */
  mateStatus?: Record<string, MateStatus>;
  /**
   * platnost stavu vazeb pro nynější stav sestavy (cad/engine/result-key.ts): „stale“ = sestava se od přepočtu změnila
   * nebo polohy v dokumentu vazbám neodpovídají → žádná zelená, výzva k přepočtu; „unchecked“ = stav se teprve počítá
   */
  mateState?: "ok" | "stale" | "unchecked";
  /** přepočítat vazby */
  onResolve?: () => void;
  /** smysl otáčení soukolí (KT28-15) */
  onGears?: LoadGears;
  /** rozbor stupňů volnosti (vlna 26, M26-06 bod 2) */
  onFreedom?: () => Promise<{ freedom: Freedom; lines: string[] }>;
  /** ztracená reference vazby (vlna 22, bod 20): začít nový výběr plochy strany `side` (klik do modelu nebo seznam ploch) */
  onRepick?: (mateId: string, side: "a" | "b" | "c" | "d") => void;
  /** ztracená dosedací plocha pružiny: nový výběr klikem do modelu / ze seznamu ploch (kolo 7, bod 20 – mate-repick.tsx) */
  onRepickSpring?: (springId: string, side: "a" | "b") => void;
  /** vazba, jejíž plocha se právě vybírá znovu */
  repickMate?: string | null;
  /** textový příkaz přes agenta (protokol + záznam) – např. `sestava pružina #k odebrat`; bez něj přímá změna dokumentu */
  onRun?: (text: string) => void;
}) {
  const comps = doc.components ?? [];
  const groups = useMemo(() => groupComponents(doc.components ?? []), [doc.components]); // „Normálie“ i „Standard parts“ = jedna skupina (asm-groups.ts)
  const smallTree = useMemo(() => !moreRowsThan(doc.components ?? [], 200), [doc.components]);
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  /** bloky řádků skupiny; při výběru a přejetí myší se nepočítají znovu (VE28-02: desítky tisíc komponent) */
  const rowsOf = useMemo(() => {
    const made = new WeakMap<AsmComponent[], { part: TreeRow[]; rows: number }[]>();
    return (list: AsmComponent[]) => {
      let out = made.get(list);
      if (!out) made.set(list, (out = blocks(treeRows(list, (id) => !!closed[`pole:${id}`])).map((part) => ({ part, rows: part.reduce((n, r) => n + (r.comp ? rowsIn([r.comp]) : 1), 0) }))));
      return out;
    };
  }, [closed]);
  // KT28-18: desítky článků řetězu nebo řemenu jsou ve stromu sbalené, dokud je člověk nerozbalí
  const links = useMemo(() => new Set((doc.chains ?? []).flatMap((c) => c.links)), [doc.chains]);
  const shut = (g: string, list: AsmComponent[]) => closed[g] ?? (links.size > 0 && list.every((c) => links.has(c.id)));
  // MO28-95: nabídka celého pole (sbalení, skrytí, úprava, odstranění najednou)
  const patternMenu = (p: PatternInfo): RMenuEntry[] => {
    const all = p.members.every((m) => m.hidden);
    return [
      { id: "patEdit", label: tr("Upravit pole…"), icon: "pattern", disabled: !p.def, onClick: () => onSelect(p.base.id) },
      { id: "patHide", label: all ? tr("Zobrazit celé pole") : tr("Skrýt celé pole"), icon: all ? "showComp" : "hideComp", onClick: () => onCommit(hidePattern(doc, p.id, !all)) },
      ...(onSelectMany ? [{ id: "patAll", label: tr("Vybrat všechny kusy pole"), icon: "cube" as const, onClick: () => onSelectMany(p.members.map((m) => m.id)) }] : []),
      { divider: true },
      { id: "patFree", label: tr("Rozpojit pole (kusy zůstanou)"), icon: "subasmDissolve", onClick: () => onCommit(releasePattern(doc, p.id)) },
      { id: "patDel", label: tr("Odstranit celé pole ({0}×)", p.members.length), icon: "trash", tone: "cut", onClick: () => (onSelect(null), onCommit(removePattern(doc, p.id))) },
    ];
  };
  const setComp = (id: string, patch: Partial<AsmComponent>) => onCommit({ ...doc, components: comps.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  return (
    <div className="min-h-0 flex-1 overflow-y-auto py-1 text-[12.5px]">
      <div className="flex items-center gap-2 px-3 py-1.5 font-semibold">
        <CadIcon name="layers" tone="create" className="h-4 w-4" />
        <span className="truncate">{doc.name}</span>
        <span className="ml-auto font-mono text-[10.5px] font-normal text-[#8a95a3]">{comps.length} ks</span>
      </div>
      {comps.length === 0 && <p className="m-3 rounded border border-dashed border-[#cdd5de] p-3 text-[11.5px] leading-relaxed text-[#6b7785]">{tr("Sestava je prázdná. Na kartě Sestava vložte díl, normálii nebo vygenerujte rám formy.")}</p>}
      {groups.map(({ key: g, label, items: list }) => (
        <div key={g} className="ml-3 border-l border-dashed border-[#cdd5de] pl-1">
          <button type="button" onClick={() => setClosed((c) => ({ ...c, [g]: !shut(g, list) }))} className="flex w-full items-center gap-1.5 px-1.5 py-[3px] text-left text-[11.5px] font-semibold text-[#4a5664]">
            <CadIcon name={shut(g, list) ? "chevronRight" : "chevronDown"} className="h-3 w-3" />
            {label}
            <span className="ml-auto pr-2 font-mono text-[10px] font-normal text-[#8a95a3]">{list.length}</span>
          </button>
          {!shut(g, list) &&
            rowsOf(list).map(({ part, rows }) => (
              <NearRows key={part[0].key} rows={rows} all={smallTree}>
              {() => part.map((row) => {
              if (row.pattern) return <AsmPatternRow key={row.key} info={row.pattern} open={!!closed[row.key]} selected={row.pattern.members.some((m) => m.id === selected || picked?.includes(m.id))} onToggle={() => setClosed((x) => ({ ...x, [row.key]: !x[row.key] }))} onSelect={() => onSelect(row.pattern.base.id)} onHide={() => onCommit(hidePattern(doc, row.pattern.id, row.pattern.members.some((m) => !m.hidden)))} onContext={(x, y) => (onSelect(row.pattern.base.id), onContext(x, y, patternMenu(row.pattern)))} />;
              const c = row.comp;
              return (
              <div key={row.key} style={ROW_CV} data-pattern-piece={row.inside || undefined} className={row.inside ? "ml-4" : undefined}>
              <div
                onClick={(e) => {
                  const add = e.ctrlKey || e.metaKey || e.shiftKey;
                  onSelect(c.id, add); // MO28-93: druhý klik na vybraný řádek výběr nechá (dřív zavřel panel); zrušení = Esc nebo Ctrl+klik
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onSelect(c.id);
                  onContext(e.clientX, e.clientY, menuFor(c));
                }}
                className={cn("group ml-3 flex cursor-default items-center gap-2 rounded px-2 py-[3px]", c.id === selected || picked?.includes(c.id) ? "bg-[#dbe7f5]" : "hover:bg-[#edf2f7]", c.hidden && "opacity-45")}
              >
                {c.source.kind === "asm" ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setClosed((x) => ({ ...x, [c.id]: !x[c.id] }));
                    }}
                    className="text-[#6b7785]"
                    title={tr("Rozbalit podsestavu")}
                  >
                    <CadIcon name={closed[c.id] ? "chevronRight" : "chevronDown"} className="h-3 w-3" />
                  </button>
                ) : null}
                {c.source.kind === "asm" ? <CadIcon name="layers" tone="create" className="h-3.5 w-3.5 shrink-0" /> : <span className="h-3 w-3 shrink-0 rounded-sm border border-black/20" style={{ background: c.color ?? "#b9c2cc" }} />}
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                <LightChip c={c} />
                {c.alias && <span className="shrink-0 rounded bg-[#eef2f6] px-1 font-mono text-[10px] text-[#4a5563]" data-tree-alias title={tr("Přezdívka instance (vazby místo #k)")}>{c.alias}</span>}
                {c.spring && <span className="shrink-0 font-mono text-[10px] text-[#8a95a3]" title={tr("Pružina mezi komponentami")}>⌇</span>}
                {c.source.kind === "asm" && <span className="font-mono text-[10px] text-[#8a95a3]">{c.source.doc.components?.length ?? 0}</span>}
                {(c.fixed || hasFixedMate(doc, c.id)) && <CadIcon name="lock" className="h-3 w-3 text-[#8a95a3]" />}
                <button
                  type="button"
                  title={c.hidden ? tr("Zobrazit") : tr("Skrýt")}
                  onClick={(e) => {
                    e.stopPropagation();
                    setComp(c.id, { hidden: !c.hidden });
                  }}
                  className="hidden text-[#6b7785] hover:text-[#1f2933] group-hover:block [@media(pointer:coarse)]:grid [@media(pointer:coarse)]:min-w-[40px] [@media(pointer:coarse)]:place-items-center"
                >
                  <CadIcon name="eye" className="h-3.5 w-3.5" />
                </button>
              </div>
              {c.source.kind === "asm" && !closed[c.id] && <SubTree comps={c.source.doc.components ?? []} depth={1} all={smallTree} />}
              </div>
              );
              })}
              </NearRows>
            ))}
        </div>
      ))}
      <MatesList doc={doc} status={mateStatus} state={mateState} onCommit={onCommit} onResolve={onResolve} onSelect={onSelect} onRepick={onRepick} onRepickSpring={onRepickSpring} repickMate={repickMate} onRun={onRun} onGears={onGears} />
      {onFreedom && (doc.components?.length ?? 0) > 1 && <AsmFreedom doc={doc} run={onFreedom} onSelect={onSelect} />}
    </div>
  );
}

const STATUS_DOT: Record<MateStatus, string> = { ok: "bg-emerald-500", conflict: "bg-brand", missing: "bg-[#9aa5b1]", suppressed: "bg-[#d5dbe2]", lost: "bg-[#b42318]" };
const STATUS_TITLE: Record<MateStatus, string> = { ok: "splněno", conflict: "konflikt – vazbu nelze splnit spolu s ostatními", missing: "plocha nenalezena / díl se ještě staví", suppressed: "potlačeno", lost: "ztracená reference – plocha po úpravě dílu neexistuje nebo není jednoznačná; vazba je mimo řešení" };

/**
 * Seznam trvalých vazeb sestavy (pod stromem komponent). Vazbu lze po vytvoření upravit: hodnotu Vzdálenosti / Úhlu přepsat
 * v poli (číslo i výraz), otočit, potlačit nebo smazat – každá změna jde přes `onCommit`, které sestavu znovu přepočítá.
 * Vazba Ukotvit se týká jedné komponenty; jejím smazáním / potlačením se komponenta uvolní.
 */
function MatesList({ doc, status, state, onCommit, onResolve, onSelect, onRepick, onRepickSpring, repickMate, onRun, onGears }: { onGears?: LoadGears; doc: CadDoc; status?: Record<string, MateStatus>; state?: "ok" | "stale" | "unchecked"; onCommit: (d: CadDoc) => void; onResolve?: () => void; onSelect: (id: string | null) => void; onRepick?: (mateId: string, side: "a" | "b" | "c" | "d") => void; onRepickSpring?: (springId: string, side: "a" | "b") => void; repickMate?: string | null; onRun?: (text: string) => void }) {
  const mates = doc.mates ?? [];
  const [closed, setClosed] = useState(false);
  const name = (id: string) => doc.components?.find((c) => c.id === id)?.name ?? "?";
  // pružiny se ztracenou dosedací plochou patří do seznamu vazeb (reference jako strana vazby) – vlna 22, bod 20, kolo 4
  const lostSprings = lostSpringComps(doc);
  if (!mates.length && !lostSprings.length) return null;
  const conflicts = mates.filter((m) => status?.[m.id] === "conflict").length;
  const lost = mates.filter((m) => !m.suppressed && mateLost(m));
  const lostN = lost.length + lostSprings.length;
  return (
    <div className="ml-3 mt-1 border-l border-dashed border-[#cdd5de] pl-1" data-mates-list data-mates-state={state ?? "ok"} data-mates-lost={lostN} data-springs-lost={lostSprings.length}>
      <button type="button" onClick={() => setClosed((v) => !v)} className="flex w-full items-center gap-1.5 px-1.5 py-[3px] text-left text-[11.5px] font-semibold text-[#4a5664]">
        <CadIcon name={closed ? "chevronRight" : "chevronDown"} className="h-3 w-3" />
        {tr("Vazby")}
        {conflicts > 0 && <span className="rounded bg-brand/10 px-1 text-[10px] text-brand-600">{tr("{0} konflikt", conflicts)}</span>}
        {lostN > 0 && <span className="rounded bg-[#fde8e7] px-1 text-[10px] text-[#b42318]">{tr("{0} ztracená reference", lostN)}</span>}
        <span className="ml-auto pr-2 font-mono text-[10px] font-normal text-[#8a95a3]">{mates.length}</span>
      </button>
      {!closed && lostN > 0 && (
        // ztracené reference (vlna 22, bod 20): plocha vazby po úpravě dílu neexistuje / není jednoznačná – vazba je mimo řešení,
        // komponenty se kvůli ní nehýbou; nic se tiše nepřipojilo jinam. Oprava: vybrat plochu znovu, nebo vazbu smazat.
        <p data-mates-lost-note data-vystraha="chyba" className="ml-3 mr-2 rounded border border-[#f3c4c0] bg-[#fef3f2] px-2 py-1 text-[11px] leading-snug text-[#912018]">
          {tr("Ztracené reference vazeb: {0}. Plocha, na kterou vazba ukazovala, po úpravě dílu neexistuje nebo není jednoznačná – vazba je mimo řešení a komponenty se kvůli ní nehýbou. Vyberte plochu znovu, nebo vazbu smažte.", lostN)}
          {lostSprings.length > 0 && ` ${tr("Pružiny se ztracenou dosedací plochou: {0} – jejich délka a síla se nekontrolují.", lostSprings.length)}`}
        </p>
      )}
      {!closed && state === "stale" && (
        <p data-mates-stale data-vystraha="pozor" className="ml-3 mr-2 rounded border border-[#f1d9a7] bg-[#fff8e6] px-2 py-1 text-[11px] leading-snug text-[#7a5600]">
          {tr("Stav vazeb neplatí pro tento stav sestavy – polohy komponent vazbám neodpovídají. Přepočítejte vazby.")}
        </p>
      )}
      {!closed &&
        mates.map((m) => {
          // bez platného stavu (jiný stav sestavy, stav se počítá) nikdy „splněno“: šedá „nepřepočteno“
          // ztracená reference je vlastnost dokumentu – „lost“ bez ohledu na platnost stavu řešení (nikdy zelená)
          const isLost = !m.suppressed && mateLost(m);
          const known = isLost || state === undefined || state === "ok";
          const st: MateStatus = isLost ? "lost" : ((known ? status?.[m.id] : undefined) ?? (m.suppressed ? "suppressed" : "missing"));
          const sides = isLost ? lostSides(m) : [];
          // RPL-VAZ-slot (vlna 24, kolo 6): konflikt z vadných referencí (tatáž plocha na obou koncích drážky / stěnách šířky)
          // s důvodem jako při vytvoření – i u načteného staršího modelu (text: ⚠ … v konfliktu: …)
          const refWhy = st === "conflict" && m.type in KIN_SPEC ? kinRefIssue(m.type, m, () => null) : null;
          const valued = mateNeedsValue(m.type);
          const kinValue = !valued && kinHasValue(m.type) ? KIN_SPEC[m.type as keyof typeof KIN_SPEC].params.find((p) => p.key === "value") : undefined;
          return (
            <div key={m.id} data-mate={m.id} data-mate-type={m.type} data-mate-status={known ? st : "unknown"} {...(isLost ? { "data-mate-lost": sides.join(",") } : {})} className={cn("group ml-3 rounded px-2 py-[3px] text-[12px]", m.suppressed && "opacity-45", isLost && "bg-[#fef3f2]", repickMate === m.id && "ring-1 ring-[#2563eb]")} onClick={() => onSelect(m.a.compId)} title={known ? tr(STATUS_TITLE[st]) : tr("nepřepočteno – stav vazby pro tento stav sestavy není znám")}>
              <div className="flex items-center gap-2">
                <span className={cn("h-2 w-2 shrink-0 rounded-full", STATUS_DOT[st])} />
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-medium">{m.name ?? tr(MATE_LABEL[m.type])}</span>
                  {m.center && <span className="text-[#8a95a3]"> {tr("(střed)")}</span>}
                  <span className="block truncate text-[10.5px] text-[#8a95a3]">{m.type === "fixed" ? name(m.a.compId) : `${name(m.a.compId)} → ${name(m.b.compId)}`}</span>
                </span>
                {mateHasFlip(m.type) && (
                  <button type="button" data-mate-flip={m.id} title={tr("Otočit (flip)")} onClick={(e) => { e.stopPropagation(); onCommit(patchMate(doc, m.id, { flip: !m.flip })); }} className="hidden text-[#6b7785] hover:text-[#1f2933] group-hover:block [@media(pointer:coarse)]:grid [@media(pointer:coarse)]:min-w-[40px] [@media(pointer:coarse)]:place-items-center">
                    <CadIcon name="mirror" className="h-3.5 w-3.5" />
                  </button>
                )}
                <button type="button" title={m.suppressed ? tr("Zapnout") : tr("Potlačit")} onClick={(e) => { e.stopPropagation(); onCommit(patchMate(doc, m.id, { suppressed: !m.suppressed })); }} className="hidden text-[#6b7785] hover:text-[#1f2933] group-hover:block [@media(pointer:coarse)]:grid [@media(pointer:coarse)]:min-w-[40px] [@media(pointer:coarse)]:place-items-center">
                  <CadIcon name="eye" className="h-3.5 w-3.5" />
                </button>
                <button type="button" title={tr("Smazat vazbu")} onClick={(e) => { e.stopPropagation(); onCommit(removeMate(doc, m.id)); }} className="hidden text-[#6b7785] hover:text-brand group-hover:block [@media(pointer:coarse)]:grid [@media(pointer:coarse)]:min-w-[40px] [@media(pointer:coarse)]:place-items-center">
                  <CadIcon name="trash" className="h-3.5 w-3.5" />
                </button>
              </div>
              {refWhy && (
                <div className="ml-4 mt-0.5 text-[10.5px] leading-snug text-[#912018]" data-mate-conflict-why={m.id}>
                  {refWhy}
                </div>
              )}
              {isLost && (
                <div className="ml-4 mt-0.5 text-[10.5px] leading-snug text-[#912018]" data-mate-lost-detail={m.id}>
                  {sides.map((k) => (
                    <span key={k} className="block">
                      {m[k]!.ent === "vertex"
                        ? tr("{0}: vrchol {1} dílu „{2}“ – {3}", k.toUpperCase(), `V${m[k]!.face + 1}`, name(m[k]!.compId), m[k]!.lost!.why === "ambiguous" ? tr("není jednoznačný") : m[k]!.lost!.why === "unknown" ? tr("nejde ověřit") : tr("po úpravě dílu neexistuje"))
                        : m[k]!.ent === "edge"
                          ? tr("{0}: hrana {1} dílu „{2}“ – {3}", k.toUpperCase(), `E${m[k]!.face + 1}`, name(m[k]!.compId), m[k]!.lost!.why === "ambiguous" ? tr("není jednoznačná") : m[k]!.lost!.why === "unknown" ? tr("nejde ověřit") : tr("po úpravě dílu neexistuje"))
                          : tr("{0}: plocha {1} dílu „{2}“ – {3}", k.toUpperCase(), `F${m[k]!.face + 1}`, name(m[k]!.compId), m[k]!.lost!.why === "ambiguous" ? tr("není jednoznačná") : m[k]!.lost!.why === "unknown" ? tr("nejde ověřit") : tr("po úpravě dílu neexistuje"))}
                    </span>
                  ))}
                  <span className="mt-0.5 flex gap-1.5">
                    {onRepick && (
                      // ztracená plocha / hrana / vrchol: jedním klikem výběr nové entity v modelu nebo ze seznamu (mate-repick.tsx)
                      <button type="button" data-mate-repick={m.id} data-mate-repick-ent={m[sides[0]]!.ent ?? "face"} onClick={(e) => { e.stopPropagation(); onRepick(m.id, sides[0]); }} className="rounded border border-[#f3c4c0] bg-white px-1.5 py-[1px] text-[10.5px] font-semibold text-[#b42318] hover:bg-[#fde8e7]">
                        {m[sides[0]]!.ent === "edge"
                          ? repickMate === m.id ? tr("Vybírám hranu…") : tr("Vybrat hranu znovu")
                          : m[sides[0]]!.ent === "vertex"
                            ? repickMate === m.id ? tr("Vybírám vrchol…") : tr("Vybrat vrchol znovu")
                            : repickMate === m.id ? tr("Vybírám plochu…") : tr("Vybrat plochu znovu")}
                      </button>
                    )}
                    <button type="button" data-mate-delete={m.id} onClick={(e) => { e.stopPropagation(); onCommit(removeMate(doc, m.id)); }} className="rounded border border-[#d5dbe2] bg-white px-1.5 py-[1px] text-[10.5px] text-[#4a5664] hover:bg-[#f3f6f9]">
                      {tr("Smazat vazbu")}
                    </button>
                  </span>
                </div>
              )}
              {valued && (
                // hodnota vazby: pole Num bez nadpisu (typ vazby je o řádek výš); změna se uloží a sestava se přepočítá
                <div className="ml-4 mt-0.5 w-[150px] [&_label>span:first-child]:hidden" onClick={(e) => e.stopPropagation()} title={tr("Hodnotu vazby lze přepsat (číslo i výraz, např. 25/2) – Enter potvrdí a sestava se přepočítá")}>
                  <Num label={m.type === "angle" ? tr("Úhel") : tr("Vzdálenost")} value={m.value ?? 0} step={m.type === "angle" ? 5 : 1} suffix={m.type === "angle" ? "°" : "mm"} onChange={(v) => v !== (m.value ?? 0) && onCommit(patchMate(doc, m.id, { value: v }))} />
                </div>
              )}
              {kinValue && (
                // pokročilé vazby: převodový poměr, stoupání, posuv na otáčku – úprava přepočítá sestavu
                <div className="ml-4 mt-0.5 w-[170px]" onClick={(e) => e.stopPropagation()} data-mate-value={m.id}>
                  <Num label={tr(kinValue.label)} value={m.value ?? 0} step={kinValue.step} suffix={kinValue.suffix} check={(v) => kinValueIssue(m.type, v)} onChange={(v) => v !== (m.value ?? 0) && onCommit(patchMate(doc, m.id, { value: v }))} />
                </div>
              )}
              {m.type === "gear" && !m.suppressed && !isLost && onGears && <GearSenseRow m={m} doc={doc} load={onGears} onRun={onRun} />}
              {kinHasLimits(m.type) && (
                <div className="ml-4 mt-0.5 grid w-[200px] grid-cols-2 gap-1.5" onClick={(e) => e.stopPropagation()} data-mate-limits={m.id}>
                  <Num label={tr("Min")} value={m.min ?? 0} suffix={m.type === "limitAngle" ? "°" : "mm"} check={(v) => kinLimitsIssue(m.type, v, m.max)} onChange={(v) => v !== m.min && onCommit(patchMate(doc, m.id, { min: v }))} />
                  <Num label={tr("Max")} value={m.max ?? 0} suffix={m.type === "limitAngle" ? "°" : "mm"} check={(v) => kinLimitsIssue(m.type, m.min, v)} onChange={(v) => v !== m.max && onCommit(patchMate(doc, m.id, { max: v }))} />
                  {/* preferovaná strana meze (vlna 22, bod 2): kde díl zůstane, když ho vazby neurčují – nikdy proti pevné vazbě či motoru */}
                  <label className="col-span-2 flex items-center gap-1.5 text-[11px]" title={tr("Kinematika i přepočet vazeb drží díl u této meze, když jeho polohu ostatní vazby neurčují (bez pružiny). Pevnou vazbu, ukotvení ani motor nepřebije.")}>
                    <span className="shrink-0 text-[#6b7785]">{tr("Preferovaná strana")}</span>
                    <select data-mate-prefer={m.id} value={m.prefer ?? ""} onChange={(e) => onCommit(patchMate(doc, m.id, { prefer: (e.target.value || undefined) as Mate["prefer"] }))} className="min-w-0 flex-1 rounded border border-[#cfd6de] bg-white px-1 py-0.5">
                      <option value="">{tr("žádná")}</option>
                      <option value="min">min</option>
                      <option value="max">max</option>
                    </select>
                  </label>
                </div>
              )}
            </div>
          );
        })}
      {!closed &&
        lostSprings.map((c) => {
          // pružina se ztracenou dosedací plochou: červený řádek s tím, která plocha chybí; oprava = nové dosedací plochy v panelu
          // pružiny (Upravit pružinu / sestava pružina … mezi …), nebo pružinu odebrat – nic se tiše nepřipojilo jinam
          const s = c.spring!;
          return (
            <div key={`spring:${c.id}`} data-mate-spring={c.id} data-mate-status="lost" data-mate-lost={springLostSides(s).join(",")} className="group ml-3 rounded bg-[#fef3f2] px-2 py-[3px] text-[12px]" onClick={() => onSelect(c.id)} title={tr("ztracená dosedací plocha pružiny – délka a síla se nekontrolují")}>
              <div className="flex items-center gap-2">
                <span className={cn("h-2 w-2 shrink-0 rounded-full", STATUS_DOT.lost)} />
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-medium">{tr("Pružina „{0}“", c.name)}</span>
                  <span className="block truncate text-[10.5px] text-[#8a95a3]">{`${name(s.a.compId)} → ${name(s.b.compId)}`}</span>
                </span>
              </div>
              <div className="ml-4 mt-0.5 text-[10.5px] leading-snug text-[#912018]" data-mate-lost-detail={`spring:${c.id}`}>
                {springLostSideTexts(doc, c).map((t) => (
                  <span key={t} className="block">
                    {t}
                  </span>
                ))}
                <span className="mt-0.5 flex flex-wrap gap-1.5">
                  {onRepickSpring && (
                    <button type="button" data-spring-repick={c.id} data-spring-repick-side={springLostSides(s)[0]} aria-pressed={repickMate === `spring:${c.id}`} onClick={(e) => { e.stopPropagation(); onRepickSpring(c.id, springLostSides(s)[0]); }} className="rounded border border-[#f3c4c0] bg-white px-1.5 py-[1px] text-[10.5px] font-semibold text-[#b42318] hover:bg-[#fde8e7]">
                      {tr("Vybrat dosedací plochu znovu")}
                    </button>
                  )}
                  <button type="button" data-spring-fix={c.id} onClick={(e) => { e.stopPropagation(); onSelect(c.id); }} className="rounded border border-[#f3c4c0] bg-white px-1.5 py-[1px] text-[10.5px] font-semibold text-[#b42318] hover:bg-[#fde8e7]">
                    {tr("Zadat dosedací plochy znovu")}
                  </button>
                  <button type="button" data-spring-remove={c.id} onClick={(e) => { e.stopPropagation(); if (onRun) onRun(springRemoveCmd(doc, c.id)); else onCommit(withoutSpringOf(doc, c.id)); }} className="rounded border border-[#d5dbe2] bg-white px-1.5 py-[1px] text-[10.5px] text-[#4a5664] hover:bg-[#f3f6f9]">
                    {tr("Odebrat pružinu")}
                  </button>
                </span>
              </div>
            </div>
          );
        })}
      {!closed && onResolve && (
        <button type="button" onClick={onResolve} className="ml-3 mt-1 rounded border border-[#cfd6de] px-2 py-0.5 text-[11px] hover:bg-[#f3f6f9]">
          {tr("Přepočítat vazby")}
        </button>
      )}
    </div>
  );
}

/** Vnořené komponenty podsestavy (jen pro čtení – úpravy přes „Otevřít podsestavu“). */
/**
 * Podsestava ve stromu (jen pro čtení). Kolo 17f: `memo` – výběr komponenty nepřekresluje tisíce řádků podsestav velké
 * sestavy STEP. VE28-01/02: u velké sestavy jsou v okně jen řádky poblíž viditelné části (near-rows.tsx); malá (`all`) je v něm celá.
 */
const SubTree = memo(function SubTree({ comps, depth, all }: { comps: AsmComponent[]; depth: number; all?: boolean }) {
  return (
    <div className="ml-4 border-l border-dotted border-[#cdd5de]">
      {blocksOf(comps).map((part) => (
        <NearRows key={part[0].id} rows={rowsIn(part)} all={all}>
          {() => part.map((c) => (
            <div key={c.id} data-sub-row="">
              <div className={cn("flex items-center gap-2 px-2 py-[2px] text-[12px] text-[#4a5664]", c.hidden && "opacity-45")} style={{ paddingLeft: 8 + depth * 2 }}>
                {c.source.kind === "asm" ? <CadIcon name="layers" tone="create" className="h-3.5 w-3.5 shrink-0" /> : <span className="h-2.5 w-2.5 shrink-0 rounded-sm border border-black/20" style={{ background: c.color ?? "#b9c2cc" }} />}
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                <LightChip c={c} />
              </div>
              {c.source.kind === "asm" && <SubTree comps={c.source.doc.components ?? []} depth={depth + 1} all={all} />}
            </div>
          ))}
        </NearRows>
      ))}
    </div>
  );
});
/** řádků i s vnořenými */
const rowsIn = (comps: readonly AsmComponent[]): number => comps.reduce((n, c) => n + 1 + (c.source.kind === "asm" ? rowsIn(c.source.doc.components ?? []) : 0), 0);
const blocks = (rows: readonly TreeRow[]): TreeRow[][] => Array.from({ length: Math.ceil(rows.length / 24) }, (_, i) => rows.slice(i * 24, (i + 1) * 24));
const blocksOf = (comps: readonly AsmComponent[]): AsmComponent[][] => Array.from({ length: Math.ceil(comps.length / 24) }, (_, i) => comps.slice(i * 24, (i + 1) * 24));
/** řádek stromu mimo viditelnou část se nevykresluje (velké sestavy – tisíce řádků) */
const ROW_CV: CSSProperties = { contentVisibility: "auto", containIntrinsicSize: "auto 22px" };

// ---------------- zadávání vazby: výzva, zvýraznění, seznamy ploch ----------------

/** Výzva ve stavovém řádku pro rozpracovanou vazbu (nebo výběr směru pole komponenty z plochy). */
export function matePrompt(m: PendingMate): string {
  if (isKinMode(m.mode)) return kinPrompt(m);
  if (m.mode === "dir") return tr("Směr pole: klikněte na rovinnou plochu (normála) nebo válcovou plochu (osa) kterékoli komponenty · Esc zruší");
  if (m.b) return tr("Vazba: potvrďte hodnotu v panelu komponenty (Enter) · Esc zruší");
  if (!m.a) return tr("Vazba {0} vybrané (pohyblivé) komponenty · Esc zruší", m.mode === "concentric" ? tr("Souosost: klikněte na válcovou nebo kuželovou plochu") : tr("– klikněte na rovinnou plochu"));
  return tr("Vazba: klikněte na {0} plochu cílové komponenty", m.mode === "concentric" ? tr("válcovou") : tr("rovinnou"));
}

/** Zvýraznění v modelu během zadávání vazby: už vybrané plochy + plocha, na kterou uživatel najel v seznamu ploch. */
export function mateSelection(m: PendingMate | null, hover: SelItem | null): SelItem[] {
  const out: SelItem[] = [];
  for (const r of [m?.a, m?.b, m?.c, m?.d]) if (r && r.face >= 0 && r.ent !== "vertex") out.push(r.ent === "edge" ? { kind: "edge", index: r.face, compId: r.leaf ?? r.compId } : { kind: "face", index: r.face, compId: r.leaf ?? r.compId });
  if (hover) out.push(hover);
  return out;
}

type PartFaces = { faces: { face: number; info: PartFace; area?: number }[]; truncated: boolean };
/** nejvýš tolik ploch jednoho dílu se načte do seznamu (další lze vybrat kliknutím v modelu) */
const FACE_LIMIT = 400;
/** nejvýš tolik řádků seznam vykreslí najednou (zbytek po upřesnění hledáním) */
const ROW_LIMIT = 150;
const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const partFaces = new Map<string, Promise<PartFaces>>();

/**
 * Plochy dílu použitelné pro vazby (rovinné, válcové, kuželové, jiné rotační) v souřadnicích dílu. Jde přes operace jádra pro komponenty
 * (`asmParts` zajistí postavení dílu a dá síť pro plošný obsah, `mateFace` geometrii plochy a rozliší kužel a jinou rotační plochu od válce).
 * Klíč dílu je otisk jeho obsahu, takže výsledek lze držet v mezipaměti a opakované otevření seznamu je okamžité.
 */
function loadPartFaces(key: string, source: ComponentSource): Promise<PartFaces> {
  const hit = partFaces.get(key);
  if (hit) return hit;
  const p = (async (): Promise<PartFaces> => {
    const res = (await cad.asmParts([{ key, source }]))[0]?.result;
    const total = res?.metrics?.faces ?? 0;
    const n = Math.min(total, FACE_LIMIT);
    const areas = res?.mesh ? faceAreas(res.mesh) : [];
    const faces: PartFaces["faces"] = [];
    for (let start = 0; start < n; start += 25) {
      const idx = Array.from({ length: Math.min(25, n - start) }, (_, k) => start + k);
      const infos = await Promise.all(idx.map((i) => cad.mateFace(key, i).catch((bug0) => quiet(bug0, "asm-panel.infos", null))));
      infos.forEach((f, k) => {
        if (f && f.kind !== "other") faces.push({ face: idx[k], info: f, area: areas[idx[k]] });
      });
    }
    return { faces, truncated: total > n };
  })();
  partFaces.set(key, p);
  p.catch(() => partFaces.delete(key));
  if (partFaces.size > 60) partFaces.delete(partFaces.keys().next().value as string);
  return p;
}

/** Řádek seznamu ploch komponenty: plocha listového dílu ve světových souřadnicích sestavy (`part` = název dílu uvnitř podsestavy). */
type CompFaceRow = FaceRow & { leafId: string; part?: string };
type CompFaces = { rows: CompFaceRow[]; loading: boolean; truncated: boolean };

/** Plochy komponenty nejvyšší úrovně (u podsestavy plochy všech jejích dílů) ve světových souřadnicích sestavy. */
function useCompFaces(doc: CadDoc, compId: string | null): CompFaces {
  const leaves = useMemo(() => (compId ? flattenLeaves(doc).filter((l) => l.topId === compId) : []), [doc, compId]);
  const sig = leaves.map((l) => l.key).join("|");
  const [loaded, setLoaded] = useState<{ sig: string; parts: Record<string, PartFaces> }>({ sig: "", parts: {} });
  useEffect(() => {
    if (!leaves.length) return;
    let dead = false;
    Promise.all(leaves.map((l) => loadPartFaces(l.key, l.comp.source).then((f) => [l.key, f] as const, () => [l.key, { faces: [], truncated: false } as PartFaces] as const))).then((all) => {
      if (!dead) setLoaded({ sig, parts: Object.fromEntries(all) });
    });
    return () => {
      dead = true;
    };
    // `leaves` se mění s každým pohybem komponenty; plochy dílů závisí jen na jejich obsahu (klíčích v `sig`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  const ready = !leaves.length || loaded.sig === sig;
  const rows = useMemo(() => {
    const out: CompFaceRow[] = [];
    if (loaded.sig !== sig) return out;
    for (const l of leaves) {
      const world = matrixToPlacement(l.matrix);
      for (const f of loaded.parts[l.key]?.faces ?? []) {
        const r = faceRow(f.face, f.info, world, f.area);
        if (r) out.push({ ...r, leafId: l.id, part: partLabel(leaves, l) });
      }
    }
    return out;
  }, [leaves, loaded, sig]);
  return { rows, loading: !ready, truncated: ready && leaves.some((l) => loaded.parts[l.key]?.truncated) };
}

const refRow = (faces: CompFaces, ref?: MateRef) => (ref ? faces.rows.find((r) => r.leafId === (ref.leaf ?? ref.compId) && r.face === ref.face) : undefined);

/** Dvouřádkový popis plochy: číslo, typ, směr normály / osy · poloha a velikost. */
function FaceText({ r }: { r: CompFaceRow }) {
  const { title, detail } = faceLabel(r);
  return (
    <>
      <span className="block break-words text-[11.5px] font-medium leading-snug text-[#1f2933]">
        {r.part ? `${r.part} › ` : ""}
        {title}
      </span>
      <span className="block break-words font-mono text-[10.5px] leading-snug text-[#6b7785]">{detail}</span>
    </>
  );
}

/**
 * Seznam ploch komponenty pro vazbu – výběr bez trefování do 3D. Nabízí jen plochy daného druhu (Souosost válcové a kuželové,
 * ostatní vazby rovinné), rovinné od největší. Najetí na řádek (nebo fokus klávesnicí) plochu zvýrazní v modelu.
 */
function FaceList({ faces, kind, step, onPick, onHover }: { faces: CompFaces; kind: "plane" | "cylinder"; step: "a" | "b"; onPick: (leafId: string, face: number) => void; onHover?: (it: SelItem | null) => void }) {
  const [query, setQuery] = useState("");
  const all = useMemo(() => sortFaceRows(faces.rows.filter((r) => r.kind === kind)), [faces.rows, kind]);
  const shown = useMemo(() => {
    const words = query.trim().toLowerCase().replace(/,/g, ".").split(/\s+/).filter(Boolean);
    if (!words.length) return all;
    return all.filter((r) => {
      const l = faceLabel(r);
      const text = `${r.part ?? ""} ${l.title} ${l.detail}`.toLowerCase().replace(/,/g, ".");
      return words.every((w) => text.includes(w));
    });
  }, [all, query]);
  // po výběru řádku seznam zmizí bez události „myš pryč“ – zvýraznění se musí zrušit i při odpojení
  const hover = useRef(onHover);
  hover.current = onHover;
  useEffect(() => () => hover.current?.(null), []);
  if (faces.loading) return <p className="text-[11px] text-[#6b7785]">{tr("Načítám plochy komponenty…")}</p>;
  if (!all.length) return <p className="text-[11px] text-brand-600">{kind === "cylinder" ? tr("Komponenta nemá žádnou válcovou ani kuželovou plochu.") : tr("Komponenta nemá žádnou rovinnou plochu.")}</p>;
  return (
    <div className="space-y-1">
      {all.length > 6 && <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("Hledat plochu (např. +Z, Ø8, 120)…")} aria-label={tr("Hledat plochu")} className="w-full rounded border border-[#cfd6de] bg-white px-2 py-1 text-[11.5px] outline-none focus:border-brand" />}
      <ul data-face-list={step} className="max-h-[168px] divide-y divide-[#edf1f5] overflow-y-auto rounded border border-[#d5dbe2] bg-white">
        {shown.slice(0, ROW_LIMIT).map((r) => {
          const it: SelItem = { kind: "face", index: r.face, compId: r.leafId };
          return (
            <li key={`${r.leafId}:${r.face}`}>
              <button
                type="button"
                title={tr("Vybrat tuto plochu pro vazbu")} data-face-row={`${r.leafId}:${r.face}`}
                onClick={() => onPick(r.leafId, r.face)}
                onMouseEnter={() => onHover?.(it)}
                onMouseLeave={() => onHover?.(null)}
                onFocus={() => onHover?.(it)}
                onBlur={() => onHover?.(null)}
                className="block w-full px-2 py-1 text-left hover:bg-[#fff4e0] focus:bg-[#fff4e0] focus:outline-none"
              >
                <FaceText r={r} />
              </button>
            </li>
          );
        })}
      </ul>
      {(shown.length > ROW_LIMIT || faces.truncated || shown.length < all.length) && (
        <p className="text-[10.5px] leading-snug text-[#8a95a3]">
          {tr("{0} z {1} ploch", Math.min(shown.length, ROW_LIMIT), all.length)}
          {shown.length > ROW_LIMIT && tr(" · upřesněte hledáním")}
          {faces.truncated && tr(" · načteno prvních {0} ploch dílu, další vyberte kliknutím v modelu", FACE_LIMIT)}
        </p>
      )}
    </div>
  );
}

/** Vybraná plocha kroku vazby s tlačítkem Změnit (plocha vybraná klikem v modelu se popíše stejně jako ze seznamu). */
function ChosenFace({ faces, mref, step, onChange }: { faces: CompFaces; mref: MateRef; step: "a" | "b"; onChange: () => void }) {
  const r = refRow(faces, mref);
  return (
    <div data-face-chosen={step} className="flex items-center gap-1.5 rounded border border-emerald-500/50 bg-emerald-50/70 px-2 py-1">
      <span className="min-w-0 flex-1">{r ? <FaceText r={r} /> : <span className="block truncate text-[11.5px] font-medium">{tr("Plocha {0}", mref.face + 1)}</span>}</span>
      <button type="button" onClick={onChange} className="shrink-0 rounded border border-[#cfd6de] bg-white px-1.5 py-0.5 text-[10.5px] hover:bg-[#f3f6f9]">
        {tr("Změnit")}
      </button>
    </div>
  );
}

const stepCls = "mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#4a5664]";

/**
 * Panel rozpracované vazby: 1) plocha vybrané (pohyblivé) komponenty, 2) cílová komponenta a její plocha – obojí ze seznamu,
 * nebo kliknutím v modelu (stav je společný, lze kombinovat) – a 3) u Vzdálenosti / Úhlu potvrzení hodnoty předvyplněné tím,
 * co je právě naměřeno (výchozí hodnota tedy komponentami nepohne).
 */
function MatePicker({
  doc,
  c,
  mate,
  onPatch,
  onPickFace,
  onConfirm,
  onHover,
}: {
  doc: CadDoc;
  c: AsmComponent;
  mate: PendingMate;
  onPatch: (p: Partial<PendingMate> | null) => void;
  onPickFace: (leafId: string, face: number) => void;
  onConfirm: (value: number) => void;
  onHover?: (it: SelItem | null) => void;
}) {
  const kind = mateFaceKind(mate.mode);
  const others = (doc.components ?? []).filter((x) => x.id !== c.id);
  const [target, setTarget] = useState("");
  const targetId = mate.b?.compId ?? (others.some((x) => x.id === target) ? target : (others[0]?.id ?? ""));
  const own = useCompFaces(doc, c.id);
  const tgt = useCompFaces(doc, mate.a && targetId ? targetId : null);
  const valued = mateNeedsValue(mate.mode);
  const angle = mate.mode === "angle";
  // panel komponenty je dlouhý: nový krok (seznam ploch, pole hodnoty) se posune do zorného pole
  const box = useRef<HTMLDivElement>(null);
  const stage = mate.b ? 2 : mate.a ? 1 : 0;
  useEffect(() => {
    box.current?.scrollIntoView?.({ block: "nearest" });
  }, [stage, own.loading, tgt.loading]);
  // po výběru obou ploch (i klikem v modelu) je pole hodnoty rovnou aktivní: stačí přepsat číslo a Enter
  useEffect(() => {
    if (stage !== 2 || !valued) return;
    const input = box.current?.querySelector<HTMLInputElement>("[data-mate-pending-value] input");
    input?.focus();
    input?.select();
  }, [stage, valued]);
  /** stejně pojmenované komponenty (dva čepy) rozliší pořadové číslo */
  const optionLabel = (x: AsmComponent) => {
    const same = others.filter((y) => y.name === x.name);
    return same.length > 1 ? `${x.name} (${same.indexOf(x) + 1})` : x.name;
  };
  return (
    <div ref={box} data-mate-picker={mate.mode} className="mt-2 space-y-2 rounded-lg border border-brand/30 bg-[#fbfcfd] p-2">
      <div>
        <p className={stepCls}>{tr("1 · Plocha této komponenty")}</p>
        {mate.a ? <ChosenFace faces={own} mref={mate.a} step="a" onChange={() => onPatch({ a: undefined, b: undefined, value: undefined, flip: undefined })} /> : <FaceList faces={own} kind={kind} step="a" onPick={onPickFace} onHover={onHover} />}
      </div>
      {mate.a && (
        <div>
          <p className={stepCls}>{tr("2 · Cílová komponenta a její plocha")}</p>
          {others.length ? (
            <div className="space-y-1">
              <select
                data-mate-target
                aria-label={tr("Cílová komponenta")}
                value={targetId}
                onChange={(e) => {
                  setTarget(e.target.value);
                  if (mate.b) onPatch({ b: undefined, value: undefined, flip: undefined });
                }}
                className="w-full rounded border border-[#cfd6de] bg-white px-2 py-1 text-[12px] outline-none focus:border-brand"
              >
                {others.map((x) => (
                  <option key={x.id} value={x.id}>
                    {optionLabel(x)}
                  </option>
                ))}
              </select>
              {mate.b ? <ChosenFace faces={tgt} mref={mate.b} step="b" onChange={() => onPatch({ b: undefined, value: undefined, flip: undefined, skew: undefined })} /> : <FaceList key={targetId} faces={tgt} kind={kind} step="b" onPick={onPickFace} onHover={onHover} />}
            </div>
          ) : (
            <p className="text-[11px] text-brand-600">{tr("V sestavě není žádná další komponenta – vazba potřebuje dvě.")}</p>
          )}
        </div>
      )}
      {mate.a && mate.b && valued && (
        <div
          data-mate-pending-value
          onKeyDown={(e) => {
            // Enter v poli hodnotu rovnou potvrdí a vazbu vytvoří (text pole se vyhodnotí tady – stav se ještě nestihl propsat)
            if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement)) return;
            // kolo 18 gui: společné vyhodnocení (desetinná čárka, proměnné modelu); neplatný výraz – pole si chybu ohlásí samo
            const r = evalNumText(e.target.value, getNumScope());
            if (r.ok) onConfirm(r.value);
          }}
        >
          <p className={stepCls}>{angle ? tr("3 · Úhel mezi plochami") : tr("3 · Vzdálenost ploch")}</p>
          <Num label={angle ? tr("Úhel") : tr("Vzdálenost")} hint={tr("naměřeno")} value={mate.value ?? 0} step={angle ? 5 : 1} suffix={angle ? "°" : "mm"} onChange={(v) => v !== mate.value && onPatch({ value: v })} />
          {!angle && mate.skew ? (
            <p data-mate-skew className="mt-1 text-[10.5px] leading-snug text-[#8a5300]">
              {tr("Plochy nejsou rovnoběžné (odklon {0}°). Vazba Vzdálenost komponentu nejdřív natočí, aby plochy byly rovnoběžné, a předvyplněnou vzdálenost pak drží střed plochy – komponenta se tedy pootočí i posune. Přepište hodnotu a potvrďte (Enter).", fmtNum(mate.skew, 2))}
            </p>
          ) : (
            <p className="mt-1 text-[10.5px] leading-snug text-[#8a95a3]">{tr("Předvyplněna je aktuálně naměřená hodnota – s ní komponenty zůstanou, kde jsou. Přepište ji a potvrďte (Enter).")}</p>
          )}
        </div>
      )}
      <div className="flex gap-1.5">
        {mate.a && mate.b && valued && (
          <button type="button" data-mate-confirm onClick={() => onConfirm(mate.value ?? 0)} className="flex-1 rounded bg-brand py-1.5 text-[12px] font-semibold text-white hover:bg-brand-600">
            {tr("Vytvořit vazbu")}
          </button>
        )}
        <button type="button" data-mate-cancel onClick={() => onPatch(null)} className={cn("rounded border border-[#cfd6de] bg-white py-1.5 text-[12px] hover:bg-[#f3f6f9]", mate.a && mate.b && valued ? "px-3" : "flex-1")}>
          {tr("Zrušit")}
        </button>
      </div>
    </div>
  );
}

/** Textová vlastnost komponenty: potvrdí se Enterem nebo opuštěním pole (jen když se změnila), Esc vrátí původní hodnotu. */
/** `invalid` = proč hodnotu nejde přijmout (název = přezdívka jiné komponenty) – pole se vrátí a ukáže důvod. */
function TextProp({ label, value, required, onCommit, invalid }: { label: string; value: string; required?: boolean; onCommit: (v: string) => void; invalid?: (v: string) => string | null }) {
  const [err, setErr] = useState<string | null>(null);
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-ink-700/55">{label}</span>
      <input
        defaultValue={value}
        aria-label={label}
        onBlur={(e) => {
          const v = e.target.value.trim();
          setErr(null);
          if (v === value) return;
          if (!v && required) {
            e.target.value = value;
            return;
          }
          const why = invalid?.(v) ?? null;
          if (why) {
            e.target.value = value;
            setErr(why);
            return;
          }
          onCommit(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            e.currentTarget.value = value;
            e.currentTarget.blur();
          }
        }}
        className="w-full rounded-lg border border-ink-700/12 px-2.5 py-1.5 text-[13px] outline-none focus:border-brand"
      />
      {err && <span className="mt-1 block text-[11px] text-[#b42318]">{err}</span>}
    </label>
  );
}

const AXIS_DIR: Record<"X" | "Y" | "Z", Vec3> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
/** B115: počet kusů pole jen celé číslo – žádné tiché zaokrouhlení */
const countIssue = (v: number) => (Number.isInteger(v) && v >= 1 ? null : tr("Počet kusů pole musí být celé číslo ≥ 1 (zadáno {0}).", v));

/** Vlastnosti komponenty (pravý panel). */
export function AsmProps({
  c,
  doc,
  onChange,
  onDoc,
  onMate,
  mate = null,
  onMatePatch,
  onMateFace,
  onMateConfirm,
  onFaceHover,
  onPattern,
  onMirror,
  mirrorPreview,
  onMirrorGhost,
  onBolt,
  bolting,
  onRun,
  partOf,
  asmOf,
}: {
  c: AsmComponent;
  /** sestava (komponenty a vazby) – seznamy ploch pro vazby, vazba Ukotvit */
  doc: CadDoc;
  onChange: (p: Partial<AsmComponent>) => void;
  /** změna sestavy z panelu (vazby) – volající ji uloží a vazby přepočítá */
  onDoc: (d: CadDoc) => void;
  /** spustí / zruší zadávání vazby daného typu pro tuto komponentu („dir“ = výběr plochy pro směr pole) */
  onMate: (mode: PendingMate["mode"]) => void;
  /** rozpracovaná vazba této komponenty (vybrané plochy, čekající hodnota) */
  mate?: PendingMate | null;
  /** úprava rozpracované vazby (např. zrušení vybrané plochy, změna hodnoty); null = zadávání zrušit */
  onMatePatch?: (p: Partial<PendingMate> | null) => void;
  /** plocha vybraná ze seznamu – stejné jako kliknutí na plochu v modelu (id listového dílu, index plochy) */
  onMateFace?: (leafId: string, face: number) => void;
  /** potvrzení hodnoty Vzdálenosti / Úhlu po výběru obou ploch → vazba se vytvoří (`patch` = doplnění rozpracované vazby, např. Zámek) */
  onMateConfirm?: (value: number, patch?: Partial<PendingMate>) => void;
  /** zvýraznění plochy v modelu při najetí na řádek seznamu ploch */
  onFaceHover?: (it: SelItem | null) => void;
  /** vytvoří pole; `patternId` = přestaví existující */
  onPattern?: (p: CompPattern, patternId?: string) => void;
  onMirror?: (plane: PlaneName, offset: number, mode: MirrorMode) => void;
  /** Q-U07: náhled zrcadlení před potvrzením – rozsah kopie v souřadnicích sestavy („X 55…60 · …“), null = díl ještě není postavený */
  mirrorPreview?: (plane: PlaneName, offset: number, mode: MirrorMode) => string | null;
  /** Q-U07: duch zrcadlené kopie v modelu, dokud je zapnutý náhled (null = skrýt) */
  onMirrorGhost?: (q: { plane: PlaneName; offset: number; mode: MirrorMode } | null) => void;
  onBolt?: (opts: { washer: boolean; nut: boolean }) => void;
  bolting?: boolean;
  /** textový příkaz z panelu (pružina mezi komponentami) – provede ho konzole aplikace */
  onRun?: (text: string) => void;
  /** díl otevřený v záložce podle názvu – stav kopie dílu a Obnovit z dílu (asm-supply.tsx, bod 22g) */
  partOf?: PartLookup;
  /** otevřená sestava podle názvu – stav kopie podsestavy (MG27-05) */
  asmOf?: import("@/cad/asm-refresh").AsmLookup;
}) {
  const [pat, setPat] = useState<CompPattern>({ kind: "linear", count: 3, spacing: 50, direction: [1, 0, 0] });
  // MO28-95: kus pole ukazuje zadání svého pole – tlačítko ho upraví celé, místo aby vytvořilo další
  const inPattern = patternOf(doc, c.id);
  const patDefKey = inPattern?.def ? JSON.stringify([inPattern.id, inPattern.def]) : "";
  useEffect(() => {
    if (patDefKey) setPat((JSON.parse(patDefKey) as [string, CompPattern])[1]);
  }, [patDefKey]);
  const [mirrorPlane, setMirrorPlane] = useState<PlaneName>("YZ");
  const [mirrorOffset, setMirrorOffset] = useState(0);
  // Q-U07: zrcadlový díl (tvar) × kopie se zrcadlenou polohou; náhled (rozsah + duch v modelu) před potvrzením
  const [mirrorMode, setMirrorMode] = useState<MirrorMode>("geometry");
  const [mirrorShow, setMirrorShow] = useState(false);
  useEffect(() => {
    onMirrorGhost?.(mirrorShow ? { plane: mirrorPlane, offset: mirrorOffset, mode: mirrorMode } : null);
  }, [mirrorShow, mirrorPlane, mirrorOffset, mirrorMode, onMirrorGhost]);
  useEffect(() => () => onMirrorGhost?.(null), [onMirrorGhost, c.id]);
  const [bolt, setBolt] = useState({ washer: true, nut: false });
  const activeMode = mate && mate.mode !== "dir" ? mate.mode : null;
  const dirPicking = mate?.mode === "dir";
  const pickedDir = dirPicking ? mate.dir : undefined;
  const pickedAt = dirPicking ? mate.dirAt : undefined;
  const fixedByMate = hasFixedMate(doc, c.id);
  // směr pole převzatý z plochy kliknuté v modelu (normála roviny / osa válce) → do formuláře a výběr ukončit
  useEffect(() => {
    if (!pickedDir) return;
    // U148 (vlna 24): kruhové pole převezme z válcové plochy osu i střed (bod osy), z rovinné jen směr osy
    setPat((p) => (p.kind === "linear" ? { ...p, direction: snapDir(pickedDir) } : { ...p, axis: snapDir(pickedDir), ...(pickedAt ? { center: pickedAt } : {}) }));
    onMatePatch?.(null);
  }, [pickedDir, pickedAt, onMatePatch]);
  const patIssue = patternIssue(pat);
  const mateBtn = (mode: MateMode, label: string, title: string) => (
    <button type="button" data-mate-mode={mode} onClick={() => onMate(mode)} className={cn("rounded border py-1.5 text-[11.5px]", activeMode === mode ? "border-brand bg-brand/10" : "border-[#cfd6de] hover:bg-[#f3f6f9]")} title={title}>
      {label}
    </button>
  );
  return (
    <div className="space-y-4">
      <TextProp key={`${c.id}:name:${c.name}`} label={tr("Název")} value={c.name} required onCommit={(v) => onChange({ name: v })} invalid={(v) => renameProblem(doc, v, c.id)} />
      <div className="grid grid-cols-2 gap-2">
        <TextProp key={`${c.id}:number:${c.number ?? ""}`} label={tr("Číslo / norma")} value={c.number ?? ""} onCommit={(v) => onChange({ number: v || undefined })} />
        <TextProp key={`${c.id}:group:${c.group ?? ""}`} label={tr("Skupina")} value={c.group ? groupLabel(c.group) : ""} onCommit={(v) => onChange({ group: v.trim() ? groupKey(v) : undefined })} />
      </div>
      <LightProp c={c} />
      {/* druh v kusovníku (vyráběný / normálie / nakupovaný) a stav kopie dílu – bod 19 a 22g */}
      <AsmSupplyFields c={c} doc={doc} onChange={onChange} onRun={onRun} partOf={partOf} asmOf={asmOf} />
      {/* ukotvená komponenta (příznak nebo vazba Ukotvit) se nepřesouvá – jako gizmo a klávesa G; poloha jde změnit po uvolnění */}
      <fieldset disabled={!!c.fixed || fixedByMate} data-placement-locked={!!c.fixed || fixedByMate || undefined} className="space-y-4 disabled:opacity-55">
      {(!!c.fixed || fixedByMate) && <p className="rounded bg-[#eef2f6] px-2 py-1 text-[11px] text-[#5b6776]">{tr("Komponenta je ukotvená – polohu a natočení změníte po uvolnění (Ukotvená dole).")}</p>}
      {/* U1 (w24r4-ux2): poloha kliknutím (bod komponenty → cílové místo) před čísly; čísla zůstávají jako doplněk */}
      <CompPlacePick c={c} onMove={(position) => onChange({ placement: { ...c.placement, position } })} />
      <button
        type="button"
        data-comp-origin
        disabled={isAtOrigin(c.placement)}
        title={tr("Poloha i natočení 0; 0; 0 – pro díl kreslený na svém místě ve stroji")}
        onClick={() => onChange({ placement: ORIGIN })}
        className="w-full rounded border border-[#cfd6de] py-1.5 text-[11.5px] hover:bg-[#f3f6f9] disabled:opacity-45 [@media(pointer:coarse)]:min-h-[40px]"
      >
        {tr("Na počátek sestavy")}
      </button>
      <Vec label={tr("Poloha [mm]")} value={c.placement.position} onChange={(v: Vec3) => onChange({ placement: { ...c.placement, position: v } })} />
      <Vec label={tr("Natočení X / Y / Z [°]")} value={c.placement.rotation} length={false} onChange={(v: Vec3) => onChange({ placement: { ...c.placement, rotation: v } })} />
      <div className="grid grid-cols-3 gap-1.5">
        {(["X", "Y", "Z"] as const).map((a, i) => (
          <button
            key={a}
            type="button"
            onClick={() => onChange({ placement: { ...c.placement, rotation: c.placement.rotation.map((v, k) => (k === i ? (v + 90) % 360 : v)) as Vec3 } })}
            className="rounded border border-[#cfd6de] py-1 text-[11.5px] hover:bg-[#f3f6f9]"
          >
            +90° {a}
          </button>
        ))}
      </div>
      </fieldset>
      {/* Q-U06 / B10b (vlna 24): přezdívka a pružina až pod polohou – rozsáhlý nástroj pružiny polohu dílu neodsouvá dolů */}
      <AsmInstanceProps key={`${c.id}:${JSON.stringify(c.spring ?? null)}`} c={c} doc={doc} onChange={onChange} onRun={onRun} />
      <div>
        <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-ink-700/55">{tr("Vazby (trvalé – uloží se do sestavy)")}</p>
        <div className="grid grid-cols-3 gap-1.5">
          {mateBtn("mate", tr("Kontakt"), tr("Rovinné plochy proti sobě, v jedné rovině"))}
          {mateBtn("flush", tr("Zarovnat"), tr("Rovinné plochy souhlasně v jedné rovině"))}
          {mateBtn("center", tr("Vystředit"), tr("Kontakt + ztotožnění středů ploch"))}
          {mateBtn("concentric", tr("Souosost"), tr("Osy válcových ploch (čep v díře, šroub v díře)"))}
          {mateBtn("distance", tr("Vzdálenost"), tr("Rovinné plochy rovnoběžně v zadané vzdálenosti"))}
          {mateBtn("angle", tr("Úhel"), tr("Rovinné plochy pod zadaným úhlem"))}
          {mateBtn("parallel", tr("Rovnoběžně"), tr("Jen natočení – normály rovnoběžně"))}
          <button
            type="button"
            data-mate-mode="fixed"
            onClick={() => onDoc(toggleFixedMate(doc, c.id, uid()))}
            className={cn("rounded border py-1.5 text-[11.5px]", fixedByMate ? "border-brand bg-brand/10" : "border-[#cfd6de] hover:bg-[#f3f6f9]")}
            title={fixedByMate ? tr("Komponenta má vazbu Ukotvit – kliknutím ji odeberete a komponentu uvolníte (totéž smazáním vazby v seznamu vazeb)") : tr("Ukotví komponentu na místě: vazba Ukotvit se zapíše do seznamu vazeb, ostatní vazby pak hýbou druhou komponentou")}
          >
            {tr("Ukotvit")}
          </button>
        </div>
        {/* pokročilé a mechanické vazby (Kolmo … Kardan) – průvodce v asm-mates-kin.tsx */}
        <KinMateButtons active={activeMode} onMate={(t) => onMate(t)} />
        {mate && activeMode && onMatePatch && onMateConfirm && isKinMode(activeMode) && <KinMatePicker key={activeMode} doc={doc} c={c} mate={mate} onPatch={onMatePatch} onConfirm={onMateConfirm} onHover={onFaceHover} />}
        {mate && activeMode && onMatePatch && onMateFace && onMateConfirm && !isKinMode(activeMode) && <MatePicker key={activeMode} doc={doc} c={c} mate={mate} onPatch={onMatePatch} onPickFace={onMateFace} onConfirm={onMateConfirm} onHover={onFaceHover} />}
        <p className="mt-1.5 text-[11px] leading-relaxed text-[#6b7785]">
          {activeMode ? tr("Klikněte na plochu této komponenty a pak na plochu jiné komponenty. Vazba se uloží a přepočítá při každém pohybu.") : tr("Vyberte typ vazby, pak klikněte na plochu této komponenty a na plochu cílové komponenty.")}{" "}
          {activeMode
            ? activeMode === "distance" || activeMode === "angle"
              ? tr("Plochy lze místo klikání vybrat ze seznamů výše; hodnotu potvrdíte až po výběru obou ploch.")
              : tr("Plochy lze místo klikání vybrat ze seznamů výše.")
            : tr("Plochy lze vybrat i ze seznamu v tomto panelu; hotovou vazbu upravíte v seznamu Vazby pod stromem komponent.")}
        </p>
      </div>
      {onPattern && (
        <div>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-ink-700/55">{inPattern ? tr("Pole komponenty – upravit celé") : tr("Pole komponenty")}</p>
          {inPattern && <p data-pattern-info className="mb-1.5 rounded bg-[#eef2f6] px-2 py-1 text-[11px] leading-snug text-[#5b6776]">{tr("Komponenta patří do pole ({0} ks). Změna počtu, úhlu nebo rozteče přestaví celé pole; polohy se počítají od vzoru „{1}“.", inPattern.members.length, inPattern.base.name)}</p>}
          <div className="mb-1.5 flex rounded-md bg-[#eef2f6] p-0.5">
            {(["linear", "circular"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  if (dirPicking) onMatePatch?.(null);
                  setPat(k === "linear" ? { kind: "linear", count: 3, spacing: 50, direction: [1, 0, 0] } : { kind: "circular", count: 6, angle: 360, ...patternAxisOf(doc, c.id) });
                }}
                className={cn("flex-1 rounded px-2 py-0.5 text-[11.5px]", pat.kind === k ? "bg-white shadow-sm" : "text-[#5b6776]")}
              >
                {k === "linear" ? tr("Lineární") : tr("Kruhové")}
              </button>
            ))}
          </div>
          {pat.kind === "linear" ? (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <Num label={tr("Počet")} value={pat.count} step={1} min={1} suffix="" check={countIssue} onChange={(v) => setPat({ ...pat, count: v })} />
                <Num label={tr("Rozteč")} value={pat.spacing} onChange={(v) => setPat({ ...pat, spacing: v })} />
              </div>
              {/* stejné pole směru jako u formařských nástrojů: osa X / Y / Z, obrácení, vektor čísly; odkaz = plocha komponenty kliknutá v modelu
                  (obecné odkazy na hrany / dva body řeší jádro jen v dílu – v sestavě se plocha převezme jako vektor) */}
              <div data-pattern-direction>
                <DirVecField label={tr("Směr")} value={pat.direction} refs={false} attr="data-pattern-dir" onChange={(v) => setPat({ ...pat, direction: v })}>
                  <button type="button" data-pattern-dir="face" onClick={() => onMate("dir")} className={cn("w-full rounded border py-1.5 text-[12px]", dirPicking ? "border-brand bg-brand/10 text-brand" : "border-[#cfd6de] hover:bg-[#f3f6f9]")}>
                    {dirPicking ? tr("Klikněte na plochu v modelu…") : tr("Směr z plochy v modelu…")}
                  </button>
                  <p className="text-[10.5px] leading-snug text-[#8a95a3]">{tr("Rovinná plocha dá směr své normály, válcová směr své osy (plocha kterékoli komponenty).")}</p>
                </DirVecField>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <Num label={tr("Počet")} value={pat.count} step={1} min={1} suffix="" check={countIssue} onChange={(v) => setPat({ ...pat, count: v })} />
                <Num label={tr("Úhel")} value={pat.angle} suffix="°" onChange={(v) => setPat({ ...pat, angle: v })} />
              </div>
              {/* osa kruhového pole: globální X / Y / Z nebo libovolný směr vektorem (stejné pole jako směr lineárního pole) */}
              <div data-pattern-axis>
                <DirVecField label={tr("Osa")} value={Array.isArray(pat.axis) ? pat.axis : AXIS_DIR[pat.axis]} refs={false} attr="data-pattern-axis-dir" onChange={(v) => setPat({ ...pat, axis: v })}>
                  <button type="button" data-pattern-axis-pick="face" onClick={() => onMate("dir")} className={cn("w-full rounded border py-1.5 text-[12px]", dirPicking ? "border-brand bg-brand/10 text-brand" : "border-[#cfd6de] hover:bg-[#f3f6f9]")}>
                    {dirPicking ? tr("Klikněte na plochu v modelu…") : tr("Osa a střed z plochy v modelu…")}
                  </button>
                  <p className="text-[10.5px] leading-snug text-[#8a95a3]">{tr("Válcová plocha (díra, čep) dá osu i střed pole, rovinná jen směr osy (normála).")}</p>
                </DirVecField>
              </div>
              <ExactVec label={tr("Střed osy")} value={pat.center} onChange={(v: Vec3) => setPat({ ...pat, center: v })} />
            </div>
          )}
          {patIssue && (
            <p data-pattern-issue data-vystraha="chyba" role="alert" className="mt-1.5 text-[11px] leading-snug text-brand-600">
              {patIssue}
            </p>
          )}
          <button type="button" data-pattern-create disabled={!!patIssue} onClick={() => onPattern(pat, inPattern?.id)} className="mt-2 w-full rounded border border-[#cfd6de] py-1.5 text-[12px] hover:bg-[#f3f6f9] disabled:opacity-50">
            {inPattern ? tr("Upravit pole ({0}×)", pat.count) : <>{tr("Vytvořit pole (")}{pat.count}×)</>}
          </button>
          {inPattern && (
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              <button type="button" data-pattern-release onClick={() => onDoc(releasePattern(doc, inPattern.id))} className="rounded border border-[#cfd6de] py-1.5 text-[11.5px] hover:bg-[#f3f6f9]" title={tr("Kusy zůstanou v sestavě jako samostatné komponenty")}>
                {tr("Rozpojit pole")}
              </button>
              <button type="button" data-pattern-remove onClick={() => onDoc(removePattern(doc, inPattern.id))} className="rounded border border-[#cfd6de] py-1.5 text-[11.5px] text-brand-600 hover:bg-[#fef3f2]">
                {tr("Odstranit pole")}
              </button>
            </div>
          )}
        </div>
      )}
      {onMirror && (
        <div>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-ink-700/55">{tr("Zrcadlení komponenty")}</p>
          <div className="grid grid-cols-[1fr_1fr] gap-2">
            <div className="flex rounded-md bg-[#eef2f6] p-0.5">
              {(["XY", "XZ", "YZ"] as PlaneName[]).map((pl) => (
                <button key={pl} type="button" onClick={() => setMirrorPlane(pl)} className={cn("flex-1 rounded py-1 text-[11.5px]", mirrorPlane === pl ? "bg-white shadow-sm" : "text-[#5b6776]")}>
                  {pl}
                </button>
              ))}
            </div>
            <Num label={tr("Odsazení roviny")} value={mirrorOffset} onChange={setMirrorOffset} />
          </div>
          <div data-mirror-mode={mirrorMode} className="mt-2 grid grid-cols-2 gap-1 rounded-md bg-[#eef2f6] p-0.5">
            {(
              [
                ["geometry", tr("Zrcadlový díl")],
                ["position", tr("Jen poloha")],
              ] as [MirrorMode, string][]
            ).map(([m, l]) => (
              <button key={m} type="button" data-mirror-mode-opt={m} aria-pressed={mirrorMode === m} onClick={() => setMirrorMode(m)} className={cn("rounded py-1.5 text-[12px]", mirrorMode === m ? "bg-white font-medium shadow-sm" : "text-[#5b6776]")}>
                {l}
              </button>
            ))}
          </div>
          {(() => {
            const range = mirrorPreview?.(mirrorPlane, mirrorOffset, mirrorMode) ?? null;
            return (
              <p data-mirror-preview={range ?? ""} className="mt-1.5 rounded bg-[#f6f8fa] px-2 py-1 text-[11px] leading-snug text-[#3d4a5a]">
                {range ? tr("Kopie bude: {0}", range) : tr("Rozsah kopie se ukáže po načtení dílu.")}
              </p>
            );
          })()}
          <div className="mt-2 grid grid-cols-[auto_1fr] gap-2">
            <button type="button" data-mirror-show aria-pressed={mirrorShow} onClick={() => setMirrorShow((v) => !v)} className={cn("rounded border px-3 py-1.5 text-[12px]", mirrorShow ? "border-brand bg-brand/10 text-brand" : "border-[#cfd6de] hover:bg-[#f3f6f9]")}>
              {tr("Náhled")}
            </button>
            <button
              type="button"
              data-mirror-create
              onClick={() => {
                setMirrorShow(false);
                onMirror(mirrorPlane, mirrorOffset, mirrorMode);
              }}
              className="cad-okno-storno disabled:opacity-40"
            >
              {tr("Zrcadlit komponentu")}
            </button>
          </div>
          <p data-mirror-note className="mt-1 text-[10.5px] leading-snug text-[#8a95a3]">
            {mirrorMode === "geometry"
              ? tr("Zrcadlový díl: kopie je přesný zrcadlový obraz komponenty (levý × pravý díl) – nový díl v kusovníku, bez čísla výkresu.")
              : tr("Jen poloha: zrcadlí se umístění (poloha počátku dílu a natočení), tvar dílu se nezrcadlí. Zrcadlovému obrazu odpovídá jen díl souměrný podle roviny přes svůj počátek – jinak leží kopie posunutá.")}
          </p>
        </div>
      )}
      {onBolt && (
        <div>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-ink-700/55">{tr("Šroubový spoj do díry")}</p>
          <div className="flex gap-3 text-[12px]">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" className="accent-[#E03930]" checked={bolt.washer} onChange={(e) => setBolt({ ...bolt, washer: e.target.checked })} /> {tr("Podložka")}
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" className="accent-[#E03930]" checked={bolt.nut} onChange={(e) => setBolt({ ...bolt, nut: e.target.checked })} /> {tr("Matice")}
            </label>
          </div>
          <button type="button" onClick={() => onBolt(bolt)} className={cn("mt-2 w-full rounded border py-1.5 text-[12px]", bolting ? "border-brand bg-brand/10 text-brand" : "border-[#cfd6de] hover:bg-[#f3f6f9]")}>
            {bolting ? tr("Klikněte na válcovou plochu díry…") : tr("Vložit šroub ISO 4762 do díry…")}
          </button>
          <p className="mt-1 text-[10.5px] leading-snug text-[#8a95a3]">{tr("Závit podle průměru díry (ISO 273), délka podle sevřené tloušťky; hlava na straně kliknutí. Přidá se vazba Souosost.")}</p>
        </div>
      )}
      <label className="block">
        <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-ink-700/55">{tr("Barva")}</span>
        <input type="color" value={c.color ?? "#b9c2cc"} onChange={(e) => onChange(recolor(c, e.target.value))} className="h-8 w-full cursor-pointer rounded border border-[#cfd6de]" />
      </label>
      {c.source.kind === "file" && (
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-ink-700/55">{tr("Materiál (kusovník)")}</span>
          <select value={c.material ?? "ocel"} onChange={(e) => onChange({ material: e.target.value, density: undefined })} className="w-full rounded-lg border border-ink-700/12 bg-white px-2 py-1.5 text-[13px]">
            {MATERIALS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
          <MassFields doc={c} onChange={(n) => onChange({ density: n.density, massEach: n.massEach })} />
        </label>
      )}
      {c.source.kind === "part" && <MassFields doc={c.source.doc} onChange={(n) => onChange({ source: { kind: "part", doc: n } })} />}
      <label className="flex items-center gap-2 text-[12.5px]">
        {/* uvolnění zruší i vazbu Ukotvit (jinak by komponentu dál držel řešič vazeb) */}
        <input type="checkbox" checked={!!c.fixed || fixedByMate} onChange={(e) => (e.target.checked || !fixedByMate ? onChange({ fixed: e.target.checked }) : onDoc(releaseComponent(doc, c.id)))} className="accent-[#E03930]" />
        {tr("Ukotvená (nepohyblivá)")}
      </label>
      <label className="block">
        <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-ink-700/55">{tr("Řez výkresu podél osy")}</span>
        <select data-comp-section value={c.section ?? "auto"} onChange={(e) => onChange({ section: e.target.value === "auto" ? undefined : (e.target.value as "cut" | "whole") })} className="w-full rounded-lg border border-ink-700/12 bg-white px-2 py-1.5 text-[13px]" title={tr("Plné hřídele, čepy, kolíky, šrouby, matice, podložky, klíny a kuličky se v podélném řezu neřežou a nešrafují (ISO 128-50)")}>
          <option value="auto">{tr("Podle druhu součásti (ISO 128)")}</option>
          <option value="whole">{tr("Neřezat – kreslit celou")}</option>
          <option value="cut">{tr("Řezat a šrafovat")}</option>
        </select>
      </label>
    </div>
  );
}

/**
 * Kusovník – tabulka + CSV. Při více druzích položek oddíly Vyráběné díly / Normálie / Nakupované díly (bom-model.ts);
 * upozornění (`notes`): kopie dílu starší než díl v záložce (s tlačítkem Obnovit z dílu) a co chybí vyráběným dílům.
 */
export function BomTable({ rows, onCsv, onDrawing, notes = [], assumed = [], onRefresh, onPartDrawings, onPartDrawingsPlan }: { rows: BomRow[]; onCsv: () => void; onDrawing?: () => void; notes?: { text: string; stale?: boolean }[]; /** MG27-16: díly s předpokládanou hustotou */ assumed?: string[]; onRefresh?: () => void; /** `výkresy dílů` (bod 19, kolo 7) */ onPartDrawings?: () => void; /** Q-U11 (vlna 24): `výkresy dílů plán` – seznam zpracovaných a vynechaných PŘED založením */ onPartDrawingsPlan?: () => Promise<string> }) {
  const [plan, setPlan] = useState<string | null>(null);
  const sum = bomMass(rows);
  const sections = kindsIn(rows).length > 1 && !rows.some((r) => (r.level ?? 0) > 0);
  let cur: string | undefined;
  return (
    <div>
      {notes.length > 0 && (
        <div data-bom-notes={notes.length} data-vystraha="pozor" className="mb-2 space-y-1 rounded border border-[#f0c36d] bg-[#fff8e6] p-2 text-[11.5px] leading-snug text-[#7a5300]">
          {notes.map((n, i) => (
            <p key={i} data-bom-note={n.stale ? "stale" : "missing"}>
              ⚠ {guiAdvice(n.text)}
            </p>
          ))}
          {onRefresh && notes.some((n) => n.stale) && (
            <button type="button" data-refresh-btn="bom" onClick={onRefresh} className="mt-1 rounded bg-brand px-2 py-1 text-[11.5px] font-semibold text-white hover:bg-brand-600">
              {tr("Obnovit z dílů")}
            </button>
          )}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[12px]">
          <thead>
            <tr className="bg-[#eef2f6] text-left text-[10.5px] uppercase tracking-wider text-[#5b6776]">
              <th className="px-2 py-1.5">Poz.</th>
              <th className="px-2 py-1.5">{tr("Název")}</th>
              <th className="px-2 py-1.5">{tr("Číslo / norma")}</th>
              <th className="px-2 py-1.5">{tr("Rozměr / kat. č.")}</th>
              <th className="px-2 py-1.5 text-right">{tr("Ks")}</th>
              <th className="px-2 py-1.5">{tr("Materiál")}</th>
              <th className="px-2 py-1.5">{tr("Druh")}</th>
              <th className="px-2 py-1.5 text-right">kg/ks</th>
            </tr>
          </thead>
          <tbody>
            {rows.flatMap((r) => {
              const k = r.kind ?? "make";
              const head =
                sections && k !== cur ? (
                  <tr key={`s-${k}`} data-bom-section={k} className="bg-[#f6f8fa]">
                    <td colSpan={8} className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#5b6776]">
                      {supplySection(k)}
                    </td>
                  </tr>
                ) : null;
              cur = k;
              const sizeCell = r.kind === "buy" ? (r.catalog ?? "") : r.kind === "standard" ? [r.size, r.grade].filter(Boolean).join(" – ") : "";
              return [
                ...(head ? [head] : []),
                <tr key={r.pos} data-bom-row={r.pos} data-bom-kind={r.kind} className="border-b border-[#edf1f5]">
                  <td className="px-2 py-1 font-mono">{r.pos}</td>
                  <td className="px-2 py-1">
                    {r.name}
                    {r.vendor ? <span className="text-[#6b7785]"> ({r.vendor})</span> : null}
                  </td>
                  <td className="px-2 py-1 text-[#5b6776]">{r.kind === "standard" ? (r.standard ?? r.number ?? "") : (r.number ?? "")}</td>
                  <td className="px-2 py-1 text-[#5b6776]">{sizeCell}</td>
                  <td className="px-2 py-1 text-right font-mono">{r.qty}</td>
                  <td className={cn("px-2 py-1", r.noDesignation && "text-[#a15c00]")} title={r.noDesignation ? tr("díl nemá označení materiálu – jen třídu (materiál 1.2379 v dílu)") : undefined}>
                    {r.material ?? ""}
                  </td>
                  <td className="px-2 py-1 text-[#5b6776]">{supplyWord(k as "make" | "standard" | "buy")}</td>
                  <td className="px-2 py-1 text-right font-mono">{r.massKg != null ? fmtNum(r.massKg, 3) : "—"}</td>
                </tr>,
              ];
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-[12px] text-[#5b6776]">
          {tr("Celkem")}{" "}{rows.reduce((s, r) => s + r.qty, 0)} {tr("ks ·")}{" "}{sum.unknown ? "≥ " : ""}{fmtNum(sum.kg, 2)} kg
          {sum.unknown > 0 && <span data-bom-mass-unknown={sum.unknown} className="ml-1 text-[#9a5b00]">{tr("– neúplná: {0} ks bez známé hmotnosti", sum.unknown)}</span>}
          {assumed.length > 0 && <span data-bom-mass-assumed={assumed.length} className="ml-1 text-[#9a5b00]" title={assumed.join(", ")}>{tr("– z předpokladů: hustota {0} dílů je jen předpokládaná", assumed.length)}</span>}
        </span>
        <span className="flex-1" />
        <button type="button" onClick={onCsv} className="rounded border border-[#cfd6de] px-3 py-1.5 text-[12px] hover:bg-[#f3f6f9]">
          {tr("Export CSV (Excel)")}
        </button>
        {onPartDrawings && rows.some((r) => !r.assembly && (r.kind ?? "make") === "make") && (
          <button type="button" data-part-drawings onClick={() => (onPartDrawingsPlan ? void onPartDrawingsPlan().then(setPlan, (e) => (reportGuiError("drawing.part-plan", e), setPlan((e as Error).message))) : onPartDrawings())} className="rounded border border-[#cfd6de] px-3 py-1.5 text-[12px] hover:bg-[#f3f6f9]" title={tr("Založí list výkresu každému vyráběnému dílu sestavy, který výkres nemá – i dílu, který není otevřený v záložce (z kopie v sestavě); předem ukáže seznam (text: výkresy dílů plán / výkresy dílů)")}>
            {tr("Výrobní dokumentace")}
          </button>
        )}
        {onDrawing && (
          <button type="button" onClick={onDrawing} className="rounded bg-brand px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-brand-600">
            {tr("Výkres sestavy s kusovníkem")}
          </button>
        )}
      </div>
      {plan !== null && onPartDrawings && (
        <div data-part-drawings-plan className="mt-2 rounded border border-amber-300 bg-amber-50 p-2 text-[12px] text-[#3c4652]">
          <pre className="whitespace-pre-wrap font-sans">{plan}</pre>
          <div className="mt-2 flex gap-2">
            <button type="button" data-part-drawings-go onClick={() => { setPlan(null); onPartDrawings(); }} className="rounded bg-brand px-3 py-1.5 font-semibold text-white hover:bg-brand-600">
              {tr("Založit výkresy")}
            </button>
            <button type="button" onClick={() => setPlan(null)} className="rounded border border-[#cfd6de] px-3 py-1.5 hover:bg-white">
              {tr("Zrušit")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Průvodce rámem vstřikovací formy. */
export function MoldWizard({ onCreate, initial, onRebuild }: { onCreate: (p: MoldBaseParams) => void; initial?: MoldBaseParams | null; onRebuild?: (p: MoldBaseParams) => void }) {
  // QA3-U156: otevřeno nad rámem z generátoru → předvyplněné jeho parametry a volba „Přestavět tento rám“
  const [p, setP] = useState<MoldBaseParams>(initial ?? defaultMoldBase);
  const set = (k: keyof MoldBaseParams, v: number) => setP({ ...p, [k]: v });
  const issues = moldBaseIssues(p);
  const sizes = MOLD_SIZES; // VER6-RAM-VODITKA: katalog sdílený s testem rámu bez kolizí (assembly.ts)
  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-ink-700/55">{tr("Velikost rámu (šířka × délka)")}</p>
        <div className="flex flex-wrap gap-1">
          {sizes.map(([w, l]) => (
            <button key={`${w}x${l}`} type="button" onClick={() => setP({ ...p, width: w, length: l })} className={cn("rounded border px-2 py-1 font-mono text-[11.5px]", p.width === w && p.length === l ? "border-brand bg-brand/10" : "border-[#cfd6de] hover:bg-[#f3f6f9]")}>
              {w}×{l}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <Num label={tr("Šířka X")} value={p.width} onChange={(v) => set("width", v)} min={100} />
        <Num label={tr("Délka Y")} value={p.length} onChange={(v) => set("length", v)} min={100} />
        <Num label={tr("Deska A (pevná)")} value={p.aPlate} onChange={(v) => set("aPlate", v)} min={10} />
        <Num label={tr("Deska B (pohyblivá)")} value={p.bPlate} onChange={(v) => set("bPlate", v)} min={10} />
        <Num label={tr("Upínací desky")} value={p.clamp} onChange={(v) => set("clamp", v)} min={10} />
        <Num label={tr("Opěrná deska")} value={p.support} onChange={(v) => set("support", v)} min={10} />
        <Num label={tr("Výška rozpěrek")} value={p.spacer} onChange={(v) => set("spacer", v)} min={40} />
        <Num label={tr("Šířka rozpěrek")} value={p.spacerWidth} onChange={(v) => set("spacerWidth", v)} min={20} />
        <Num label={tr("Vyhazovací deska")} value={p.ejector} onChange={(v) => set("ejector", v)} min={8} />
        <Num label={tr("Kotevní deska")} value={p.retainer} onChange={(v) => set("retainer", v)} min={8} />
        <Num label={tr("Ø vodicích sloupků")} value={p.pillar} onChange={(v) => set("pillar", v)} min={10} />
      </div>
      <label className="flex items-center gap-2 text-[12.5px]">
        <input type="checkbox" checked={!!p.cavity} onChange={(e) => setP({ ...p, cavity: e.target.checked ? { w: Math.round(p.width * 0.45), l: Math.round(p.length * 0.5), depth: Math.round(p.aPlate * 0.5) } : null })} className="accent-[#E03930]" />
        {tr("Dutina v desce A (kapsa pro tvarovou vložku)")}
      </label>
      {p.cavity && (
        <div className="grid grid-cols-3 gap-2">
          <Num label={tr("Kapsa X")} value={p.cavity.w} onChange={(v) => setP({ ...p, cavity: { ...p.cavity!, w: v } })} />
          <Num label={tr("Kapsa Y")} value={p.cavity.l} onChange={(v) => setP({ ...p, cavity: { ...p.cavity!, l: v } })} />
          <Num label={tr("Hloubka")} value={p.cavity.depth} onChange={(v) => setP({ ...p, cavity: { ...p.cavity!, depth: v } })} />
        </div>
      )}
      <label className="block">
        <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-ink-700/55">{tr("Materiál desek")}</span>
        <select value={p.material} onChange={(e) => setP({ ...p, material: e.target.value })} className="w-full rounded-lg border border-ink-700/12 bg-white px-2 py-1.5 text-[13px]">
          {MATERIALS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </label>
      <p className="rounded bg-[#eef2f6] p-2.5 text-[11.5px] leading-relaxed text-[#4a5664]">
        {tr("Vytvoří kompletní dvoudeskový rám: upínací desky, tvarové desky A/B, opěrnou desku, rozpěrky, vyhazovací paket, 4 vodicí sloupky s pouzdry (jeden přesazený proti obrácené montáži), šrouby ISO 4762, vyhazovače a středicí kroužek. Výška formy")}{" "}
        <strong>{fmtNum(2 * p.clamp + p.spacer + p.support + p.aPlate + p.bPlate + 10, 0)} mm</strong>.
      </p>
      {issues.length > 0 && (
        <ul data-mold-issues className="space-y-0.5 rounded border border-[#e7b4b0] bg-[#fdf1f0] p-2 text-[11.5px] text-[#a3261e]">
          {issues.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
      {issues.length === 0 && moldBaseNotes(p).length > 0 && (
        <ul data-mold-notes className="space-y-0.5 rounded border border-[#cfd6de] bg-[#f3f6f9] p-2 text-[11.5px] text-[#4a5664]">
          {moldBaseNotes(p).map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
      {onRebuild && (
        <button type="button" data-mold-rebuild disabled={issues.length > 0} onClick={() => onRebuild(p)} className="w-full rounded bg-brand py-2 text-[13px] font-semibold text-white hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50">
          {tr("Přestavět tento rám (krok Zpět vrátí původní)")}
        </button>
      )}
      <button type="button" disabled={issues.length > 0} onClick={() => onCreate(p)} className={cn("w-full rounded py-2 text-[13px] font-semibold disabled:cursor-not-allowed disabled:opacity-50", onRebuild ? "border border-brand text-brand hover:bg-brand/5" : "bg-brand text-white hover:bg-brand-600")}>
        {onRebuild ? tr("Vytvořit nový rám v nové záložce") : tr("Vytvořit rám formy")}
      </button>
    </div>
  );
}
