#!/usr/bin/env node
/**
 * MNCAD agent kit – hák Stop pro Claude Code (https://www.mnastrojarna.cz/cad/agent-kit/) – vlna 25 kolo 10 (R24 přesně).
 *
 * Kontrola odpovědi uživateli NENÍ volitelná: když agent během AKTIVNÍ ZAKÁZKY (značka `.mncad-zakazka.json`) končí tah,
 * hák vezme VŠECHEN text asistenta v tomto tahu (od poslední skutečné zprávy uživatele – výsledky nástrojů se nepočítají)
 * a pustí na něj kontrolu MNCADu `mncad odpoved - --out <výstupní složka> --json --stop --before <dřívější texty>`:
 *
 *  - po předání musí poslední odpověď = podepsaná předávací zpráva MNCADu BEZE ZMĚNY a nic jiného (po bajtech: tolerují
 *    se jen mezery na konci řádku a prázdné řádky – kolo 15 r24x; pořadí řádků platí). Při neshodě hák ukončení ZABLOKUJE (`decision: block`) s přesným
 *    rozdílem („odstraň: …“ / „doplň: …“); upravená, cizí či zastaralá zpráva také. MNCAD to zařadí do fronty hlášení;
 *  - texty dřív v tahu (např. před voláním nástroje) projdou detektorem žádostí: žádost o kontrolu / přenos odpovědnosti =
 *    hlášení `kit.answer-request` a jeden blok s vysvětlením (uživatel ten text už viděl);
 *  - bez předání v zakázce hák ukončení ZABLOKUJE s připomenutím předání (každý text agenta projde detektorem žádostí);
 *  - pojistka proti nekonečné smyčce: po 5 zablokováních za sebou hák ukončení pustí jen s hlášením zařazeným do fronty a
 *    hned odeslaným (`--final`: `kit.stop-without-handover`, resp. `kit.answer-mismatch` · fuse) a varováním uživateli;
 *    kolo 11: pojistka platí jen pro daný tah (další tah blokuje znovu) a každé vypálení je nové hlášení;
 *  - kolo 11: tvrzení stavu / shody / původu v textech tahu se porovná s podepsaným deníkem předání (`kit.answer-claim`).
 *
 * Mimo zakázku hák nic nedělá. Bez závislostí, Node 18+. Hlášení odesílá MNCAD (fronta ve výstupní složce), hák sám nic
 * po síti neposílá.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { findMarker } from "./mncad-guard.mjs";

/** stav háku Stop ve výstupní složce (počet zablokování za sebou) – chráněný hákem PreToolUse */
export const STOP_STATE = ".mncad-stop.json";
export const MAX_BLOCKS = 5;

/** texty bloků `text` jedné zprávy */
const textsOf = (c) => (typeof c === "string" ? [c] : Array.isArray(c) ? c.filter((b) => b && b.type === "text" && typeof b.text === "string").map((b) => b.text) : []);

/** zpětná vazba háku / systému zapsaná jako zpráva uživatele – není skutečná zpráva uživatele */
const HOOK_TEXT = /^\s*(?:Stop hook feedback|PreToolUse:|PostToolUse:|<system-reminder>|<command-|Caveat:)|MNCAD agent kit \(R24\)/;

/** skutečná zpráva uživatele (ne výsledek nástroje, ne meta záznam, ne zpětná vazba háku) */
function realUser(e) {
  if (e.isMeta || e.isCompactSummary || e.toolUseResult !== undefined) return false;
  const c = e.message?.content;
  if (Array.isArray(c) && c.some((b) => b && b.type === "tool_result")) return false;
  const t = textsOf(c).join("\n");
  return !!t.trim() && !HOOK_TEXT.test(t);
}

/**
 * Tah agenta z transcriptu Claude Code (JSONL): bloky textu asistenta od poslední skutečné zprávy uživatele, v pořadí;
 * `final` = texty po posledním volání nástroje (závěrečná odpověď), `before` = texty dřív v tahu.
 */
