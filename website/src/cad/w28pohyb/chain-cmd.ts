/** KT28-18: `sestava řetěz …` – rozbor a provedení (řetěz i ozubený řemen; druh určují kola). */
import type { AsmCursor } from "../agent-asm";
import { fmt, nf } from "../gears/common";
import { tr } from "../i18n";
import { beltInfo, CHAINS } from "../gears/tables";
import { V_NARROW } from "../library/belt-tables";
import type { FaceRow } from "../mates";
import type { DriveType, OwnSpec } from "./own-wheel";
import { beltTypeOf, V_NAMES, vProfile } from "./smooth-belt";
import type { AsmResult } from "../asm-agent";
import type { CadDoc, ChainDrive, Mate } from "../types";
import { chainCodes, chainKv, chainLabel, chainProblems, chainReport, chainText, makeChain, removeChain, type ChainReport } from "./chain-drive";

export type ChainCmd = { k: "chain"; op: "list" | "make" | "remove"; no?: number; mate?: string; comps?: string[]; idlers?: { comp: string; out: boolean }[]; count?: number; keep?: boolean; type?: DriveType; /** zadané hodnoty kol podle odkazu na komponentu */ own?: Record<string, OwnSpec>; length?: number; belts?: number };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const W = (...a: string[]) => new Set([...a, ...a.map(fold)]);
const MATE = W("vazba", "vazbě", "mate", "constraint", "verknüpfung", "verknuepfung", "bedingung");
const DEL = W("smazat", "odebrat", "zrušit", "delete", "remove", "löschen", "loeschen", "entfernen");
const IDLE = W("napínák", "napinak", "kladka", "tensioner", "idler", "spanner", "spannrad");
const OUT = W("zvenku", "zvenčí", "outside", "außen", "aussen");
const IN = W("zevnitř", "zevnitr", "inside", "innen");
const VEE = W("klínový", "v", "v-belt", "vee", "keilriemen", "keil");
const FLAT = W("plochý", "flat", "flachriemen", "flach");
const DIA = W("d", "dp", "průměr", "diameter", "durchmesser");
const TEETH = W("z");
const GAP = W("mezera", "gap", "lücke");
const BELTS = W("řemenů", "řemeny", "drážek", "belts", "grooves", "riemen", "rillen");
const LEN = W("délka", "length", "länge");
const COUNT = W("článků", "článek", "články", "clanku", "zubů", "počet", "links", "count", "glieder", "anzahl");
// AU28-14: kola nenatáčet (peru, časování) – „držet fáze“, „keep phase“, „phase halten“
const KEEP = W("držet", "nechat", "keep", "hold", "halten", "behalten");
const PHASE = W("fáze", "fázi", "natočení", "phase", "phases", "phasen", "rotation", "drehung");
const LIST = W("stav", "seznam", "status", "list", "zustand", "liste");
export const CHAIN_WORDS = ["řetěz", "řetězy", "chain", "chains", "kette", "ketten", "řemen", "řemeny", "belt", "belts", "riemen"];
const USE = () => tr("sestava řetěz vazba N [článků X] [napínák \"kolo\" [zvenku]] [držet fáze] · sestava řetěz \"kolo 1\" \"kolo 2\" · sestava řetěz 08B \"kolo\" z 17 [mezera °] \"kolo 2\" z 34 · sestava řemen klínový SPA \"kolo 1\" d 125 \"kolo 2\" d 250 [řemenů 2] [délka 1250] · sestava řemen plochý 50x3 \"kolo 1\" \"kolo 2\" · sestava řetěz (stav) · sestava řetěz smazat [N]");

