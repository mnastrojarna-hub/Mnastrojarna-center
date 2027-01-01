/**
 * Brána omezeného odkazu (SO28-01): JEDNO místo, které rozhodne, jestli smí model ven. Ptají se jí společné výstupy, ne tlačítka:
 * zápis souboru (lib/save-file.ts, engine `host.files`), schránka (lib/clipboard.ts), tisk (lib/print-html.ts), ukládání
 * v prohlížeči (vault.ts), sdílení (share.ts, share-file.ts, živá relace), cloud a výpis dokumentu textem.
 *
 * Brána platí pro celé okno prohlížeče (viewer.ts) nebo celý běh CLI / agenta, ne pro jednu záložku – jinak by stačilo díl
 * překopírovat do vlastního dokumentu a uložit ten. Bez omezeného odkazu je otevřená a nic nemění.
 */
import { tr } from "../i18n";
import { fetchRights, rightLabel, type Right, type RightsAnswer } from "./rights";

export type GateInfo = {
  /** kdo odkaz poslal (jen ten může práva přidat) */
  from?: string;
  rights: readonly Right[];
  /** úložiště práv neodpovídá / odkaz už neplatí – práva jsou proto prázdná */
  silent?: boolean;
  gone?: boolean;
  /** živá relace – práva mění vedoucí relace */
  live?: boolean;
  /** kde se na práva znovu ptát */
  ask?: { store: string | null; id: string; pub: string } | (() => Promise<RightsAnswer>);
};
let gate: GateInfo | null = null;
const subs = new Set<() => void>();

/** zavře bránu (nebo změní práva); `null` = bez omezení */
export function setGate(g: GateInfo | null): void {
  gate = g;
  subs.forEach((f) => f());
}
/** brána podle omezeného odkazu (výsledek `openShareLink`) */
export const gateOf = (l: RightsAnswer & { id: string; store: string | null; pub: string; from?: string }): GateInfo => ({
  rights: l.rights,
  ask: { store: l.store, id: l.id, pub: l.pub },
  ...(l.from ? { from: l.from } : {}),
  ...(l.silent ? { silent: true } : {}),
  ...(l.gone ? { gone: true } : {}),
});
/** výpadky v řadě; jeden ztracený dotaz práva ještě nebere, druhý ano */
let misses = 0;
/** zeptá se úložiště znovu (majitel mohl práva změnit); bez odpovědi zůstane nebo spadne na „jen prohlížení“ */
export async function refreshGate(): Promise<void> {
  const g = gate;
  if (!g?.ask) return;
  const a = typeof g.ask === "function" ? await g.ask() : await fetchRights(g.ask.store, g.ask.id, g.ask.pub);
  if (gate !== g) return; // mezitím jiný odkaz
  misses = a.silent ? misses + 1 : 0;
  if (a.silent && misses < 2) return;
  const next: GateInfo = { ...g, rights: a.rights, silent: a.silent, gone: a.gone };
  if (JSON.stringify(next) !== JSON.stringify(g)) setGate(next);
}
export const gateInfo = (): GateInfo | null => gate;
export const onGate = (f: () => void): (() => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};

/** chyba zakázané akce (text pro uživatele i protokol) */
export class RestrictedError extends Error {
  constructor(readonly right: Right) {
    super(denyText(right));
    this.name = "RestrictedError";
  }
}
/** krátké vysvětlení s tím, kdo může právo přidat */
export function denyText(right: Right): string {
  const who = gate?.from ? tr("odesílatel {0}", gate.from) : gate?.live ? tr("ten, kdo vede relaci") : tr("odesílatel odkazu");
  const why = gate?.silent ? ` ${tr("Úložiště odkazů teď neodpovídá, proto platí jen prohlížení.")}` : gate?.gone ? ` ${tr("Odkaz už neplatí.")}` : "";
  return tr("Odkaz je jen k prohlížení – {0} není povoleno. Povolit to může {1}.", rightLabel(right), who) + why;
}
export const allowed = (right: Right): boolean => !gate || gate.rights.includes(right);
/** smí prohlížeč ukládat rozdělanou práci? V okně omezeného odkazu nikdy – přepsala by i vlastní práci příjemce */
export const keepsWork = (): boolean => !gate;
/** vyhodí `RestrictedError`, když právo chybí */
export function demand(right: Right): void {
  if (!allowed(right)) throw new RestrictedError(right);
}

let denied: (text: string) => void = () => undefined;
/** kdo odmítnutí ukáže člověku (hlášení v okně) */
export const onDenied = (f: ((text: string) => void) | null): void => void (denied = f ?? (() => undefined));
/** totéž pro výstupy okna: místo chyby ukáže vysvětlení a vrátí false */
export function permit(right: Right): boolean {
  if (allowed(right)) return true;
  denied(denyText(right));
  return false;
}

/** metody `window.mcad`, které vracejí dokument nebo soubor – právo podle formátu (run-host.ts guardApi) */
export function demandApi(method: string, arg: unknown): void {
  if (method === "getDocument" || method === "save" || method === "script") demand("save");
  if (method === "share") demand("share");
  if (method === "exportFile" || method === "exportDrawing") demand(rightForFile(`x.${typeof arg === "string" ? arg : "step"}`));
}

const PRINT = /^(pdf|svg|png|jpe?g|plt)$/i;
const SAVE = /^(mn?cad|json|zip|txt|mcad-ws)$/i;
/** které právo potřebuje soubor podle názvu nebo formátu */
export function rightForFile(name: string): Right {
  const ext = name.replace(/^.*\./, "").trim();
  return SAVE.test(ext) ? "save" : PRINT.test(ext) ? "print" : "export";
}

/** právo, které potřebuje výstupní příkaz `export`, `uložit`, `sdílet`… (skript a balík projektu jsou kopie dokumentu) */
export function rightForCmd(cmd: { kind: string; format?: string }): Right | null {
  if (cmd.kind === "save" || cmd.kind === "script" || cmd.kind === "project") return "save";
  if (cmd.kind === "sketch") return "export";
  if (cmd.kind === "share") return "share";
  return cmd.kind === "export" || cmd.kind === "drawing" || cmd.kind === "checkPreview" ? rightForFile(`x.${cmd.format ?? "pdf"}`) : null;
}

type Sink<F, R> = { files: { write(f: F): Promise<R> } };
const gated = new WeakSet<object>();
/** hostitel enginu, jehož zápis souborů hlídá brána (běh skriptu, `--formats`, předání, všechny příkazy s výstupem) */
export function gatedHost<F extends { name: string }, R, H extends Sink<F, R>>(host: H & Sink<F, R>): H {
  if (gated.has(host.files)) return host;
  const write = (f: F): Promise<R> => {
    demand(rightForFile(f.name));
    return host.files.write(f);
  };
  // ostatní vlastnosti hostitele zůstávají živé (CLI je doplňuje i po vytvoření)
  const files = Object.assign(Object.create(host.files) as typeof host.files, { write });
  gated.add(files);
  return new Proxy(host, { get: (t, k) => (k === "files" ? files : Reflect.get(t, k)) });
}
