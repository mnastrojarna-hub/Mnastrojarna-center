/**
 * AU28-11: hotový soubor a hotový odkaz se ohlásí hned, ne až po závěrečné kontrole. Protokol běhu (stdout) vzniká na konci;
 * když běh po zápisu ještě počítá, CLI řekne výsledek na stderr a úloha MCP ve stavu. Přerušený běh (paměť, čas) nese poslední
 * uložený soubor s revizí a otiskem a hotový odkaz – běh sám zůstává neúspěšný.
 */
import type { OutFile } from "../engine/protocol-types";
import { tr } from "../i18n";

type F = Pick<OutFile, "name"> & Partial<Pick<OutFile, "check" | "modelRev" | "sha256" | "format">>;
type En = { code?: string; level?: string; text: string; data?: unknown };

/** odkaz vytvořený nebo ověřený záznamem; null = záznam odkaz nenese */
export function linkOf(e: En): { url: string; checked: boolean } | null {
  const d = e.data as { url?: unknown; mode?: unknown; act?: unknown } | undefined;
  if (e.level !== "measure" || !d || typeof d !== "object" || typeof d.url !== "string" || d.act !== undefined || /(?:^|\s)ok=0\b/.test(e.text)) return null;
  if (!/(?:^|\s)url=/.test(e.text) || /\bkind=/.test(e.text)) return null;
  return { url: d.url, checked: /\sok=1\b/.test(e.text) };
}

const fileText = (f: F): string => [f.name, f.modelRev, f.check ? (f.check.unchecked ? "check=unchecked" : "check=ok") : "", f.sha256 ? `sha256 ${f.sha256.slice(0, 12)}` : ""].filter(Boolean).join(" · ");
const good = (f: F): boolean => !f.check || f.check.ok;

/** co je po operaci hotové: soubory bez selhané kontroly a odkazy */
export function readyItems(files: readonly F[], entries: readonly En[]): string[] {
  const links = entries.map(linkOf).filter((x) => !!x);
  return [...files.filter(good).map((f) => tr("soubor {0}", fileText(f))), ...links.map((l) => (l.checked ? tr("odkaz ověřen {0}", l.url) : tr("odkaz {0}", l.url)))];
}

export type Saved = { file?: { name: string; rev?: string; sha256: string }; link?: string };
/** poslední uložený soubor s revizí (přednost má projekt .mcad) a poslední hotový odkaz přerušeného běhu */
export function savedBefore(files: readonly F[], entries: readonly En[]): { text: string; data: Saved } | null {
  const ok = files.filter((f) => good(f) && !!f.sha256 && !!f.modelRev);
  const f = ok.filter((x) => x.format === "mcad").at(-1) ?? ok.at(-1);
  const link = entries.map(linkOf).filter((x) => !!x).at(-1)?.url;
  if (!f && !link) return null;
  const text = [f ? tr("poslední uložený soubor {0} platí a jde otevřít", fileText(f)) : "", link ? tr("odkaz je hotový: {0}", link) : ""].filter(Boolean).join("; ");
  return { text, data: { ...(f ? { file: { name: f.name, ...(f.modelRev ? { rev: f.modelRev } : {}), sha256: f.sha256! } } : {}), ...(link ? { link } : {}) } };
}

/** hlásí hotové věci, jen když běh po nich ještě `waitMs` nekončí (krátký běh je má hned v protokolu) */
export class EarlyResults {
  private readonly queue: { at: number; text: string }[] = [];
  constructor(private readonly waitMs = 3000) {}
  event(e: { t: string; files?: readonly F[]; entries?: readonly En[] }, now: number): void {
    if (e.t === "op-end") for (const text of readyItems(e.files ?? [], e.entries ?? [])) this.queue.push({ at: now, text });
  }
  due(now: number): string[] {
    const n = this.queue.findIndex((x) => now - x.at < this.waitMs);
    return this.queue.splice(0, n < 0 ? this.queue.length : n).map((x) => tr("✓ hotovo (běh ještě kontroluje a počítá dál): {0}", x.text));
  }
}