export function parseChain(c: AsmCursor): ChainCmd {
  if (c.done || c.is(LIST)) return { k: "chain", op: "list" };
  if (c.is(DEL)) {
    c.i++;
    return { k: "chain", op: "remove", ...(c.done ? {} : { no: Math.round(c.num(tr("číslo řetězu"))) }) };
  }
  const out: ChainCmd = { k: "chain", op: "make", comps: [], idlers: [] };
  // druh: „klínový SPA“, „plochý 50x3“, označení řetězu nebo ozubeného řemene (08B, 5M); název komponenty stejného znění patří do uvozovek
  if (c.is(VEE)) {
    c.i++;
    const k = (c.next()?.t ?? "").toUpperCase();
    if (!vProfile(k)) throw new Error(tr("profil klínového řemene „{0}“ neznám – {1}", k, V_NAMES.join(", ")));
    out.type = { v: k };
  } else if (c.is(FLAT)) {
    c.i++;
    const m = /^(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)$/i.exec(c.next()?.t ?? "");
    const [b, t] = m ? [m[1], m[2]].map((v) => parseFloat(v.replace(",", "."))) : [0, 0];
    if (!(b > 0 && t > 0)) throw new Error(tr("plochý řemen: zadej šířku × tloušťku, např. plochý 50x3"));
    out.type = { b, t };
  } else {
    const k = (c.peek() && !c.peek()!.q ? c.peek()!.t : "").toUpperCase();
    const type = CHAINS[k] ? { chain: k } : beltInfo(k) ? { belt: k } : V_NARROW[k] ? { v: k } : null;
    if (type) {
      c.i++;
      out.type = type;
    }
  }
  let last: string | null = null;
  const own = (k: keyof OwnSpec, v: number) => ((out.own ??= {})[last!] = { ...out.own[last!], [k]: v });
  while (!c.done) {
    if (last && c.is(DIA)) {
      c.i++;
      own("d", c.num(tr("průměr kola")));
    } else if (last && c.is(TEETH)) {
      c.i++;
      own("z", Math.round(c.num(tr("počet zubů"))));
    } else if (last && c.is(GAP)) {
      c.i++;
      own("gap", c.num(tr("natočení mezery")));
    } else if (c.is(BELTS)) {
      c.i++;
      out.belts = Math.round(c.num(tr("počet řemenů")));
    } else if (c.is(LEN)) {
      c.i++;
      out.length = c.num(tr("délka řemene"));
    } else if (c.is(MATE)) {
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
      last = comp;
    } else out.comps!.push((last = c.next()!.t.trim()));
  }
  const smooth = out.type && ("v" in out.type || "t" in out.type);
  if (!smooth && (out.length !== undefined || out.belts !== undefined)) throw new Error(tr("délka a počet řemenů patří ke klínovému nebo plochému řemenu; u řetězu a ozubeného řemene zadej článků N"));
  if (smooth && out.count !== undefined) throw new Error(tr("klínový a plochý řemen nemá články – zadej délka 1250 nebo řemenů 2"));
  if (out.comps!.length !== 2 && !(out.mate && !out.comps!.length)) throw new Error(USE());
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

export type ChainHost = { findComp: (d: CadDoc, ref: string) => { id: string }; findMate: (d: CadDoc, ref: string) => Mate; solve: (d: CadDoc) => Promise<CadDoc>; /** plochy komponenty ve světě (osa a průměr vlastního kola) */ faces?: (d: CadDoc, id: string) => Promise<FaceRow[]> };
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
  if (mate && cmd.comps!.length && cmd.comps!.some((r) => !comps.includes(h.findComp(d, r).id))) throw new Error(tr("vazba „{0}“ spojuje jiná kola, než jsou zadaná", cmd.mate!));
  const own: Record<string, OwnSpec> = {};
  // přepočet téhož řetězu bez druhu: druh i zadané hodnoty vlastních kol zůstanou
  const was = same?.typed ? same : undefined;
  if (was && !cmd.type) for (const w of was.wheels) if (w.own) own[w.comp] = w.own;
  for (const [ref, v] of Object.entries(cmd.own ?? {})) own[h.findComp(d, ref).id] = v;
  const type: DriveType | undefined = cmd.type ?? (was ? (was.smooth ? beltTypeOf(was.smooth) : was.kind === "chain" ? { chain: was.label } : { belt: was.label }) : undefined);
  const faces: Record<string, FaceRow[]> = {};
  if (type && h.faces) for (const id of [...comps, ...idlers.map((x) => x.comp)]) faces[id] = await h.faces(d, id);
  const belts = cmd.belts ?? (was?.smooth && !cmd.type ? was.links.length : undefined);
  const r = makeChain(d, { ...(mate ? { mate } : same?.mate ? { mate: d.mates?.find((m) => m.id === same.mate) } : {}), comps, idlers, ...(cmd.count !== undefined ? { count: cmd.count } : {}), ...(same ? { replace: same } : {}), ...(cmd.keep ? { keep: true } : {}), ...(type ? { type, own, faces } : {}), ...(cmd.length ? { length: cmd.length } : {}), ...(belts ? { belts } : {}) });
  const doc = await h.solve(r.doc);
  const ch = doc.chains!.find((c) => c.id === r.ch.id)!;
  const rep = chainReport(doc, ch);
  const out = signal(doc, [tr("✓ {0} po dráze: {1}", chainLabel(ch), rep ? chainText(rep) : ""), ...r.notes.map((t) => `  ${t}`), ...r.turned.map((t) => tr("  natočení změněno: „{0}“ o {1}° – zuby sedí do článků; má-li kolo zůstat, jak je (pero, časování), přidej „držet fáze“", t.name, nf(t.deg, 3)))], true);
  return r.turned.length ? { ...out, kv: `${out.kv ?? ""} turned="${r.turned.map((t) => `${t.name}:${fmt(t.deg, 4)}deg`).join(";").replace(/"/g, "'")}"` } : out;
}
