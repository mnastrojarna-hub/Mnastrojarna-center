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

export type DeliverOut = { pdf?: true; step?: true; link?: true; /** BD28-08: předává se jen model, bez výkresu */ bare?: true };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const PDF_W = new Set(["pdf"]);
const STEP_W = new Set(["step", "stp"]);
const LINK_W = new Set(["odkaz", "link", "sdilet", "share", "teilen"]);
const BARE_W = new Set(["bez", "without", "ohne"]);
const DRAWING_W = new Set(["vykresu", "drawing", "zeichnung"]);
const FILLER_W = new Set(["export", "s", "a", "and", "und", "mit", "with"]);

/** slova za `předat` (bez zprávy v uvozovkách) → výstupy; neznámé slovo = null */
export function parseDeliverOut(words: readonly string[]): DeliverOut | null {
  const o: DeliverOut = {};
  const k = words.findIndex((w, i) => BARE_W.has(fold(w)) && DRAWING_W.has(fold(words[i + 1] ?? "")));
  if (k >= 0) {
    o.bare = true;
    words = [...words.slice(0, k), ...words.slice(k + 2)];
  }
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

type Sub = (text: string) => Promise<{ ok: boolean; texts: string[]; errors: string[]; codes?: string[] }>;

/**
 * vytvoří výstupy předání; vrací řádky protokolu „Výstupy předání“, odkaz a výsledek jeho ověření jako příjemce.
 *
 * Vlna 25 kolo 4 (A13 body 1–2): odkaz předání je JEDEN – platný dřívější odkaz téhož dokumentu (`sdílet výkres`, odpovídá
 * dokumentu, krátký) se použije znovu, nový se vytvoří jen bez něj; odkaz se hned ověří jako u příjemce (`odkaz ověřit` –
 * místní úložiště CLI `--share-store` / web) a hlavička J pak ukáže `link=verified`. QR na listu (`výkres qr`) vede na
 * tentýž odkaz: vede-li na jiný, převede se a PDF se přegeneruje (i bez `pdf` v příkazu) – příjemce PDF a příjemce
 * odkazu dostanou totéž.
 */
export async function deliverOutputs(
  o: DeliverOut,
  a: { state: string; part: boolean; sheets: boolean; store: boolean; sub: Sub; lastUrl: () => string | null; prev?: { url: string; stale: string | null; store?: boolean } | null; qr?: () => { url: string; kind: string } | null; /** vlna 25 kolo 7 (qr, N1): brána QR na listu před zápisem PDF / STEP – vrací otevřené body */ gate?: (verified: string | null) => Promise<string[]>; /** vlna 25 kolo 9 (msg): platnost nového odkazu = platnost zvolená dřív (`sdílet … dní N`, odkaz zakázky) */ days?: number | null },
): Promise<{ lines: string[]; url: string | null; linkOk: boolean | null; gated?: true; /** kolo 10 (msg2, V9-10): vyžádané výstupy, které nevznikly, s důvodem */ missing?: string[]; /** z `missing` jen PDF / STEP – ty předání blokují (odkaz ne) */ blocking?: string[] }> {
  if (!o.pdf && !o.step && !o.link) return { lines: [], url: null, linkOk: null };
  if (a.state === "blokovano") return { lines: [tr("Výstupy předání: nevytvořeny – předání BLOKOVÁNO (oprav otevřené body a předat znovu)")], url: null, linkOk: null };
  const file = (texts: string[], re: RegExp) => texts.map((t) => re.exec(t)?.[1]).find(Boolean);
  let url: string | null = null;
  let linkOk: boolean | null = null;
  let linkLine: string | null = null;
  if (o.link) {
    if (!a.store) linkLine = tr("Odkaz: nevytvořen – předat odkaz potřebuje úložiště krátkých odkazů (CLI --share-store s místní adresou, nebo prohlížeč); dlouhý odkaz se při předání nevytváří");
    else {
      const reuse = !!a.prev && !a.prev.stale && a.prev.store !== false;
      if (reuse) url = a.prev!.url;
      else {
        const r = await a.sub((a.sheets ? "sdílet výkres úložiště" : "sdílet úložiště") + (typeof a.days === "number" && a.days > 0 ? ` dní ${a.days}` : ""));
        url = r.ok ? a.lastUrl() : null;
        if (!url) linkLine = tr("Odkaz: nevytvořen – {0}", r.errors[0] ?? tr("viz protokol výše"));
      }
      if (url) {
        const v = await a.sub(`odkaz ověřit ${url}`);
        linkOk = v.ok && !(v.codes ?? []).some((c) => c === "share.stale" || c === "share.link-broken");
        linkLine = linkOk
          ? tr("Odkaz: {0} – ověřen jako příjemce{1}", url, reuse ? tr(" (sdílený dříve v tomto běhu, odpovídá dokumentu – nový se nevytvářel)") : "")
          : tr("Odkaz: {0} – NEOVĚŘEN jako příjemce ({1}) – nepředávat", url, v.errors[0] ?? ((v.codes ?? []).join(", ") || "-"));
      }
    }
  } else if (a.prev) {
    // odkaz z dřívějšího `sdílet` téhož dokumentu: aktuální = výstup předání; starší stav = varování v protokolu (R20)
    linkLine = a.prev.stale ? tr("Odkaz: {0} ukazuje starší stav – nepředávat; nový: předat odkaz", a.prev.url) : tr("Odkaz: {0} (sdílený dříve, odpovídá dokumentu)", a.prev.url);
  }
  // QR na listu = odkaz předání (jinak by příjemce PDF a příjemce odkazu dostali dva různé odkazy)
  let qrLine: string | null = null;
  let qrChanged = false;
  const q = url && linkOk ? (a.qr?.() ?? null) : null;
  if (q && q.kind !== "file" && q.url !== url) {
    const r = await a.sub(`výkres qr odkaz "${url}"`);
    qrChanged = r.ok;
    if (r.ok) qrLine = tr("QR na listu: převeden z {0} na odkaz předání", q.url);
    else {
      linkOk = false;
      qrLine = tr("QR na listu vede na {0}, ne na odkaz předání – {1}", q.url, r.errors[0] ?? tr("viz protokol výše"));
    }
  }
  // vlna 25 kolo 7 (qr, N1 + nález T05): předání, které tu skončí BLOKOVÁNO (odkaz se neověřil / QR na listu neověřen),
  // nezapíše PDF ani STEP – BLOKOVÁNO = žádné předávací výstupy, jen důvod v protokolu
  const stop = linkOk === false ? [] : ((await a.gate?.(url && linkOk ? url : null)) ?? []);
  if (linkOk === false || stop.length) {
    const why = [linkLine, qrLine].filter((x): x is string => !!x);
    return { lines: [tr("Výstupy předání: nevytvořeny – předání BLOKOVÁNO (oprav otevřené body a předat znovu)"), ...why.map((x) => `  ${x}`)], url, linkOk, ...(stop.length ? { gated: true as const } : {}) };
  }
  const out: string[] = [];
  const missing: string[] = [];
  if (o.pdf || qrChanged) {
    if (!a.sheets) missing.push(tr("PDF: nevytvořeno – dokument nemá výkres (výkres z modelu)"));
    else {
      const r = await a.sub("výkres export pdf");
      const f = file(r.texts, /PDF:\s*([^·]+?\.pdf)\s*(?:·|$)/i);
      if (r.ok && f) out.push(o.pdf ? tr("PDF: {0}", f) : tr("PDF: {0} (přegenerováno – QR vede na odkaz předání)", f));
      else missing.push(tr("PDF: odmítnuto – {0}", r.errors[0] ?? tr("viz protokol výše")));
    }
  }
  if (o.step) {
    if (!a.part) missing.push(tr("STEP: nevytvořeno – jen díl nebo sestava s modelem"));
    else {
      const r = await a.sub("export step");
      const f = file(r.texts, /STEP:\s*([^·]+?\.(?:step|stp))\s*(?:·|$)/i);
      if (r.ok && f) out.push(tr("STEP: {0}", f));
      else missing.push(tr("STEP: odmítnuto – {0}", r.errors[0] ?? tr("viz protokol výše")));
    }
  }
  const blocking = [...missing];
  if (linkLine) (o.link && !url ? missing : out).push(linkLine);
  if (qrLine) out.push(qrLine);
  // pořadí řádků jako dřív (PDF, STEP, odkaz); počet = vše vypsané
  const all = [...missing.filter((x) => /^PDF/.test(x)), ...out, ...missing.filter((x) => !/^PDF/.test(x))];
  return { lines: [tr("Výstupy předání ({0}):", all.length), ...all.map((x) => `  ${x}`)], url, linkOk, ...(missing.length ? { missing } : {}), ...(blocking.length ? { blocking } : {}) };
}
