/**
 * Vlna 28, SI28-10 a SI28-14 – příkaz `souběh …` (EN `coupled`, DE `kopplung`): proudění kolem dílu nebo uvnitř dílu rovnou zatíží díl
 * tlakem a teplotou a výsledek se posoudí proti zadaným mezím. Řádek se skládá ze zadání, která už existují:
 *
 *   souběh tunel vzduch 20 rychlost 40 m/s směr +X pevnost podpora -Z bezpečnost 1,5 průhyb 0,2 mm
 *   souběh proudění voda 80 vstup 1 průtok 20 l/min výstup 2 tlak 6 bar teplo proudění horní 10 20 pevnost podpora F1
 *   souběh kontrola tunel vzduch výška 3000 m rychlost 60 m/s pevnost podpora -Z
 */
import { tr } from "../i18n";
import { channelLine, parseChannelLine, type ChannelRunCmd } from "../w28kanaly/parse";
import { parseStrengthLine, type StrengthCmd } from "../w28pevnost/parse";
import { fold, take, type Quantity } from "../w28potrubi/units";
import { heatLine, parseHeatLine, type HeatCmd } from "../w28teplo/parse";
import { parseTunnelLine, tunnelLine, type TunnelCmd } from "../w28tunel/parse";

export type Flow = { way: "out"; cmd: TunnelCmd; /** výška letu m – stav vzduchu podle standardní atmosféry */ h?: number } | { way: "in"; cmd: ChannelRunCmd };
export type CoupleCmd = {
  flow: Flow;
  /** podmínky navíc; smáčené plochy bez podmínky si přestup z proudění doplní samy */
  heat?: HeatCmd;
  strength: StrengthCmd;
  /** žádaná bezpečnost k mezi kluzu a dovolené posunutí mm */
  safety: number;
  move?: number;
  /** jen zkontrolovat zadání, nepočítat */
  check: boolean;
  picture: boolean;
  /** zadání pevnosti, jak bylo napsané (protokol) */
  text: string;
};
export const SAFETY = 1.5;
const HEAD = new Set(["soubeh", "coupled", "kopplung"]);
const set = (...w: string[]) => new Set(w.map(fold));
const TUNNEL = set("tunel", "windtunnel", "windkanal");
const CHANNEL = set("proudění", "flow", "strömung");
const HEAT = set("teplo", "heat", "wärme");
const STRENGTH = set("pevnost", "strength", "festigkeit");
const CHECK = set("kontrola", "check", "prüfen");
const SAFE = set("bezpečnost", "safety", "sicherheit");
const MOVE = set("průhyb", "deflection", "durchbiegung");
const HIGH = set("výška", "altitude", "höhe");
const PICTURE = set("obrázek", "picture", "bild");

export const coupleUsage = () => tr("souběh [kontrola] tunel vzduch 20 rychlost 40 m/s [výška 3000 m] … | proudění voda 80 vstup 1 průtok 20 l/min výstup 2 … [teplo zdroj 50 …] pevnost podpora <plochy> [bezpečnost 1,5] [průhyb 0,2 mm] [obrázek]");

