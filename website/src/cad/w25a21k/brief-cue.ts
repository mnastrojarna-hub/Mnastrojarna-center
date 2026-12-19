/**
 * Vlna 25 kolo 14 (A21, stopa a21k – ověření kola 13, bod 2 (7)): OBECNÉ PRAVIDLO – věta zadání, které kontrola nerozumí,
 * vede na K POTVRZENÍ s citací věty; nikdy na NESHODA / BLOKOVÁNO a nikdy na tiché HOTOVO.
 *
 * Pojistka kola 11 (w25a21h/brief-unread.ts) hlídá jen věty S ČÍSLEM. Věta BEZ čísla se slovem změny nebo srovnání
 * („Make the hole twice as deep“, „Díru udělat o kus větší“, „The hole a bit closer to the edge“, „Bohrung etwas nach außen“)
 * dřív prošla tiše – model se starým rozměrem byl HOTOVO. Teď: věta bez čísla, která mluví o dílu nebo prvku (díra, deska,
 * kapsa, hrana, rozměr…) a má slovo změny / srovnání / míry („větší“, „closer“, „etwas“, „posunout“…), a kterou nepřečetl
 * žádný vzor (změna z → na, „X bude N“, násobek, posun, vypuštění díry, materiál), = otevřený bod K POTVRZENÍ (R23).
 * Zápor změny („ostatní beze změny“, „rest unchanged“, „sonst unverändert“) změnou není.
 * Čisté funkce; napojení jedním řádkem v w25gui/brief-op.ts.
 */
import { tr } from "../i18n";
import type { BriefVerdict } from "../w25gui/brief-check";
import { briefNormalize } from "../w25a21d/brief-normalize";
import { briefChanges } from "../w25a21/brief-change";
import { setChanges } from "../w25a21f/brief-set";
import { moveChanges } from "../w25a21g/brief-general";
import { holeDrops } from "../w25a21h/brief-drop";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const SENT = /(?<=[.!?])\s+|;\s+(?=\p{L})|\n+/u;
/** předmět: díl, prvek nebo rozměr */
const SUBJ = /(?<![\p{L}])(?:dir\w*|otvor\w*|vrt\w*|desk\w*|desc\w*|plech\w*|kvadr\w*|blok\w*|kaps\w*|drazk\w*|hran\w*|zavit\w*|rozmer\w*|tloust\w*|sirk\w*|delk\w*|vysk\w*|hloubk\w*|prumer\w*|hole\w*|bore\w*|plate|sheet|block|part|pocket\w*|slot\w*|groove\w*|edge\w*|thread\w*|dimension\w*|thickness|width|length|height|depth|diameter|bohrung\w*|\w+bohrung\w*|loch\w*|platte\w*|blech\w*|tasche\w*|nut\w*|kante\w*|gewinde\w*|mass\w*|dicke|breite|lange|hohe|tiefe|durchmesser)(?![\p{L}])/u;
/** slovo změny, srovnání nebo neurčité míry */
const CUE = /(?<![\p{L}])(?:zmen\w*|zvets\w*|zmens\w*|zvys\w*|sniz\w*|uprav\w*|posun\w*|presun\w*|prodlouz\w*|zkrat\w*|rozsir\w*|zuz\w*|prohloub\w*|zesil\w*|zten\w*|vets\w*|mens\w*|hlubs\w*|melc\w*|blize|bliz\w*|dal|dale|vic|vice|min|mene|trochu|kousek|kus|nekolik|vyrazne|mirne|change\w*|increas\w*|enlarg\w*|reduc\w*|modif\w*|move\w*|shift\w*|widen\w*|narrow\w*|extend\w*|shorten\w*|lengthen\w*|deepen\w*|bigger|larger|smaller|deeper|shallower|longer|shorter|wider|narrower|thicker|thinner|higher|lower|closer|nearer|further|farther|more|less|bit|slightly|somewhat|little|ander\w*|vergross\w*|verklein\w*|verschieb\w*|versetz\w*|verlanger\w*|verkurz\w*|vertief\w*|erweiter\w*|grosser\w*|kleiner\w*|tiefer\w*|flacher\w*|langer\w*|kurzer\w*|breiter\w*|schmaler\w*|dicker\w*|dunner\w*|naher\w*|weiter\w*|mehr|weniger|etwas|wenig|bisschen|aussen|innen)(?![\p{L}])/u;
/** zápor změny / potvrzení beze změny */
const NEG = /(?<![\p{L}])(?:beze?\s+zmen\w*|nic\s+(?:dalsiho\s+|jineho\s+)?nemen\w*|nemen\w*|nemenit|unchanged|unverandert|nothing\s+else|no\s+other\s+changes?|sonst\s+(?:alles\s+)?gleich|sonst\s+nichts|rest\s+(?:as\s+before|unchanged)|zbytek\s+plati|ostatni\s+plati|wie\s+bisher|as\s+before|beibehalt\w*|zachovat|keep\s+\w+)(?![\p{L}])/u;
/** materiál – změnu druhu materiálu čte w25a21i/brief-material-change.ts */
const MAT = /(?<![\p{L}])(?:material\w*|werkstoff\w*|ocel\w*|steel|stahl|nerez\w*|stainless|edelstahl|hlinik\w*|alumin\w*|mosaz\w*|brass|messing|plast\w*|kunststoff)(?![\p{L}])/u;

