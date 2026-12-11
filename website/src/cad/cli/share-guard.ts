/**
 * Vlna 25 a15: běh ze zdrojového stromu (`npm run mncad`, MNCAD_REPORT_CHECKOUT=1) ani test nesmí sdílet do skutečného
 * úložiště odkazů na mnastrojarna.cz – stejné pravidlo jako u automatického hlášení (zkoušky v repu nikdy neposílají na
 * produkci). Bez výslovného `--share-store` je úložiště vypnuté (`off`): `sdílet` vytvoří dlouhý odkaz s daty v adrese
 * (mode=link), nic se nikam neodešle. Vědomě sdílet: `--share-store <URL>` nebo `MNCAD_SHARE=1`.
 */
export function guardedShareStore(env: Record<string, string | undefined>, explicit: string | undefined): string | undefined {
  if (explicit !== undefined) return explicit;
  const want = (env.MNCAD_SHARE ?? "").trim().toLowerCase();
  if (["1", "on", "true", "yes", "zap", "ano"].includes(want)) return undefined;
  if (env.MNCAD_REPORT_CHECKOUT === "1" || env.NODE_ENV === "test" || env.VITEST || env.MNCAD_E2E) return "off";
  return undefined;
}
