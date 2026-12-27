"use client";

/**
 * GUI rozšíření 2D výkresu – poznámky (balík 2): karta Poznámky (Text, Kóty, Odkazy, Šrafy, Styly), panel stylů
 * (kótovací a textové styly), editor textu na místě (MTEXT, úprava textu / kóty / odkazu – poklepáním i v příkazu),
 * měřítko poznámek ve stavovém řádku a přepočet mezipaměti geometrie po změně stylů (i po zpět / znovu).
 * Smlouva: website/CAD-2D-NAVRH.md, kap. 11 „Balík 2 – annot“.
 */
import { numText } from "../w25gui18/num-field"; // kolo 18 gui: vzorce v číselných polích
import { tr } from "@/cad/i18n";
import { useEffect, useReducer, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ANNO_SCALES, annoMultiplier, annoScaleLabel, sameAnnoScale } from "@/cad/draft/annot/anno";
import { textOf, withText } from "@/cad/draft/annot/cmd-text";
import { ARROWS } from "@/cad/draft/annot/dimgeom";
import { createDimStyle, currentDimStyle, deleteDimStyle, DIM_VARS, dimStyles, modifyDimStyle, parseDimVar, renameDimStyle, resolveDimStyle, setCurrentDimStyle, type DimVarDef } from "@/cad/draft/annot/dimstyle";
import { closeEditor, editorState, submitEditor, subscribeEditor, openEditor, type EditorReq } from "@/cad/draft/annot/editor";
import { GDT_SYMBOLS } from "@/cad/draft/annot/gdt";
import { codesToEditor, editorToCodes, mtextPreview } from "@/cad/draft/annot/mtext";
import { patternLibrary } from "@/cad/draft/annot/patterns";
import { quoteArg } from "@/cad/draft/annot/util";
import type { DMText } from "@/cad/draft/annot/types";
import { aciHex } from "@/cad/draft/colors";
import { invalidateGeometry, kindOf } from "@/cad/draft/kinds";
import { layerLocked } from "@/cad/draft/layers";
import { entityById, LINEWEIGHTS, spaceEntities, type DraftDimStyle, type DraftEntity, type DraftModel, type Vec2 } from "@/cad/draft/model";
import { toScreen } from "@/cad/draft/render";
import { DraftTx } from "@/cad/draft/tx";
import { cn } from "@/lib/cn";
import type { CadIconName } from "../cad-icons";
import type { RItem } from "../ribbon";
import type { DraftUiApi, DraftUiExt, RGroup, RMenuEntry } from "./ui-ext";
import { reportGuiError } from "../gui-error-report"; // vlna 25 kolo 4 (gui, A19): chyby akcí GUI → hlášení

const TEXT_TYPES = new Set(["text", "mtext", "dimension", "leader", "tolerance", "surfsym"]);

/** kolo 18 gui: vzorec v poli → číslo pro příkaz (neplatný text jde beze změny, příkaz ho ohlásí) */
const numArg = (t: string) => {
  const v = numText(t);
  return Number.isFinite(v) ? String(+v.toFixed(6)) : t.replace(",", ".");
};
const q = (s: string) => quoteArg(s) ?? `"${s.replace(/"/g, "")}"`;

/** poslední rozhraní pracovní plochy (editor a poklepání pracují s aktuálním modelem) */
let apiNow: DraftUiApi | null = null;

// ---------------------------------------------------------------- přepočet geometrie po změně stylů

let lastTok: unknown[] | null = null;
function checkStyles(m: DraftModel) {
  const tok = [m.dimStyles, m.textStyles, m.vars.cannoscale, m.vars.dimstyle, m.vars.textstyle];
  if (!lastTok || tok.some((x, i) => x !== lastTok![i])) {
    if (lastTok) invalidateGeometry();
    lastTok = tok;
  }
}

// ---------------------------------------------------------------- editor na místě

/** poklepání / kontextová nabídka: úprava obsahu jedním krokem historie (šrafa → HATCHEDIT, zamčená hladina = hlášení) */
function editEntity(api: DraftUiApi, id: string): boolean {
  const list = spaceEntities(api.model, api.space) ?? api.model.entities;
  const e = entityById(list as DraftEntity[], id);
  if (!e || (!TEXT_TYPES.has(e.type) && e.type !== "hatch")) return false;
  if (layerLocked(api.model, e.layer)) {
    api.flash(tr("entita {0} je na zamčené hladině „{1}“", e.id, e.layer));
    return true;
  }
  if (e.type === "hatch") {
    api.command("HATCHEDIT", [e.id]);
    return true;
  }
  const p = (e as { p?: Vec2 }).p ?? (e as { textPos?: Vec2 }).textPos ?? (e as { pts?: Vec2[] }).pts?.slice(-1)[0] ?? [0, 0];
  const h = (e as { h?: number }).h ?? (e as { textH?: number }).textH ?? api.model.vars.textsize;
  openEditor({
    title: `${kindOf(e)?.label() ?? e.type} ${e.id}`,
    init: textOf(e),
    p,
    h,
    rot: (e as { rot?: number }).rot ?? 0,
    w: e.type === "mtext" ? (e as DMText).w : 0,
    attach: e.type === "mtext" ? ((e as DMText).attach ?? 1) : 7,
    single: e.type !== "mtext" && e.type !== "leader",
    ...((e as { style?: string }).style && e.type !== "dimension" ? { style: (e as { style?: string }).style } : {}),
    apply: (s) => {
      const a = apiNow ?? api;
      try {
        const tx = new DraftTx(a.model, a.space);
        tx.update(id, (x) => withText(x, s));
        a.commit(tx.model);
      } catch (err) {
        a.flash((err as Error).message);
      }
    },
  });
  return true;
}

