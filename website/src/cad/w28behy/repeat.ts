/**
 * AU28-17: OPAKOVANÉ SMAZÁNÍ. Po přerušeném běhu se skript pouští znovu a narazí na položku, kterou už smazal. Takové smazání
 * není chyba: dokument je ve stavu, který příkaz chtěl. Uzná se jen tehdy, když totéž smazání na tomto dokumentu doložitelně
 * proběhlo (tento běh, dřívější běh okna, deník zakázky v souboru) A jádro odpovědělo, že položka neexistuje. Překlep, jiný
 * název i smazání odmítnuté z jiného důvodu zůstávají ✗.
 *
 * Číslované položky (přerušení 1, vazba 1, list 2) se po smazání přečíslují, takže opakovaný řádek by smazal DALŠÍ položku.
 * To se z textu poznat nedá jistě, proto se provede a ohlásí: co bylo smazáno podruhé a jak to vrátit.
 */
import type { AgentOp } from "../agent";
import { jobOf } from "../job";
import { tr } from "../i18n";
import type { CadDoc } from "../types";

type Done = { line: number; report: object };
const MEM = new WeakMap<object, Map<string, Done>>();

const DELETE = /(?:^|\s)(?:smazat|smaž|odebrat|odstranit|delete|remove|löschen|entfernen)(?=\s|$)/i;
/** položka určená pořadím, které se po smazání posune (id kót a1, a2 … se neposouvá) */
const BY_ORDER = /(?:^|\s)(?:[1-9]\d*|[evk]\d+|poslední|last|letzte[sn]?)(?=\s|$)/i;
const NAMED_SWITCH = /^\s*(?:nový|nová|nové|záložka|tab|new|neue?[srn]?|registerkarte)\b[^"]*"([^"]+)"/i;

/** hlášky „tahle položka tu není“ (klíče překladu) – jen ty smějí opakované smazání omluvit */
const GONE = [
  "na listu není žádné přerušení",
  "přerušení {0} na listu není – je jich {1}",
  "na listu není žádný částečný řez",
  "částečný řez {0} na listu není – je jich {1}",
  "řez {0}–{0} na listu není – řezy lomenou čarou: {1}",
  "pomocný pohled {0} na listu není – pomocné pohledy: {1}",
  "detail {0} na listu není – detaily: {1}",
  "model „{0}“ na listu není – modely: {1}",
  "„{0}“ na listu není – {1}",
  "{0} na listu není – id jsou a1…a{1} (výkres stav)",
  "list {0} neexistuje – {1}; nový list: výkres list nový \"název\"",
  "výkres {0} neexistuje – {1}; nový výkres: výkres nový \"název\"",
  "revize {0} v tabulce není – revize: {1}",
  "šablona hlavičky „{0}“ neexistuje – {1}",
  "„{0}“ v historii není – k dispozici: {1}",
  "proměnná „{0}“ není – proměnné: {1}",
  "konfigurace „{0}“ není – konfigurace: {1}",
  "podmínka: není co smazat",
  "podmínka {0} neexistuje – podmínek je {1}",
  "podmínka: „{0}“ v modelu není – {1}",
  "komponenta {0} v sestavě není – komponenty: {1}",
  "komponenta „{0}“ v sestavě není – komponenty: {1}",
  "vazba {0} v sestavě není – vazby: {1}",
  "vazba „{0}“ v sestavě není – vazby: {1}",
  "značka svaru {0} v sestavě není – {1}",
  "pravidlo kolizí {0} v sestavě není – pravidel: {1}",
  "řetěz číslo {0} v sestavě není – výpis: sestava řetěz",
  "motor {0} ve studii není – motorů: {1}",
  "fáze „{0}“ ve studii není – fáze: {1}",
  "pohled „{0}“ ve studii není – uložené: {1}",
  "proces: operace „{0}“ ve studii není – operací: {1}",
  "kritérium číslo {0} ve studii není",
  "{0} ve skice „{1}“ není – {2}",
  "entita „{0}“ ve skice „{1}“ není – entity: {2}",
  "kóta {0} ve skice „{1}“ není – {2}",
];
export const goneKeys = (): readonly string[] => GONE;
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isGone = (text: string): boolean => GONE.some((k) => new RegExp(`^(?:⚠|✗)?\\s*${esc(tr(k)).replace(/\\\{\d+\\\}/g, "[\\s\\S]*")}$`).test(text));

const norm = (s: string): string => s.replace(/\s+#\s.*$/, "").trim().replace(/\s+/g, " ").toLowerCase();
const keyOf = (d: Pick<CadDoc, "name">, cmd: string): string => `${d.name.trim().toLowerCase()}|${cmd}`;

/** příkaz mazání na řádku (bez uvozovek, aby slovo v názvu neplatilo za příkaz); „kvádr … odebrat“ je úběr materiálu, ne mazání */
function deleteCmd(op: AgentOp, src: string | undefined): string | null {
  if (op.k === "feature" || op.k === "entities") return null;
  const cmd = norm(src ?? "");
  return DELETE.test(cmd.replace(/"[^"]*"/g, '""')) ? cmd : null;
}

/** kdy totéž smazání proběhlo: řádek tohoto běhu, dřívější běh okna, nebo zápis v deníku zakázky */
function before(ws: object, d: CadDoc, cmd: string, report: object): { text: string; same: boolean } | null {
  const m = MEM.get(ws)?.get(keyOf(d, cmd));
  if (m) return { text: m.report === report ? tr("na řádku {0} tohoto běhu", m.line) : tr("v předchozím běhu, řádek {0}", m.line), same: m.report === report };
  const rows = jobOf(d)?.journal ?? [];
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i];
    if (r.result === "error" || r.result === "stop" || norm(r.cmd) !== cmd) continue;
    // deník zakázky je společný jejím dokumentům – řádek platí jen pro dokument, do kterého psal
    let at: string | undefined;
    for (let j = i - 1; j >= 0 && !at; j--) at = NAMED_SWITCH.exec(rows[j].cmd)?.[1];
    if (at && at.trim().toLowerCase() !== d.name.trim().toLowerCase()) continue;
    return { text: tr("podle deníku zakázky {0}, řádek {1}", r.at.slice(0, 16).replace("T", " "), r.line ?? "—"), same: false };
  }
  return null;
}

/** smazání selhalo: text poznámky, když jde o doložené opakování; null = skutečná chyba */
export function repeatedDelete(op: AgentOp, o: { ws: object; report: object; src?: string; doc: CadDoc; error: unknown }): string | null {
  const cmd = deleteCmd(op, o.src);
  if (!cmd || !(o.error instanceof Error) || !isGone(o.error.message)) return null;
  const was = before(o.ws, o.doc, cmd, o.report);
  if (!was) return null;
  return tr("„{0}“ už proběhlo {1}; v dokumentu „{2}“ ta položka není a nic se nezměnilo. Nejspíš jde o opakovaný skript – pokračuj dalším řádkem. ({3})", (o.src ?? "").trim(), was.text, o.doc.name, o.error.message);
}

/** smazání prošlo: zapamatuje si ho; vrátí upozornění, když stejný číslovaný řádek už smazal něco v dřívějším běhu */
export function noteDelete(op: AgentOp, o: { ws: object; report: object; src?: string; line: number; doc: CadDoc }): string | null {
  const cmd = deleteCmd(op, o.src);
  if (!cmd) return null;
  const was = BY_ORDER.test(cmd.replace(/"[^"]*"/g, '""')) ? before(o.ws, o.doc, cmd, o.report) : null;
  let m = MEM.get(o.ws);
  if (!m) MEM.set(o.ws, (m = new Map()));
  m.set(keyOf(o.doc, cmd), { line: o.line, report: o.report });
  return was && !was.same
    ? tr("„{0}“ už jednou proběhlo {1}. Položky se po smazání přečíslovaly, takže teď zmizela další v pořadí. Pokud šlo jen o opakovaný skript, vrať ji příkazem zpět.", (o.src ?? "").trim(), was.text)
    : null;
}
