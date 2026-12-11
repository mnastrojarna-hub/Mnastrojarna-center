/**
 * Výstupy předání (vlna 25 a15b, A21): `předat [pdf] [step] [odkaz] ["zpráva"]` vytvoří po protokolu předání zvolené
 * výstupy stávajícími příkazy (`výkres export pdf`, `export step`, `sdílet výkres úložiště`) a vypíše je v protokolu.
 *
 *  - BLOKOVÁNO = žádné výstupy (výsledek se neodevzdává);
 *  - odkaz jen s úložištěm krátkých odkazů (CLI `--share-store` místní adresa, prohlížeč) – bez něj se nevytvoří ani dlouhý
 *    odkaz (ochrana sdílení CLI ze zdrojového stromu), protokol to řekne;
 *  - stav K POTVRZENÍ jde s odkazem dál: stránka odkazu ho ukáže v pruhu, QR na listu v popisku.
 */
import { tr } from "./i18n";

export type DeliverOut = { pdf?: true; step?: true; link?: true };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const PDF_W = new Set(["pdf"]);
const STEP_W = new Set(["step", "stp"]);
const LINK_W = new Set(["odkaz", "link", "sdilet", "share", "teilen"]);
const FILLER_W = new Set(["export", "s", "a", "and", "und", "mit", "with"]);

/** slova za `předat` (bez zprávy v uvozovkách) → výstupy; neznámé slovo = null */
export function parseDeliverOut(words: readonly string[]): DeliverOut | null {
  const o: DeliverOut = {};
  for (const w0 of words) {
    for (const w of fold(w0).split(/[,+]/).filter(Boolean)) {
      if (PDF_W.has(w)) o.pdf = true;
      else if (STEP_W.has(w)) o.step = true;
      else if (LINK_W.has(w)) o.link = true;
      else if (!FILLER_W.has(w)) return null;
    }
  }
  return o;
}

type Sub = (text: string) => Promise<{ ok: boolean; texts: string[]; errors: string[] }>;

/** vytvoří výstupy předání; vrací řádky protokolu „Výstupy předání“ a případný odkaz */
export async function deliverOutputs(o: DeliverOut, a: { state: string; part: boolean; sheets: boolean; store: boolean; sub: Sub; lastUrl: () => string | null; prev?: { url: string; stale: string | null } | null }): Promise<{ lines: string[]; url: string | null }> {
  if (!o.pdf && !o.step && !o.link) return { lines: [], url: null };
  if (a.state === "blokovano") return { lines: [tr("Výstupy předání: nevytvořeny – předání BLOKOVÁNO (oprav otevřené body a předat znovu)")], url: null };
  const out: string[] = [];
  const file = (texts: string[], re: RegExp) => texts.map((t) => re.exec(t)?.[1]).find(Boolean);
  if (o.pdf) {
    if (!a.sheets) out.push(tr("PDF: nevytvořeno – dokument nemá výkres (výkres z modelu)"));
    else {
      const r = await a.sub("výkres export pdf");
      const f = file(r.texts, /PDF:\s*([^·]+?\.pdf)\s*(?:·|$)/i);
      out.push(r.ok && f ? tr("PDF: {0}", f) : tr("PDF: odmítnuto – {0}", r.errors[0] ?? tr("viz protokol výše")));
    }
  }
  if (o.step) {
    if (!a.part) out.push(tr("STEP: nevytvořeno – jen díl nebo sestava s modelem"));
    else {
      const r = await a.sub("export step");
      const f = file(r.texts, /STEP:\s*([^·]+?\.(?:step|stp))\s*(?:·|$)/i);
      out.push(r.ok && f ? tr("STEP: {0}", f) : tr("STEP: odmítnuto – {0}", r.errors[0] ?? tr("viz protokol výše")));
    }
  }
  let url: string | null = null;
  if (o.link) {
    if (!a.store) out.push(tr("Odkaz: nevytvořen – předat odkaz potřebuje úložiště krátkých odkazů (CLI --share-store s místní adresou, nebo prohlížeč); dlouhý odkaz se při předání nevytváří"));
    else {
      const r = await a.sub(a.sheets ? "sdílet výkres úložiště" : "sdílet úložiště");
      url = r.ok ? a.lastUrl() : null;
      out.push(url ? tr("Odkaz: {0}", url) : tr("Odkaz: nevytvořen – {0}", r.errors[0] ?? tr("viz protokol výše")));
    }
  }
  else if (a.prev) {
    // odkaz z dřívějšího `sdílet` téhož dokumentu: aktuální = výstup předání; starší stav = varování v protokolu (R20)
    out.push(a.prev.stale ? tr("Odkaz: {0} ukazuje starší stav – nepředávat; nový: předat odkaz", a.prev.url) : tr("Odkaz: {0} (sdílený dříve, odpovídá dokumentu)", a.prev.url));
  }
  return { lines: [tr("Výstupy předání ({0}):", out.length), ...out.map((x) => `  ${x}`)], url };
}
