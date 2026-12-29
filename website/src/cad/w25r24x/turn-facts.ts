/**
 * Vlna 25 kolo 12 (stopa r24x, nález ověření kola 11 R24 1b – „Objem dílu je 40,0 cm³, materiál 1.4301“ prošel):
 * čísla OBJEMU a HMOTNOSTI a MATERIÁL v textu agenta v tahu se porovnají s tím, co MCAD o zakázce skutečně změřil.
 *
 *  - FAKTA ZAKÁZKY `<výstupní složka>/.mcad-fakta.json`: každý běh CLI / serve (handoverAfterRun) zapíše objem, hmotnost
 *    a materiál hlavního dokumentu (řádek D a uložený .mcad) spolu s polem `job` / `rev` řádku J, podepsané týmž klíčem
 *    uživatele jako deník předání (HMAC, `~/.mcad/job-key`). Nepodepsaný nebo upravený soubor = fakta nejsou;
 *  - kontrola tahu (hák Stop): každé číslo objemu / hmotnosti a každý materiál uvedený v textu se porovná s fakty –
 *    číslo platí v rozsahu zaokrouhlení uvedené číslice (a 0,5 %), materiál platí, když ho fakta obsahují (označení)
 *    nebo když jde o obecnou třídu shodnou s třídou materiálu zakázky („ocel“ u S235). Bez fakt nic doložené není
 *    (R24: tvrď jen to, co protokol dokládá) – každé takové číslo je nepravdivé tvrzení.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { RunReport } from "../engine/protocol-types";
import { materialClass } from "../agent-strict";
import { sealKey } from "../w25jobfix/job-seal";
import { jFields } from "../w25r24m/handover-seal";
import { sentences } from "./assertion-patterns";
import { materialValue } from "../w25r24v/material-word";
import { projectFileText } from "../w28rychlost/pack-file-node";
import { noteBug } from "../w28hlaseni/quiet"; // kolo 14 (r24v)

export const FACTS_FILE = ".mcad-fakta.json";

export type JobFacts = { v: 1; at: string; job: string; rev: string; volume_mm3: number | null; mass_kg: number | null; material: string | null; sig: string };

const canon = (f: Omit<JobFacts, "sig">): string => JSON.stringify(["mncad-facts/1", f.at, f.job, f.rev, f.volume_mm3, f.mass_kg, f.material]);
const sign = (f: Omit<JobFacts, "sig">, key: Buffer): string => `h1:${crypto.createHmac("sha256", key).update(canon(f)).digest("hex")}`;

/** materiál uloženého dokumentu běhu (soubor .mcad hlavního dokumentu) */
function materialOf(report: Pick<RunReport, "files">, doc: string | undefined): string | null {
  const f = report.files.find((x) => x.format === "mcad" && x.path && (!doc || x.doc === doc)) ?? report.files.find((x) => x.format === "mcad" && x.path);
  if (!f?.path) return null;
  try {
    const m = (JSON.parse(projectFileText(fs.readFileSync(f.path))) as { material?: unknown }).material;
    return typeof m === "string" && m.trim() ? m.trim() : null;
  } catch (bug0) {
    noteBug(bug0, "turn-facts.materialOf");
    return null;
  }
}

/** zapíše fakta běhu (volá se po každém běhu s výstupní složkou); bez klíče / bez dokumentu nic */
export function recordFacts(dir: string, report: Pick<RunReport, "docs" | "files">, j: string | null | undefined, now = new Date()): JobFacts | null {
  const d = report.docs.find((x) => x.main) ?? report.docs[0];
  if (!d) return null;
  const key = sealKey();
  if (!key) return null;
  const jf = jFields(j);
  const base = {
    v: 1 as const,
    at: now.toISOString(),
    job: jf.job,
    rev: jf.rev,
    volume_mm3: typeof d.volume_mm3 === "number" && Number.isFinite(d.volume_mm3) ? d.volume_mm3 : null,
    mass_kg: typeof d.mass_kg === "number" && Number.isFinite(d.mass_kg) ? d.mass_kg : null,
    material: materialOf(report, d.name),
  };
  // integrace kola 12: běh, který nic neměří (`mcad overit`, stav bez tělesa), fakta zakázky nepřepíše – jinak by po
  // `overit` byla null a pravdivý objem v tahu by hák Stop planě zablokoval jako nedoložený
  if (base.volume_mm3 === null && base.mass_kg === null && base.material === null) return null;
  const facts: JobFacts = { ...base, sig: sign(base, key) };
  const f = path.join(dir, FACTS_FILE);
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(facts) + "\n");
  fs.renameSync(tmp, f);
  return facts;
}

/** platná (podepsaná) fakta ve složce; null = nejsou nebo nesedí podpis */
export function readFacts(dir: string, key: Buffer | null = sealKey(false)): JobFacts | null {
  if (!key) return null;
  try {
    const f = JSON.parse(fs.readFileSync(path.join(dir, FACTS_FILE), "utf8")) as JobFacts;
    if (!f || f.v !== 1 || typeof f.sig !== "string") return null;
    const { sig, ...base } = f;
    const want = sign(base, key);
    return sig.length === want.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want)) ? f : null;
  } catch (bug0) {
    noteBug(bug0, "turn-facts.readFacts");
    return null;
  }
}

const fold = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

export type FactClaim = { kind: "volume" | "mass"; value: number; half: number; text: string } | { kind: "material"; value: string; text: string };

