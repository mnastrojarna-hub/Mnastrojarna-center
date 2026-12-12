/**
 * Vlna 25 kolo 6 (stopa replay): místní web pro testy sdílení (php -S nad kopií public/cad/share) dostane i stránky, které
 * otevře příjemce odkazu – `/s` (krátký odkaz `/s#KÓD`, na webu přesměrování na /cad) a `/cad` (`/cad#q=…`). Bez nich
 * `odkaz ověřit` správně hlásí ✗ (w25replay/link-page.ts).
 */
import fs from "node:fs";
import path from "node:path";

const PAGE = '<!doctype html><meta charset="utf-8"><title>MNCAD</title><p>MNCAD – sdílený odkaz (místní test)</p>\n';

export function writeLinkPages(wwwRoot: string): void {
  for (const d of ["s", "cad"]) {
    fs.mkdirSync(path.join(wwwRoot, d), { recursive: true });
    fs.writeFileSync(path.join(wwwRoot, d, "index.html"), PAGE);
  }
}
