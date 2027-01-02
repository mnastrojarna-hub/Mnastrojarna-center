/** KT28-18: `sestava řetěz …` – rozbor a provedení (řetěz i ozubený řemen; druh určují kola). */
import type { AsmCursor } from "../agent-asm";
import { fmt, nf } from "../gears/common";
import { tr } from "../i18n";
import type { AsmResult } from "../asm-agent";
import type { CadDoc, ChainDrive, Mate } from "../types";
import { chainCodes, chainKv, chainLabel, chainProblems, chainReport, chainText, makeChain, removeChain, type ChainReport } from "./chain-drive";

export type ChainCmd = { k: "chain"; op: "list" | "make" | "remove"; no?: number; mate?: string; comps?: string[]; idlers?: { comp: string; out: boolean }[]; count?: number; keep?: boolean };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const W = (...a: string[]) => new Set([...a, ...a.map(fold)]);
const MATE = W("vazba", "vazbě", "mate", "constraint", "verknüpfung", "verknuepfung", "bedingung");
const DEL = W("smazat", "odebrat", "zrušit", "delete", "remove", "löschen", "loeschen", "entfernen");
const IDLE = W("napínák", "napinak", "kladka", "tensioner", "idler", "spanner", "spannrad");
const OUT = W("zvenku", "zvenčí", "outside", "außen", "aussen");
const IN = W("zevnitř", "zevnitr", "inside", "innen");
const COUNT = W("článků", "článek", "články", "clanku", "zubů", "počet", "links", "count", "glieder", "anzahl");
// AU28-14: kola nenatáčet (peru, časování) – „držet fáze“, „keep phase“, „phase halten“
const KEEP = W("držet", "nechat", "keep", "hold", "halten", "behalten");
const PHASE = W("fáze", "fázi", "natočení", "phase", "phases", "phasen", "rotation", "drehung");
const LIST = W("stav", "seznam", "status", "list", "zustand", "liste");
export const CHAIN_WORDS = ["řetěz", "řetězy", "chain", "chains", "kette", "ketten", "řemen", "řemeny", "belt", "belts", "riemen"];
const USE = () => tr("sestava řetěz vazba N [článků X] [napínák \"kolo\" [zvenku]] [držet fáze] · sestava řetěz \"kolo 1\" \"kolo 2\" · sestava řetěz (stav) · sestava řetěz smazat [N]");

