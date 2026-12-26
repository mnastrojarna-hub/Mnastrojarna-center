/**
 * Vlna 25 kolo 15 (A21, stopa a21m – ověření kola 14, kap. 2 (7)): VĚTA BEZ ROZPOZNANÉ ZMĚNY NESMÍ DÁT TICHÉ HOTOVO.
 *
 * „Make the thing like last time but different, see call.“ a „Das Ding bitte so wie beim letzten Mal, aber anders, siehe
 * Telefonat.“ jako doplněk zadání dřív prošly jako HOTOVO (cs obdoba už byla K POTVRZENÍ – pojistka kola 14 brief-cue.ts
 * chce předmět „díra / deska“ a slovo změny). Teď platí obecně:
 *  - DOPLNĚK ZADÁNÍ (`zadání doplnit "…"`) je pokyn ke změně: každá jeho věta bez čísla, ze které MNCAD nepřečte žádnou změnu
 *    (z → na, „X bude N“, násobek, posun, vypuštění díry, materiál), a která není jen zápor změny („zbytek platí“, „rest
 *    unchanged“), pozdrav nebo poděkování, je otevřený bod K POTVRZENÍ s doslovnou citací (R23);
 *  - v ZADÁNÍ i doplňku je takovým bodem věta bez čísla s odkazem mimo zadání („jako minule“, „like last time“, „wie
 *    besprochen“, „viz telefonát“, „see call“) nebo s neurčitou mírou („nějak“, „somehow“, „irgendwie“, „anders“).
 * Věty s číslem hlídá w25a21h/brief-unread.ts. Nikdy NESHODA (nejasná věta neblokuje). Čisté funkce; napojení jedním
 * řádkem v w25gui/brief-op.ts.
 */
import { tr } from "../i18n";
import type { BriefVerdict } from "../w25gui/brief-check";
import { briefNormalize } from "../w25a21d/brief-normalize";
import { briefChanges } from "../w25a21/brief-change";
import { setChanges } from "../w25a21f/brief-set";
import { moveChanges } from "../w25a21g/brief-general";
import { holeDrops } from "../w25a21h/brief-drop";
import { briefMaterials } from "../w25a21f/brief-material";
import { refersOutside } from "../w25verd17/vague-ref"; // kolo 17 (verd): odkaz na náčrt / přílohu / poradu

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const SENT = /(?<=[.!?])\s+|;\s+(?=\p{L})|\n+/u;
/** zápor změny / potvrzení beze změny */
const NEG = /(?<![\p{L}])(?:beze?\s+zmen\w*|nic\s+(?:dalsiho\s+|jineho\s+)?nemen\w*|nemen\w*|unchanged|unverandert|nothing\s+else|no\s+other\s+changes?|sonst\s+(?:alles\s+)?gleich|sonst\s+nichts|rest\s+(?:as\s+before|unchanged|bleibt\w*|stays|remains)|everything\s+else|all\s+else|alles\s+andere|zbytek\s+(?:plati|zustava)|ostatni\s+(?:plati|zustava|beze)|wie\s+bisher|as\s+before|beibehalt\w*|zachovat|keep\s+\w+)(?![\p{L}])/u;
/** pozdrav, poděkování, podpis */
const COURTESY = /^(?:dobry\s+den|dekuji|dekujeme|diky|s\s+pozdravem|zdravim|hi|hello|dear\s+\w+|thanks?|thank\s+you|regards|best\s+regards|kind\s+regards|cheers|hallo|guten\s+tag|danke|vielen\s+dank|mit\s+freundlichen\s+grussen|gruss\w*|lg)(?:\s+\p{L}+)?[\s,!.]*$/u;
/** odkaz mimo zadání (minule, telefonát, schůzka, vzorek) */
const ELSEWHERE = /(?<![\p{L}])(?:jako\s+minule|jak\s+minule|minule|last\s+time|like\s+before|letzten?\s+mal|letztes\s+mal|wie\s+(?:besprochen|vereinbart|abgesprochen)|as\s+(?:discussed|agreed)|jak\s+jsme\s+(?:se\s+)?(?:bavili|domluvili|probirali|rikali)|viz\s+\p{L}+|see\s+(?:the\s+)?(?:call|email|e-mail|mail|chat|meeting|phone)|siehe\s+\p{L}+|telefon\w*|call|phone|chat|meeting|schuzk\w*|besprechung\w*|vzorek|vzorku|sample|muster|you\s+know|sie\s+wissen|vite\s+(?:jak|co))(?![\p{L}])/u;
/** neurčitá míra / způsob */
const HEDGE = /(?<![\p{L}])(?:nejak\w*|somehow|different\w*|irgendwie|anders|bisschen|a\s+bit|trochu)(?![\p{L}])/u;

