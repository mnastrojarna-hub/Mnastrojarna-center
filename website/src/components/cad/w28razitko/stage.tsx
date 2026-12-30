"use client";
/** Náhled razítka s pravítky (vlna 28): klik a tažení vybírá políčka, tažení hranice mění šířku sloupce nebo výšku řádku. */
import { useEffect, useMemo, useRef, useState } from "react";
import { toSvg, type DrawingMeta, type DText, type Poly } from "@/cad/drawing";
import { tr } from "@/cad/i18n";
import { drawTitleBlock } from "@/cad/title-block";
import { dataLabel } from "@/cad/w28razitko/data";
import type { Area } from "@/cad/w28razitko/edit";
import { boxOf, cellAt, cellName, colName, layoutH, layoutW, sum, type TitleLayout } from "@/cad/w28razitko/layout";
import { cn } from "@/lib/cn";
import css from "./designer.module.css";
import type { TitleDraft } from "./title-designer";

/** vyplněné razítko tak, jak ho nakreslí list; prázdné údaje dostanou ukázku, ať je vidět, co kde bude */
export function stampSvg(d: TitleDraft, meta: Partial<DrawingMeta>): string {
  const polys: Poly[] = [];
  const texts: DText[] = [];
  const [W, H] = [layoutW(d.layout), layoutH(d.layout)];
  const sample: Partial<DrawingMeta> = { name: tr("Název dílu"), number: "0001", author: tr("Kreslil"), approvedBy: tr("Schválil"), checkedBy: tr("Kontroloval"), date: "", revision: "A", material: "1.0577", customer: tr("Zákazník"), project: tr("Projekt"), quantity: "1", stock: tr("Polotovar"), heatTreatment: tr("Tepelné zpracování"), hardness: "58 HRC", surfaceTreatment: tr("Povrchová úprava"), roughness: "Ra 3,2", tolerance: "ISO 2768-mK", edges: "ISO 13715", company: tr("Firma"), angleTol: "±0°30′", chamferTol: "±0,2", geoTol: "ISO 2768-2 K" };
  const filled: Record<string, unknown> = { ...sample };
  for (const [k, v] of Object.entries(meta)) if (v !== undefined && v !== "") filled[k] = v;
  const own: Record<string, string> = {};
  for (const c of d.layout.cells) if (c.k === "own" && c.text) own[c.text.trim()] = d.own?.[c.text.trim()] || "…";
  drawTitleBlock({ W, H, margin: 0, above: 0, ctx: { sheet: "A3", scaleLabel: "1:1", projection: "E" }, polys, texts, meta: { ...filled, layout: d.layout, logo: d.logo, ...(d.company ? { company: d.company } : {}), own, template: undefined, fixedTitle: undefined } as unknown as DrawingMeta });
  const m = 0.4; // vnější rámeček přesahuje obrys o polovinu tloušťky
  // tabulky a patička nad razítkem do náhledu nepatří
  return toSvg(W, H, polys.filter((p) => p.pts.every((q) => q[1] >= -m)), texts.filter((t) => t.y >= 0)).replace(/<svg([^>]*?) width="[^"]*" height="[^"]*" viewBox="[^"]*"/, `<svg$1 viewBox="${-m} ${-m} ${W + 2 * m} ${H + 2 * m}" preserveAspectRatio="none" style="overflow:visible"`);
}

type Drag = { axis: "c" | "r"; i: number; from: number; size: number; key: string };
/** úseky hranice mřížky, na kterých opravdu dělí dvě políčka */
function parts(l: TitleLayout, axis: "c" | "r", i: number): [number, number][] {
  const n = axis === "c" ? l.rows.length : l.cols.length;
  const out: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    const [p, q] = axis === "c" ? [cellAt(l, k, i - 1), cellAt(l, k, i)] : [cellAt(l, i - 1, k), cellAt(l, i, k)];
    if (p === q) continue;
    const last = out.at(-1);
    if (last && last[1] === k) last[1] = k + 1;
    else out.push([k, k + 1]);
  }
  return out;
}

