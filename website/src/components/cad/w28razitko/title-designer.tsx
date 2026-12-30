"use client";
/**
 * Vlna 28 (RZ28-02): okno Vzhled razítka – firma si políčka, rámečky, texty a obrázky rozvrhne podle sebe. Náhled kreslí
 * stejný kód jako list (cad/title-block.ts), úpravy jsou funkce z cad/w28razitko/edit.ts – totéž umí textové příkazy
 * `výkres vzhled-razítka …`. Načítá se až po otevření.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { DrawingMeta } from "@/cad/drawing";
import { tr } from "@/cad/i18n";
import { loadSettings, saveSettings } from "@/cad/settings";
import { templateLabel, TITLE_TEMPLATES, titleTemplateOf, type TitleTemplate } from "@/cad/title-block";
import { sameName, settingsTemplates, templateFromMeta, type TitleTemplateRec } from "@/cad/title-templates";
import { dataLabel } from "@/cad/w28razitko/data";
import { areaOf, blankLayout, insertLine, mergeCells, removeLine, resizeLine, setCell, setSide, splitCell, startLayout, wholeArea, type Area } from "@/cad/w28razitko/edit";
import { layoutFile, readLayoutFile, sameLayout } from "@/cad/w28razitko/file";
import { cellAt, cellName, cleanLayout, colName, layoutH, layoutOf, layoutW, missingData, r2, spanC, spanR, type GridCell, type Side, type TitleLayout } from "@/cad/w28razitko/layout";
import { titleRight, titleRightNote } from "@/cad/w28razitko/right";
import { CadIcon, type CadIconName } from "../cad-icons";
import { reportGuiError } from "../gui-error-report";
import { Btn, Modal } from "../ui";
import { useBilling } from "../w28tarify/parts";
import { CellForm } from "./cell-form";
import css from "./designer.module.css";
import { TitleStage } from "./stage";

export type TitleDraft = { layout: TitleLayout; logo?: DrawingMeta["logo"]; company?: string; own?: Record<string, string> };
type Sel = { a: { r: number; c: number }; b: { r: number; c: number } };
type Props = {
  meta: Partial<DrawingMeta>;
  /** null = vestavěné razítko */
  onApply: (d: TitleDraft | null, template?: { rec: TitleTemplateRec; def: boolean }) => void;
  onClose: () => void;
  flash: (m: string) => void;
  /** šablony uložené v dokumentu (přidají se k šablonám z Nastavení) */
  docTemplates?: TitleTemplateRec[];
  /** úprava uložené šablony (Nastavení): místo použití na výkres se uloží jen šablona */
  only?: "template";
};

const draftOf = (m: Partial<DrawingMeta>): TitleDraft => ({ layout: layoutOf(m) ?? startLayout(titleTemplateOf(m)), logo: m.logo, company: m.company, own: m.own });