export function parseChain(c: AsmCursor): ChainCmd {
  if (c.done || c.is(LIST)) return { k: "chain", op: "list" };
  if (c.is(DEL)) {
    c.i++;
    return { k: "chain", op: "remove", ...(c.done ? {} : { no: Math.round(c.num(tr("číslo řetězu"))) }) };
  }
  const out: ChainCmd = { k: "chain", op: "make", comps: [], idlers: [] };
  while (!c.done) {
    if (c.is(MATE)) {
      c.i++;
      out.mate = c.next()?.t.replace(/^#/, "").trim();
      if (!out.mate) throw new Error(USE());
    } else if (c.is(COUNT)) {
      c.i++;
      out.count = Math.round(c.num(tr("počet článků")));
    } else if (c.is(KEEP) || c.is(PHASE)) {
      // „phase halten“ i „držet fáze“
      c.i++;
      if (c.is(KEEP) || c.is(PHASE)) c.i++;
      out.keep = true;
    } else if (c.is(IDLE)) {
      c.i++;
      const comp = c.next()?.t.trim();
      if (!comp) throw new Error(USE());
      const o = c.is(OUT);
      if (o || c.is(IN)) c.i++;
      out.idlers!.push({ comp, out: o });
    } else out.comps!.push(c.next()!.t.trim());
  }
  if (out.mate ? out.comps!.length : out.comps!.length !== 2) throw new Error(USE());
  return out;
}

export const chainReports = (doc: CadDoc): ChainReport[] => (doc.chains ?? []).map((ch) => chainReport(doc, ch)).filter((r): r is ChainReport => !!r);
export function chainLines(doc: CadDoc): string[] {
  if (!doc.chains?.length) return [tr("Řetězy a řemeny: žádné – {0}", USE())];
  return doc.chains.flatMap((ch, i) => {
    const r = chainReport(doc, ch);
    if (!r) return [tr("✗ {0}. {1}: kolo chybí nebo dráha nejde uzavřít – založ řetěz znovu", i + 1, chainLabel(ch))];
    const bad = chainProblems(r);
    return [`${bad.length ? "⚠" : "✓"} ${i + 1}. ${chainLabel(ch)} ${r.names.join(" – ")}: ${chainText(r)}`, ...bad.map((t) => `   ${t}`)];
  });
}

export type ChainHost = { findComp: (d: CadDoc, ref: string) => { id: string }; findMate: (d: CadDoc, ref: string) => Mate; solve: (d: CadDoc) => Promise<CadDoc> };
export async function applyChain(d: CadDoc, cmd: ChainCmd, h: ChainHost): Promise<AsmResult> {
  const signal = (doc: CadDoc, log: string[], changed: boolean): AsmResult => {
    const list = chainReports(doc);
    const codes = chainCodes(list);
    return { doc, log, changed, ...(list.length ? { kv: list.map(chainKv).join(" | ") } : {}), ...(codes.length ? { codes } : {}) };
  };
  if (cmd.op === "list") return signal(d, chainLines(d), false);
  const pick = (no: number | undefined): ChainDrive => {
    const ch = no === undefined && d.chains?.length === 1 ? d.chains[0] : d.chains?.[(no ?? 0) - 1];
    if (!ch) throw new Error(tr("řetěz číslo {0} v sestavě není – výpis: sestava řetěz", no ?? "?"));
    return ch;
  };
  if (cmd.op === "remove") {
    const ch = pick(cmd.no);
    return signal(removeChain(d, ch), [tr("✓ {0} odebrán, článků {1}", chainLabel(ch), ch.links.length)], true);
  }
  const mate = cmd.mate ? h.findMate(d, cmd.mate) : undefined;
  if (mate && mate.type !== "gear") throw new Error(tr("vazba „{0}“ není Ozubení – řetěz se vede přes kola vazby Ozubení nebo přes dvě zadaná kola", cmd.mate!));
  const comps = mate ? [mate.a.compId, mate.b.compId] : cmd.comps!.map((r) => h.findComp(d, r).id);
  const same = d.chains?.find((ch) => (mate && ch.mate === mate.id) || comps.every((id) => ch.wheels.some((w) => w.comp === id && !ch.idlers?.includes(id))));
  // znovu zadaný řetěz téže dvojice kol = úprava; napínáky, které příkaz neuvádí, zůstanou
  const idlers = cmd.idlers!.length || !same ? cmd.idlers!.map((x) => ({ comp: h.findComp(d, x.comp).id, out: x.out })) : (same.idlers ?? []).map((id) => ({ comp: id, out: !!same.wheels.find((w) => w.comp === id)?.out }));
  const r = makeChain(d, { ...(mate ? { mate } : {}), comps, idlers, ...(cmd.count !== undefined ? { count: cmd.count } : {}), ...(same ? { replace: same } : {}), ...(cmd.keep ? { keep: true } : {}) });
  const doc = await h.solve(r.doc);
  const ch = doc.chains!.find((c) => c.id === r.ch.id)!;
  const rep = chainReport(doc, ch);
  const out = signal(doc, [tr("✓ {0} po dráze: {1}", chainLabel(ch), rep ? chainText(rep) : ""), ...r.turned.map((t) => tr("  natočení změněno: „{0}“ o {1}° – zuby sedí do článků; má-li kolo zůstat, jak je (pero, časování), přidej „držet fáze“", t.name, nf(t.deg, 3)))], true);
  return r.turned.length ? { ...out, kv: `${out.kv ?? ""} turned="${r.turned.map((t) => `${t.name}:${fmt(t.deg, 4)}deg`).join(";").replace(/"/g, "'")}"` } : out;
}