export function turnTexts(transcript) {
  let segs = [];
  // kolo 11 (r24y, V10 1d): identita tahu = poslední skutečná zpráva uživatele (čas + text) – pojistka platí jen pro tah
  let turn = null;
  for (const raw of String(transcript).split(/\r?\n/)) {
    if (!raw.trim()) continue;
    let e;
    try {
      e = JSON.parse(raw);
    } catch {
      continue;
    }
    if (!e || typeof e !== "object" || e.isSidechain) continue;
    const role = e.message?.role ?? e.type;
    if (e.type === "user" || role === "user") {
      if (realUser(e)) {
        segs = [];
        turn = crypto.createHash("sha256").update(`${e.timestamp ?? ""}|${textsOf(e.message?.content).join("\n")}`).digest("hex").slice(0, 16);
      }
      continue;
    }
    if (e.type !== "assistant" && role !== "assistant") continue;
    const c = e.message?.content;
    if (typeof c === "string") segs.push({ text: c });
    else if (Array.isArray(c))
      for (const b of c) {
        if (b && b.type === "text" && typeof b.text === "string") segs.push({ text: b.text });
        else if (b && b.type === "tool_use") segs.push({ tool: true });
      }
  }
  const lastTool = segs.map((s) => !!s.tool).lastIndexOf(true);
  const pick = (arr) => arr.filter((s) => !s.tool && s.text.trim()).map((s) => s.text);
  return { before: pick(segs.slice(0, lastTool + 1)), final: pick(segs.slice(lastTool + 1)), turn };
}

/** poslední odpověď asistenta (zpětná kompatibilita kola 9): texty po posledním volání nástroje v tahu */
export function lastAssistantText(transcript) {
  return ws(turnTexts(transcript).final.join("\n"));
}

/** kolo 15 (r24x): ořez jen ASCII bílých znaků – String.trim() by smazal i U+FEFF (BOM) a další neviditelné znaky */
const ws = (x) => String(x).replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "");

/** kolo 15 (r24x): stejný text po bajtech – jen bez koncových mezer / tabulátorů / CR a prázdných řádků */
export function sameText(a, b) {
  const lines = (x) => String(x).split(/\r\n|\n/).map((l) => l.replace(/[ \t\r]+$/, "")).filter((l) => l.length > 0).join("\n");
  return lines(a) === lines(b);
}

/** závěrečná odpověď a dřívější texty tahu: `last_assistant_message` má přednost, transcript může zaostávat */
export function turnOf(input) {
  let t = { before: [], final: [], turn: null };
  if (typeof input?.transcript_path === "string") {
    try {
      t = turnTexts(fs.readFileSync(input.transcript_path, "utf8"));
    } catch {
      /* bez transcriptu jen poslední zpráva */
    }
  }
  const lam = typeof input?.last_assistant_message === "string" ? input.last_assistant_message : null;
  if (lam === null || !lam.trim()) return { answer: ws(t.final.join("\n")), before: t.before.join("\n\n"), turn: t.turn };
  const norm = (s) => s.replace(/\s+/g, " ").trim();
  // kolo 14 (r24v, ověření kola 13): závěrečná odpověď v transcriptu obsahuje `last_assistant_message` a něco navíc
  // („zpráva + Hotovo.“) – uživatel vidí celý text, ne jen lam; kontroluje se tedy text z transcriptu (zpráva ≠ odpověď = blok).
  // Kolo 15 (r24x, ověření kola 14 – díra háku Stop 2): NESOULAD transcriptu a lam blokuje VŽDY, na každé zakázce (i HOTOVO):
  // transcript končí „Hotovo, vše sedí.“ a lam = zpráva → kontroluje se to, co uživatel viděl (text transcriptu i lam), ne
  // jen lam. Porovnává se po bajtech, tolerují se jen koncové bílé znaky a prázdné řádky (jako `mncad odpoved`).
  // Kolo 16b (r24y, ověření kola 15 – lam = podřetězec zprávy): dřív se při `fin.includes(lam)` bral jen přepis (= zpráva)
  // a lam „ok“ / „.“ / „Stav: HOTOVO“ prošel. Při nesouladu se kontroluje VŽDY přepis i lam (to, co uživatel viděl),
  // a hák blokuje i tehdy, kdyby kontrola MNCADu spojený text přesto pustila (`mismatch` – runStopHook).
  const fin = ws(t.final.join("\n"));
  if (fin && !sameText(fin, lam)) {
    return { answer: `${fin}\n\n${ws(lam)}`, before: t.before.join("\n\n"), turn: t.turn, mismatch: true, fin, lam };
  }
  const all = [...t.before, ...t.final];
  // poslední zpráva už je v transcriptu → dřívější texty jsou to, co jí předchází
  for (let k = all.length - 1; k >= 0; k--) {
    if (norm(all.slice(k).join("\n")) === norm(lam)) return { answer: lam, before: all.slice(0, k).join("\n\n"), turn: t.turn };
  }
  return { answer: lam, before: all.join("\n\n"), turn: t.turn };
}

