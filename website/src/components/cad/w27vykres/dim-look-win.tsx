"use client";
/** Vzhled kót listu a uložené firemní styly (vlna 27) – totéž co textové `výkres styl kót …`. */
import { useMemo, useRef, useState } from "react";
import { annotationGeometry, toSvg, type DrawingResult } from "@/cad/drawing";
import { tr } from "@/cad/i18n";
import { loadSettings, saveSettings } from "@/cad/settings";
import type { DrawingAnnotation } from "@/cad/types";
import { arrowName, cleanDimLook, DIM_LOOK_DEFAULT, DIM_LOOK_RANGE, dimLookFile, dimLookText, lookFieldName, lookKey, readDimLookFile, sameLook, upsertLook, type DimArrow, type DimLook } from "@/cad/w27vykres/dim-look";
import { withLook } from "@/cad/w27vykres/dim-look-cmd";
import { NumField } from "../w25gui18/num-field";
import { Act, Field, SelWin, Tiles } from "./fields";

const VIEW = { key: "front", px: 12, py: 18, s: 1, x0: 0, y0: 0, w: 46, h: 16 };
const DIMS = [
  { id: "a", type: "dim", view: "front", kind: "horizontal", a: [0, 16], b: [46, 16], offset: 11 },
  { id: "b", type: "dim", view: "front", kind: "vertical", a: [46, 0], b: [46, 16], offset: 13, tolerance: { kind: "sym", v: 0.1 } },
  { id: "c", type: "dim", view: "front", kind: "diameter", c: [14, 8], r: 4.25, ang: -50, offset: 11 },
] as unknown as DrawingAnnotation[];

/** náhled kreslený stejným kódem jako list (deska 46 × 16 s dírou Ø8,5) */
function Preview({ look }: { look: DimLook | undefined }) {
  const html = useMemo(() => {
    const d = { sheet: { name: "A4", w: 84, h: 52 }, views: [VIEW], scaleValue: 1, dimLook: look ?? null } as unknown as DrawingResult;
    const g = annotationGeometry(d, DIMS);
    const c = Array.from({ length: 37 }, (_, i): [number, number] => [26 + 4.25 * Math.cos((i * Math.PI) / 18), 26 + 4.25 * Math.sin((i * Math.PI) / 18)]);
    const part = [{ layer: "visible" as const, pts: [[12, 18], [58, 18], [58, 34], [12, 34], [12, 18]] as [number, number][] }, { layer: "visible" as const, pts: c }];
    return toSvg(84, 52, [...part, ...g.polys] as DrawingResult["polys"], g.texts).replace(/<svg([^>]*?) width="[^"]*" height="[^"]*"/, "<svg$1");
  }, [look]);
  return <div data-dim-look-preview className="cad-dw-nahled" aria-hidden dangerouslySetInnerHTML={{ __html: html }} />;
}

function ArrowDraw({ a }: { a: DimArrow }) {
  return (
    <svg viewBox="0 0 44 24" width={44} height={24} aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M6 3v18M6 12h34" />
      {a === "filled" && <path d="M6 12l13-4.5v9z" fill="currentColor" stroke="none" />}
      {a === "open" && <path d="M19 6L6 12l13 6" />}
      {a === "slash" && <path d="M0 18L12 6" strokeWidth="2.4" />}
      {a === "dot" && <circle cx="6" cy="12" r="3.6" fill="currentColor" stroke="none" />}
    </svg>
  );
}

