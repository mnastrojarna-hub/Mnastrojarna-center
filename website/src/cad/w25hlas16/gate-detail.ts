/**
 * Vlna 25 kolo 16 (stopa hlas, HL16-7): podklad k reprodukci pro hlášení kontroly tahu / předání (`queueGateIssue`):
 * otisk kitu, příkaz, stav zakázky, jazyk rozhraní a – když kontrola něco citovala – OČIŠTĚNÉ věty agenta (nejvýš 3).
 * `key` jde do otisku hlášení: jiná věta = jiné hlášení (dřív se různé věty slily do jednoho „claims 1“).
 */
import crypto from "node:crypto";
import { redactSentence } from "./redact";
import { jobNames, reproTail, sentenceLang } from "./repro-context";

export function gateDetail(o: { dir: string; cmd: string; sentences?: readonly string[] }): { text: string; key: string } {
  const names = jobNames(o.dir);
  const xs = [...new Set((o.sentences ?? []).map((s) => s.trim()).filter(Boolean))].slice(0, 3).map((s) => redactSentence(s, names, 300));
  const lang = xs.length ? sentenceLang((o.sentences ?? []).join(" ")) : undefined;
  const tail = reproTail({ dir: o.dir, cmd: o.cmd, ...(lang ? { lang } : {}) });
  const text = xs.length ? `${tail} · sentence: ${xs.join(" | ")}` : tail;
  const key = xs.length ? ` s:${crypto.createHash("sha256").update(xs.join("\n")).digest("hex").slice(0, 12)}` : "";
  return { text, key };
}

const foldQ = (s: string) => s.toLowerCase().replace(/[„“”"'’‘…]/g, "").replace(/\s+/g, " ").trim();

/** celé věty textů tahu, ze kterých pochází citace detektoru (citace bývá zkrácená na 60 znaků s „…“) */
export async function sentencesFor(texts: readonly string[], quotes: readonly string[]): Promise<string[]> {
  const { sentences } = await import("../w25r24x/assertion-patterns");
  const qs = quotes.map(foldQ).filter((q) => q.length >= 4);
  const out: string[] = [];
  for (const t of texts)
    for (const s of sentences(t)) {
      const f = foldQ(s);
      if (qs.some((q) => f.includes(q) || q.includes(f))) out.push(s);
    }
  return out.length ? out : [...quotes];
}