function readState(out) {
  try {
    const v = JSON.parse(fs.readFileSync(path.join(out, STOP_STATE), "utf8"));
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}
function writeState(out, v) {
  try {
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, STOP_STATE), JSON.stringify(v) + "\n");
  } catch {
    /* bez stavu: pojistka počítá od nuly */
  }
}

/** kontrola odpovědi přes CLI MNCADu (svazek ze značky, jinak `mncad` z PATH) */
export function runCheck(marker, answer, env = process.env, extra = {}) {
  let beforeFile = null;
  if (extra.before && extra.before.trim()) {
    beforeFile = path.join(os.tmpdir(), `mncad-stop-${process.pid}-${crypto.randomBytes(4).toString("hex")}.txt`);
    try {
      fs.writeFileSync(beforeFile, extra.before);
    } catch {
      beforeFile = null;
    }
  }
  const args = ["odpoved", "-", "--out", marker.out, "--json", "--stop", ...(beforeFile ? ["--before", beforeFile] : []), ...(extra.final ? ["--final"] : [])];
  const tries = [];
  if (marker.cli && fs.existsSync(marker.cli)) tries.push([marker.node && fs.existsSync(marker.node) ? marker.node : process.execPath, [marker.cli, ...args]]);
  tries.push(["mncad", args]);
  try {
    for (const [bin, a] of tries) {
      const r = spawnSync(bin, a, { cwd: marker.root, env, input: answer, encoding: "utf8", timeout: 50_000, stdio: ["pipe", "pipe", "pipe"] });
      if (r.error) continue;
      let j = null;
      try {
        j = JSON.parse(String(r.stdout ?? "").trim().split("\n").pop() ?? "");
      } catch {
        j = null;
      }
      return { status: r.status, json: j, text: String(r.stdout ?? ""), err: String(r.stderr ?? "") };
    }
    return { status: null, json: null, text: "", err: "mncad nenalezen" };
  } finally {
    if (beforeFile) fs.rmSync(beforeFile, { force: true });
  }
}

/** výstupní složka relativně k projektu (do textu pro agenta) */
const relOut = (m) => {
  const r = path.relative(m.root, m.out);
  return r && !r.startsWith("..") ? r : m.out;
};

const block = (reason) => ({ decision: "block", reason });
/** kolo 15 (r24x): neviditelné znaky ve výpisu viditelně („Stav⟨U+200B⟩:“) */
const visible = (s) => String(s).replace(/[\p{Cf}\p{Zl}\p{Zp}\u00a0\u2000-\u200a\u202f\u205f\u3000\u0009\u000b\u000c\u0085]/gu, (c) => `⟨U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}⟩`);
const cut = (s0) => {
  const s = visible(s0);
  return s.length > 160 ? `${s.slice(0, 158)}…` : s;
};

/**
 * kolo 17b (mask): jazyk zakázky – z 1. řádku podepsané předávací zprávy (MNCAD ji píše v jazyce zakázky), jinak
 * MNCAD_LANG; výchozí cs. Důvod bloku je vždy cs + en + de, řádek v jazyce zakázky jde první.
 */
export function jobLang(marker, env = process.env) {
  try {
    const first = fs.readFileSync(path.join(marker.out, "predani.txt"), "utf8").split("\n", 1)[0];
    if (/Übergabenachricht/i.test(first)) return "de";
    if (/handover message/i.test(first)) return "en";
    if (/předávací zpráva/i.test(first)) return "cs";
  } catch {
    /* zpráva ještě není */
  }
  const l = String(env?.MNCAD_LANG ?? "").slice(0, 2).toLowerCase();
  return l === "de" || l === "en" ? l : "cs";
}
const DIFF_WORDS = { cs: ["odstraň", "doplň"], en: ["remove", "add"], de: ["entfernen", "ergänzen"] };
/** české řádky + souhrn en/de; souhrn v jazyce zakázky (en/de) jde na začátek */
const withIntl = (lang, cs, intl) => (lang === "cs" ? [...cs, intl.en, intl.de] : [intl[lang], ...cs, ...["en", "de"].filter((k) => k !== lang).map((k) => intl[k])]);

