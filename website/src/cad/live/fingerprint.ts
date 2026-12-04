/**
 * OTISK geometrie v živé relaci (vlna 24, kolo 5 – K13): po každém přepočtu pošle účastník do prchavé vrstvy otisk svého
 * výsledku (záložka, revize modelu `modelRev`, objem, počet ploch a hran). Mají-li dva účastníci tutéž záložku se stejnou
 * revizí modelu (= stejný dokument), musí se jim model spočítat stejně; jinak oběma ⚠ (jiná verze jádra, chyba přenosu,
 * rozbitá mezipaměť) – nikdo tak nevyrábí podle modelu, který kolega vidí jinak.
 */
export type LiveFp = {
  /** záložka pracovní plochy (sdílené id) */
  tab: string;
  /** revize modelu (`r·xxxxxx` z otisku dokumentu) */
  rev: string;
  /** objem [mm³] (7 platných číslic) */
  v: number;
  /** počet ploch / hran */
  f: number;
  e: number;
};
export type LiveFpMismatch = { id: string; name: string; tab: string; rev: string; mine: LiveFp; theirs: LiveFp };

/** otisk výsledku přepočtu; null = bez tělesa (nic k porovnání) */
export function makeFp(tab: string, rev: string, m: { volume: number; faces: number; edges: number } | null | undefined): LiveFp | null {
  if (!m || !Number.isFinite(m.volume) || !tab || !rev) return null;
  return { tab, rev, v: Number(m.volume.toPrecision(7)), f: m.faces | 0, e: m.edges | 0 };
}

/** liší se otisky téhož modelu? (jiná záložka nebo revize = jiný dokument → nesrovnává se) */
export function fpDiffers(a: LiveFp, b: LiveFp): boolean {
  if (a.tab !== b.tab || a.rev !== b.rev) return false;
  if (a.f !== b.f || a.e !== b.e) return true;
  const tol = Math.max(2e-6 * Math.max(Math.abs(a.v), Math.abs(b.v)), 1e-6);
  return Math.abs(a.v - b.v) > tol;
}

const isFp = (x: unknown): x is LiveFp => {
  const o = x as LiveFp | null;
  return !!o && typeof o === "object" && typeof o.tab === "string" && typeof o.rev === "string" && typeof o.v === "number" && typeof o.f === "number" && typeof o.e === "number";
};

/** s kým se můj otisk neshoduje (týž model, jiný výsledek) */
export function fpMismatches(mine: LiveFp | null | undefined, peers: readonly { id: string; name: string; me?: boolean; eph?: { fp?: unknown } }[]): LiveFpMismatch[] {
  if (!mine) return [];
  const out: LiveFpMismatch[] = [];
  for (const p of peers) {
    if (p.me) continue;
    const fp = p.eph?.fp;
    if (isFp(fp) && fpDiffers(mine, fp)) out.push({ id: p.id, name: p.name, tab: mine.tab, rev: mine.rev, mine, theirs: fp });
  }
  return out;
}