const key = (k: string) => window.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));

function AnnotEditor({ api }: { api: DraftUiApi }) {
  const [, force] = useReducer((x: number) => x + 1, 0);
  useEffect(() => subscribeEditor(force), []);
  const req = editorState();
  if (!req || typeof document === "undefined") return null;
  return createPortal(<EditorBox key={`${req.title}|${req.init}|${req.p.join(",")}`} req={req} api={api} />, document.body);
}

const COLORS: [number, string][] = [[1, "#ff0000"], [2, "#ffff00"], [3, "#00ff00"], [4, "#00ffff"], [5, "#0000ff"], [6, "#ff00ff"], [7, "#000000"]];

function EditorBox({ req, api }: { req: EditorReq; api: DraftUiApi }) {
  const [text, setText] = useState(() => codesToEditor(req.init));
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ta.current;
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }, []);
  const host = typeof document !== "undefined" ? document.querySelector("[data-draft-canvas]") : null;
  const r = host?.getBoundingClientRect();
  const v = api.view();
  const s = v && r ? toScreen(v, req.p) : [80, 80];
  const W = Math.max(260, Math.min(560, (req.w || 0) * (v?.scale ?? 1) + 40));
  const left = Math.max(8, Math.min((r?.left ?? 0) + s[0], (typeof window !== "undefined" ? window.innerWidth : 1200) - W - 8));
  const top = Math.max(8, Math.min((r?.top ?? 0) + s[1] + 12, (typeof window !== "undefined" ? window.innerHeight : 800) - 230));
  const ok = () => {
    const codes = editorToCodes(text);
    if (req.apply) {
      closeEditor();
      req.apply(codes);
      return;
    }
    submitEditor(codes);
    key("Enter");
  };
  const cancel = () => {
    closeEditor();
    if (!req.apply) key("Escape");
  };
  /** obalí výběr kódem (např. {\C1;…}); formát bez výběru by vložil prázdnou skupinu – jen upozorní */
  const wrap = (pre: string, post: string) => {
    const el = ta.current;
    if (!el) return;
    const a = el.selectionStart;
    const b = el.selectionEnd;
    if (a === b && post) {
      api.flash(tr("Nejdřív vyberte text, který se má formátovat"));
      el.focus();
      return;
    }
    const n = text.slice(0, a) + pre + text.slice(a, b) + post + text.slice(b);
    setText(n);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + pre.length, b + pre.length);
    });
  };
  const ins = (t: string) => wrap(t, "");
  // tučně / kurzíva písmem textového stylu (kód \f s názvem písma stylu, ne pevně Arial)
  const font = (api.model.textStyles.find((x) => x.name.toLowerCase() === (req.style ?? api.model.vars.textstyle).toLowerCase())?.font ?? "Arial").replace(/[|;{}\\]/g, "");
  const btn = "rounded border border-[#cfd6de] bg-white px-1.5 py-0.5 text-[11.5px] hover:bg-[#eef2f6]";
  return (
    <div className="cad-okno-telo cad-male fixed z-[90] rounded-md border border-[#9fb3c8] bg-white p-2 text-[12px] text-[#1f2933] shadow-2xl" style={{ left, top, width: W }} data-annot-editor onKeyDown={(e) => e.stopPropagation()}>
      <div className="mb-1 flex items-center gap-1">
        <span className="flex-1 truncate font-semibold">{req.title}</span>
        <span className="text-[10.5px] text-[#6b7785]">{tr("Ctrl+Enter = OK, Esc = zrušit")}</span>
      </div>
      <div className="mb-1 flex flex-wrap gap-1" data-annot-editor-tools>
        <button type="button" className={cn(btn, "font-bold")} title={tr("Tučně")} onClick={() => wrap(`{\\f${font}|b1;`, "}")}>B</button>
        <button type="button" className={cn(btn, "italic")} title={tr("Kurzíva")} onClick={() => wrap(`{\\f${font}|i1;`, "}")}>I</button>
        <button type="button" className={cn(btn, "underline")} title={tr("Podtržení")} onClick={() => wrap("\\L", "\\l")}>U</button>
        <button type="button" className={cn(btn, "overline")} title={tr("Nadtržení")} onClick={() => wrap("\\O", "\\o")}>O</button>
        <button type="button" className={cn(btn, "line-through")} title={tr("Přeškrtnutí")} onClick={() => wrap("\\K", "\\k")}>S</button>
        {COLORS.map(([i, c]) => (
          <button key={i} type="button" className="h-5 w-5 rounded border border-black/20" style={{ background: c }} title={tr("Barva ACI {0}", i)} onClick={() => wrap(`{\\C${i};`, "}")} />
        ))}
        <button type="button" className={btn} title={tr("Menší písmo (0,7×)")} onClick={() => wrap("{\\H0.7x;", "}")}>A−</button>
        <button type="button" className={btn} title={tr("Větší písmo (1,5×)")} onClick={() => wrap("{\\H1.5x;", "}")}>A+</button>
        <button type="button" className={btn} title={tr("Zlomek / stoh (vyberte a/b nebo +0,1^-0,2)")} onClick={() => wrap("\\S", ";")}>a/b</button>
        <button type="button" className={btn} title={tr("Průměr")} onClick={() => ins("%%c")}>Ø</button>
        <button type="button" className={btn} title={tr("Stupeň")} onClick={() => ins("%%d")}>°</button>
        <button type="button" className={btn} title={tr("Plus mínus")} onClick={() => ins("%%p")}>±</button>
      </div>
      <textarea
        title={tr("Text poznámky; značky jako Ø, ° a ± vloží tlačítka nad polem")} ref={ta}
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={req.single ? 1 : Math.min(8, Math.max(3, text.split("\n").length + 1))}
        spellCheck={false}
        className="w-full resize-y rounded border border-[#cfd6de] px-1.5 py-1 font-mono text-[12.5px] outline-none focus:border-brand"
        data-annot-editor-text
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Escape") {
            e.preventDefault();
            cancel();
          } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey || req.single)) {
            e.preventDefault();
            ok();
          }
        }}
      />
      {/[\\{]|%%/.test(text) ? (
        // živý náhled: formátovaný text bez kódů (U60) – kódy zůstávají v poli, výsledek je vidět hned
        <div className="mt-1 max-h-28 overflow-auto rounded border border-dashed border-[#cfd6de] bg-[#fafbfc] px-1.5 py-1 text-[12.5px]" data-annot-editor-preview title={tr("Náhled výsledku")}>
          {mtextPreview(editorToCodes(text)).map((para, i) => (
            <div key={i} className="min-h-[1em] whitespace-pre-wrap">
              {para.map((r, j) => (
                <span key={j} style={{ fontWeight: r.bold ? 700 : undefined, fontStyle: r.italic ? "italic" : undefined, textDecoration: [r.under && "underline", r.over && "overline", r.strike && "line-through"].filter(Boolean).join(" ") || undefined, color: typeof r.color === "number" ? (r.color === 7 ? undefined : aciHex(r.color)) : r.color, fontSize: r.rel !== 1 ? `${Math.max(0.5, Math.min(2.5, r.rel)) * 100}%` : undefined }}>
                  {r.frac ? (
                    <span className="inline-flex flex-col align-middle text-[0.7em] leading-none">
                      <span>{r.frac[0]}</span>
                      <span>{r.frac[1]}</span>
                    </span>
                  ) : (
                    r.s
                  )}
                </span>
              ))}
            </div>
          ))}
        </div>
      ) : null}
      <div className="mt-1 flex items-center gap-1.5">
        <span className="flex-1 text-[10.5px] text-[#6b7785]">{req.single ? tr("<> = naměřená hodnota kóty") : tr("Enter = nový řádek (\\P)")}</span>
        <button type="button" className={btn} onClick={cancel} data-annot-editor-cancel>
          {tr("Zrušit")}
        </button>
        <button type="button" className="rounded bg-brand px-3 py-0.5 font-semibold text-white" onClick={ok} data-annot-editor-ok>
          {tr("OK")}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- stavový řádek: měřítko poznámek + editor

function AnnotStatus({ api }: { api: DraftUiApi }) {
  const [open, setOpen] = useState<{ left: number; bottom: number } | null>(null);
  const k = annoMultiplier(api.model);
  return (
    <span className="shrink-0" data-annot-status>
      <button
        type="button"
        onClick={(e) => {
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
          setOpen((x) => (x ? null : { left: r.left, bottom: window.innerHeight - r.top + 4 }));
        }}
        className="rounded px-1.5 py-0.5 font-semibold text-[#4a5664] hover:bg-white"
        title={tr("Měřítko poznámek (anotativní texty, kóty, odkazy)")}
        data-annot-scale
      >
        ⚖ {annoScaleLabel(k)}
      </button>
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            <div className="fixed inset-0 z-[70]" onClick={() => setOpen(null)} />
            <div className="fixed z-[71] w-36 rounded border border-[#cfd6de] bg-white py-1 text-[12px] shadow-xl" style={{ left: open.left, bottom: open.bottom }} data-annot-scale-menu>
              {ANNO_SCALES.map((s) => (
                <button key={s} type="button" className={cn("block w-full px-2 py-0.5 text-left hover:bg-[#eef2f6]", sameAnnoScale(s, k) && "font-semibold text-brand")} onClick={() => { setOpen(null); void api.run(`kótovací-styl měřítko-poznámek ${annoScaleLabel(s)}`); }}>
                  {annoScaleLabel(s)}
                </button>
              ))}
            </div>
          </>,
          document.body,
        )}
      <AnnotEditor api={api} />
    </span>
  );
}