export function TitleStage({ draft, meta, area, onPick, onSize, onDragEnd }: { draft: TitleDraft; meta: Partial<DrawingMeta>; area: Area; onPick: (r: number, c: number, more: boolean) => void; onSize: (axis: "c" | "r", i: number, mm: number, drag: string) => void; onDragEnd: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(700);
  const [zoom, setZoom] = useState(1);
  const [drag, setDrag] = useState<Drag | null>(null);
  /** kde začal výběr tažením; rozšiřuje se až po skutečném pohybu myši, ne když se pod ní posune okno */
  const picking = useRef<{ x: number; y: number } | null>(null);
  const l = draft.layout;
  const [W, H] = [layoutW(l), layoutH(l)];
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setRoom(el.clientWidth - 46));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // na telefonu by se políčka do šířky displeje nevešla: aspoň 3,2 px na mm, náhled se posouvá
  const px = Math.max(3.2, Math.min(room / W, 7)) * zoom;
  const svg = useMemo(() => stampSvg(draft, meta), [draft, meta]);
  const X = (i: number) => sum(l.cols.slice(0, i)) * px;
  const Y = (i: number) => sum(l.rows.slice(0, i)) * px;
  useEffect(() => {
    const up = () => (picking.current = null);
    window.addEventListener("pointerup", up);
    return () => window.removeEventListener("pointerup", up);
  }, []);
  const grip = (axis: "c" | "r", i: number) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({ axis, i, from: axis === "c" ? e.clientX : e.clientY, size: (axis === "c" ? l.cols : l.rows)[i], key: `drag${e.timeStamp}` });
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (drag?.axis !== axis || drag.i !== i) return;
      onSize(axis, i, drag.size + ((axis === "c" ? e.clientX : e.clientY) - drag.from) / px, drag.key);
    },
    onPointerUp: () => (setDrag(null), onDragEnd()),
    onPointerCancel: () => (setDrag(null), onDragEnd()),
    ...(drag?.axis === axis && drag.i === i ? { "data-tahne": "" } : {}),
  });
  const mm = (n: number) => String(Math.round(n * 10) / 10).replace(".", tr(","));
  return (
    <div className={css.nahled}>
      <div ref={box} className={css.rolovani} data-tl-stage>
        <div className={css.plocha} style={{ width: W * px, height: H * px }}>
          <div className={css.kresba} aria-hidden dangerouslySetInnerHTML={{ __html: svg }} />
          {l.cols.map((w, i) => (
            <div key={`c${i}`} className={css.hlava} style={{ left: X(i), width: w * px, top: -26, height: 24 }}>
              {w * px > 58 ? `${colName(i)} · ${mm(w)}` : w * px > 16 ? colName(i) : ""}
            </div>
          ))}
          {l.rows.map((h, i) => (
            <div key={`r${i}`} className={css.hlava} style={{ top: Y(i), height: h * px, left: -29, width: 27, flexDirection: "column", lineHeight: 1.1 }}>
              {h * px > 13 ? <span>{i + 1}</span> : null}
              {h * px > 34 ? <span style={{ fontSize: 9.5 }}>{mm(h)}</span> : null}
            </div>
          ))}
          {l.cells.map((c) => {
            const b = boxOf(l, c);
            const on = c.r >= area.r0 && c.r <= area.r1 && c.c >= area.c0 && c.c <= area.c1;
            const name = `${cellName(c)}: ${dataLabel(c.k, c.text)}`;
            return (
              <button
                key={cellName(c)}
                type="button"
                data-tl-cell={cellName(c)}
                aria-label={name}
                title={name}
                aria-pressed={on}
                className={cn(css.policko, !c.k && css.prazdne, on && css.vybrane)}
                style={{ left: b.x * px, top: b.y * px, width: b.w * px, height: b.h * px }}
                onPointerDown={(e) => {
                  if (e.pointerType !== "mouse" || e.button) return;
                  picking.current = { x: e.clientX, y: e.clientY };
                  onPick(c.r, c.c, e.shiftKey);
                }}
                onPointerEnter={(e) => picking.current && Math.hypot(e.clientX - picking.current.x, e.clientY - picking.current.y) > 4 && onPick(c.r, c.c, true)}
                onClick={(e) => (e.nativeEvent as PointerEvent).pointerType !== "mouse" && onPick(c.r, c.c, e.shiftKey)}
              />
            );
          })}
          {l.cols.map((_, i) => (
            <span key={`x${i}`} role="separator" aria-orientation="vertical" aria-label={tr("Hranice sloupce {0}", colName(i))} data-tl-grip={`c${i + 1}`} className={cn(css.uchyt, css.uchytX)} style={{ left: X(i + 1) }} {...grip("c", i)} />
          ))}
          {l.rows.map((_, i) => (
            <span key={`y${i}`} role="separator" aria-orientation="horizontal" aria-label={tr("Hranice řádku {0}", i + 1)} data-tl-grip={`r${i + 1}`} className={cn(css.uchyt, css.uchytY)} style={{ top: Y(i + 1) }} {...grip("r", i)} />
          ))}
          {l.cols.map((_, i) => parts(l, "c", i + 1).map(([a, b]) => <span key={`v${i},${a}`} aria-hidden data-tl-edge={`v${i + 1},${a}`} className={cn(css.hranice, css.svisle)} style={{ left: X(i + 1), top: Y(a) + 3, height: Y(b) - Y(a) - 6 }} {...grip("c", i)} />))}
          {l.rows.map((_, i) => parts(l, "r", i + 1).map(([a, b]) => <span key={`h${i},${a}`} aria-hidden data-tl-edge={`h${i + 1},${a}`} className={cn(css.hranice, css.vodorovne)} style={{ top: Y(i + 1), left: X(a) + 3, width: X(b) - X(a) - 6 }} {...grip("r", i)} />))}
        </div>
      </div>
      <div className={css.lista} style={{ marginTop: 6 }}>
        <button type="button" data-tl-zoom="out" disabled={zoom <= 0.5} onClick={() => setZoom(zoom / 1.25)} aria-label={tr("Oddálit náhled")}>
          −
        </button>
        <button type="button" data-tl-zoom="in" disabled={zoom >= 4} onClick={() => setZoom(zoom * 1.25)} aria-label={tr("Přiblížit náhled")}>
          +
        </button>
      </div>
    </div>
  );
}
