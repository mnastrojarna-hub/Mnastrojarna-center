/**
 * Vektorové PDF výkresu (jsPDF, MIT) s vloženým písmem Roboto (čeština).
 * Rozměr listu v mm, tloušťky a typy čar dle ISO 128, otočené texty.
 */
import { tr } from "./i18n";
import { parseDataUrl } from "./title-logo";
import { svgPdfPaths } from "./title-logo-svg";
import { hostFont } from "./host-assets";
import { LAYER_STYLE, polyArcOk, type DrawingResult, type PolyArc } from "./drawing";
import { fontSafe } from "./drawing-symbols";
import { TITLE_FONTS } from "./w28razitko/fonts";
import { noteBug, quiet } from "./w28hlaseni/quiet";

/** `extra` = písma vlastního razítka podle názvu souboru (vlna 28), jen když je list používá */
export type PdfFonts = { regular: ArrayBuffer; bold?: ArrayBuffer; extra?: Record<string, ArrayBuffer> };

let fontCache: Promise<PdfFonts> | null = null;

/** Načte písma z /fonts (prohlížeč). */
function loadFonts(): Promise<PdfFonts> {
  if (!fontCache) {
    const get = (u: string) => hostFont(u.slice("/fonts/".length)) ?? fetch(u).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(tr("Písmo se nenačetlo."))))); // písma od hostitele (CLI), jinak z webu
    fontCache = Promise.all([get("/fonts/Roboto-Regular.ttf"), get("/fonts/Roboto-Bold.ttf").catch((bug0) => quiet(bug0, "pdf.loadFonts", undefined))]).then(([regular, bold]) => ({ regular, bold }));
    fontCache.catch(() => (fontCache = null));
  }
  return fontCache;
}

/** písma vlastního razítka; nedostupné písmo nahradí Roboto */
async function ownFonts(pages: PdfPage[]): Promise<Record<string, ArrayBuffer>> {
  const need = new Set(pages.flatMap((p) => p.texts.flatMap((t) => (t.font ? [t.bold ? TITLE_FONTS[t.font].bold : TITLE_FONTS[t.font].regular] : []))));
  const out: Record<string, ArrayBuffer> = {};
  for (const n of need) {
    const b = await (hostFont(n) ?? fetch(`/fonts/${n}`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(tr("Písmo se nenačetlo.")))))).catch((e) => quiet(e, "pdf.ownFonts", undefined));
    if (b) out[n] = b;
  }
  return out;
}