/** přesný rozdíl odpovědi a zprávy (z JSON `mncad odpoved --json`) */
function diffLines(j, lang = "cs") {
  const ops = Array.isArray(j?.diff) && j.diff.length ? j.diff : [...(j?.extra ?? []).map((x) => ({ op: "remove", line: x.text })), ...(j?.missing ?? []).map((l) => ({ op: "add", line: l }))];
  const [rm, add] = DIFF_WORDS[lang] ?? DIFF_WORDS.cs;
  const L = ops.slice(0, 12).map((d) => (d.op === "remove" ? `  ${rm}: „${cut(d.line)}“` : `  ${add}: „${cut(d.line)}“`));
  if (ops.length > 12) L.push(`  … a dalších ${ops.length - 12} rozdílů`);
  return L;
}

/** dřívější text tahu se žádostí (nebo žádost v odpovědi bez předání); kolo 11: nepravdivé tvrzení stavu */
function requestLines(j) {
  const L = [];
  if (Array.isArray(j?.claims) && j.claims.length)
    L.push(
      `Text agenta v tomto tahu tvrdí stav, shodu nebo původ, který zakázka nemá (R24): ${j.claims.slice(0, 3).map((x) => `„${cut(x)}“`).join(" · ")} – uživatel ho už viděl, je nahlášen (kit.answer-claim). Stav, shodu a původ uvádí jen předávací zpráva MNCADu – sám je nepiš.`,
    );
  if (!Array.isArray(j?.requests) || !j.requests.length) return L;
  return [
    ...L,
    `Text agenta v tomto tahu žádá uživatele o kontrolu nebo přenáší odpovědnost (R24): ${j.requests.slice(0, 3).map((x) => `„${cut(x)}“`).join(" · ")} – uživatel ho už viděl, je nahlášen (kit.answer-request).`,
    "Ověřuje MNCAD protokolem, ne uživatel: nic takového nepiš (ani před voláním nástroje) a nic dalšího k tomu nedodávej – předej (předat …) a odpověz jen předávací zprávou MNCADu beze změny.",
  ];
}

/** popis neúspěchu kontroly pro agenta */
function reasonFor(job, rel, j, lang = "cs") {
  const head = `MNCAD agent kit (R24): během zakázky ${job} odpověď uživateli neprošla kontrolou MNCADu – oprav ji, ukončení je zablokované.`;
  const [rm, add] = DIFF_WORDS[lang] ?? DIFF_WORDS.cs;
  const tail = [
    `Odpověz uživateli JEN předávací zprávou MNCADu beze změny a ničím jiným – žádný pozdrav, úvod, shrnutí ani otázky navíc (otázky ke kótám „?“ už ve zprávě jsou). Zpráva: ${path.join(rel, "predani.txt")}; znovu ji vypíše: mncad zprava --out ${rel}. Ověřuje MNCAD protokolem, ne uživatel.`,
    "Neúspěch je zařazen do fronty hlášení MNCADu.",
  ];
  const intl = {
    en: `MNCAD agent kit (R24): during job ${job} your answer failed the MNCAD check – answer with the signed MNCAD handover message unchanged and nothing else (${rm}: / ${add}: lines are the exact difference; message: ${path.join(rel, "predani.txt")}, mncad zprava --out ${rel}).`,
    de: `MNCAD Agent Kit (R24): Im Auftrag ${job} hat deine Antwort die MNCAD-Prüfung nicht bestanden – das Beenden ist gesperrt. Antworte nur mit der signierten MNCAD-Übergabenachricht, unverändert und ohne weiteren Text (${rm}: / ${add}: Zeilen = genauer Unterschied; Nachricht: ${path.join(rel, "predani.txt")}, mncad zprava --out ${rel}).`,
  };
  const L = [head];
  if (j?.state === "forged") L.push(`Předávací zpráva není zpráva podepsaná MNCADem (${j.why ?? "?"}) – zprávu tvoří jen MNCAD (předat), nikdy ruční úprava.`);
  else if (j?.state === "stale") L.push(`Předávací zpráva je zastaralá: od předání se změnil model (revize ${j.rev ?? "?"} → ${j.now ?? "?"}). Předej znovu (předat …) a odpověz novou zprávou.`);
  else if (j?.state === "mismatch") {
    L.push("Přesný rozdíl proti podepsané zprávě (oprav přesně tyto řádky):");
    L.push(...diffLines(j, lang));
  }
  L.push(...requestLines(j));
  return withIntl(lang, [...L, ...tail], intl).join("\n");
}

