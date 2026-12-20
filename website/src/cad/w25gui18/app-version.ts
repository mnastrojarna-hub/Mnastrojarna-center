/**
 * Kolo 18 (gui, VERZE): verze MNCADu v GUI = verze CLI (`0.1.0-<hash>` z public/cad/cli/latest.json, kterou při sestavení
 * stránky předá next.config.mjs jako NEXT_PUBLIC_MNCAD_VERSION). Formát verze se tu NEMĚNÍ (stabilní číslování je samostatné
 * rozhodnutí). GUI ji ukáže v patičce, v Nápověda → O aplikaci a nese ji každé hlášení (diagnostics.CAD_VERSION).
 *
 * „Nasazeno X / tato stránka Y“: stránka načte /cad/cli/latest.json (bez mezipaměti) a porovná – rozdíl = upozornění, že
 * web běží jinou verzí (stará stránka v mezipaměti prohlížeče nebo napůl nahrané nasazení).
 */
import { tr } from "@/cad/i18n";

export const MNCAD_VERSION: string = process.env.NEXT_PUBLIC_MNCAD_VERSION || "0.1.0-dev";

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

/** řádky pro O aplikaci / patičku */
export function versionLines(page: string, deployed: string | null, error?: string | null): string[] {
  const st = versionState(page, deployed);
  const lines = [tr("MNCAD {0} (tato stránka)", page)];
  if (deployed) lines.push(tr("Nasazeno na webu: {0}", deployed));
  else lines.push(error ? tr("Nasazenou verzi se nepodařilo zjistit: {0}", error) : tr("Nasazená verze se zjišťuje…"));
  if (st === "same") lines.push(tr("Stránka běží nasazenou verzí – stejnou jako CLI (npx -y mncad version)."));
  if (st === "differs") lines.push(tr("POZOR: web běží jinou verzí – nasazeno {0}, tato stránka {1}. Obnovte stránku (Ctrl+F5); hlášení se odešlou s verzí této stránky.", deployed!, page));
  if (/-dev$/.test(page)) lines.push(tr("Vývojové sestavení – verze se doplní při sestavení webu (next build)."));
  return lines;
}