// ---------------------------------------------------------------- panel stylů

const field = "w-full min-w-0 rounded border border-[#cfd6de] bg-white px-1.5 py-0.5 text-[12px] outline-none focus:border-brand";
const ARROW_NAMES: Record<string, () => string> = {
  "": () => tr("plná uzavřená"),
  _CLOSEDBLANK: () => tr("prázdná uzavřená"),
  _CLOSED: () => tr("uzavřená"),
  _OPEN: () => tr("otevřená"),
  _OPEN30: () => tr("otevřená 30°"),
  _OPEN90: () => tr("otevřená 90° (pravoúhlá)"),
  _OBLIQUE: () => tr("šikmá čárka"),
  _ARCHTICK: () => tr("stavební čárka (silná)"),
  _DOT: () => tr("plný bod"),
  _DOTSMALL: () => tr("malý bod"),
  _DOTBLANK: () => tr("prázdný bod"),
  _SMALL: () => tr("malá prázdná tečka"),
  _ORIGIN: () => tr("kroužek počátku"),
  _NONE: () => tr("žádná"),
};
/** české popisy šipek se znakem tvaru (U64) */
const ARROW_GLYPH: Record<string, string> = { "": "◀", _CLOSEDBLANK: "◁", _CLOSED: "◁", _OPEN: "<", _OPEN30: "‹", _OPEN90: "⌐", _OBLIQUE: "/", _ARCHTICK: "⧸", _DOT: "●", _DOTSMALL: "•", _DOTBLANK: "○", _SMALL: "∘", _ORIGIN: "◎", _NONE: "—" };
const ARROW_LABEL = (a: string) => `${ARROW_GLYPH[a] ?? ""} ${ARROW_NAMES[a]?.() ?? a.replace(/^_/, "").toLowerCase()}`.trim();
/** číselné kódy stylu jako pojmenované volby – uživatel nevolí čísla z paměti (U64) */
export const DIM_CODE_OPTS: Record<string, () => [number, string][]> = {
  dimtad: () => [[0, tr("na čáře (uprostřed)")], [1, tr("nad čarou")], [2, tr("dál od definičních bodů")], [3, "JIS"], [4, tr("pod čarou")]],
  dimjust: () => [[0, tr("na střed")], [1, tr("u 1. vynášecí čáry")], [2, tr("u 2. vynášecí čáry")], [3, tr("nad 1. vynášecí čárou")], [4, tr("nad 2. vynášecí čárou")]],
  dimzin: () => [[0, tr("nepotlačovat nuly")], [4, tr("bez úvodní nuly (.5)")], [8, tr("bez koncových nul (2.5)")], [12, tr("bez úvodní i koncových nul")]],
  dimarcsym: () => [[0, tr("symbol před textem")], [1, tr("symbol nad textem")], [2, tr("bez symbolu")]],
};
const FONTS = ["Arial", "isocp.shx", "iso3098.shx", "romans.shx", "simplex.shx", "txt.shx", "Times New Roman", "Courier New"];
/** proměnné stylu v panelu (ostatní textem: kótovací-styl upravit …) */
const PANEL_VARS = ["dimtxt", "dimasz", "dimexe", "dimexo", "dimgap", "dimdli", "dimscale", "dimdec", "dimdsep", "dimzin", "dimlfac", "dimpost", "dimtad", "dimjust", "dimtih", "dimtoh", "dimblk", "dimtol", "dimlim", "dimtp", "dimtm", "dimtdec", "dimtfac", "dimcen", "dimarcsym", "dimadec", "dimanno", "dimlwd", "dimlwe", "dimclrd", "dimclre", "dimclrt", "dimtzin", "dimfxlon", "dimfxl", "dimjogang", "dimlunit", "dimrnd", "dimaunit", "dimazin", "dimtofl", "dimse1", "dimse2", "dimsd1", "dimsd2", "dimblk1", "dimblk2"];
/** U103: barvy kótovacího stylu k výběru (DleBloku / DleHladiny / ACI 1–9) */
const DIM_COLORS: [string, () => string][] = [["ByBlock", () => tr("DleBloku")], ["ByLayer", () => tr("DleHladiny")], ["1", () => tr("1 červená")], ["2", () => tr("2 žlutá")], ["3", () => tr("3 zelená")], ["4", () => tr("4 azurová")], ["5", () => tr("5 modrá")], ["6", () => tr("6 purpurová")], ["7", () => tr("7 bílá / černá")], ["8", () => tr("8 šedá")], ["9", () => tr("9 světle šedá")]];