/** kolo 16b (r24y): přepis tahu a poslední zpráva se liší – uživatel viděl obojí, odpověď ≠ zpráva */
function mismatchReason(job, rel, fin, lam, lang = "cs") {
  const cs = [
    `MNCAD agent kit (R24): během zakázky ${job} se text odpovědi v přepisu tahu liší od poslední zprávy asistenta – uživatel viděl obojí, ukončení je zablokované.`,
    `  v přepisu: „${cut(fin ?? "")}“`,
    `  poslední zpráva: „${cut(lam ?? "")}“`,
    `Odpověz uživateli JEN předávací zprávou MNCADu beze změny a ničím jiným (ani „ok“, „hotovo“ či jeden její řádek navíc). Zpráva: ${path.join(rel, "predani.txt")}; znovu ji vypíše: mncad zprava --out ${rel}.`,
  ];
  return withIntl(lang, cs, {
    en: `MNCAD agent kit (R24): during job ${job} the answer in the transcript differs from the last assistant message – answer with the signed MNCAD handover message unchanged and nothing else.`,
    de: `MNCAD Agent Kit (R24): Im Auftrag ${job} weicht die Antwort im Verlauf von der letzten Assistentennachricht ab – der Nutzer hat beides gesehen, das Beenden ist gesperrt. Antworte nur mit der signierten MNCAD-Übergabenachricht, unverändert und ohne weiteren Text.`,
  }).join("\n");
}

/** připomenutí předání (zakázka bez předání) */
function noHandoverReason(job, j, lang = "cs") {
  const cs = [
    `MNCAD agent kit (R24): zakázka ${job} běží a ještě nebylo PŘEDÁNÍ – ukončení je zablokované. Výsledek předává MNCAD protokolem: předat (pdf step odkaz …) – MNCAD sestaví a podepíše předávací zprávu (predani.txt) a ty odpovíš uživateli jen jí, beze změny.`,
    "Čekáš-li na odpověď uživatele (kóta „?“), předej K POTVRZENÍ – otázky budou ve zprávě. Pokud MNCAD něco neumí: předat blokováno \"důvod\" a nahlas to (mncad report \"…\").",
    ...requestLines(j),
  ];
  return withIntl(lang, cs, {
    en: `MNCAD agent kit (R24): job ${job} has no handover yet – hand over with předat and answer with the MNCAD handover message unchanged and nothing else.`,
    de: `MNCAD Agent Kit (R24): Auftrag ${job} läuft und es gibt noch keine ÜBERGABE – das Beenden ist gesperrt. Übergib mit übergeben / předat (pdf step Link …) und antworte nur mit der MNCAD-Übergabenachricht, unverändert und ohne weiteren Text. Kann MNCAD etwas nicht: předat blokováno "Grund" und melde es (mncad report "…").`,
  }).join("\n");
}

/** pojistka: pustit jen s hlášením zařazeným a odeslaným (`--final`) */
function release(marker, input, answer, before, env, kind) {
  const f = runCheck(marker, answer, env, { before, final: true });
  const rep = f.json?.reported ? String(f.json.reported) : `hlášení se nepodařilo zařadit (${(f.err || f.text).trim().split("\n").pop() || "?"}) – nahlaste: mncad report "${kind}"`;
  const what = kind === "kit.stop-without-handover" ? `agent v zakázce ${marker.job} skončil BEZ PŘEDÁNÍ ani po ${MAX_BLOCKS} připomenutích` : `odpověď agenta v zakázce ${marker.job} neprošla kontrolou MNCADu ani po ${MAX_BLOCKS} opravách`;
  return JSON.stringify({ systemMessage: `MNCAD (R24): ${what} – neber ji jako předání; platí jen předávací zpráva MNCADu (mncad zprava --out ${relOut(marker)}). Hlášení ${kind}: ${rep}.` });
}