export type CueUnread = { text: string };

/** věty bez čísla se slovem změny, které žádný vzor nepřečetl */
export function cueUnread(briefs: readonly string[]): CueUnread[] {
  const out: CueUnread[] = [];
  const seen = new Set<string>();
  for (const t of briefs) {
    const os = t.split(SENT);
    const ns = briefNormalize(t).text.split(SENT);
    const same = os.length === ns.length;
    ns.forEach((s, i) => {
      if (/\d/.test(s)) return; // věty s číslem hlídá w25a21h/brief-unread.ts
      const f = fold(s);
      if (!SUBJ.test(f) || !CUE.test(f) || NEG.test(f) || MAT.test(f)) return;
      if (briefChanges(s).length || setChanges(s).length || moveChanges(s).length || holeDrops(s).length) return;
      const text = (same ? os[i] : s).trim();
      if (seen.has(text)) return;
      seen.add(text);
      out.push({ text });
    });
  }
  return out;
}

/** díra + slovo posunu / směru: věta mění polohu díry bez rozměru */
const HOLE_S = /(?<![\p{L}])(?:dir\w*|otvor\w*|vrt\w*|hole\w*|bore\w*|bohrung\w*|\w+bohrung\w*|loch\w*)(?![\p{L}])/u;
const MOVE_S = /(?<![\p{L}])(?:posun\w*|presun\w*|move\w*|shift\w*|verschieb\w*|versetz\w*|blize|bliz\w*|dal|dale|closer|nearer|further|farther|naher\w*|weiter\w*|aussen|innen|doprava|doleva|nahoru|dolu|vpravo|vlevo|right|left|up|down|rechts|links|oben|unten|outward\w*|inward\w*)(?![\p{L}])/u;

/** otevřené body K POTVRZENÍ do verdiktu A21 (bez NESHODY – nejasná věta nikdy neblokuje) */
export function cueVerdict(v: BriefVerdict, briefs: readonly string[]): void {
  const us = cueUnread(briefs);
  for (const u of us) {
    v.open.push(tr("K POTVRZENÍ (A21): věta zadání nepřečtena – „{0}“: MNCAD jí nerozumí (změna bez rozměru); potvrď význam u uživatele (R23), nebo zadání zapiš s rozměrem", u.text));
    v.pending += 1;
  }
  // věta posouvá díru bez rozměru („Díru posunout trochu doprava“) → poloha díry ze zadání už neplatí doslova: NESHODA polohy
  // díry se mění na K POTVRZENÍ (nejasná věta nikdy neblokuje; tiché HOTOVO to není – věta je otevřený bod výše)
  if (!us.some((u) => HOLE_S.test(fold(u.text)) && MOVE_S.test(fold(u.text))) || !v.mismatch.length) return;
  const posKey = tr("poloha díry {0}: model {1}; {2}, zadání {3}; {4}").split("{0}")[0];
  const moved = v.mismatch.filter((m) => m.startsWith(posKey));
  if (!moved.length) return;
  const misKey = "NESHODA (A21): výslovně zadaný rozměr má model jinak: {0} – oprav model podle zadání (upravit prvek ve stromu), nebo zapiš záměrnou změnu (kóta aN změna \"…\")";
  const misHead = tr(misKey).split("{0}")[0];
  v.mismatch = v.mismatch.filter((m) => !moved.includes(m));
  const at = v.open.findIndex((o) => o.startsWith(misHead));
  if (at >= 0) v.open.splice(at, 1);
  if (v.mismatch.length) v.open.unshift(tr(misKey, v.mismatch.slice(0, 8).join("; ") + (v.mismatch.length > 8 ? tr(" a další {0}", v.mismatch.length - 8) : "")));
  for (const m of moved) {
    v.open.push(tr("K POTVRZENÍ (A21): {0} – věta zadání mění polohu díry bez rozměru; novou polohu potvrdí uživatel (R23)", m));
    v.pending += 1;
  }
}