function VarInput({ def, value, onCommit }: { def: DimVarDef; value: unknown; onCommit: (raw: string) => void }) {
  const [v, setV] = useState(String(value ?? ""));
  useEffect(() => setV(String(value ?? "")), [value]);
  if (def.kind === "bool") return <input type="checkbox" title={def.label()} checked={!!value} onChange={(e) => onCommit(e.target.checked ? "1" : "0")} data-dimvar={def.key} />;
  const codes = DIM_CODE_OPTS[def.key]?.();
  if (codes) {
    const cur = Number(value ?? 0);
    const all = codes.some(([n]) => n === cur) ? codes : [...codes, [cur, String(cur)] as [number, string]];
    return (
      <select value={String(cur)} onChange={(e) => onCommit(e.target.value)} className={field} data-dimvar={def.key}>
        {all.map(([n, l]) => (
          <option key={n} value={String(n)}>
            {l}
          </option>
        ))}
      </select>
    );
  }
  // U103: tloušťky a barvy kótovacího stylu výběrem (ne psaním)
  if (def.kind === "lw")
    return (
      <select value={value === undefined || value === null ? "" : String(value)} onChange={(e) => e.target.value && onCommit(e.target.value)} className={field} data-dimvar={def.key}>
        {(value === undefined || value === null) && <option value="">{tr("výchozí")}</option>}
        <option value="ByBlock">{tr("DleBloku")}</option>
        <option value="ByLayer">{tr("DleHladiny")}</option>
        {LINEWEIGHTS.map((w) => (
          <option key={w} value={String(w)}>
            {`${w.toFixed(2)} mm`}
          </option>
        ))}
      </select>
    );
  if (def.kind === "color") {
    const cur = value === undefined || value === null ? "" : String(value);
    return (
      <select value={cur} onChange={(e) => e.target.value && onCommit(e.target.value)} className={field} data-dimvar={def.key}>
        {cur === "" && <option value="">{tr("výchozí")}</option>}
        {cur !== "" && !DIM_COLORS.some(([v]) => v === cur) && <option value={cur}>{cur}</option>}
        {DIM_COLORS.map(([v, l]) => (
          <option key={v} value={v}>
            {l()}
          </option>
        ))}
      </select>
    );
  }
  if (def.key === "dimblk" || def.key === "dimblk1" || def.key === "dimblk2")
    return (
      <select value={String(value ?? "")} onChange={(e) => onCommit(e.target.value || '""')} className={field} data-dimvar={def.key}>
        {ARROWS.map((a) => (
          <option key={a} value={a}>
            {ARROW_LABEL(a)}
          </option>
        ))}
      </select>
    );
  // odmítnutá hodnota (hláška u panelu) se v poli nedrží – pole ukáže platnou hodnotu stylu (B64)
  return <input title={def.label()} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => { if (v === String(value ?? "")) return; onCommit(v === "" && def.kind === "str" ? '""' : v); setV(String(value ?? "")); }} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} className={cn(field, def.kind !== "str" && "font-mono")} data-dimvar={def.key} />;
}

