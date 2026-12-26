/**
 * Vlna 25 kolo 11 (stopa r24y, nález ověření kola 10 R24 1e): texty dokumentu, které jdou do PDF výkresu a do podepsané
 * zprávy (poznámky výkresu, buňky razítka, popis revize, popis plochy, materiál, buňky kusovníku, název listu), projdou při
 * `předat` detektorem žádostí místa „drawing“ (w25r24y/agent-requests.ts).
 *
 * Dřív šel detektorem jen název dílu, poznámka a důvod předání: „Rozměry zkontrolujte před výrobou“, „Kóty ověří zákazník“
 * v poznámce výkresu nebo materiál „S235 – ověřte u dodavatele“ daly HOTOVO s tím textem v PDF. Nově = ✗ `handover.agent-text`
 * s místem a otevřený bod → předání BLOKOVÁNO (text v dokumentu zůstane – žádná tichá oprava; agent ho opraví a předá znovu).
 * Běžné výrobní poznámky („100% kontrola rozměrů“, „Závity kontrolovat kalibrem“, „Kalit a popustit“, „Nekótovaná sražení
 * 0,5×45°“) žádost nejsou – výrobní pokyn bez adresáta.
 */
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import { auditItems, freeTextLines } from "../drawing-notes-rules";
import { coded, type OpCtx } from "../engine/ops/util";
import { requestsIn } from "./agent-requests";

export type DocText = { key: string; where: string; text: string };

const SKIP = /\|meta:(?:viewLabels|logo)$|\|doc:name$|\|ann:/;

/** popis místa textu pro hlášku */
function whereOf(key: string, doc: Pick<CadDoc, "drawings">): string {
  const [si, k] = [Number(key.split("|")[0]), key.split("|").slice(1).join("|")];
  const sheet = si >= 0 ? (doc.drawings?.[si]?.name ?? tr("list {0}", si + 1)) : "";
  const at = sheet ? `${sheet}: ` : "";
  if (k === "doc:material") return tr("materiál");
  if (k.startsWith("meta:note")) return `${at}${tr("poznámka výkresu")}`;
  if (k.startsWith("meta:sheetName") || k.startsWith("meta:drawingName")) return `${at}${tr("název listu")}`;
  if (k.startsWith("meta:")) return `${at}${tr("razítko")} ${k.slice(5)}`;
  if (k.startsWith("rev:")) return `${at}${tr("popis revize {0}", k.slice(4))}`;
  if (k.startsWith("pmi:")) return tr("popis plochy");
  if (k.startsWith("comp:")) return tr("kusovník");
  return `${at}${k}`;
}

/** texty dokumentu, které jdou do PDF výkresu / zprávy (bez názvu dílu – ten kontroluje handover-agent-text) */
export function docTexts(doc: CadDoc): DocText[] {
  const out: DocText[] = [];
  for (const [key, text] of auditItems(doc)) if (!SKIP.test(key) && text.trim()) out.push({ key, where: whereOf(key, doc), text });
  if (doc.drawings?.length)
    for (const x of freeTextLines(doc)) {
      if (x.key === "meta:note") continue; // už výše (razítko / poznámka listu)
      const sheet = doc.drawings[x.sheet]?.name ?? tr("list {0}", x.sheet + 1);
      // kóta / popis díry: „?“ je značka R23 („Ø8 skrz (poloha?)“ = K POTVRZENÍ), ne otázka na čtenáře – posuzují se jen
      // slova; jinde jen „?“ v závorce za údajem („(poloha?)“)
      const text = x.kind === "dim" || x.kind === "callout" ? x.text.replace(/\?/g, " ") : x.text.replace(/\(([^()]*?)\s*\?\)/g, "($1)");
      out.push({ key: `${x.sheet}|${x.key}`, where: `${sheet}: ${x.ref}`, text });
    }
  return out;
}

const cut = (s: string) => (s.length > 60 ? `${s.slice(0, 58)}…` : s);

/** ✗ `handover.agent-text` za každý text dokumentu se žádostí; vrací otevřené body předání (prázdné = nic) */
export function flagDocTexts(ctx: OpCtx, doc: CadDoc | null | undefined): string[] {
  if (!doc) return [];
  const open: string[] = [];
  for (const t of docTexts(doc)) {
    const hits = requestsIn(t.text, "drawing");
    if (!hits.length) continue;
    coded(ctx, "handover.agent-text", { args: [t.where, cut(t.text.replace(/\s+/g, " ").trim()), hits.slice(0, 2).join("; ")] });
    open.push(tr("{0} „{1}“ žádá o kontrolu nebo přenáší odpovědnost (R24) – text jde do výkresu; oprav ho a předat znovu", t.where, cut(t.text.replace(/\s+/g, " ").trim())));
  }
  return open;
}
