/**
 * Vlna 25 kolo 9 (stopa r24m, nález ověření kola 8 V8-1 / V8-2): předávací zpráva MNCADu je PODEPSANÁ a nejde ji podvrhnout.
 *
 * Kolo 8 zavedlo zprávu `predani.txt`, kterou sestaví MNCAD, a kontrolu odpovědi `mncad odpoved`. Ověření kola 8 ukázalo, že
 * kontrola věřila libovolnému souboru: `mncad odpoved fake.txt --zprava fake.txt` = ✓, a upravená `predani.txt` (vložená
 * věta „zkontrolujte si rozměry sami“) také ✓. Navíc každý další běh bez `předat` (MCP `export auto`) zprávu smazal.
 *
 * Nově:
 *  - DENÍK PŘEDÁNÍ `<výstupní složka>/.mncad-predani.json`: každá zpráva z `předat` se do něj zapíše celým textem, s otiskem
 *    SHA-256 a podpisem HMAC-SHA256 klíčem z domovské složky uživatele (`~/.mncad/job-key`, týž klíč jako podpis snímku
 *    hlášení – w25jobfix/job-seal.ts; mimo projekt agenta, hák kitu jeho čtení i zápis odmítá);
 *  - každý další běh (bez `předat`) zapíše do deníku jen stav modelu (revize a těleso z řádku J) – zprávu nesmaže;
 *    změní-li se od předání revize nebo stav tělesa, zpráva je ZASTARALÁ a kontrola odpovědi žádá nové `předat`;
 *  - `mncad odpoved` bere jako vzor VŽDY poslední podepsanou zprávu z deníku; `predani.txt` / `--zprava` se s ní musí shodovat
 *    bajt po bajtu (otisk). Upravená, cizí nebo nepodepsaná zpráva = ✗ a hlášení do fronty (`kit.handover-forged`);
 *  - `mncad zprava` zprávu kdykoli znovu zapíše z deníku – se stejným otiskem.
 *
 * Bez klíče (nezapisovatelná domovská složka) se zpráva podepíše jen otiskem `s1:` – ten podvrh nezachytí, proto ho kontrola
 * nepřijme (✗ „zprávu nelze ověřit“), nikdy tiché ✓.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { sealKey } from "../w25jobfix/job-seal";
import { noteBug } from "../w28hlaseni/quiet";

export const HANDOVER_LEDGER = ".mncad-predani.json";
/** nejvýš tolik záznamů deníku (starší se zahodí – podpis každého záznamu je samostatný) */
const MAX_ENTRIES = 60;

export type LedgerMsg = { k: "msg"; at: string; job: string; rev: string; solid: string; sha: string; text: string; sig: string };
export type LedgerRev = { k: "rev"; at: string; job: string; rev: string; solid: string; sig: string };
export type LedgerEntry = LedgerMsg | LedgerRev;
export type Ledger = { v: 1; entries: LedgerEntry[] };

export const sha256 = (s: string | Uint8Array): string => crypto.createHash("sha256").update(s).digest("hex");

/** pole řádku J (`J job=… verified=1 … solid=valid … rev=r·abc`) */
export function jFields(j: string | null | undefined): { job: string; rev: string; solid: string } {
  const get = (k: string) => (j ? (new RegExp(`(?:^|\\s)${k}=(\\S+)`).exec(j)?.[1] ?? "-") : "-");
  return { job: get("job"), rev: get("rev"), solid: get("solid") };
}

const canon = (e: Omit<LedgerEntry, "sig" | "text"> & { sha?: string }): string =>
  JSON.stringify(["mncad-handover/1", e.k, e.at, e.job, e.rev, e.solid, e.k === "msg" ? (e.sha ?? "") : ""]);

/** podpis záznamu (h1 = HMAC klíčem uživatele, s1 = jen otisk – bez klíče) */
export function signEntry(e: Omit<LedgerEntry, "sig" | "text"> & { sha?: string }, key: Buffer | null = sealKey()): string {
  return key ? `h1:${crypto.createHmac("sha256", key).update(canon(e)).digest("hex")}` : `s1:${sha256(canon(e))}`;
}

const eq = (a: string, b: string): boolean => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

export type EntryCheck = "ok" | "bad-sig" | "no-key" | "bad-text";

/** platnost záznamu: podpis klíčem uživatele a (u zprávy) otisk textu */
export function checkEntry(e: LedgerEntry, key: Buffer | null = sealKey(false)): EntryCheck {
  if (!key) return "no-key";
  if (typeof e.sig !== "string" || !e.sig.startsWith("h1:") || !eq(e.sig, signEntry(e, key))) return "bad-sig";
  if (e.k === "msg" && (typeof e.text !== "string" || sha256(e.text) !== e.sha)) return "bad-text";
  return "ok";
}