function StylesPanel({ api }: { api: DraftUiApi }) {
  const m = api.model;
  const [sel, setSel] = useState<string>(() => currentDimStyle(m));
  const [tsel, setTsel] = useState<string>(() => m.vars.textstyle);
  const [newName, setNewName] = useState("");
  const [newText, setNewText] = useState("");
  const styles = dimStyles(m);
  const st = styles.find((s) => s.name === sel) ?? styles[0];
  const r = resolveDimStyle(m, st.name);
  const commit = (fn: (x: DraftModel) => DraftModel): boolean => {
    try {
      api.commit(fn(api.model));
      return true;
    } catch (e) {
      api.flash((e as Error).message);
      reportGuiError("sketch.draft-annot", e);
      return false;
    }
  };
  const setVar = (def: DimVarDef, raw: string) =>
    commit((x) => {
      const val = parseDimVar(def, raw, x);
      return modifyDimStyle(x, st.name, { [def.key]: val } as Partial<DraftDimStyle>);
    });
  const ts = m.textStyles.find((x) => x.name === tsel) ?? m.textStyles[0];
  const runText = (t: string) => void api.run(t);
  const sec = "border-b border-[#e3e8ee] bg-[#f6f8fa] px-2 py-1.5 font-semibold";
  const row = (label: string, el: React.ReactNode, k?: string) => (
    <label key={k ?? label} className="grid grid-cols-[1fr_110px] items-center gap-2 border-b border-[#f0f3f6] px-2 py-0.5">
      <span className="truncate text-[#4a5664]" title={label}>
        {label}
      </span>
      {el}
    </label>
  );
  return (
    <div className="text-[12px]" data-annot-styles>
      <p className={sec}>{tr("Kótovací styly")}</p>
      <div className="flex flex-wrap gap-1 px-2 py-1.5">
        {styles.map((s) => (
          <button key={s.name} type="button" onClick={() => setSel(s.name)} className={cn("rounded border px-2 py-0.5", s.name === st.name ? "border-brand text-brand" : "border-[#cfd6de]")} data-dimstyle={s.name}>
            {s.name === currentDimStyle(m) ? "● " : ""}
            {s.name}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1 px-2 pb-1.5">
        <button type="button" className="rounded border border-[#cfd6de] px-2 py-0.5 hover:bg-[#eef2f6]" onClick={() => commit((x) => setCurrentDimStyle(x, st.name))} data-dimstyle-current>
          {tr("Nastavit aktuální")}
        </button>
        <input value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.stopPropagation()} placeholder={tr("nový název")} className={cn(field, "w-28")} data-dimstyle-newname />
        <button type="button" className="rounded border border-[#cfd6de] px-2 py-0.5 hover:bg-[#eef2f6]" disabled={!newName.trim()} onClick={() => { if (commit((x) => setCurrentDimStyle(createDimStyle(x, newName.trim(), st.name), newName.trim()))) { setSel(newName.trim()); setNewName(""); } }} data-dimstyle-new>
          {tr("Nový z vybraného")}
        </button>
        <button type="button" className="rounded border border-[#cfd6de] px-2 py-0.5 hover:bg-[#eef2f6]" disabled={!newName.trim()} onClick={() => { if (commit((x) => renameDimStyle(x, st.name, newName.trim()))) { setSel(newName.trim()); setNewName(""); } }} data-dimstyle-rename>
          {tr("Přejmenovat")}
        </button>
        <button type="button" className="rounded border border-[#cfd6de] px-2 py-0.5 text-[#b42318] hover:bg-[#fdecea]" onClick={() => {
            // odmítnuté smazání (styl používají kóty): výběr zůstane na stylu, který uživatel vybral (U65)
            if (commit((x) => deleteDimStyle(x, st.name))) setSel(currentDimStyle(api.model));
          }} data-dimstyle-delete>
          {tr("Smazat")}
        </button>
      </div>
      {PANEL_VARS.map((k) => {
        const def = DIM_VARS.find((d) => d.key === k)!;
        // klíč se stylem: jiný styl = nová pole (rozepsaná / odmítnutá hodnota jiného stylu nezůstane – B64)
        return row(def.label(), <VarInput key={`${st.name}\u0000${k}`} def={def} value={(r as Record<string, unknown>)[k]} onCommit={(raw) => setVar(def, raw)} />, k);
      })}
      {row(
        tr("Textový styl (DIMTXSTY)"),
        <select value={r.dimtxsty ?? ""} onChange={(e) => setVar(DIM_VARS.find((d) => d.key === "dimtxsty")!, e.target.value || "Standard")} className={field}>
          <option value="">—</option>
          {m.textStyles.map((t) => (
            <option key={t.name} value={t.name}>
              {t.name}
            </option>
          ))}
        </select>,
      )}
      <p className="px-2 py-1 text-[11px] text-[#6b7785]">{tr("Všechny proměnné stylu jsou v tomto panelu; hromadně i textem: 2d kótovací-styl upravit {0} …", st.name)}</p>

      <p className={sec}>{tr("Textové styly")}</p>
      <div className="flex flex-wrap gap-1 px-2 py-1.5">
        {m.textStyles.map((s) => (
          <button key={s.name} type="button" onClick={() => setTsel(s.name)} className={cn("rounded border px-2 py-0.5", s.name === ts?.name ? "border-brand text-brand" : "border-[#cfd6de]")} data-textstyle={s.name}>
            {s.name === m.vars.textstyle ? "● " : ""}
            {s.name}
          </button>
        ))}
      </div>
      {ts && (
        <>
          <div className="flex flex-wrap items-center gap-1 px-2 pb-1.5">
            <button type="button" className="rounded border border-[#cfd6de] px-2 py-0.5 hover:bg-[#eef2f6]" onClick={() => runText(`styl-textu aktuální ${q(ts.name)}`)}>
              {tr("Nastavit aktuální")}
            </button>
            <input value={newText} onChange={(e) => setNewText(e.target.value)} onKeyDown={(e) => e.stopPropagation()} placeholder={tr("nový název")} className={cn(field, "w-28")} data-textstyle-newname />
            <button type="button" className="rounded border border-[#cfd6de] px-2 py-0.5 hover:bg-[#eef2f6]" disabled={!newText.trim()} onClick={() => { runText(`styl-textu nový ${q(newText.trim())} písmo ${q(ts.font)} šířka ${ts.wf}`); setTsel(newText.trim()); setNewText(""); }} data-textstyle-new>
              {tr("Nový")}
            </button>
            <button type="button" className="rounded border border-[#cfd6de] px-2 py-0.5 hover:bg-[#eef2f6]" disabled={!newText.trim()} onClick={() => { runText(`styl-textu přejmenovat ${q(ts.name)} ${q(newText.trim())}`); setTsel(newText.trim()); setNewText(""); }}>
              {tr("Přejmenovat")}
            </button>
            <button type="button" className="rounded border border-[#cfd6de] px-2 py-0.5 text-[#b42318] hover:bg-[#fdecea]" onClick={() => runText(`styl-textu smazat ${q(ts.name)}`)}>
              {tr("Smazat")}
            </button>
          </div>
          {row(
            tr("Písmo"),
            <>
              <input title={tr("Písmo textového stylu")} key={`f${ts.name}${ts.font}`} defaultValue={ts.font} list="annot-fonts" onBlur={(e) => e.target.value !== ts.font && runText(`styl-textu upravit ${q(ts.name)} písmo ${q(e.target.value)}`)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} className={field} data-textstyle-font />
              <datalist id="annot-fonts">
                {FONTS.map((f) => (
                  <option key={f} value={f} />
                ))}
              </datalist>
            </>,
          )}
          {(
            [
              ["height", tr("Výška (0 = zadává se u textu)"), ts.height, "výška"],
              ["wf", tr("Šířkový faktor"), ts.wf, "šířka"],
              ["oblique", tr("Sklon [°]"), ts.oblique, "sklon"],
            ] as [string, string, number, string][]
          ).map(([k, l, v, w]) =>
            row(l, <input title={l} key={`${k}${ts.name}${v}`} defaultValue={String(v)} onBlur={(e) => e.target.value !== String(v) && runText(`styl-textu upravit ${q(ts.name)} ${w} ${numArg(e.target.value)}`)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} className={cn(field, "font-mono")} data-textstyle-var={k} />, k),
          )}
          {row(tr("Anotativní"), <input type="checkbox" title={tr("Velikost textu se řídí měřítkem poznámek")} checked={!!ts.annotative} onChange={(e) => runText(`styl-textu upravit ${q(ts.name)} anotativní ${e.target.checked ? "ano" : "ne"}`)} />)}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- pás karet

function groups(api: DraftUiApi): RGroup[] {
  const m = api.model;
  const c = (id: string, label: string, icon: CadIconName, cmd: string, pre: string[] = [], hint?: string, kbd?: string, menu?: RMenuEntry[]): RItem => ({ id, label, icon, tone: "sketch", hint, kbd, onClick: () => api.command(cmd, pre), ...(menu ? { menu } : {}) });
  const mi = (id: string, label: string, icon: CadIconName, cmd: string, pre: string[] = []): RItem => ({ id, label, icon, onClick: () => api.command(cmd, pre) });
  const curDim = currentDimStyle(m);
  const pats = patternLibrary().filter((p) => /^ANSI3[1-8]$|^(NET|LINE|DOTS|STEEL|BRICK|HONEY|GRATE|CROSS)$/.test(p.name));
  return [
    {
      label: tr("Text – odstavce"),
      big: 1,
      items: [
        c("an-mtext", tr("Odstavcový text"), "text-multi", "MTEXT", [], tr("text v rámečku se zalamováním a formátováním"), "MT"),
        c("an-textedit", tr("Upravit text"), "text-edit", "TEXTEDIT", [], tr("text, kóta, odkaz – i poklepáním"), "ED"),
        { id: "an-textstyle", label: tr("Text: {0}", m.vars.textstyle), icon: "text-style", menu: [...m.textStyles.map((s) => ({ id: `ts-${s.name}`, label: s.name, icon: (s.name === m.vars.textstyle ? "check" : "text-style") as CadIconName, onClick: () => void api.run(`styl-textu aktuální ${q(s.name)}`) })), { divider: true as const }, { id: "ts-panel", label: tr("Textové styly…"), icon: "text-style" as CadIconName, onClick: () => api.openPanel("annot-styles") }] },
      ],
    },
    {
      label: tr("Kóty"),
      big: 1,
      items: [
        c("an-dim", tr("Kóta"), "dimension", "DIM", [], tr("podle objektu: úsečka, kružnice, oblouk"), "DIM"),
        c("an-dimlinear", tr("Lineární"), "dim-linear", "DIMLINEAR", [], tr("vodorovná / svislá / natočená"), "DLI"),
        c("an-dimaligned", tr("Zarovnaná"), "dim-aligned", "DIMALIGNED", [], undefined, "DAL"),
        c("an-dimangular", tr("Úhlová"), "dim-angle", "DIMANGULAR", [], tr("dvě úsečky, oblouk nebo 3 body"), "DAN"),
        c("an-dimradius", tr("Poloměr"), "dim-radius", "DIMRADIUS", [], undefined, "DRA", [mi("an-dimradius-r", tr("Poloměr"), "dim-radius", "DIMRADIUS"), mi("an-dimjogged", tr("Zalomená (velký poloměr)"), "dim-jogged", "DIMRADIUS", ["_jogged"])]),
        c("an-dimdiameter", tr("Průměr"), "dim-diameter", "DIMDIAMETER", [], undefined, "DDI"),
        c("an-dimarc", tr("Délka oblouku"), "dim-arc", "DIMARC", [], undefined, "DAR"),
        c("an-dimordinate", tr("Souřadnicová"), "dim-ordinate", "DIMORDINATE", [], tr("od počátku 0,0 – X / Y"), "DOR"),
        c("an-dimbaseline", tr("Základnicová"), "dim-baseline", "DIMBASELINE", [], tr("od 1. čáry poslední kóty"), "DBA"),
        c("an-dimcontinue", tr("Řetězová"), "dim-continue", "DIMCONTINUE", [], tr("navazuje na poslední kótu"), "DCO"),
        c("an-centermark", tr("Značka středu"), "center-mark", "CENTERMARK", [], tr("kříž a osy kružnice"), "CM", [mi("an-centermark-c", tr("Značka středu a osy"), "center-mark", "CENTERMARK"), mi("an-centerline", tr("Osa mezi dvěma úsečkami"), "axis-between", "CENTERMARK", ["_centerline"])]),
      ],
    },
    {
      label: tr("Odkazy"),
      big: 1,
      items: [
        c("an-mleader", tr("Multiodkaz"), "leader", "MLEADER", [], tr("šipka, zalomení, text"), "MLD"),
        c("an-tolerance", tr("Tolerance tvaru a polohy"), "gdt", "TOLERANCE", [], tr("rámeček ISO 1101"), "TOL", GDT_SYMBOLS.map((g) => mi(`an-tol-${g.ch}`, g.label(), `gdt-${g.ch}`, "TOLERANCE", [`_${g.ch}`]))),
        c("an-surfsym", tr("Drsnost povrchu"), "roughness", "SURFSYM", [], tr("značka ISO 1302"), undefined, [mi("an-surf-removal", tr("S úběrem materiálu"), "rough-removal", "SURFSYM", ["_kind", "_removal"]), mi("an-surf-basic", tr("Základní značka"), "rough-basic", "SURFSYM", ["_kind", "_basic"]), mi("an-surf-noremoval", tr("Bez úběru materiálu"), "rough-noremoval", "SURFSYM", ["_kind", "_noremoval"])]),
        c("an-revcloud", tr("Revizní obláček"), "revcloud", "REVCLOUD", [], tr("obdélník, mnohoúhelník nebo objekt")),
      ],
    },
    {
      label: tr("Šrafy"),
      big: 1,
      items: [
        c("an-hatch", tr("Šrafa"), "hatch", "HATCH", [], tr("klikněte dovnitř uzavřené oblasti"), "H", [
          ...pats.map((p) => mi(`an-hatch-${p.name}`, `${p.name} – ${p.desc}`, `hatch-${p.name}`, "HATCH", ["_pattern", p.name])),
          // ostatní vzory knihovny: klikací katalog u výzvy Vzor (U67)
          mi("an-hatch-more", tr("Další vzory… ({0})", patternLibrary().length), "hatchMore", "HATCH", ["_pattern"]),
          { divider: true as const },
          mi("an-hatch-solid", tr("Plná výplň (SOLID)"), "hatchSolid", "HATCH", ["_solid"]),
          mi("an-hatch-user", tr("Uživatelská (rozteč, úhel)"), "hatchUser", "HATCH", ["_user"]),
          mi("an-hatch-gradient", tr("Přechod"), "hatchGradient", "HATCH", ["_gradient"]),
          mi("an-hatch-objects", tr("Výběrem objektů"), "hatchObjects", "HATCH", ["_objects"]),
        ]),
        c("an-hatchedit", tr("Upravit šrafu"), "hatchEdit", "HATCHEDIT", [], tr("vzor, měřítko, úhel, ostrovy"), "HE"),
      ],
    },
    {
      label: tr("Styly"),
      big: 1,
      items: [
        { id: "an-styles", label: tr("Kótovací styly"), icon: "dim-style", tone: "view", hint: tr("ISO-25, text, šipky, tolerance, měřítko"), kbd: "D", onClick: () => api.openPanel("annot-styles") },
        { id: "an-curdim", label: tr("Kóty: {0}", curDim), icon: "dim-current", menu: dimStyles(m).map((s) => ({ id: `ds-${s.name}`, label: s.name, icon: (s.name === curDim ? "check" : "dim-current") as CadIconName, onClick: () => void api.run(`kótovací-styl aktuální ${q(s.name)}`) })) },
        { id: "an-annoscale", label: tr("Měřítko poznámek {0}", annoScaleLabel(annoMultiplier(m))), icon: "anno-scale", menu: ANNO_SCALES.map((s) => ({ id: `as-${s}`, label: annoScaleLabel(s), icon: (sameAnnoScale(s, annoMultiplier(m)) ? "check" : "anno-scale") as CadIconName, onClick: () => void api.run(`kótovací-styl měřítko-poznámek ${annoScaleLabel(s)}`) })) },
      ],
    },
  ];
}

export const annotUi: DraftUiExt = {
  id: "annot",
  ribbon: (api) => {
    apiNow = api;
    return { annotate: groups(api) };
  },
  panels: {
    "annot-styles": { title: () => tr("Styly poznámek"), icon: "dimension", render: (api) => <StylesPanel key={api.model.id} api={api} /> },
  },
  statusLeft: (api) => {
    apiNow = api;
    return <AnnotStatus key="annot" api={api} />;
  },
  context: (api) => {
    const list = spaceEntities(api.model, api.space) ?? api.model.entities;
    const sel = api.session.sel.map((id) => entityById(list as DraftEntity[], id)).filter((e): e is DraftEntity => !!e);
    if (sel.length !== 1) return [];
    const e = sel[0];
    if (TEXT_TYPES.has(e.type)) return [{ divider: true as const }, { id: "an-ctx-edit", label: tr("Upravit text"), icon: "text-edit" as CadIconName, onClick: () => editEntity(api, e.id) }];
    if (e.type === "hatch") return [{ divider: true as const }, { id: "an-ctx-hatch", label: tr("Upravit šrafu"), icon: "hatchEdit" as CadIconName, onClick: () => api.command("HATCHEDIT", [e.id]) }];
    return [];
  },
  underlay: (_g, api) => checkStyles(api.model),
  dblclick: (api, id) => editEntity(api, id),
};