/** null = jiný příkaz; chyba zápisu = výjimka */
export function parseCoupleLine(line: string): CoupleCmd | null {
  const all = line.trim().split(/\s+/);
  if (!HEAD.has(fold(all[0]).replace(/:$/, ""))) return null;
  const bad = (t: string): never => {
    throw new Error(`${tr("souběh")}: ${t} – ${coupleUsage()}`);
  };
  const o: { check: boolean; picture: boolean; safety?: number; move?: number; h?: number } = { check: false, picture: false };
  const w: string[] = [];
  for (let i = 1; i < all.length; ) {
    const f = fold(all[i]);
    const num = (q: Quantity, ok: (n: number) => boolean): number => {
      const t = take(all, i + 1, q);
      if (!t) return bad(tr("za „{0}“ chybí číslo", all[i]));
      if (t.unit || !Number.isFinite(t.v) || !ok(t.v)) return bad(tr("„{0}“ má neplatnou hodnotu {1}", all[i], all[i + 1]));
      i = t.next;
      return t.v;
    };
    if (CHECK.has(f)) [o.check, i] = [true, i + 1];
    else if (PICTURE.has(f)) [o.picture, i] = [true, i + 1];
    else if (SAFE.has(f)) o.safety = num("none", (n) => n >= 1 && n <= 100);
    else if (MOVE.has(f)) o.move = num("size", (n) => n > 0) * 1000;
    else if (HIGH.has(f)) o.h = num("length", (n) => n >= 0 && n <= 20_000);
    else w.push(all[i++]);
  }
  const s = w.findIndex((x) => STRENGTH.has(fold(x)));
  if (s < 0) bad(tr("chybí, čím je díl držený (pevnost podpora -Z)"));
  const t = w.findIndex((x, i) => i > 0 && i < s && HEAT.has(fold(x)));
  const head = fold(w[0]);
  const part = (a: number, b: number) => w.slice(a, b).join(" ");
  const first = part(0, t < 0 ? s : t);
  let flow: Flow;
  if (TUNNEL.has(head)) {
    const cmd = parseTunnelLine(first)!;
    if (o.h !== undefined && cmd.fluid.kind !== "air") bad(tr("výška mění jen vzduch – u jiné tekutiny ji nezadávejte"));
    flow = { way: "out", cmd, ...(o.h !== undefined ? { h: o.h } : {}) };
  } else if (CHANNEL.has(head)) {
    const cmd = parseChannelLine(first)!;
    if (cmd.k === "list") return bad(tr("otvory vypíše samostatný příkaz proudění otvory"));
    if (o.h !== undefined) bad(tr("výška patří k obtékání vzduchem, ne k proudění v dílu"));
    flow = { way: "in", cmd };
  } else return bad(tr("první slovo je tunel (kolem dílu), nebo proudění (uvnitř dílu)"));
  let heat: HeatCmd | undefined;
  if (t >= 0) {
    // samotné „teplo“ nebo jen výchozí teplota = díl se ohřeje jen od tekutiny; podmínka se doplní až z proudění
    const text = part(t, s);
    heat = parseHeatLine(`${text} zdroj 1`)!;
    heat.source = (heat.source ?? 0) - 1 || undefined;
    if (heat.time) bad(tr("souběh počítá ustálený stav, čas se nezadává – ohřev v čase počítá příkaz teplo"));
  }
  const text = part(s + 1, w.length);
  const strength = parseStrengthLine(`pevnost ${text}`, true)!;
  if (strength.dT) bad(tr("ohřátí se bere z teploty tekutiny, za slovem pevnost se nezadává"));
  if (strength.modes || strength.spin || strength.cycles) bad(tr("kmity, otáčky a cykly počítá samostatný příkaz pevnost"));
  return { flow, ...(heat ? { heat } : {}), strength, safety: o.safety ?? SAFETY, ...(o.move ? { move: o.move } : {}), check: o.check, picture: o.picture, text };
}
const n = (v: number) => String(Number(v.toPrecision(6)));
/** totéž zadání zpátky jako příkaz (protokol) */
export function coupleLine(c: CoupleCmd): string {
  const q = c.heat && !c.heat.bounds.length && !c.heat.source ? `teplo${c.heat.start !== undefined ? ` výchozí ${n(c.heat.start)}` : ""}${c.heat.limit !== undefined ? ` dovoleno ${n(c.heat.limit)}` : ""}` : c.heat ? heatLine(c.heat) : "";
  return [
    "souběh",
    c.check ? "kontrola" : "",
    c.flow.way === "out" ? tunnelLine(c.flow.cmd) : channelLine(c.flow.cmd),
    c.flow.way === "out" && c.flow.h !== undefined ? `výška ${n(c.flow.h)} m` : "",
    q,
    `pevnost ${c.text}`,
    `bezpečnost ${n(c.safety)}`,
    c.move ? `průhyb ${n(c.move)} mm` : "",
    c.picture ? "obrázek" : "",
  ].filter(Boolean).join(" ");
}

export const COUPLE_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  {
    cmd: "souběh tunel vzduch 20 rychlost 40 m/s směr +X [výška 3000 m] [teplo zdroj 50 [výchozí 20] [dovoleno 80]] pevnost podpora -Z [bezpečnost 1.5] [průhyb 0.2 mm] [obrázek]",
    en: "coupled windtunnel air 20 speed 40 m/s direction +X [altitude 3000 m] [heat source 50 [initial 20] [allowed 80]] strength support -Z [safety 1.5] [deflection 0.2 mm] [picture]",
    de: "kopplung windkanal luft 20 geschwindigkeit 40 m/s richtung +X [höhe 3000 m] [wärme quelle 50 [anfang 20] [zulässig 80]] festigkeit lager -Z [sicherheit 1.5] [durchbiegung 0.2 mm] [bild]",
    desc: tr("proudění kolem dílu ho rovnou zatíží: tlak na povrchu a teplota tekutiny přejdou do pevnosti a program řekne, jestli díl vyhovuje, kde je nejslabší a proč; počítá tunel, podle potřeby teplo, a pevnost po sobě"),
  },
  {
    cmd: "souběh proudění voda 80 vstup 1 průtok 20 l/min výstup 2 tlak 6 bar [teplo proudění ostatní 10 20] pevnost podpora F1 [bezpečnost 1.5] [průhyb 0.2 mm]",
    en: "coupled flow water 80 inlet 1 flow 20 l/min outlet 2 pressure 6 bar [heat convection rest 10 20] strength support F1 [safety 1.5] [deflection 0.2 mm]",
    de: "kopplung strömung wasser 80 einlass 1 durchfluss 20 l/min auslass 2 druck 6 bar [wärme konvektion rest 10 20] festigkeit lager F1 [sicherheit 1.5] [durchbiegung 0.2 mm]",
    desc: tr("totéž pro tekutinu uvnitř dílu: tlak na stěny kanálů a teplota kapaliny zatíží díl"),
  },
  {
    cmd: "souběh kontrola tunel voda 15 rychlost 2 m/s pevnost podpora -Z",
    en: "coupled check windtunnel water 15 speed 2 m/s strength support -Z",
    de: "kopplung prüfen windkanal wasser 15 geschwindigkeit 2 m/s festigkeit lager -Z",
    desc: tr("jen zkontroluje zadání před výpočtem: co chybí, co je mimo meze a co program předpokládá"),
  },
];