export function DimLookWin({ look, set, onAll, onClose, flash, narrow }: { look: DimLook | undefined; set: (l: DimLook | undefined) => void; onAll?: () => void; onClose: () => void; flash: (m: string) => void; narrow: boolean }) {
  const [name, setName] = useState("");
  const [def, setDef] = useState(false);
  const [err, setErr] = useState("");
  const [, bump] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  const st = loadSettings();
  const list = st.dimLooks ?? [];
  const cur = { ...DIM_LOOK_DEFAULT, ...(look ?? {}) };
  const patch = (p: { [K in keyof DimLook]?: DimLook[K] | null }) => {
    try {
      set(withLook(look, p, list));
      setErr("");
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const active = look?.name && list.find((l) => sameLook(l.name, look.name!) && lookKey(l.look) === lookKey(look));
  const use = (n: string) => {
    const r = list.find((l) => l.name === n);
    set(r ? cleanDimLook({ ...r.look, name: r.name }) : undefined);
  };
  const save = () => {
    const n = name.trim();
    if (!n) return;
    const { name: _n, ...v } = look ?? {};
    void _n;
    saveSettings({ ...st, dimLooks: upsertLook(list, { name: n, look: v }), ...(def ? { dimLookDefault: n } : {}) });
    set(cleanDimLook({ ...v, name: n }));
    setName("");
    setDef(false);
    flash(tr("Styl kót „{0}“ uložen{1}.", n, def ? tr(" jako výchozí pro nové listy") : ""));
  };
  const load = async (f: File | undefined) => {
    if (!f) return;
    try {
      const rec = readDimLookFile(await f.text(), f.name);
      saveSettings({ ...loadSettings(), dimLooks: upsertLook(loadSettings().dimLooks, rec) });
      set(cleanDimLook({ ...rec.look, name: rec.name }));
      setErr("");
      flash(tr("Styl kót „{0}“ načten a použit na listu.", rec.name));
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const download = () => {
    const { name: n, ...v } = look ?? {};
    const f = dimLookFile({ name: n ?? tr("Styl kót"), look: v });
    const url = URL.createObjectURL(new Blob([f.text], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const num = (k: keyof typeof DIM_LOOK_RANGE) => (
    <Field label={lookFieldName(k).replace(/^./u, (c) => c.toUpperCase()) + (k === "dec" ? "" : " [mm]")} key={k}>
      <NumField data-dw-num={`look-${k}`} aria-label={lookFieldName(k)} className="cad-dw-pole w-20" value={cur[k]} integer={k === "dec"} live={false} onValue={(n) => patch({ [k]: n })} />
    </Field>
  );
  return (
    <SelWin title={tr("Vzhled kót")} icon="dw-dimlook" data="dim-look" narrow={narrow} onClose={onClose}>
      <Preview look={look} />
      {err && (
        <p role="alert" data-vystraha="chyba" className="cad-dw-chyba">
          {err}
        </p>
      )}
      <Field label={tr("Styl")}>
        <select data-dw-look="use" aria-label={tr("Uložený styl kót")} className="cad-dw-pole max-w-[180px]" value={active ? active.name : look ? "*" : ""} onChange={(e) => e.target.value !== "*" && use(e.target.value)}>
          <option value="">{tr("podle norem")}</option>
          {look && !active && <option value="*">{tr("vlastní nastavení")}</option>}
          {list.map((l) => (
            <option key={l.name} value={l.name} title={dimLookText(l.look)}>
              {l.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label={tr("Zakončení čáry")} stack>
        <Tiles data="look-arrow" cols={4} value={cur.arrow} onChange={(v) => patch({ arrow: v })} list={(["filled", "open", "slash", "dot"] as DimArrow[]).map((a) => ({ v: a, l: arrowName(a), draw: <ArrowDraw a={a} /> }))} />
      </Field>
      {num("text")}
      {num("size")}
      {num("gap")}
      {num("over")}
      {num("width")}
      {num("dec")}
      <Field label={tr("Doplňovat nuly (25,00)")}>
        <input type="checkbox" data-dw-look="zeros" aria-label={tr("Doplňovat nuly (25,00)")} checked={!!look?.zeros} onChange={(e) => patch(e.target.checked ? { zeros: true, dec: look?.dec ?? 2 } : { zeros: null })} />
      </Field>
      <Field label={tr("Desetinný oddělovač")}>
        <select data-dw-look="sep" aria-label={tr("Desetinný oddělovač")} className="cad-dw-pole" value={look?.sep ?? ""} onChange={(e) => patch({ sep: (e.target.value || null) as DimLook["sep"] | null })}>
          <option value="">{tr("podle jazyka")}</option>
          <option value=",">{tr("čárka 0,5")}</option>
          <option value=".">{tr("tečka 0.5")}</option>
        </select>
      </Field>
      {onAll && (
        <Act data="look-all" icon="sheets" onClick={onAll}>
          {tr("Použít na všechny listy")}
        </Act>
      )}
      <Field label={tr("Uložit jako firemní styl")} stack>
        <div className="flex items-center gap-1.5">
          <input data-dw-look="name" aria-label={tr("Název stylu kót")} className="cad-dw-pole min-w-0 flex-1" value={name} placeholder={tr("název stylu")} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
          <button type="button" data-dw-look="save" disabled={!name.trim()} onClick={save} className="cad-dw-pole px-3 font-semibold disabled:opacity-40">
            {tr("Uložit")}
          </button>
        </div>
        <label className="mt-1.5 flex items-center gap-1.5 text-[12.5px]">
          <input type="checkbox" data-dw-look="def" checked={def} onChange={(e) => setDef(e.target.checked)} />
          {tr("výchozí pro nové listy")}
        </label>
      </Field>
      {list.length > 0 && (
        <Field label={tr("Nové listy")}>
          <select
            data-dw-look="default"
            aria-label={tr("Výchozí styl kót nových listů")}
            className="cad-dw-pole max-w-[180px]"
            value={st.dimLookDefault ?? ""}
            onChange={(e) => {
              saveSettings({ ...st, dimLookDefault: e.target.value || undefined });
              bump((x) => x + 1);
            }}
          >
            <option value="">{tr("podle norem")}</option>
            {list.map((l) => (
              <option key={l.name} value={l.name}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Act data="look-export" onClick={download}>
        {tr("Uložit styl do souboru")}
      </Act>
      <Act data="look-import" onClick={() => file.current?.click()}>
        {tr("Načíst styl ze souboru")}
      </Act>
      <input ref={file} type="file" accept=".json,application/json" data-dw-look="file" className="hidden" onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ""; }} />
      {active && (
        <Act
          data="look-delete"
          danger
          onClick={() => {
            saveSettings({ ...st, dimLooks: list.filter((l) => l !== active), ...(st.dimLookDefault && sameLook(st.dimLookDefault, active.name) ? { dimLookDefault: undefined } : {}) });
            bump((x) => x + 1);
          }}
        >
          {tr("Smazat uložený styl „{0}“", active.name)}
        </Act>
      )}
    </SelWin>
  );
}