const ledgerFile = (dir: string) => path.join(dir, HANDOVER_LEDGER);

/** deník předání ve složce (null = není; "bad" = nejde přečíst – poškozený / přepsaný) */
export function readLedger(dir: string): Ledger | null | "bad" {
  let t: string;
  try {
    t = fs.readFileSync(ledgerFile(dir), "utf8");
  } catch (bug0) {
    noteBug(bug0, "handover-seal.readLedger");
    return null;
  }
  try {
    const v = JSON.parse(t) as Ledger;
    if (v && v.v === 1 && Array.isArray(v.entries)) return v;
  } catch (bug0) {
    noteBug(bug0, "handover-seal.readLedger.2");
    /* níže */
  }
  return "bad";
}

function writeLedger(dir: string, l: Ledger): void {
  const f = ledgerFile(dir);
  const tmp = `${f}.${process.pid}.tmp`;
  l.entries = l.entries.slice(-MAX_ENTRIES);
  fs.writeFileSync(tmp, JSON.stringify(l) + "\n", { mode: 0o644 });
  fs.renameSync(tmp, f);
}

const fresh = (dir: string): Ledger => {
  const l = readLedger(dir);
  return l && l !== "bad" ? l : { v: 1, entries: [] };
};

/** zapíše podepsanou zprávu z `předat` (vrací záznam) */
export function sealHandover(dir: string, text: string, j: string | null | undefined, now = new Date()): LedgerMsg {
  const f = jFields(j);
  const base = { k: "msg" as const, at: now.toISOString(), job: f.job, rev: f.rev, solid: f.solid, sha: sha256(text) };
  const e: LedgerMsg = { ...base, text, sig: signEntry(base) };
  const l = fresh(dir);
  l.entries.push(e);
  writeLedger(dir, l);
  return e;
}

/** běh bez `předat`: zapíše stav modelu, jen když se od posledního záznamu změnil (deník neroste zbytečně) */
export function noteRunState(dir: string, j: string | null | undefined, now = new Date()): boolean {
  if (!j) return false;
  const l = readLedger(dir);
  if (!l || l === "bad" || !l.entries.length) return false; // bez předání není co hlídat
  const f = jFields(j);
  // integrace kola 9: běh bez revize dokumentu (např. `mncad overit` – přehrání v samostatném dokumentu) model zakázky
  // nemění, zprávu proto nezastará
  if (f.rev === "-") return false;
  const last = l.entries[l.entries.length - 1];
  if (last.rev === f.rev && last.solid === f.solid && last.job === f.job) return false;
  const base = { k: "rev" as const, at: now.toISOString(), job: f.job, rev: f.rev, solid: f.solid };
  l.entries.push({ ...base, sig: signEntry(base) });
  writeLedger(dir, l);
  return true;
}

export type LatestVerdict =
  | { ok: true; entry: LedgerMsg; stale: null | { rev: string; solid: string; at: string } }
  | { ok: false; why: "no-ledger" | "no-message" | "bad-ledger" | "bad-sig" | "no-key" | "bad-text" };

/**
 * Poslední podepsaná zpráva deníku. Každý záznam musí mít platný podpis (jediný přepsaný záznam = celý deník je podvržený).
 * `stale` = po předání se změnila revize nebo stav tělesa (zpráva popisuje jiný model).
 */
export function latestHandover(dir: string, key: Buffer | null = sealKey(false)): LatestVerdict {
  const l = readLedger(dir);
  if (l === null) return { ok: false, why: "no-ledger" };
  if (l === "bad") return { ok: false, why: "bad-ledger" };
  for (const e of l.entries) {
    const c = checkEntry(e, key);
    if (c !== "ok") return { ok: false, why: c };
  }
  let idx = -1;
  for (let i = l.entries.length - 1; i >= 0; i--)
    if (l.entries[i].k === "msg") {
      idx = i;
      break;
    }
  if (idx < 0) return { ok: false, why: "no-message" };
  const entry = l.entries[idx] as LedgerMsg;
  let stale: { rev: string; solid: string; at: string } | null = null;
  for (const e of l.entries.slice(idx + 1)) if (e.job === entry.job && (e.rev !== entry.rev || e.solid !== entry.solid)) stale = { rev: e.rev, solid: e.solid, at: e.at };
  // návrat ke stavu předání (stejná revize i těleso v posledním záznamu) zprávu znovu platí
  const last = l.entries[l.entries.length - 1];
  if (stale && last.rev === entry.rev && last.solid === entry.solid) stale = null;
  return { ok: true, entry, stale };
}