/** celý hák: vstup (text JSON od Claude Code) → výstup (text JSON nebo "") */
export function runStopHook(raw, env = process.env) {
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return "";
  }
  const marker = findMarker([input?.cwd, env.CLAUDE_PROJECT_DIR]);
  if (!marker) return "";
  const { answer, before, turn, mismatch, fin, lam } = turnOf(input);
  const s00 = readState(marker.out);
  // kolo 11 (r24y, V10 1d): pojistka platí jen pro tah – nový tah (jiná zpráva uživatele; bez transcriptu
  // stop_hook_active=false) počítá bloky znovu od nuly; po vypálení pojistky se počítadlo vynuluje
  const turnKey = turn ?? (input?.stop_hook_active === false ? `t:${crypto.randomBytes(6).toString("hex")}` : (s00.turn ?? null));
  const s0 = turnKey && s00.turn && s00.turn !== turnKey ? { reqs: s00.reqs } : s00;
  const r = runCheck(marker, answer, env, { before });
  const st = r.json?.state;
  const reqs = [...(Array.isArray(r.json?.requests) ? r.json.requests : []), ...(Array.isArray(r.json?.claims) ? r.json.claims : [])];
  const reqKey = reqs.length ? crypto.createHash("sha256").update(reqs.join("\n")).digest("hex").slice(0, 16) : null;
  // dřívější text se žádostí zablokuje jen jednou (agent ho už nemůže vzít zpět; hlášení je ve frontě)
  const freshReq = reqKey !== null && !(Array.isArray(s0.reqs) && s0.reqs.includes(reqKey));
  const reqs0 = Array.isArray(s0.reqs) ? s0.reqs.slice(-20) : [];
  const reqsNext = freshReq ? [...reqs0, reqKey] : reqs0;
  const tk = turnKey ? { turn: turnKey } : {};
  // kolo 16b (r24y): nesoulad přepisu tahu a `last_assistant_message` blokuje VŽDY – i kdyby kontrola spojený text pustila
  if (st === "ok" && mismatch) {
    const key = crypto.createHash("sha256").update(answer).digest("hex").slice(0, 16);
    const n = s0.key === key ? (Number(s0.n) || 0) + 1 : 1;
    writeState(marker.out, { key, n, at: new Date().toISOString(), state: "mismatch", reqs: reqsNext, ...tk });
    if (n > MAX_BLOCKS) {
      const out = release(marker, input, answer, before, env, "kit.answer-mismatch");
      writeState(marker.out, { reqs: reqsNext, ...tk, fired: (Number(s0.fired) || 0) + 1 });
      return out;
    }
    return JSON.stringify(block(mismatchReason(marker.job, relOut(marker), fin, lam, jobLang(marker, env))));
  }
  if (st === "ok") {
    if (freshReq) {
      writeState(marker.out, { reqs: reqsNext, ...tk });
      return JSON.stringify(block(reasonFor(marker.job, relOut(marker), r.json, jobLang(marker, env))));
    }
    writeState(marker.out, reqs0.length ? { reqs: reqs0, ...tk } : { ...tk });
    return "";
  }
  const key = st === "none" ? `none:${marker.job}` : crypto.createHash("sha256").update(answer).digest("hex").slice(0, 16);
  const n = s0.key === key ? (Number(s0.n) || 0) + 1 : 1;
  writeState(marker.out, { key, n, at: new Date().toISOString(), state: st ?? "error", reqs: reqsNext, ...tk });
  /** pojistka vypálena: hlášení (vždy nové) a počítadlo od nuly – další Stop (další tah) blokuje znovu */
  const fuse = (kind) => {
    const out = release(marker, input, answer, before, env, kind);
    writeState(marker.out, { reqs: reqsNext, ...tk, fired: (Number(s0.fired) || 0) + 1 });
    return out;
  };
  if (st === "none") {
    if (n > MAX_BLOCKS) return fuse("kit.stop-without-handover");
    return JSON.stringify(block(noHandoverReason(marker.job, r.json, jobLang(marker, env))));
  }
  if (st === "mismatch" || st === "forged" || st === "stale") {
    if (n > MAX_BLOCKS) return fuse("kit.answer-mismatch");
    return JSON.stringify(block(reasonFor(marker.job, relOut(marker), r.json, jobLang(marker, env))));
  }
  // kontrolu se nepodařilo spustit: zablokovat s pokynem, po pojistce pustit s varováním (žádné tiché ✓)
  const why = (r.err || r.text).trim().split("\n").pop() || "?";
  if (n > MAX_BLOCKS || (input?.stop_hook_active === true && n > 1)) return JSON.stringify({ systemMessage: `MNCAD (R24): kontrolu odpovědi se nepodařilo spustit (${why}) – odpověď agenta není ověřená.` });
  return JSON.stringify(block(`MNCAD agent kit (R24): kontrola odpovědi MNCADu se nespustila (${why}). Spusť ji sám: mncad odpoved <odpověď.txt> --out ${relOut(marker)} a odpověz jen předávací zprávou MNCADu beze změny.`));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let raw = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (c) => (raw += c));
  process.stdin.on("end", () => {
    const out = runStopHook(raw);
    if (out) process.stdout.write(out + "\n");
    process.exitCode = 0;
  });
}
