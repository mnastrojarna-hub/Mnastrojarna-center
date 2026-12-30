/**
 * Vlna 28 (BD28-14): obecná tolerance ISO 2768 a drsnosti Ra ze zadání proti výkresu (nebo modelu, když výkres není). Dřív
 * zadání „ISO 2768-fH, Ra 1,6“ s razítkem „ISO 2768-mK, Ra 3,2“ prošlo jako HOTOVO.
 *  - jiná třída ISO 2768 v razítku = NESHODA,
 *  - třída nebo drsnost ze zadání nikde na výkrese = K POTVRZENÍ s příkazem.
 */
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import type { GeomFinding } from "../w25a21/brief-geom";

const CLASS = /ISO\s*2768(?:-1)?\s*[-–]?\s*([fmcv])\s*([HKL])?(?![\p{L}\d])/iu;
const classOf = (s: string) => {
  const m = CLASS.exec(s);
  return m ? { a: m[1].toLowerCase(), b: (m[2] ?? "").toUpperCase() } : null;
};
const RA = /(?<!\p{L})Ra\s*(\d+(?:[.,]\d+)?)/giu;
const raIn = (s: string) => [...s.matchAll(RA)].map((m) => Number(m[1].replace(",", ".")));
const fmt = (v: number) => String(v).replace(".", ",");

export function generalFindings(texts: readonly string[], doc: Pick<CadDoc, "drawings" | "functional" | "mbd">): GeomFinding[] {
  const out: GeomFinding[] = [];
  const sheets = doc.drawings ?? [];
  const g = doc.mbd?.general;
  const brief = texts.join("\n");
  const want = classOf(brief);
  if (want) {
    const name = `ISO 2768-${want.a}${want.b}`;
    const have = sheets.length ? sheets.map((s) => String((s.meta as Record<string, unknown> | undefined)?.tolerance ?? "")) : [g?.tol ?? ""];
    const bad = [...new Set(have.filter((t) => { const c = classOf(t); return !!c && (c.a !== want.a || (!!want.b && c.b !== want.b)); }))];
    if (bad.length) out.push({ kind: "mismatch", text: tr("obecná tolerance: zadání {0}, razítko {1} – výkres nepředepsané {0}", name, bad.join(", ")) });
    else if (!have.some((t) => classOf(t))) out.push({ kind: "added", text: tr("obecná tolerance {0} ze zadání na výkrese chybí – výkres nepředepsané {0}", name) });
  }
  const ras = [...new Set(raIn(brief))];
  if (ras.length) {
    const have = raIn(JSON.stringify([sheets.map((s) => [s.meta, s.annotations]), doc.functional, g]).replace(/"(?:ra|value|roughness)":"?(?=\d)/giu, "Ra "));
    for (const v of ras) if (!have.some((x) => Math.abs(x - v) < 1e-9)) out.push({ kind: "added", text: tr("drsnost Ra {0} ze zadání na výkrese chybí – výkres drsnost Ra {0} (celý díl), nebo výkres značka drsnost Ra {0} na plochu", fmt(v)) });
  }
  return out;
}
