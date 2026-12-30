"use client";
/** Nastavení vybraného políčka razítka (vlna 28): co ukazuje, popisek, písmo, barvy, rámečky, rozměr. */
import { useRef, useState } from "react";
import { readFileAsDataUrl } from "@/cad/attached-files";
import { tr } from "@/cad/i18n";
import { fieldLabel, type TitleLogo } from "@/cad/title-block";
import { encodePng, prepareLogo, rasterInBrowser, toDataUrl } from "@/cad/title-logo";
import { DATA_KEYS, dataLabel } from "@/cad/w28razitko/data";
import { sideWidth, spanC, spanR, type GridCell, type Side, type TitleAlign, type TitleFont, type TitleLayout } from "@/cad/w28razitko/layout";
import { reportGuiError } from "../gui-error-report";
import { NumField } from "../w25gui18/num-field";
import { Field } from "../w27vykres/fields";
import css from "./designer.module.css";
import type { TitleDraft } from "./title-designer";

type Patch = Partial<Omit<GridCell, "r" | "c" | "rs" | "cs">>;

/** obrázek z počítače: SVG zůstává vektorem, ostatní → PNG; obrys pro DXF a DWG spočítá prepareLogo */
async function readImage(f: File): Promise<{ logo: TitleLogo; warnings: string[] }> {
  const url = await readFileAsDataUrl(f);
  return /svg/i.test(f.type) || /\.svg$/i.test(f.name) ? prepareLogo(url, f.name) : prepareLogo(toDataUrl("image/png", await encodePng(await rasterInBrowser(url))), f.name);
}

