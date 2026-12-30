/**
 * Stejný průměr s různým uložením (vlna 28, AG28-02): u hřídele Ø20 k6 – Ø28 – Ø20 h6 platí každé uložení jen pro svůj úsek.
 * Společná kóta „2× Ø20“ by unesla jen jedno, takže úseky s různým předpisem se kótují a kontrolují každý zvlášť.
 */
import type { CadDoc } from "../types";

type Cyl = { face: number; r: number; ext: boolean };

/** uložení předepsané v modelu přímo této válcové ploše (značka z jiné revize modelu neplatí) */
export function faceFit(doc: Pick<CadDoc, "functional">, c: Cyl, rev?: string): string | undefined {
  return doc.functional?.find((m) => m.kind === "functional" && m.tol && m.geom?.t === "cyl" && Math.abs(m.geom.r - c.r) < 0.01 && m.face?.index === c.face && !(m.rev && rev && m.rev !== rev))?.tol;
}

/** vnější válce rozdělené podle předepsaného uložení; jediná skupina = společná kóta stačí */
export function byFit<T extends Cyl>(doc: Pick<CadDoc, "functional">, cyls: readonly T[], rev?: string): { fit?: string; cyls: T[] }[] {
  const out: { fit?: string; cyls: T[] }[] = [];
  for (const c of cyls) {
    const fit = c.ext ? faceFit(doc, c, rev) : undefined;
    const g = out.find((x) => x.fit === fit);
    if (g) g.cyls.push(c);
    else out.push({ ...(fit ? { fit } : {}), cyls: [c] });
  }
  return out;
}

/** klíč vygenerované kóty úseku, který má jiné uložení než první úsek téhož Ø – není to opakovaný rozměr */
export const OWN_FIT = "!";
export const ownFitKey = (key: string | undefined): string => (key?.startsWith("dia:") && key.endsWith(OWN_FIT) ? key : "");
