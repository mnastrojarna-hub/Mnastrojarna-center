/**
 * Vlna 25 kolo 13 (stopa msg4, cizí agent kola 12 nález 8): `mncad end` v KOPII projektu zavřel dokumenty v PŮVODNÍ
 * složce – značka zakázky `.mncad-zakazka.json` nese absolutní cesty výstupní složky a dokumentu, takže kopie značky
 * ukazovala do originálu (uzavřela tam zakázku v dokumentech a smazala zálohu značky).
 *
 * Pravidlo: **zakázka a relace se váže na složku se značkou, ne na id ani na zapsanou absolutní cestu.**
 *  - Nová značka nese `home` = složka, do které byla zapsána. Leží-li značka jinde (kopie, přesun), cesty `out` a `file`
 *    se přepočítají relativně k nové složce (`<home>/mncad-out` → `<cwd>/mncad-out`).
 *  - Starší značka bez `home`: leží-li `out` mimo složku značky, hledá se tatáž relativní cesta (nejkratší konec cesty,
 *    který ve složce značky existuje). Nenajde-li se, značka je `foreign` – nic mimo složku se nemění.
 * Napojení: cli/job-marker.ts `readJobMarker` / `writeJobMarker` (jeden řádek) – platí pro `mncad end`, zálohu značky,
 * navázání MCP i kontrolu hlášení.
 */
import fs from "node:fs";
import path from "node:path";

type Paths = { out: string; file: string; home?: string };

const inside = (dir: string, p: string): boolean => {
  const r = path.relative(dir, p);
  return r === "" || (!!r && !r.startsWith("..") && !path.isAbsolute(r));
};

/** původní složka staré značky bez `home`: nejkratší konec cesty `out`, který ve složce `root` existuje */
function guessHome(root: string, out: string): string | null {
  const parts = path.resolve(out).split(path.sep).filter(Boolean);
  for (let k = 1; k < parts.length; k++) {
    const tail = parts.slice(parts.length - k);
    if (fs.existsSync(path.join(root, ...tail))) return path.resolve(out, ...tail.map(() => ".."));
  }
  return null;
}

/**
 * Cesty značky vztažené ke složce `cwd`, kde značka leží. `moved` = značka pochází z jiné složky (cesty přepočteny),
 * `foreign` = výstupní složka leží mimo a přepočítat ji nejde (nic mimo složku se nemění).
 */
export function markerPaths<T extends Paths>(cwd: string, m: T): T & { moved?: true; foreign?: true } {
  const root = path.resolve(cwd);
  if (!m.out) return m;
  const out = path.resolve(root, m.out);
  const home = m.home ? path.resolve(m.home) : inside(root, out) ? root : guessHome(root, out);
  if (home === root) return m;
  if (!home || !inside(home, out)) return { ...m, foreign: true };
  const map = (p: string) => (p && inside(home, path.resolve(root, p)) ? path.join(root, path.relative(home, path.resolve(root, p))) : p);
  return { ...m, out: map(m.out), file: map(m.file), home: root, moved: true };
}