/** věty; zkratka před tečkou („Rev. B: …“, „Pos.“, „Nr.“, „č.“, „ca.“) větu nekončí */
function pieces(t: string): string[] {
  const out: string[] = [];
  let carry = "";
  for (const p of t.split(SENT)) {
    const q = carry ? `${carry} ${p}` : p;
    if (/^(?:\p{L}{1,4}\.)+$/u.test(p.trim()) || /(?:^|\s)(?:rev|pos|nr|no|č|ca|cca|tj|tzv|bzw|z\.\s?b|e\.\s?g|i\.\s?e|vgl|abs|obr|fig|abb)\.$/iu.test(q.trim())) { carry = q; continue; }
    out.push(q);
    carry = "";
  }
  if (carry) out.push(carry);
  return out;
}

export type VagueSentence = { text: string; why: "amend" | "vague" };

/** změna, kterou MNCAD z věty přečte */
function readsChange(s: string): boolean {
  const n = briefNormalize(s).text;
  return briefChanges(n).length > 0 || setChanges(n).length > 0 || moveChanges(n).length > 0 || holeDrops(n).length > 0 || briefMaterials([s]).length > 0;
}

/** věty bez čísla bez rozpoznané změny: v doplňcích každá, v zadání jen s odkazem mimo zadání / neurčitou mírou */
export function vagueSentences(briefs: readonly string[], amends: readonly string[], /** kolo 17 (verd): dokument má předlohu – odkaz na přílohu podklad má */ attached = false): VagueSentence[] {
  const out: VagueSentence[] = [];
  const seen = new Set<string>();
  const isAmend = new Set(amends.map((a) => a.replace(/\s+/g, " ").trim()));
  for (const t of briefs) {
    const amend = isAmend.has(t.replace(/\s+/g, " ").trim());
    for (const raw of pieces(t)) {
      const s = raw.trim();
      if (!s || /\d/.test(s)) continue;
      const f = fold(s).replace(/[„“”"]/g, "");
      const core = f.replace(/^[\p{L}\s]{1,30}:\s*/u, ""); // „Pokyn zákazníka: …“
      if (!/\p{L}{2}/u.test(core) || COURTESY.test(core.trim()) || (NEG.test(core) && !ELSEWHERE.test(core) && !HEDGE.test(core.replace(NEG, " ")))) continue;
      const vague = ELSEWHERE.test(core) || HEDGE.test(core) || refersOutside(core, attached);
      if (!vague && !amend) continue;
      if (readsChange(s)) continue;
      if (seen.has(s)) continue;
      seen.add(s);
      out.push({ text: s, why: vague ? "vague" : "amend" });
    }
  }
  return out;
}

/** otevřené body K POTVRZENÍ do verdiktu A21 (bez NESHODY) – věta, kterou už cituje jiný otevřený bod, jen jednou */
export function vagueVerdict(v: BriefVerdict, briefs: readonly string[], amends: readonly string[], attached = false): void {
  for (const u of vagueSentences(briefs, amends, attached)) {
    if (v.open.some((o) => o.includes(`„${u.text}“`))) continue;
    v.open.push(
      u.why === "vague"
        ? tr("K POTVRZENÍ (A21): věta zadání nepřečtena – „{0}“: odkazuje mimo zadání nebo nemá míru (minule, telefonát, „nějak“); MNCAD z ní nepozná, co se má změnit – potvrď význam u uživatele (R23), nebo zadání zapiš s rozměrem", u.text)
        : tr("K POTVRZENÍ (A21): věta doplňku zadání nepřečtena – „{0}“: MNCAD z ní nepozná žádnou změnu; potvrď význam u uživatele (R23), nebo doplněk zapiš s rozměrem", u.text),
    );
    v.pending += 1;
  }
}
