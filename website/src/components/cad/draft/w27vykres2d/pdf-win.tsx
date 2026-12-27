"use client";
/** Okno PDF 2D výkresu (DD27-06): náhled listu, papír, orientace, normalizované měřítko, celý výkres / oknem / listy. */
import { useEffect, useMemo, useRef, useState } from "react";
import { tr } from "@/cad/i18n";
import type { DraftModel, Vec2 } from "@/cad/draft/model";
import { plotPages, type PlotRequest } from "@/cad/draft/layout/cmd-plot";
import { drawPage } from "@/cad/draft/layout/raster";
import { layoutsOf } from "@/cad/draft/layout/sheets";
import { ISO_SCALES, pickSheet, plotSize, scaleLabel } from "@/cad/draft/w27vykres2d/sheet";
import { shopNumber } from "@/cad/draft/w27vykres2d/measure";
import { cn } from "@/lib/cn";
import { Choices, Win2D, WIN_LABEL, WIN_OK, WIN_WARN } from "./win2d";

type Fmt = "pdf" | "svg" | "png";

export function PdfWin({ model, name, current, window: win, onWindow, onRun, onClose }: { model: DraftModel; name: string; /** otevřený list, null = model */ current: string | null; window: [Vec2, Vec2] | null; onWindow: () => void; onRun: (line: string) => Promise<{ ok: boolean; text: string }>; onClose: () => void }) {
  const layouts = useMemo(() => layoutsOf(model).filter((l) => l.entities.length), [model]);
  const [area, setArea] = useState<string>(win ? "window" : (current ?? "model"));
  const [size, setSize] = useState<string | null>(null);
  const [land, setLand] = useState<boolean | null>(null);
  const [scale, setScale] = useState<string>("auto");
  const [style, setStyle] = useState<"mono" | "color" | "ctb">(model.ctb ? "ctb" : "mono");
  const [fmt, setFmt] = useState<Fmt>("pdf");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const isLayout = area !== "model" && area !== "window";
  const w = area === "window" ? (win ?? undefined) : undefined;
  const pick = useMemo(() => (isLayout ? null : pickSheet(model, { ...(size ? { size } : {}), ...(land !== null ? { landscape: land } : {}), ...(w ? { window: w } : {}) })), [model, size, land, w, isLayout]);
  const ratio = pick ? (scale === "auto" ? pick.ratio : Number(scale)) : null;
  const req: PlotRequest = useMemo(
    () => ({ format: fmt, style, target: isLayout ? { kind: "layout", id: area } : { kind: "model" }, explicitModel: !isLayout, ...(pick ? { size: pick.size, landscape: pick.landscape, ratio: ratio! } : {}), ...(w ? { window: w } : {}) }),
    [fmt, style, isLayout, area, pick, ratio, w],
  );
  const page = useMemo(() => {
    try {
      return { p: plotPages(model, req)[0] };
    } catch (e) {
      return { err: (e as Error).message };
    }
  }, [model, req]);
  useEffect(() => setMsg(null), [req, model]);
  useEffect(() => {
    const el = box.current;
    const c = cv.current;
    if (!el || !c || !("p" in page)) return;
    const p = page.p!;
    const draw = () => {
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      const [W, H] = [el.clientWidth - 24, el.clientHeight - 24];
      if (W < 20 || H < 20) return;
      const k = Math.min(W / p.w, H / p.h);
      c.width = Math.round(p.w * k * dpr);
      c.height = Math.round(p.h * k * dpr);
      c.style.width = `${p.w * k}px`;
      c.style.height = `${p.h * k}px`;
      const g = c.getContext("2d");
      if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawPage(g, p, k);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    return () => ro.disconnect();
  }, [page]);
  const sz = plotSize(model, w);
  const p = "p" in page ? page.p : null;
  const line = () => {
    const q = (s: string) => `"${s.replace(/["„“”]/g, "")}"`;
    const a = ["tisk"];
    if (isLayout) a.push("rozvržení", q(layouts.find((l) => l.id === area)?.name ?? area));
    else if (w) a.push("okno", `${w[0][0]},${w[0][1]}`, `${w[1][0]},${w[1][1]}`);
    else a.push("model");
    a.push(fmt);
    if (pick) a.push(pick.size, pick.landscape ? "na-šířku" : "na-výšku", "měřítko", ratio! >= 1 ? `${ratio}:1` : `1:${+(1 / ratio!).toFixed(6)}`);
    a.push(style === "ctb" ? "ctb" : style === "mono" ? "mono" : "barevně", "název", q(name));
    return a.join(" ");
  };
  const go = async () => {
    setBusy(true);
    try {
      setMsg(await onRun(line()));
    } finally {
      setBusy(false);
    }
  };
  const label = fmt.toUpperCase();
  return (
    <Win2D
      id="pdf"
      wide
      title={tr("PDF výkresu {0}", name)}
      icon="pdf2d"
      onClose={onClose}
      footer={
        <>
          <span className="min-w-0 flex-1 basis-full text-[13px] sm:basis-0" data-pdf-info>
            {p && (
              <>
                <b>
                  {isLayout ? p.name : `${pick!.size} ${pick!.landscape ? tr("na šířku") : tr("na výšku")}`} · {p.ratio.replace(".", ",")}
                </b>
                <span className="text-[#5a5859]">
                  {" "}
                  · {tr("papír {0} × {1} mm", shopNumber(p.w, 0), shopNumber(p.h, 0))}
                  {!isLayout && sz ? ` · ${tr("výkres {0} × {1} mm", shopNumber(sz[0], 1), shopNumber(sz[1], 1))}` : ""}
                </span>
              </>
            )}
          </span>
          <button type="button" className={cn(WIN_OK, "sm:max-w-[240px]")} disabled={busy || !p} onClick={() => void go()} data-pdf-save>
            {busy ? tr("Připravuji…") : tr("Uložit {0}", label)}
          </button>
          {msg && (
            <p role="status" data-pdf-done={msg.ok ? "ok" : "bad"} className={cn("basis-full rounded-lg px-2.5 py-1.5 text-[13px]", msg.ok ? "bg-[#ecfdf3] text-[#14532d]" : "bg-[#fef2f2] text-[#b91c1c]")}>
              {msg.text}
            </p>
          )}
        </>
      }
    >
      <div className="flex h-full min-h-0 flex-col gap-3 sm:flex-row">
        <div ref={box} className="grid min-h-[220px] flex-1 place-items-center overflow-hidden rounded-lg bg-[#c9c5c6] p-3 max-sm:h-[38vh] max-sm:flex-none" data-pdf-preview>
          {p ? <canvas ref={cv} className="shadow-lg" /> : <p className="text-[#b91c1c]">{"err" in page ? page.err : ""}</p>}
        </div>
        <div className="shrink-0 sm:w-[290px] sm:overflow-auto sm:pr-1">
          <span className={WIN_LABEL}>{tr("Co")}</span>
          <Choices
            attr="area"
            value={area}
            onPick={(v) => (v === "window" ? onWindow() : setArea(v))}
            items={[{ id: "model", label: tr("Celý výkres") }, { id: "window", label: tr("Vybrat oknem"), sub: win ? tr("vybráno, změnit") : undefined }, ...layouts.map((l) => ({ id: l.id, label: l.name, sub: tr("list z výkresu") }))]}
          />
          {!isLayout && pick && (
            <>
              <span className={WIN_LABEL}>{tr("Papír")}</span>
              <Choices small attr="size" value={pick.size} onPick={(v) => setSize(v)} items={["A4", "A3", "A2", "A1", "A0"].map((s) => ({ id: s, label: s }))} />
              <span className={WIN_LABEL}>{tr("Otočení listu")}</span>
              <Choices
                attr="orient"
                value={pick.landscape ? "land" : "port"}
                onPick={(v) => setLand(v === "land")}
                items={[
                  { id: "land", label: tr("Na šířku"), pic: <span className="h-4 w-6 border-2 border-current" /> },
                  { id: "port", label: tr("Na výšku"), pic: <span className="h-6 w-4 border-2 border-current" /> },
                ]}
              />
              <label className={WIN_LABEL} htmlFor="pdf-scale">
                {tr("Měřítko na papíru")}
              </label>
              <select id="pdf-scale" data-pdf-scale value={scale} onChange={(e) => setScale(e.target.value)} className="h-11 w-full rounded-lg border border-[#8a8788] bg-white px-2 text-[14px]">
                <option value="auto">{tr("{0} (vejde se na list)", scaleLabel(pick.ratio))}</option>
                {ISO_SCALES.map((s) => (
                  <option key={s} value={String(s)}>
                    {scaleLabel(s)}
                  </option>
                ))}
              </select>
              {pick.frame && scale === "auto" && <p className="mt-1.5 text-[12.5px] leading-snug text-[#5a5859]">{tr("Ve výkresu je nakreslený rámeček {0}, list se mu přizpůsobil.", pick.size)}</p>}
              {!!p?.outside && (
                <p className={cn(WIN_WARN, "mt-2")} data-pdf-outside>
                  {tr("Na list se nevejde {0} objektů. Zvolte menší měřítko nebo větší papír.", p.outside)}
                </p>
              )}
            </>
          )}
          <span className={WIN_LABEL}>{tr("Barvy")}</span>
          <Choices attr="style" value={style} onPick={setStyle} items={[{ id: "mono", label: tr("Černě"), sub: tr("nejlíp čitelné") }, { id: "color", label: tr("Barevně") }, ...(model.ctb ? [{ id: "ctb" as const, label: tr("Podle tabulky"), sub: model.ctb.name }] : [])]} />
          <span className={WIN_LABEL}>{tr("Soubor")}</span>
          <Choices small attr="fmt" value={fmt} onPick={setFmt} items={[{ id: "pdf", label: "PDF" }, { id: "png", label: "PNG" }, { id: "svg", label: "SVG" }]} />
        </div>
      </div>
    </Win2D>
  );
}