function toBase64(buf: ArrayBuffer): string {
  const u = new Uint8Array(buf);
  if (typeof Buffer !== "undefined") return Buffer.from(u).toString("base64");
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

const DASH: Record<string, number[]> = {
  hidden: [3, 1.5],
  center: [12, 3, 1.5, 3],
  chain: [12, 3, 1.5, 3],
  cut: [12, 3, 1.5, 3],
};

const PT_PER_MM = 72 / 25.4;

/**
 * Oblouk jako kubické Bézierovy křivky (PDF nemá příkaz oblouku): úseky ≤ 45°, kontrolní body k = 4/3 · tan(Δ/4) · R –
 * radiální odchylka ≈ 4·10⁻⁶ · R (R250 na listu 1 : 2 = 0,0005 mm).
 */
export function arcBeziers(a: PolyArc): { start: [number, number]; curves: [number, number, number, number, number, number][] } {
  const n = Math.max(1, Math.ceil(Math.abs(a.da) / (Math.PI / 4)));
  const d = a.da / n;
  const k = (4 / 3) * Math.tan(d / 4) * a.r;
  const P = (t: number): [number, number] => [a.c[0] + a.r * Math.cos(t), a.c[1] + a.r * Math.sin(t)];
  const curves: [number, number, number, number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t0 = a.a0 + d * i;
    const t1 = t0 + d;
    const p0 = P(t0);
    const p1 = P(t1);
    curves.push([p0[0] - k * Math.sin(t0), p0[1] + k * Math.cos(t0), p1[0] + k * Math.sin(t1), p1[1] - k * Math.cos(t1), p1[0], p1[1]]);
  }
  return { start: P(a.a0), curves };
}

export async function drawingToPdf(d: Pick<DrawingResult, "sheet" | "polys" | "texts"> & { title?: string; info?: PdfInfo }, fonts?: PdfFonts): Promise<Blob> {
  return drawingsToPdf([d], d.title, fonts, d.info);
}

/** další údaje Info PDF: předmět a klíčová slova (revize modelu a výkresu – vlna 22, bod 20) */
export type PdfInfo = { subject?: string; keywords?: string };

type PdfPage = Pick<DrawingResult, "sheet" | "polys" | "texts">;
type JsPdf = InstanceType<typeof import("jspdf").jsPDF>;

/** Vícestránkové PDF – každý list výkresu jedna stránka ve svém formátu a orientaci (export „Všechny listy“). */
export async function drawingsToPdf(pages: PdfPage[], title?: string, fonts?: PdfFonts, info?: PdfInfo): Promise<Blob> {
  if (!pages.length) throw new Error(tr("Výkres nemá žádný list."));
  const { jsPDF } = await import("jspdf");
  const f = fonts ?? (await loadFonts());
  const fmt = (p: PdfPage) => ({ o: (p.sheet.w >= p.sheet.h ? "landscape" : "portrait") as "landscape" | "portrait", f: [Math.min(p.sheet.w, p.sheet.h), Math.max(p.sheet.w, p.sheet.h)] });
  const first = fmt(pages[0]);
  const pdf = new jsPDF({ orientation: first.o, unit: "mm", format: first.f, compress: true });
  pdf.setProperties({ title: title ?? tr("Výkres"), creator: "Mnástrojárna CAD", author: "Mnástrojárna s.r.o.", ...(info?.subject ? { subject: info.subject } : {}), ...(info?.keywords ? { keywords: info.keywords } : {}) });
  pdf.addFileToVFS("Roboto-Regular.ttf", toBase64(f.regular));
  pdf.addFont("Roboto-Regular.ttf", "Roboto", "normal");
  if (f.bold) {
    pdf.addFileToVFS("Roboto-Bold.ttf", toBase64(f.bold));
    pdf.addFont("Roboto-Bold.ttf", "Roboto", "bold");
  }
  const own = new Set<string>();
  for (const [n, b] of Object.entries(f.extra ?? (await ownFonts(pages)))) {
    pdf.addFileToVFS(n, toBase64(b));
    pdf.addFont(n, n.replace(/-.*/, ""), /-Bold/.test(n) ? "bold" : "normal");
    own.add(n);
  }
  pages.forEach((d, i) => {
    if (i) {
      const x = fmt(d);
      pdf.addPage(x.f, x.o);
    }
    drawPage(pdf, d, f, own);
  });
  return new Blob([pdf.output("arraybuffer")], { type: "application/pdf" });
}

/**
 * Znaky, které písmo PDF (Roboto) má – stejná tabulka znaků jsPDF jako `drawPage`. Kontrola výstupu zpětným čtením (R19,
 * cad/drawing-outcheck.ts) z ní ví, které znaky PDF kreslí čarami (`fontSafe`) – jinak by je hledala jako text.
 */
export async function pdfCoverage(fonts?: PdfFonts): Promise<(ch: string) => boolean> {
  const { jsPDF } = await import("jspdf");
  const f = fonts ?? (await loadFonts());
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  pdf.addFileToVFS("Roboto-Regular.ttf", toBase64(f.regular));
  pdf.addFont("Roboto-Regular.ttf", "Roboto", "normal");
  pdf.setFont("Roboto", "normal");
  const codeMap = (pdf.getFont() as unknown as { metadata?: { cmap?: { unicode?: { codeMap?: Record<number, number> } } } }).metadata?.cmap?.unicode?.codeMap;
  return codeMap ? (ch) => !!codeMap[ch.codePointAt(0)!] : () => true;
}

/** Jedna stránka: čáry a plošky po vrstvách (ISO 128), texty Roboto. */
function drawPage(pdf: JsPdf, page: PdfPage, f: PdfFonts, own: ReadonlySet<string>) {
  pdf.setFont("Roboto", "normal");
  // znaky, které Roboto nemá (⌴ v tabulce děr, trojúhelník svaru v poznámce …), by jsPDF tiše vypustil → čáry / ⚠ (Q-B05, B04)
  const codeMap = (pdf.getFont() as unknown as { metadata?: { cmap?: { unicode?: { codeMap?: Record<number, number> } } } }).metadata?.cmap?.unicode?.codeMap;
  const d = codeMap ? fontSafe(page, (ch) => !!codeMap[ch.codePointAt(0)!]) : page;
  pdf.setLineCap("round");
  pdf.setLineJoin("round");

  for (const p of d.polys) {
    if (p.pts.length < 2) continue;
    if (p.img?.svg) {
      // logo SVG jako vektor (vlna 22, bod 22j): vyplněné tvary loga cestami PDF; nečitelné SVG → bitmapa níže
      try {
        const svg = new TextDecoder().decode(parseDataUrl(p.img.svg)?.bytes ?? new Uint8Array());
        const paths = svgPdfPaths(svg, p.img.x, p.img.y, p.img.w, p.img.h);
        if (paths.length) {
          for (const sh of paths) {
            const c = sh.fill;
            pdf.setFillColor(parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16));
            for (const pl of sh.polys) {
              if (pl.length < 3) continue;
              pdf.moveTo(pl[0][0], pl[0][1]);
              for (let i = 1; i < pl.length; i++) pdf.lineTo(pl[i][0], pl[i][1]);
              pdf.close();
            }
            if (sh.rule === "evenodd") pdf.fillEvenOdd();
            else pdf.fill();
          }
          continue;
        }
      } catch (bug0) {
        noteBug(bug0, "pdf.drawPage");
        /* bitmapa níže */
      }
    }
    if (p.img) {
      // logo razítka jako bitmapa (PNG / JPEG); nečitelný obrázek → jen rámeček
      try {
        const kind = /^data:image\/jpe?g/i.test(p.img.src) ? "JPEG" : "PNG";
        pdf.addImage(p.img.src, kind, p.img.x, p.img.y, p.img.w, p.img.h, undefined, "FAST");
        continue;
      } catch (bug0) {
        noteBug(bug0, "pdf.drawPage.2");
        /* rámeček níže */
      }
    }
    const st = LAYER_STYLE[p.layer];
    const gray = st.color === "#111" ? 17 : st.color === "#222" ? 34 : 51;
    if (p.fill) {
      if (p.color) pdf.setFillColor(p.color);
      else pdf.setFillColor(gray, gray, gray);
      // celý polygon, ne jen první tři body: moduly QR (obdélníky, drawing-qr.ts) jinak vyjdou jako trojúhelníky
      // a telefon / tiskárna kód nepřečte (vlna 25 kolo 7, N1); šipky (3 body) se kreslí stejně jako dřív
      if (p.pts.length < 3) continue;
      pdf.moveTo(p.pts[0][0], p.pts[0][1]);
      for (let i = 1; i < p.pts.length; i++) pdf.lineTo(p.pts[i][0], p.pts[i][1]);
      pdf.close();
      pdf.fill();
      continue;
    }
    pdf.setDrawColor(gray, gray, gray);
    pdf.setLineWidth(p.width ?? st.w);
    const dash = p.width == null ? DASH[p.layer] : undefined;
    pdf.setLineDashPattern(dash ?? [], 0);
    const arc = polyArcOk(p);
    if (arc) {
      // přesný oblouk (K5 – A3): Bézierovy křivky po ≤ 45° (odchylka < 0,00001 × R), ne lomená čára
      const bz = arcBeziers(arc);
      pdf.moveTo(bz.start[0], bz.start[1]);
      for (const c of bz.curves) pdf.curveTo(c[0], c[1], c[2], c[3], c[4], c[5]);
      pdf.stroke();
      continue;
    }
    pdf.moveTo(p.pts[0][0], p.pts[0][1]);
    for (let i = 1; i < p.pts.length; i++) pdf.lineTo(p.pts[i][0], p.pts[i][1]);
    pdf.stroke();
  }
  pdf.setLineDashPattern([], 0);

  for (const t of d.texts) {
    const face = t.font ? TITLE_FONTS[t.font][t.bold ? "bold" : "regular"] : "";
    if (own.has(face)) pdf.setFont(face.replace(/-.*/, ""), t.bold ? "bold" : "normal");
    else pdf.setFont("Roboto", t.bold && f.bold ? "bold" : "normal");
    pdf.setFontSize(t.size * PT_PER_MM);
    if (t.color) pdf.setTextColor(t.color);
    else if (t.brand) pdf.setTextColor(224, 57, 48);
    else pdf.setTextColor(17, 17, 17);
    const rot = ((t.rotate ?? 0) * Math.PI) / 180;
    const tw = pdf.getTextWidth(t.s);
    const shift = t.anchor === "middle" ? -tw / 2 : t.anchor === "end" ? -tw : 0;
    // SVG: rotace po směru hodinových ručiček (y dolů); jsPDF: úhel proti směru
    const x = t.x + shift * Math.cos(rot);
    const y = t.y + shift * Math.sin(rot);
    pdf.text(t.s, x, y, { angle: -(t.rotate ?? 0), baseline: "alphabetic" });
  }
}