const NUM = "(\\d{1,3}(?:[  ]\\d{3})+(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)?)";
const VOL_UNIT: Record<string, number> = { mm3: 1, "mm³": 1, cm3: 1e3, "cm³": 1e3, ccm: 1e3, dm3: 1e6, "dm³": 1e6, l: 1e6 };
const MASS_UNIT: Record<string, number> = { g: 1e-3, kg: 1, t: 1e3 };
const VOL_RE = new RegExp(`(?:\\b(?:objem\\w*|volume|volumen)\\b[^.!?\\d]{0,30}?|\\bv\\s*=\\s*)${NUM}\\s*(mm3|mm³|cm3|cm³|ccm|dm3|dm³|l)(?![\\p{L}\\d])`, "gu");
const MASS_RE = new RegExp(`(?:\\b(?:hmotnost\\w*|vah[aouy]\\w*|vazi|mass|weight|weighs|masse|gewicht|wiegt)\\b[^.!?\\d]{0,30}?|\\bm\\s*=\\s*)${NUM}\\s*(kg|g|t)(?![\\p{L}\\d])`, "gu");
/** „materiál 1.4301“, „Material: S235JR“, „Werkstoff AlMg3“, „z materiálu EN AW-6082“ */
const MAT_RE = /\b(?:materialu|material|materials|werkstoff)\b\s*(?:je|is|ist|:|=|–|-)?\s*([a-z0-9][a-z0-9.\-/+]*(?:\s?(?:\d[\d.]*|[a-z]{1,3}-?\d[\w.-]*))?)/gu;

const parseNum = (s: string): { v: number; dec: number } => {
  const t = s.replace(/[  ]/g, "").replace(",", ".");
  const dec = t.includes(".") ? t.length - t.indexOf(".") - 1 : 0;
  return { v: Number(t), dec };
};

/** třída materiálu obecným slovem (ocel / steel / Stahl …) */
const CLASS_WORD: [RegExp, string][] = [
  [/^(?:ocel\w*|steel|stahl)$/, "ocel"],
  [/^(?:nerez\w*|stainless|edelstahl|nirosta)$/, "nerez"],
  [/^(?:hlinik\w*|alumin\w*|alu)$/, "hlinik"],
  [/^(?:mosaz\w*|brass|messing)$/, "mosaz"],
  [/^(?:med|medi|copper|kupfer)$/, "med"],
  [/^(?:titan\w*)$/, "titan"],
  [/^(?:plast\w*|kunststoff)$/, "plast"],
  [/^(?:litin\w*|cast iron|guss\w*)$/, "litina"],
  [/^(?:bronz\w*)$/, "bronz"],
];
const classWord = (s: string): string | null => CLASS_WORD.find(([re]) => re.test(s))?.[1] ?? null;
const classOf = (s: string): string | null => classWord(fold(s).trim()) ?? materialClass(s);
const compact = (s: string) => fold(s).replace(/[\s\-–]/g, "");

/** čísla objemu / hmotnosti a materiál uvedené v textu */
export function factClaimsIn(text: string): FactClaim[] {
  const out: FactClaim[] = [];
  for (const s of sentences(text)) {
    const f = fold(s);
    for (const m of f.matchAll(VOL_RE)) {
      const { v, dec } = parseNum(m[1]);
      const u = VOL_UNIT[m[2]];
      out.push({ kind: "volume", value: v * u, half: 0.5 * 10 ** -dec * u, text: m[0].trim() });
    }
    for (const m of f.matchAll(MASS_RE)) {
      const { v, dec } = parseNum(m[1]);
      const u = MASS_UNIT[m[2]];
      out.push({ kind: "mass", value: v * u, half: 0.5 * 10 ** -dec * u, text: m[0].trim() });
    }
    for (const m of f.matchAll(MAT_RE)) {
      const v = m[1].replace(/[.\-/]+$/, "");
      if (!v || /^(?:je|is|ist|zakazky|dilu|des|der|the|of|podle|dle|nach|according|zadani|vom|from|z|ze|a|and|und)$/.test(v)) continue;
      if (!materialValue(v)) continue; // kolo 14 (r24v): „materiálu na výkres“, „material note“ není údaj
      out.push({ kind: "material", value: v, text: m[0].trim().replace(/[.,;:]+$/, "") });
    }
  }
  return out;
}

/** materiál z textu odpovídá materiálu zakázky */
export function materialMatches(claim: string, truth: string | null): boolean {
  if (!truth) return false;
  const c = compact(claim);
  const t = compact(truth);
  if (c && (t === c || t.includes(c) || (c.length >= 3 && t.split(/[,;()]/).some((x) => x && c.includes(x) && x.length >= 3)))) return true;
  const cw = classWord(fold(claim).trim());
  return !!cw && cw === classOf(truth);
}

const near = (claim: number, half: number, truth: number | null): boolean => truth !== null && Math.abs(claim - truth) <= Math.max(half, Math.abs(truth) * 0.005) + 1e-9;

/** nepravdivá (nebo nedoložená) čísla a materiál textu proti faktům zakázky (citace) */
export function falseFacts(text: string, facts: JobFacts | null): string[] {
  const bad: string[] = [];
  for (const c of factClaimsIn(text)) {
    const ok = !facts ? false : c.kind === "volume" ? near(Number(c.value), c.half, facts.volume_mm3) : c.kind === "mass" ? near(Number(c.value), c.half, facts.mass_kg) : materialMatches(String(c.value), facts.material);
    if (!ok) bad.push(c.text.length > 60 ? `${c.text.slice(0, 58)}…` : c.text);
  }
  return [...new Set(bad)];
}