export function CellForm({ cell, count, title, draft, layout, patch, sides, setDraft, size, fail, flash }: { cell: GridCell; count: number; title: string; draft: TitleDraft; layout: TitleLayout; patch: (p: Patch, key?: string | null) => boolean; sides: (which: Side[] | "outer" | "inner", w: number) => void; setDraft: (p: Partial<TitleDraft>, key?: string) => void; size: (axis: "c" | "r", mm: number) => void; fail: (m: string) => void; flash: (m: string) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [w, setW] = useState(() => String(sideWidth(layout, cell, "b") ?? 0.25));
  const k = cell.k ?? "";
  const word = k === "own" ? (cell.text ?? "") : "";
  const pic = k === "brand" ? draft.logo : cell.img;
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      const { logo, warnings } = await readImage(f);
      if (k === "brand") setDraft({ logo });
      else patch({ k: "image", img: logo });
      if (warnings.length) flash(warnings.join(" · "));
    } catch (e) {
      fail(tr("Obrázek se nepodařilo načíst: {0}", (e as Error).message));
      reportGuiError("drawing.logo", e);
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  };
  const text = k !== "" && k !== "image";
  const colors = (key: "color" | "bg", label: string, none: string) => (
    <Field label={label}>
      <span className="flex items-center gap-1.5">
        <input type="color" data-tl-field={key} aria-label={label} className={css.barva} value={cell[key] ?? (key === "bg" ? "#ffffff" : "#111111")} onChange={(e) => patch({ [key]: e.target.value }, key)} />
        {cell[key] && (
          <button type="button" className="cad-dw-pole px-2" data-tl-clear={key} onClick={() => patch({ [key]: undefined })}>
            {none}
          </button>
        )}
      </span>
    </Field>
  );
  return (
    <div className={css.panel} data-tl-form={count}>
      <p className="mb-1 text-[14px] font-semibold">{title}</p>
      <Field label={tr("Co ukazuje")} stack>
        <select data-tl-field="k" aria-label={tr("Co ukazuje")} className="cad-dw-pole w-full" value={k} onChange={(e) => patch({ k: e.target.value || undefined, text: undefined, img: undefined, label: undefined, ...(e.target.value === "own" ? { text: tr("Vlastní údaj") } : {}) })}>
          <option value="">{tr("nic (prázdné políčko)")}</option>
          <option value="text">{dataLabel("text")}</option>
          <option value="image">{dataLabel("image")}</option>
          <option value="brand">{dataLabel("brand")}</option>
          <option value="own">{tr("Vlastní údaj (vyplňuje se u výkresu)")}</option>
          <optgroup label={tr("Doplní se z výkresu samo")}>
            {DATA_KEYS.map((q) => (
              <option key={q} value={q}>
                {dataLabel(q)}
              </option>
            ))}
          </optgroup>
        </select>
      </Field>
      {k === "text" && (
        <Field label={tr("Text")} stack>
          <textarea data-tl-field="text" aria-label={tr("Text")} rows={2} className="cad-dw-pole w-full" style={{ height: "auto" }} value={cell.text ?? ""} maxLength={500} onChange={(e) => patch({ text: e.target.value }, "text")} />
        </Field>
      )}
      {k === "own" && (
        <>
          <Field label={tr("Název údaje")} stack>
            <input data-tl-field="own" aria-label={tr("Název údaje")} className="cad-dw-pole w-full" value={word} maxLength={80} placeholder={tr("např. Číslo zakázky")} onChange={(e) => patch({ text: e.target.value }, "own")} />
          </Field>
          {word.trim() && (
            <Field label={tr("Hodnota na tomto výkresu")} stack>
              <input data-tl-field="own-value" aria-label={tr("Hodnota na tomto výkresu")} className="cad-dw-pole w-full" value={draft.own?.[word.trim()] ?? ""} onChange={(e) => setDraft({ own: { ...(draft.own ?? {}), [word.trim()]: e.target.value } }, `own:${word}`)} />
            </Field>
          )}
        </>
      )}
      {k === "brand" && (
        <Field label={tr("Firma")} stack>
          <input data-tl-field="company" aria-label={tr("Firma")} className="cad-dw-pole w-full" value={draft.company ?? ""} onChange={(e) => setDraft({ company: e.target.value }, "company")} />
        </Field>
      )}
      {(k === "image" || k === "brand") && (
        <Field label={k === "brand" ? tr("Logo") : tr("Obrázek")}>
          <span className="flex items-center gap-1.5">
            {pic && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={pic.src} alt="" className="h-8 max-w-[80px] object-contain" data-tl-img />
            )}
            <button type="button" className="cad-dw-pole px-2.5" data-tl-field="image" disabled={busy} onClick={() => file.current?.click()}>
              {pic ? tr("Změnit") : tr("Nahrát…")}
            </button>
            {pic && (
              <button type="button" className="cad-dw-pole px-2" onClick={() => (k === "brand" ? setDraft({ logo: undefined }) : patch({ img: undefined }))}>
                {tr("Odebrat")}
              </button>
            )}
          </span>
          <input ref={file} type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp,image/gif" className="hidden" data-tl-image onChange={(e) => void onFile(e.target.files?.[0])} />
        </Field>
      )}
      {text && k !== "brand" && k !== "text" && (
        <Field label={tr("Popisek")} stack>
          <span className="flex items-center gap-2">
            <input data-tl-field="label" aria-label={tr("Popisek")} className="cad-dw-pole min-w-0 flex-1" value={cell.label ?? ""} disabled={cell.label === ""} placeholder={k === "own" ? word : fieldLabel(k)} onChange={(e) => patch({ label: e.target.value || undefined }, "label")} />
            <label className="flex items-center gap-1 text-[12px]">
              <input type="checkbox" data-tl-field="nolabel" checked={cell.label === ""} onChange={(e) => patch({ label: e.target.checked ? "" : undefined })} />
              {tr("bez popisku")}
            </label>
          </span>
        </Field>
      )}
      {text && k !== "projection" && k !== "brand" && (
        <>
          <Field label={tr("Velikost písma [mm]")}>
            <NumField data-tl-field="size" aria-label={tr("Velikost písma [mm]")} className="cad-dw-pole w-20" value={cell.size ?? 3.2} min={1} max={30} live={false} onValue={(n) => patch({ size: n })} />
          </Field>
          <Field label={tr("Písmo")}>
            <span className="flex items-center gap-2">
              <select data-tl-field="font" aria-label={tr("Písmo")} className="cad-dw-pole" value={cell.font ?? ""} onChange={(e) => patch({ font: (e.target.value || undefined) as TitleFont | undefined })}>
                <option value="">{tr("běžné")}</option>
                <option value="condensed">{tr("úzké")}</option>
                <option value="slab">{tr("patkové")}</option>
                <option value="mono">{tr("strojové")}</option>
              </select>
              <label className="flex items-center gap-1 text-[12px]">
                <input type="checkbox" data-tl-field="bold" checked={!!cell.bold} onChange={(e) => patch({ bold: e.target.checked || undefined })} />
                {tr("tučně")}
              </label>
            </span>
          </Field>
        </>
      )}
      {(k === "image" || (text && k !== "projection" && k !== "brand")) && (
        <Field label={tr("Zarovnání")}>
          <select data-tl-field="align" aria-label={tr("Zarovnání")} className="cad-dw-pole" value={cell.align ?? ""} onChange={(e) => patch({ align: (e.target.value || undefined) as TitleAlign | undefined })}>
            <option value="">{k === "image" ? tr("na střed") : tr("vlevo")}</option>
            {k !== "image" && <option value="center">{tr("na střed")}</option>}
            <option value="right">{tr("vpravo")}</option>
          </select>
        </Field>
      )}
      {text && k !== "projection" && k !== "brand" && colors("color", tr("Barva písma"), tr("obvyklá"))}
      {colors("bg", tr("Podbarvení"), tr("bez barvy"))}
      <Field label={tr("Rámeček")} stack>
        <select data-tl-field="line" aria-label={tr("Tloušťka čáry")} className="cad-dw-pole mb-1.5 w-full" value={w} onChange={(e) => setW(e.target.value)}>
          {[...new Set([0, 0.18, 0.25, 0.35, 0.5, 0.7, 1, Number(w)])].map((n) => (
            <option key={n} value={String(n)}>
              {n ? tr("čára {0} mm", String(n).replace(".", tr(","))) : tr("bez čáry")}
            </option>
          ))}
        </select>
        <div className={css.strany}>
          {(
            [
              ["outer", tr("Celý obvod")],
              ["t", tr("Nahoře")],
              ["b", tr("Dole")],
              ["l", tr("Vlevo")],
              ["r", tr("Vpravo")],
              ...(count > 1 ? [["inner", tr("Uvnitř")]] : []),
            ] as [Side | "outer" | "inner", string][]
          ).map(([s, n]) => (
            <button key={s} type="button" data-tl-side={s} onClick={() => sides(s === "outer" || s === "inner" ? s : [s], Number(w))}>
              {n}
            </button>
          ))}
        </div>
      </Field>
      {spanC(cell) === 1 && (
        <Field label={tr("Šířka sloupce [mm]")}>
          <NumField data-tl-field="w" aria-label={tr("Šířka sloupce [mm]")} className="cad-dw-pole w-20" value={layout.cols[cell.c]} live={false} onValue={(n) => size("c", n)} />
        </Field>
      )}
      {spanR(cell) === 1 && (
        <Field label={tr("Výška řádku [mm]")}>
          <NumField data-tl-field="h" aria-label={tr("Výška řádku [mm]")} className="cad-dw-pole w-20" value={layout.rows[cell.r]} live={false} onValue={(n) => size("r", n)} />
        </Field>
      )}
    </div>
  );
}
