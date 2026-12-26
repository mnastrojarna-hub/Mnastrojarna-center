/**
 * TV27-02 až 05: textové příkazy práce s hotovými tělesy (CS / EN / DE).
 *
 *   umístit <těleso> F3 k F12 [E4 k E9] [odsazení N] [obráceně] [natočit A]     čísla ploch a hran jako ve `výpis`
 *   odečíst <od čeho> <co> [vůle N] [ponechat]                                 = sloučit … odebrat
 *   sloučit <cíl> <nástroj> … [vůle N]                                          vůle v agent.ts přes takeClearance
 *   pole celé [těleso X] N rozteč P … [vynechat 2 3]                            slova „celé“ a „vynechat“ přes patternExtras
 *   smazat těleso X · těleso aktualizovat
 */
import { tr } from "../i18n";
import type { Ref } from "../refs";
import { uid, type Feature } from "../types";
import { WHOLE_BODY } from "../pattern-sources";
import type { PlacePair } from "./place";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const W = (...w: string[]) => new Set(w.map(fold));
const PLACE_HEAD = W("umístit", "usadit", "place", "seat", "platzieren", "setzen");
const CUT_HEAD = W("odečíst", "subtract", "abziehen");
const DEL_HEAD = W("smazat", "odstranit", "delete", "remove", "löschen", "loeschen", "entfernen");
const BODY = W("těleso", "solid", "body", "körper", "koerper");
const TO = W("v", "at", "bei", "k", "ke", "na", "do", "to", "onto", "on", "an", "auf", "in");
const OFFSET = W("odsazení", "mezera", "offset", "gap", "abstand", "versatz");
const FLIP = W("obráceně", "otočit", "reverse", "flip", "umgekehrt", "gedreht");
const TURN = W("natočit", "natočení", "turn", "rotation", "drehen", "drehung");
const CLEAR = W("vůle", "clearance", "spiel");
const KEEP = W("ponechat", "keep", "behalten");
const WHOLE = W("celé", "celého", "whole", "ganz", "ganzen", "ganzer");
const SKIP = W("vynechat", "bez", "skip", "without", "auslassen", "ohne");
const UPDATE = W("aktualizovat", "obnovit", "update", "refresh", "aktualisieren");
const isNum = (t: string | undefined) => t !== undefined && /^[+-]?(\d+[.,]?\d*|[.,]\d+)(mm|°)?$/i.test(t);
const num = (t: string) => parseFloat(t.replace(",", "."));
const bodyName = (t: string) => (/^\d+$/.test(t) ? `Těleso ${t}` : t);
const ENT = /^([FE])(\d+)$/i;
const refOf = (t: string | undefined): Ref | null => {
  const m = t ? ENT.exec(t) : null;
  if (!m) return null;
  if (+m[2] < 1) throw new Error(tr("čísla ploch a hran začínají 1 (F1, E1) – „{0}“", t!));
  return { kind: m[1].toUpperCase() === "F" ? "face" : "edge", index: +m[2] - 1 } as Ref;
};

