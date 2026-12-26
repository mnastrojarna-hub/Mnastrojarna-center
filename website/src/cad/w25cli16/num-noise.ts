/**
 * Vlna 25 kolo 16 (CLI16-13): `export skript` psal šum plovoucí čárky (`12.000000000000002` z 10 + 2 v jádru).
 * Číslo, které se od svého zápisu na 12 platných číslic liší jen šumem (≤ 1e-12 relativně) a ten zápis má nejvýš 10
 * platných číslic (šum za krátkým číslem, ne dlouhé číslo jako 1/3), se zapíše zaokrouhlené –
 * přečtení zpět dá hodnotu v toleranci, kterou převodník skriptu i jádro berou jako shodnou (doc-script.ts `num`).
 */
export function denoise(v: number): number {
  if (!Number.isFinite(v) || v === 0) return v;
  const p = v.toPrecision(12);
  const r = Number(p);
  if (r === v || Math.abs(r - v) > 1e-12 * Math.max(1, Math.abs(v))) return v;
  // šum = zaokrouhlený zápis je výrazně kratší (12.000000000000002 → 12); skutečné hodnoty (1/3) zůstanou přesné
  const digits = p.replace(/e.*$/i, "").replace(/[-.]/g, "").replace(/^0+/, "").replace(/0+$/, "").length;
  return digits <= 10 ? r : v;
}

/** kopie hodnoty s čísly bez šumu (porovnání prvku zapsaného skriptem s původním – doc-script.ts canonFeature) */
export function denoiseDeep<T>(v: T): T {
  if (typeof v === "number") return denoise(v) as T;
  if (Array.isArray(v)) return v.map(denoiseDeep) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, denoiseDeep(x)])) as T;
  return v;
}
