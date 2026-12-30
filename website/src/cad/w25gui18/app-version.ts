/**
 * Kolo 18 (gui, VERZE): verze MCADu v GUI = verze CLI (`0.1.0-<hash>` z public/cad/cli/latest.json, kterou při sestavení
 * stránky předá next.config.mjs jako NEXT_PUBLIC_MCAD_VERSION). Formát verze se tu NEMĚNÍ (stabilní číslování je samostatné
 * rozhodnutí). GUI ji ukáže v patičce, v Nápověda → O aplikaci a nese ji každé hlášení (diagnostics.CAD_VERSION).
 *
 * „Nasazeno X / tato stránka Y“: stránka načte /cad/cli/latest.json (bez mezipaměti) a porovná – rozdíl = upozornění, že
 * web běží jinou verzí (stará stránka v mezipaměti prohlížeče nebo napůl nahrané nasazení).
 */
import { tr } from "@/cad/i18n";

export const MCAD_VERSION: string = process.env.NEXT_PUBLIC_MCAD_VERSION || "0.1.0-dev";
/** otisk části programu, která počítá tvary (scripts/otisk-tvaru.mjs): uložený tvar platí i v nové verzi webu, dokud se nezmění */
export const SHAPE_STAMP: string = process.env.NEXT_PUBLIC_MCAD_SHAPES || MCAD_VERSION;

const VERSION_RE = /^\d+\.\d+\.\d+-(?:[0-9a-f]{8}|dev)$/;

/** verze z obsahu latest.json (jen platný tvar, jinak null) */
export function parseLatestVersion(json: unknown): string | null {
  const v = json && typeof json === "object" ? (json as { version?: unknown }).version : undefined;
  return typeof v === "string" && VERSION_RE.test(v) ? v : null;
}

export type VersionState = "same" | "differs" | "unknown";

export function versionState(page: string, deployed: string | null): VersionState {
  if (!deployed || /-dev$/.test(page)) return "unknown";
  return deployed === page ? "same" : "differs";
}

/** vlna 26 (M26-02): verze balíku na npm – pořadí verzí s otiskem místo čísla určuje čas vydání, ne porovnání textu */
export type NpmVersion = { version: string; at: string };
export function parseNpmPackage(json: unknown): NpmVersion | null {
  const j = json as { "dist-tags"?: { latest?: unknown }; time?: Record<string, unknown> } | null;
  const version = parseLatestVersion({ version: j?.["dist-tags"]?.latest });
  const at = version ? j?.time?.[version] : undefined;
  return version && typeof at === "string" ? { version, at } : null;
}
/** npm proti nasazenému webu (`built` z latest.json) */
export function npmState(npm: NpmVersion | null, deployed: string | null, built: string | null): "same" | "newer" | "older" | "unknown" {
  if (!npm || !deployed) return "unknown";
  if (npm.version === deployed) return "same";
  if (!built) return "unknown";
  return Date.parse(npm.at) > Date.parse(built) ? "newer" : "older";
}
export function npmLine(npm: NpmVersion | null, deployed: string | null, built: string | null): string {
  const st = npmState(npm, deployed, built);
  if (!npm) return tr("Verzi na npm se nepodařilo zjistit.");
  if (st === "newer") return tr("Na npm je novější verze {0} (vydaná {1}) – web se aktualizuje při dalším nasazení.", npm.version, npm.at.slice(0, 10));
  if (st === "older") return tr("Na npm je starší verze {0} (vydaná {1}) – web je napřed, npm se vydává zvlášť.", npm.version, npm.at.slice(0, 10));
  return st === "same" ? tr("Na npm je stejná verze {0}.", npm.version) : tr("Na npm je verze {0} (vydaná {1}).", npm.version, npm.at.slice(0, 10));
}

/** řádky pro O aplikaci / patičku */
export function versionLines(page: string, deployed: string | null, error?: string | null): string[] {
  const st = versionState(page, deployed);
  const lines = [tr("MCAD {0} (tato stránka)", page)];
  if (deployed) lines.push(tr("Nasazeno na webu: {0}", deployed));
  else lines.push(error ? tr("Nasazenou verzi se nepodařilo zjistit: {0}", error) : tr("Nasazená verze se zjišťuje…"));
  if (st === "same") lines.push(tr("Stránka běží nasazenou verzí – stejnou jako CLI (npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad version)."));
  if (st === "differs") lines.push(tr("POZOR: web běží jinou verzí – nasazeno {0}, tato stránka {1}. Obnovte stránku (Ctrl+F5); hlášení se odešlou s verzí této stránky.", deployed!, page));
  if (/-dev$/.test(page)) lines.push(tr("Vývojové sestavení – verze se doplní při sestavení webu (next build)."));
  return lines;
}
