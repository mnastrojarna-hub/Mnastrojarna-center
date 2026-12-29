/**
 * Začátek zakázky agenta: povinné kapitoly návodu, otisk dokumentace, nová zakázka a text odpovědi `zakázka začít`.
 * Oddělené od job.ts, protože čte celý návod pro AI – stránka ho po startu nepotřebuje (VE28-11).
 */
import { AGENT_GUIDE } from "./agent-guide";
import { AGENT_RULES_SHORT, AGENT_RULES_URL, fnv8, rulesFingerprint, rulesStamp, type PolicyLang } from "./agent-strict-policy";
import { tr } from "./i18n";
import { jobKindLabel, newJobId, type CadJob, type JobKind } from "./job";
import { quoteGuideText } from "./w25msg/guide-quote";
import { foreignStartBody } from "./w25msg3/start-intro";

/* ───────────────────────── kapitoly návodu podle druhu úlohy ───────────────────────── */

/**
 * Kapitoly návodu pro AI (`agent-guide.ts`) povinné pro druh úlohy – začátek nadpisu (## nebo ###). Test hlídá, že každá
 * existuje; text kapitoly = od nadpisu po další nadpis stejné nebo vyšší úrovně.
 */
export const JOB_CHAPTERS: Record<JobKind, readonly string[]> = {
  model: ["Zakázka a hlavička stavu", "Kontrola před předáním modelu nebo výkresu", "Žádné tiché změny a přísný režim", "Stav prvku: ✓ / ⚠ / ✗", "Zpětná vazba a doporučený postup pro agenta", "Omezení"],
  drawing: ["Zakázka a hlavička stavu", "Kontrola před předáním modelu nebo výkresu", "Pravidla výkresu pro agenty R8–R22", "Přesnost a předání", "Postup (vždy v tomto pořadí)", "Výkres strojařsky – razítko, odkazy", "Žádné tiché změny a přísný režim"],
  assembly: ["Zakázka a hlavička stavu", "Kontrola před předáním modelu nebo výkresu", "Sestava textem – plochy, vazby, komponenty", "Kontrola modelu, porovnání s referencí a třídy kolizí", "Žádné tiché změny a přísný režim", "Stav prvku: ✓ / ⚠ / ✗"],
  redraw: ["Zakázka a hlavička stavu", "Přesnost a předání", "Model nebo výkres podle předlohy – kontrola 1:1", "Překreslení výkresu zákazníka 1 : 1", "Předloha v dokumentu: DWG / DXF / PDF zákazníka", "Pravidla výkresu pro agenty R8–R22", "Žádné tiché změny a přísný režim"],
};

type Heading = { level: number; title: string; at: number };
function headings(md: string): Heading[] {
  const out: Heading[] = [];
  const re = /^(#{2,4}) (.+)$/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(md))) out.push({ level: m[1].length, title: m[2].trim(), at: m.index });
  return out;
}

/** text kapitoly návodu podle začátku nadpisu (bez ohledu na `\``); null = kapitola v návodu není */
export function guideChapter(prefix: string, md: string = AGENT_GUIDE): { title: string; text: string } | null {
  const plain = (s: string) => s.replace(/`/g, "");
  const hs = headings(md);
  const i = hs.findIndex((h) => plain(h.title).startsWith(plain(prefix)));
  if (i < 0) return null;
  const h = hs[i];
  const next = hs.slice(i + 1).find((x) => x.level <= h.level);
  return { title: plain(h.title), text: md.slice(h.at, next ? next.at : md.length).trimEnd() };
}

/** kapitoly povinné pro druh úlohy s jejich textem */
export const jobChapters = (kind: JobKind): { title: string; text: string }[] => JOB_CHAPTERS[kind].map((p) => guideChapter(p)).filter((c): c is { title: string; text: string } => !!c);

/** otisk verze dokumentace pro agenty: návod pro AI + pravidla */
export const docsFingerprint = (): string => fnv8(AGENT_GUIDE + "\n" + rulesFingerprint());

export function newJob(kind: JobKind, title: string | undefined, now: number, rnd?: number): CadJob {
  return { v: 1, id: newJobId(now, rnd), kind, ...(title ? { title } : {}), started: new Date(now).toISOString(), rules: rulesFingerprint(), docs: docsFingerprint(), journal: [] };
}

/** řádky odpovědi `zakázka začít` (konzole, plný protokol, `mcad start`): pravidla, otisky a TEXT povinných kapitol */
export function jobStartText(job: CadJob, lang: PolicyLang): string[] {
  const chapters = jobChapters(job.kind);
  return [
    tr("✓ zakázka {0} začata – druh {1}{2}", job.id, jobKindLabel(job.kind), job.title ? tr(", název „{0}“", job.title) : ""),
    tr("Pravidla (závazná, {0}):", rulesStamp()),
    AGENT_RULES_SHORT[lang],
    tr("Úplná pravidla: {0}", AGENT_RULES_URL[lang]),
    // kolo 11 (msg3, bod 7): en/de bez citace českých kapitol – odkaz na pravidla v jazyce agenta + cesta v tom jazyce
    ...(foreignStartBody(job.docs, lang) ?? [
      tr("Otisk dokumentace: {0} · kapitoly povinné pro druh úlohy (přečti je celé – text následuje):", job.docs),
      ...chapters.map((c, i) => `  ${i + 1}. ${c.title}`),
      "",
      ...chapters.map((c) => quoteGuideText(c.text)), // kolo 9 (msg): citace bez řádků se značkou protokolu na začátku
    ]),
    "",
    tr("Každá odpověď končí hlavičkou J (zakázka, ověřeno, otevřené body, chybějící kóty, pět verdiktů) a P (pravidlo pro další krok); chyba nese radu „?“ s kapitolou."),
  ];
}
