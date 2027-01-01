/**
 * Vlna 28, PN28-04 – spojování pneumatických dílů v sestavě (EN `pneumatics`, DE `pneumatik`):
 *
 *   pneumatika přípojky ["Díl"]
 *   pneumatika spojit "Šroubení" závit "Válec" 1 [natočení 90] [mezera 2]
 *   pneumatika hadice 8 "Válec" 1 "Rozvodič" 4 [poloměr 30] [přes x y z …]
 *   pneumatika hadice obnovit
 */
import { tr } from "../i18n";
import type { Vec3 } from "../types";
import { fold } from "../w28potrubi/units";

export type Side = { comp: string; port: string };
export type PneuPartCmd =
  | { k: "ports"; comp?: string }
  | { k: "join"; a: Side; b: Side; turn: number; gap?: number }
  | { k: "hose"; d: number; a: Side; b: Side; radius?: number; via: Vec3[] }
  | { k: "reroute" };

const set = (...w: string[]) => new Set(w.map(fold));
const HEAD = set("pneumatika", "pneumatics", "pneumatik");
const W = {
  ports: set("přípojky", "ports", "anschlüsse"), join: set("spojit", "připojit", "join", "connect", "verbinden"), hose: set("hadice", "hose", "tube", "schlauch"),
  redo: set("obnovit", "update", "refresh", "aktualisieren", "erneuern"), turn: set("natočení", "natočit", "turn", "angle", "drehung", "winkel"), gap: set("mezera", "gap", "abstand", "spalt"),
  radius: set("poloměr", "radius"), via: set("přes", "via", "über"),
};
const usage = {
  join: () => tr('pneumatika spojit "Díl 1" přípojka "Díl 2" přípojka [natočení 90] [mezera 2]'),
  hose: () => tr('pneumatika hadice 8 "Díl 1" přípojka "Díl 2" přípojka [poloměr 30] [přes x y z]'),
};
const num = (s: string | undefined): number => (s !== undefined && /^[+-]?(\d+([.,]\d+)?|[.,]\d+)$/.test(s) ? Number(s.replace(",", ".")) : NaN);

/** null = jiný příkaz pneumatiky */
export function parsePneuPartLine(line: string): PneuPartCmd | null {
  const words = [...line.trim().matchAll(/"([^"]*)"|(\S+)/g)].map((m) => ({ t: m[1] ?? m[2], q: m[1] !== undefined }));
  if (words.length < 2 || words[0].q || words[1].q || !HEAD.has(fold(words[0].t))) return null;
  const key = fold(words[1].t);
  const rest = words.slice(2);
  const is = (w: { t: string; q: boolean } | undefined, s: Set<string>) => !!w && !w.q && s.has(fold(w.t));
  if (W.ports.has(key)) {
    if (rest.length > 1) throw new Error(tr('pište: pneumatika přípojky "Díl"'));
    return { k: "ports", ...(rest[0] ? { comp: rest[0].t } : {}) };
  }
  const join = W.join.has(key);
  if (!join && !W.hose.has(key)) return null;
  if (!join && is(rest[0], W.redo)) return { k: "reroute" };
  const how = join ? usage.join() : usage.hose();
  const fail = (text: string): never => {
    throw new Error(`${text} – ${tr("pište: {0}", how)}`);
  };
  const d = join ? 0 : num(rest.shift()?.t);
  if (!join && !(d > 0)) fail(tr("chybí vnější průměr hadice"));
  if (rest.length < 4) fail(tr("chybí díl nebo jeho přípojka"));
  const [a, pa, b, pb] = rest.splice(0, 4).map((x) => x.t);
  const sides = { a: { comp: a, port: pa }, b: { comp: b, port: pb } };
  const value = (i: number, s: Set<string>): number | null => {
    if (!is(rest[i], s)) return null;
    const v = num(rest[i + 1]?.t);
    return Number.isFinite(v) ? v : fail(tr("za „{0}“ chybí číslo", rest[i].t));
  };
  let turn = 0;
  let gap: number | undefined;
  let radius: number | undefined;
  const via: Vec3[] = [];
  for (let i = 0; i < rest.length; i += 2) {
    const one = join ? { turn: value(i, W.turn), gap: value(i, W.gap) } : { radius: value(i, W.radius) };
    if ("turn" in one && one.turn !== null && one.turn !== undefined) turn = one.turn;
    else if ("gap" in one && one.gap !== null && one.gap !== undefined) gap = one.gap;
    else if ("radius" in one && one.radius !== null && one.radius !== undefined) radius = one.radius > 0 ? one.radius : fail(tr("poloměr ohybu musí být větší než 0"));
    else if (!join && is(rest[i], W.via)) {
      const n: number[] = [];
      while (rest[i + 1 + n.length] && Number.isFinite(num(rest[i + 1 + n.length].t))) n.push(num(rest[i + 1 + n.length].t));
      if (!n.length || n.length % 3) fail(tr("za „{0}“ patří trojice x y z", rest[i].t));
      for (let j = 0; j < n.length; j += 3) via.push([n[j], n[j + 1], n[j + 2]]);
      i += n.length - 1;
    } else fail(tr("nerozumím „{0}“", rest[i].t));
  }
  return join ? { k: "join", ...sides, turn, ...(gap === undefined ? {} : { gap }) } : { k: "hose", d, ...sides, ...(radius ? { radius } : {}), via };
}

export const PNEU_PART_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  {
    cmd: 'pneumatika spojit "#3" závit "#1" 1 [natočení 90] [mezera 2]',
    en: 'pneumatics join "#3" thread "#1" 1 [turn 90] [gap 2]',
    de: 'pneumatik verbinden "#3" gewinde "#1" 1 [drehung 90] [abstand 2]',
    desc: tr("pneumatická přípojka dosedne na protější přípojku stejného rozměru (závit, deska rozvodiče, upevnění válce, čep, modul úpravy vzduchu) a zamkne se; přisune se první s tím, co je k němu připojené, ukotvený zůstane stát"),
  },
  {
    cmd: 'pneumatika hadice 8 "#1" 1 "#2" 4 [poloměr 30] [přes x y z …]',
    en: 'pneumatics hose 8 "#1" 1 "#2" 4 [radius 30] [via x y z …]',
    de: 'pneumatik schlauch 8 "#1" 1 "#2" 4 [radius 30] [über x y z …]',
    desc: tr("hadice daného vnějšího průměru z přípojky do přípojky; do závitu vloží nástrčné šroubení sama, drží nejmenší poloměr ohybu a délku napíše do kusovníku. Překážky neobchází, cestu určí body za slovem přes. Po posunu: pneumatika hadice obnovit"),
  },
  {
    cmd: 'pneumatika přípojky ["#1"]',
    en: 'pneumatics ports ["#1"]',
    de: 'pneumatik anschlüsse ["#1"]',
    desc: tr("vypíše pneumatické přípojky (označení, závit nebo průměr, vnitřní či vnější) a hadice, které po posunu nesedí"),
  },
];
