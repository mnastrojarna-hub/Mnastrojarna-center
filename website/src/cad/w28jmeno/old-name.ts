/**
 * Program se do 28. 12. 2026 jmenoval MNCAD. Co lidé a agenti mají uložené pod starým jménem, musí dál fungovat: soubory
 * `.mncad` a `.mncad-ws`, příkaz `export mncad`, proměnné prostředí `MNCAD_…`. Nové výstupy mají vždy nové jméno.
 */
const OLD: Record<string, string> = { mncad: "mcad", "mncad-ws": "mcad-ws" };

/** přípona nebo název formátu: staré jméno převede na nové */
export const ownExt = (ext: string): string => OLD[ext] ?? ext;

/** proměnné `MNCAD_…` platí i pod novým jménem; nastavená nová má přednost */
export function fillOldEnv(env: Record<string, string | undefined>): void {
  for (const [k, v] of Object.entries(env)) {
    if (!k.startsWith("MNCAD_") || v === undefined) continue;
    const now = `MCAD_${k.slice(6)}`;
    if (env[now] === undefined) env[now] = v;
  }
}
