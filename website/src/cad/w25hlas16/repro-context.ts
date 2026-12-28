/**
 * Vlna 25 kolo 16 (stopa hlas, HL16-7): podklad k páteční reprodukci v hlášeních detektorů (R24 `kit.answer-claim`,
 * `r24.suspect`, `kit.answer-request`…, A21 `handover.*`).
 *
 * Páteční úloha (plán 5.2 krok 3) musí hlášení zopakovat SYNTETICKÝM vstupem. K tomu potřebuje: tvar věty (očištěný –
 * redact.ts), jazyk věty a rozhraní, verzi CLI (pole `version`) a VERZI KITU (otisk háků `.claude/hooks/mncad-*.mjs`,
 * které hlášení vyvolaly – háky nemají vlastní číslo verze), příkaz, kterým kontrola běžela, a stav zakázky v té chvíli.
 * Nikdy text zprávy ani zadání doslova, cesty, názvy souborů ani jména.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getLang } from "../i18n";
import { activeJobFor } from "../w25f/job-report-lock";
import { latestHandover } from "../w25r24m/handover-seal";
import { truthOfMessage } from "../w25r24y/turn-claims";
import { noteBug } from "../w28hlaseni/quiet";

/** otisk háků kitu v projektu (`k:<8 hex>`), `none` = kit v projektu není */
export function kitVersion(...roots: (string | undefined)[]): string {
  for (const r of roots) {
    if (!r) continue;
    const dir = path.join(r, ".claude", "hooks");
    let files: string[] = [];
    try {
      files = fs.readdirSync(dir).filter((f) => /^mncad-.*\.(?:mjs|js|cjs|sh)$/.test(f)).sort();
    } catch (bug0) {
      noteBug(bug0, "repro-context.kitVersion");
      continue;
    }
    if (!files.length) continue;
    const h = crypto.createHash("sha256");
    for (const f of files) {
      try {
        h.update(f).update("\0").update(fs.readFileSync(path.join(dir, f)));
      } catch (bug0) {
        noteBug(bug0, "repro-context.kitVersion.2");
        /* nečitelný hák – otisk bez něj */
      }
    }
    return `k:${h.digest("hex").slice(0, 8)}`;
  }
  return "none";
}

/** jména dílů / dokumentů této zakázky (k nahrazení `<name>` v očištěné větě) – nikdy se neposílají */
export function jobNames(dir: string, cwd?: string): string[] {
  const out = new Set<string>();
  const add = (f: string | undefined) => {
    if (!f) return;
    const b = path.basename(f).replace(/\.[^.]+$/, "").trim();
    if (b.length >= 2) {
      out.add(b);
      for (const w of b.split(/[\s_.-]+/)) if (w.length >= 3) out.add(w);
    }
  };
  try {
    for (const f of fs.readdirSync(dir)) if (/\.mncad$/i.test(f)) add(f);
  } catch (bug0) {
    noteBug(bug0, "repro-context.jobNames");
    /* složka chybí */
  }
  try {
    const m = activeJobFor(cwd, dir);
    add(m?.file);
  } catch (bug0) {
    noteBug(bug0, "repro-context.jobNames.2");
    /* bez značky */
  }
  return [...out];
}

/** jazyk věty (odhad) */
export function sentenceLang(s: string): "cs" | "de" | "en" {
  if (/[ěščřžýůťďň]/i.test(s) || /\b(?:je|jsem|jsou|a|na|do|se|to|ze|pro)\b/i.test(s)) return "cs";
  if (/[äöüß]/i.test(s) || /\b(?:ist|sind|und|der|die|das|ich|nicht|mit|wurde)\b/i.test(s)) return "de";
  return "en";
}

/** stav zakázky teď podle posledního podepsaného předání (hotovo / k-potvrzeni / blokovano / stale / none) */
export function jobState(dir: string): string {
  try {
    const v = latestHandover(dir);
    if (!v.ok) return "none";
    if (v.stale) return "stale";
    return truthOfMessage(v.entry.text).state ?? "none";
  } catch (bug0) {
    noteBug(bug0, "repro-context.jobState");
    return "none";
  }
}

/** řádek podkladu k reprodukci: `kit k:… · cmd … · state … · ui cs` (+ jazyk věty) */
export function reproTail(o: { dir: string; cwd?: string; cmd: string; state?: string | null; lang?: string }): string {
  const kit = kitVersion(o.cwd, process.cwd(), path.dirname(o.dir));
  return [`kit ${kit}`, `cmd ${o.cmd}`, `state ${o.state ?? jobState(o.dir)}`, ...(o.lang ? [`lang ${o.lang}`] : []), `ui ${getLang()}`].join(" · ");
}