export default function TitleDesigner({ meta, onApply, onClose, flash, docTemplates, only }: Props) {
  useBilling(); // poznámka o tarifu se objeví, jen když je placená verze zapnutá
  const [d, setD] = useState<TitleDraft>(() => draftOf(meta));
  const [back, setBack] = useState<TitleDraft[]>([]);
  const [fwd, setFwd] = useState<TitleDraft[]>([]);
  const [sel, setSel] = useState<Sel>({ a: { r: 0, c: 0 }, b: { r: 0, c: 0 } });
  const [many, setMany] = useState(false);
  const [err, setErr] = useState("");
  const [name, setName] = useState(meta.titleTpl ?? "");
  const [def, setDef] = useState(() => !!meta.titleTpl && loadSettings().titleTemplateDefault === meta.titleTpl);
  const file = useRef<HTMLInputElement>(null);
  /** úpravy téhož pole nebo jedno tažení hranice = jeden krok Zpět */
  const step = useRef<string | null>(null);
  const l = d.layout;
  const { rows, cols } = l;
  const inGrid = (p: { r: number; c: number }) => ({ r: Math.min(p.r, rows.length - 1), c: Math.min(p.c, cols.length - 1) });
  const area: Area = wholeArea(l, areaOf(inGrid(sel.a), inGrid(sel.b)));
  const picked = l.cells.filter((x) => x.r >= area.r0 && x.r <= area.r1 && x.c >= area.c0 && x.c <= area.c1);
  const cur = cellAt(l, area.r0, area.c0) ?? l.cells[0];

  const push = (next: TitleDraft, key: string | null = null) => {
    setErr("");
    if (!(key && step.current === key)) setBack((h) => [...h.slice(-199), d]);
    step.current = key;
    setFwd([]);
    setD(next);
  };
  const act = (fn: (x: TitleLayout) => TitleLayout, key: string | null = null): boolean => {
    try {
      const next = fn(l);
      if (next !== l) push({ ...d, layout: next }, key);
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    }
  };
  const undo = () => {
    const p = back.at(-1);
    if (!p) return;
    step.current = null;
    setBack(back.slice(0, -1));
    setFwd([d, ...fwd]);
    setD(p);
    setErr("");
  };
  const redo = () => {
    if (!fwd.length) return;
    step.current = null;
    setBack([...back, d]);
    setD(fwd[0]);
    setFwd(fwd.slice(1));
  };
  const one = (r: number, c: number) => setSel({ a: { r, c }, b: { r, c } });
  /** vlastnosti všech vybraných políček */
  const patch = (p: Partial<Omit<GridCell, "r" | "c" | "rs" | "cs">>, key: string | null = null) => act((x) => picked.reduce((q, y) => setCell(q, y.r, y.c, p), x), key && `${key}:${area.r0},${area.c0},${area.r1},${area.c1}`);
  const sides = (which: Side[] | "outer" | "inner", w: number) =>
    act((x) =>
      picked.reduce((q, y) => {
        const at: Record<Side, boolean> = { l: y.c === area.c0, t: y.r === area.r0, r: y.c + spanC(y) - 1 === area.c1, b: y.r + spanR(y) - 1 === area.r1 };
        const list = which === "outer" ? (Object.keys(at) as Side[]).filter((s) => at[s]) : which === "inner" ? (Object.keys(at) as Side[]).filter((s) => !at[s]) : which.filter((s) => at[s]);
        return list.length ? setSide(q, y.r, y.c, list, w) : q;
      }, x),
    );
  const start = (v: string) => {
    const saved = [...(docTemplates ?? []), ...settingsTemplates()].find((t) => `tpl:${t.name}` === v);
    const next: TitleDraft | null = saved?.layout
      ? { ...d, layout: cleanLayout(saved.layout) ?? d.layout, logo: saved.logo, company: saved.fields?.company ?? d.company }
      : v === "blank"
        ? { ...d, layout: blankLayout() }
        : (TITLE_TEMPLATES as string[]).includes(v)
          ? { ...d, layout: startLayout(v as TitleTemplate) }
          : null;
    if (!next) return;
    push(next);
    one(0, 0);
    if (saved) setName(saved.name);
  };
  const load = async (f: File | undefined) => {
    if (!f) return;
    try {
      const rec = await readLayoutFile(await f.text(), f.name);
      push({ ...d, layout: rec.layout, ...(rec.logo ? { logo: rec.logo } : {}), ...(rec.company ? { company: rec.company } : {}) });
      one(0, 0);
      if (rec.name) setName(rec.name);
      flash(tr("Razítko „{0}“ načteno ze souboru.", rec.name || f.name));
    } catch (e) {
      setErr((e as Error).message);
      reportGuiError("drawing.title-import", e);
    }
  };
  const download = () => {
    const f = layoutFile({ name: name.trim() || d.company?.trim() || tr("Razítko"), layout: l, logo: d.logo, company: d.company });
    const url = URL.createObjectURL(new Blob([f.text], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const finish = (save: boolean) => {
    const n = name.trim();
    if (!save || !n) return onApply(d);
    const rec = templateFromMeta(n, { ...meta, ...d } as Partial<DrawingMeta>);
    const s = loadSettings();
    const { titleTemplateDefault: was, ...rest } = s;
    const nextDef = def ? n : was && !sameName(was, n) ? was : undefined;
    saveSettings({ ...rest, titleTemplates: [...(s.titleTemplates ?? []).filter((t) => !sameName(t.name, n)), rec], ...(nextDef ? { titleTemplateDefault: nextDef } : {}) });
    onApply(d, { rec, def });
  };
  const first = useRef(d).current;
  const dirty = d !== first && (!sameLayout(l, first.layout) || d.logo !== first.logo || d.company !== first.company || d.own !== first.own);
  const [asking, setAsking] = useState(false);
  const close = () => (dirty && !asking ? setAsking(true) : onClose());

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    const typing = e.target instanceof HTMLElement && !!e.target.closest("input, textarea, select");
    // klávesy patří oknu, ne výkresu pod ním (Ctrl+Z, Delete)
    if (e.key !== "Escape" && e.key !== "Tab") e.stopPropagation();
    if (typing) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") (e.preventDefault(), e.shiftKey ? redo() : undo());
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") (e.preventDefault(), redo());
    else if (e.key === "Delete" || e.key === "Backspace") (e.preventDefault(), patch({ k: undefined, text: undefined, img: undefined, label: undefined }));
    else {
      const m = ({ ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] } as Record<string, [number, number]>)[e.key];
      if (!m) return;
      e.preventDefault();
      const r = m[0] < 0 ? area.r0 - 1 : m[0] > 0 ? area.r1 + 1 : area.r0;
      const c = m[1] < 0 ? area.c0 - 1 : m[1] > 0 ? area.c1 + 1 : area.c0;
      if (cellAt(l, r, c)) one(r, c);
    }
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => keys.current(e);
    document.addEventListener("keydown", f, true);
    return () => document.removeEventListener("keydown", f, true);
  }, []);

  const B = ({ id, icon, on, off, children, title }: { id: string; icon?: CadIconName; on: () => void; off?: boolean; children: React.ReactNode; title?: string }) => (
    <button type="button" data-tl-act={id} onClick={on} disabled={off} title={title}>
      {icon && <CadIcon name={icon} className="h-4 w-4" />}
      {children}
    </button>
  );
  const split = picked.length === 1 && (spanR(cur) > 1 || spanC(cur) > 1);
  const miss = missingData(l);
  const list = [...(docTemplates ?? []), ...settingsTemplates().filter((t) => !(docTemplates ?? []).some((q) => sameName(q.name, t.name)))].filter((t) => t.layout);
  const note = titleRightNote();
  const areaName = picked.length > 1 ? `${cellName({ r: area.r0, c: area.c0 })}–${cellName({ r: area.r1, c: area.c1 })}` : cellName(cur);

  return createPortal(
    <Modal
      title={tr("Vzhled razítka")}
      icon="drawing"
      width="max-w-[1180px]"
      onClose={close}
      capture
      footer={
        asking ? (
          <div className="flex w-full flex-wrap items-center justify-end gap-2" data-tl-ask>
            <span className="text-[13px]">{tr("Změny vzhledu nejsou použité. Zavřít bez nich?")}</span>
            <Btn onClick={() => setAsking(false)}>{tr("Pokračovat v úpravách")}</Btn>
            <Btn danger onClick={onClose}>
              {tr("Zahodit změny")}
            </Btn>
          </div>
        ) : (
          <div className="flex w-full flex-wrap items-center gap-2" data-tl-foot>
            <input data-tl-name aria-label={tr("Název firemní šablony")} placeholder={tr("název firemní šablony")} value={name} onChange={(e) => setName(e.target.value)} className={`cad-dw-pole ${css.nazev}`} />
            <label className="flex items-center gap-1.5 text-[12.5px]">
              <input type="checkbox" data-tl-def checked={def} onChange={(e) => setDef(e.target.checked)} />
              {tr("výchozí pro nové listy")}
            </label>
            <span data-tl-save className="contents">
              <Btn disabled={!name.trim()} primary={only === "template"} onClick={() => finish(true)}>
                {only === "template" ? tr("Uložit šablonu") : tr("Uložit šablonu a použít")}
              </Btn>
            </span>
            {only !== "template" && (
              <span data-tl-apply className="ml-auto">
                <Btn primary onClick={() => finish(false)}>
                  {tr("Použít na výkres")}
                </Btn>
              </span>
            )}
          </div>
        )
      }
    >
      <div data-title-designer className={css.okno}>
        <div className={css.vlevo}>
          <div className={css.lista}>
            <B id="undo" icon="undo" on={undo} off={!back.length}>
              {tr("Zpět")}
            </B>
            <B id="redo" icon="redo" on={redo} off={!fwd.length}>
              {tr("Znovu")}
            </B>
            <button type="button" data-tl-act="many" aria-pressed={many} onClick={() => setMany(!many)} title={tr("Další klepnutí rozšíří výběr; na počítači stačí táhnout myší nebo klik se Shiftem")}>
              {tr("Vybrat víc")}
            </button>
            <B id="merge" on={() => act((x) => mergeCells(x, area)) && one(area.r0, area.c0)} off={picked.length < 2}>
              {tr("Sloučit")}
            </B>
            {split ? (
              <B id="split" on={() => act((x) => splitCell(x, cur.r, cur.c))}>
                {tr("Rozdělit zpět")}
              </B>
            ) : (
              <>
                <B id="split-c" on={() => act((x) => splitCell(x, cur.r, cur.c, "c"))} off={picked.length > 1}>
                  {tr("Rozdělit vedle sebe")}
                </B>
                <B id="split-r" on={() => act((x) => splitCell(x, cur.r, cur.c, "r"))} off={picked.length > 1}>
                  {tr("Rozdělit nad sebe")}
                </B>
              </>
            )}
            <B id="col+" on={() => act((x) => insertLine(x, "c", area.c1 + 1)) && one(area.r0, area.c1 + 1)} title={tr("Nový sloupec vpravo od výběru")}>
              {tr("+ sloupec")}
            </B>
            <B id="col-" on={() => act((x) => removeLine(x, "c", area.c0))} off={cols.length < 2} title={tr("Odebrat sloupec {0}", colName(area.c0))}>
              {tr("− sloupec")}
            </B>
            <B id="row+" on={() => act((x) => insertLine(x, "r", area.r1 + 1)) && one(area.r1 + 1, area.c0)} title={tr("Nový řádek pod výběrem")}>
              {tr("+ řádek")}
            </B>
            <B id="row-" on={() => act((x) => removeLine(x, "r", area.r0))} off={rows.length < 2} title={tr("Odebrat řádek {0}", area.r0 + 1)}>
              {tr("− řádek")}
            </B>
          </div>
          <TitleStage
            draft={d}
            meta={meta}
            area={area}
            onPick={(r, c, more) => (more || many ? setSel({ a: sel.a, b: { r, c } }) : one(r, c))}
            onSize={(axis, i, mm, drag) => act((x) => resizeLine(x, axis, i, r2(Math.round(mm * 2) / 2), i + 1 < (axis === "c" ? cols : rows).length), drag)}
            onDragEnd={() => (step.current = null)}
          />
          <div className={css.pod}>
          {err && (
            <p role="alert" data-tl-err className="cad-dw-chyba mt-2">
              {err}
            </p>
          )}
          <p className={css.poznamka} data-tl-size>
            {tr("Razítko {0} × {1} mm, políčko {2}. Hranice políček táhněte myší, na telefonu úchytem v pravítku.", layoutW(l), layoutH(l), areaName)}
          </p>
          {miss.length > 0 && (
            <p className={css.poznamka} data-tl-missing>
              {tr("V razítku zatím není: {0}. Výkres jde vydat i tak, ISO 7200 a dílna s nimi ale počítají.", miss.map((k) => dataLabel(k)).join(", "))}
            </p>
          )}
          {note && (
            <p className={css.poznamka} data-tl-right={titleRight()}>
              {note}
            </p>
          )}
          <div className={`${css.lista} ${css.soubory} mt-3`}>
            <select data-tl-start aria-label={tr("Začít od")} className="cad-dw-pole" style={{ maxWidth: 230 }} value="" onChange={(e) => start(e.target.value)}>
              <option value="">{tr("Začít od…")}</option>
              {TITLE_TEMPLATES.map((t) => (
                <option key={t} value={t}>
                  {templateLabel(t)}
                </option>
              ))}
              <option value="blank">{tr("prázdné razítko")}</option>
              {list.map((t) => (
                <option key={t.name} value={`tpl:${t.name}`}>
                  {t.name}
                </option>
              ))}
            </select>
            <B id="export" icon="export" on={download}>
              {tr("Uložit do souboru")}
            </B>
            <B id="import" icon="import" on={() => file.current?.click()}>
              {tr("Načíst ze souboru")}
            </B>
            {only !== "template" && layoutOf(meta) && (
              <B id="builtin" on={() => onApply(null)}>
                {tr("Vrátit vestavěné razítko")}
              </B>
            )}
            <input ref={file} type="file" accept=".json,application/json" className="hidden" data-tl-file onChange={(e) => (void load(e.target.files?.[0]), (e.target.value = ""))} />
          </div>
          </div>
        </div>
        <CellForm
          key={`${area.r0},${area.c0}`}
          cell={cur}
          count={picked.length}
          title={picked.length > 1 ? tr("Políčka {0}", areaName) : tr("Políčko {0}", areaName)}
          draft={d}
          layout={l}
          patch={patch}
          sides={sides}
          setDraft={(p, key) => push({ ...d, ...p }, key)}
          size={(axis, mm) => act((x) => resizeLine(x, axis, axis === "c" ? area.c0 : area.r0, mm))}
          fail={setErr}
          flash={flash}
        />
      </div>
    </Modal>,
    document.body,
  );
}