export type BodiesLine = { feature: Feature } | { refresh: true };
/** null = jiný příkaz */
export function parseBodiesLine(tokens: string[], named: (label: string) => string): BodiesLine | null {
  const h = fold(tokens[0] ?? "");
  const rest = tokens.slice(1);
  if (BODY.has(h) && rest.length === 1 && UPDATE.has(fold(rest[0]))) return { refresh: true };
  if (DEL_HEAD.has(h) && BODY.has(fold(rest[0] ?? "")) && rest.length >= 2) {
    if (rest.length > 2) throw new Error(tr("smazat těleso bere jeden název nebo číslo: smazat těleso 2 · smazat těleso \"Čep\""));
    return { feature: { id: uid(), name: named(tr("Smazat těleso")), type: "ext", ext: "body.delete", data: { body: bodyName(rest[1]) } } };
  }
  if (CUT_HEAD.has(h)) {
    const c = takeClearance(rest);
    const names = c.tokens.filter((t) => !KEEP.has(fold(t)) && !BODY.has(fold(t)));
    if (names.length !== 2) throw new Error(tr("odečíst potřebuje dvě tělesa: odečíst <od čeho> <co> [vůle 0,1] [ponechat] – např. odečíst 1 2"));
    return { feature: { id: uid(), name: named(tr("Odečíst těleso")), type: "combine", target: bodyName(names[0]), tool: bodyName(names[1]), op: "cut", keepTool: c.tokens.some((t) => KEEP.has(fold(t))), ...(c.clearance ? { clearance: c.clearance } : {}) } };
  }
  if (!PLACE_HEAD.has(h)) return null;
  const usage = tr("umístit <těleso> <plocha nebo hrana na něm> k <plocha nebo hrana jinde> [další dvojice] [odsazení N] [obráceně] [natočit úhel] – např. umístit \"Čep\" F3 k F12");
  const tk = rest.filter((t, i) => !(i === 0 && BODY.has(fold(t))));
  if (!tk.length || refOf(tk[0])) throw new Error(tr("umístit: chybí těleso, které se posouvá – {0}", usage));
  const body = bodyName(tk[0]);
  const pairs: PlacePair[] = [];
  let turn: number | undefined;
  const last = () => {
    if (!pairs.length) throw new Error(tr("umístit: nejdřív dvojice ploch, pak volby – {0}", usage));
    return pairs[pairs.length - 1];
  };
  for (let i = 1; i < tk.length; i++) {
    const w = fold(tk[i]);
    const a = refOf(tk[i]);
    if (a) {
      const j = TO.has(fold(tk[i + 1] ?? "")) ? i + 2 : i + 1;
      const b = refOf(tk[j]);
      if (!b) throw new Error(tr("umístit: k „{0}“ chybí druhá plocha nebo hrana – {1}", tk[i], usage));
      pairs.push({ a, b });
      i = j;
    } else if (OFFSET.has(w) || TURN.has(w)) {
      if (!isNum(tk[i + 1])) throw new Error(tr("umístit: za „{0}“ patří číslo", tk[i]));
      const v = num(tk[++i]);
      if (OFFSET.has(w)) last().offset = v;
      else turn = v;
    } else if (FLIP.has(w)) last().flip = true;
    else throw new Error(tr("umístit: „{0}“ neznám – {1}", tk[i], usage));
  }
  last();
  return { feature: { id: uid(), name: named(tr("Umístit k")), type: "ext", ext: "body.place", data: { body, pairs, ...(turn !== undefined ? { turn } : {}) } } };
}

/** „vůle N“ vyjme z řádku sloučit / odečíst */
export function takeClearance(tokens: string[]): { tokens: string[]; clearance?: number } {
  const i = tokens.findIndex((t) => CLEAR.has(fold(t)));
  if (i < 0) return { tokens };
  if (!isNum(tokens[i + 1]) || !(num(tokens[i + 1]) > 0)) throw new Error(tr("vůle potřebuje kladné číslo – mezera na stranu v mm: sloučit 1 2 odebrat vůle 0,1"));
  return { tokens: [...tokens.slice(0, i), ...tokens.slice(i + 2)], clearance: num(tokens[i + 1]) };
}

/** „celé“ a „vynechat 2 3“ vyjme z řádku pole; `apply` je doplní do hotového prvku */
export function patternExtras(cmd: string, tokens: string[]): { tokens: string[]; apply?: (f: Feature) => void } {
  if (cmd !== "pattern") return { tokens };
  const out: string[] = [];
  const skip: number[] = [];
  let whole = false;
  for (let i = 0; i < tokens.length; i++) {
    const w = fold(tokens[i]);
    if (WHOLE.has(w)) whole = true;
    else if (SKIP.has(w) && isNum(tokens[i + 1])) {
      while (/^\d+$/.test(tokens[i + 1] ?? "")) skip.push(+tokens[++i]);
    } else out.push(tokens[i]);
  }
  if (!whole && !skip.length) return { tokens };
  return {
    tokens: out,
    apply: (f) => {
      if (f.type !== "pattern") return;
      if (whole) {
        f.featureId = WHOLE_BODY;
        f.featureIds = [WHOLE_BODY];
      }
      if (skip.length) f.skip = [...new Set(skip)].sort((a, b) => a - b);
    },
  };
}
