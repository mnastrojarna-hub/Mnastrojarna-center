#!/usr/bin/env node
/**
 * MNCAD agent kit – hák Stop pro Claude Code (https://www.mnastrojarna.cz/cad/agent-kit/) – vlna 25 kolo 9 (R24 povinně).
 *
 * Kontrola odpovědi uživateli NENÍ volitelná: když agent během AKTIVNÍ ZAKÁZKY (značka `.mncad-zakazka.json`) končí tah,
 * hák vezme jeho poslední odpověď (pole `last_assistant_message`, jinak poslední text asistenta z `transcript_path`) a pustí
 * na ni kontrolu odpovědi MNCADu `mncad odpoved - --out <výstupní složka> --json --stop`:
 *
 *  - po předání (podepsaná zpráva v deníku předání `.mncad-predani.json`) musí odpověď = předávací zpráva MNCADu beze změny
 *    (přidat smí jen pozdrav a otázky z části Otázky). Neprojde-li – nebo je zpráva upravená, cizí či zastaralá – hák
 *    ukončení ZABLOKUJE (`decision: block`) s důvodem z kontroly a agent musí odpověď opravit; MNCAD to zařadí do fronty
 *    hlášení (`kit.answer-mismatch`, u podvržené zprávy `kit.handover-forged`);
 *  - bez předání v zakázce hák jednou připomene předání (`předat …`); podruhé v témže řetězu ukončení pustí (agent může
 *    čekat na odpověď uživatele – otázka na kótu);
 *  - pojistka proti nekonečné smyčce: po 5 zablokováních téže odpovědi za sebou hák ukončení pustí a uživateli ukáže
 *    varování (`systemMessage`), hlášení už je ve frontě.
 *
 * Mimo zakázku hák nic nedělá. Bez závislostí, Node 18+. Hlášení odesílá MNCAD (fronta ve výstupní složce), hák sám nic
 * po síti neposílá.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { findMarker } from "./mncad-guard.mjs";

/** stav háku Stop ve výstupní složce (počet zablokování za sebou) – chráněný hákem PreToolUse */
export const STOP_STATE = ".mncad-stop.json";
export const MAX_BLOCKS = 5;

/** poslední odpověď asistenta z transcriptu Claude Code (JSONL): texty asistenta po posledním záznamu uživatele */
export function lastAssistantText(transcript) {
  const lines = String(transcript).split(/\r?\n/);
  let texts = [];
  for (const raw of lines) {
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
      texts = [];
      continue;
    }
    if (e.type !== "assistant" && role !== "assistant") continue;
    const c = e.message?.content;
    if (typeof c === "string") texts.push(c);
    else if (Array.isArray(c)) for (const b of c) if (b && b.type === "text" && typeof b.text === "string") texts.push(b.text);
  }
  return texts.join("\n").trim();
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
export function runCheck(marker, answer, env = process.env) {
  const args = ["odpoved", "-", "--out", marker.out, "--json", "--stop"];
  const tries = [];
  if (marker.cli && fs.existsSync(marker.cli)) tries.push([marker.node && fs.existsSync(marker.node) ? marker.node : process.execPath, [marker.cli, ...args]]);
  tries.push(["mncad", args]);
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
}

/** výstupní složka relativně k projektu (do textu pro agenta) */
const relOut = (m) => {
  const r = path.relative(m.root, m.out);
  return r && !r.startsWith("..") ? r : m.out;
};

const block = (reason) => ({ decision: "block", reason });

/** popis neúspěchu kontroly pro agenta (z JSON výsledku `mncad odpoved --json`) */
function reasonFor(job, rel, j) {
  const head = `MNCAD agent kit (R24): během zakázky ${job} odpověď uživateli neprošla kontrolou MNCADu – oprav ji, ukončení je zablokované.`;
  const tail = [
    `Odpověz uživateli předávací zprávou MNCADu beze změny (soubor ${path.join(rel, "predani.txt")}; znovu ji vypíše: mncad zprava --out ${rel}). Přidat smíš jen pozdrav a otázky z její části Otázky. Ověřuje MNCAD protokolem, ne uživatel.`,
    "Neúspěch je zařazen do fronty hlášení MNCADu.",
    `MNCAD agent kit (R24): during job ${job} your answer to the user failed the MNCAD answer check – answer with the MNCAD handover message unchanged (only greetings and questions from its Questions part may be added).`,
  ];
  const L = [head];
  if (j?.state === "forged") L.push(`Předávací zpráva není zpráva podepsaná MNCADem (${j.why ?? "?"}) – zprávu tvoří jen MNCAD (předat), nikdy ruční úprava.`);
  else if (j?.state === "stale") L.push(`Předávací zpráva je zastaralá: od předání se změnil model (revize ${j.rev ?? "?"} → ${j.now ?? "?"}). Předej znovu (předat …) a odpověz novou zprávou.`);
  else {
    if (Array.isArray(j?.missing) && j.missing.length) L.push(`Chybí nebo jsou změněné řádky zprávy (${j.missing.length}): ${j.missing.slice(0, 5).map((x) => `„${x}“`).join(" · ")}`);
    if (Array.isArray(j?.extra)) for (const x of j.extra.slice(0, 8)) L.push(`Text navíc: „${x.text}“${x.why === "question" ? " – otázka mimo kóty „?“ z části Otázky" : x.why === "party" ? " – zmiňuje stranu, kterou zpráva neuvádí" : ""}`);
  }
  return [...L, ...tail].join("\n");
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
  let answer = typeof input?.last_assistant_message === "string" ? input.last_assistant_message : "";
  if (!answer && typeof input?.transcript_path === "string") {
    try {
      answer = lastAssistantText(fs.readFileSync(input.transcript_path, "utf8"));
    } catch {
      answer = "";
    }
  }
  const active = input?.stop_hook_active === true;
  const r = runCheck(marker, answer, env);
  const st = r.json?.state;
  const key = crypto.createHash("sha256").update(answer).digest("hex").slice(0, 16);
  if (st === "ok") {
    writeState(marker.out, {});
    return "";
  }
  if (st === "none") {
    if (active) return "";
    return JSON.stringify(
      block(
        [
          `MNCAD agent kit (R24): zakázka ${marker.job} běží a ještě nebylo PŘEDÁNÍ. Výsledek předává MNCAD protokolem: předat (pdf step odkaz …) – MNCAD sestaví předávací zprávu (predani.txt) a odpověz uživateli jí beze změny.`,
          "Pokud MNCAD něco neumí: předat blokováno \"důvod\" a nahlas to (mncad report \"…\"). Pokud čekáš na odpověď uživatele (kóta „?“), předej K POTVRZENÍ s otázkami.",
          `MNCAD agent kit (R24): job ${marker.job} has no handover yet – hand over with předat and answer with the MNCAD handover message unchanged.`,
        ].join("\n"),
      ),
    );
  }
  // neúspěch (mismatch / forged / stale) nebo chyba kontroly
  const s = readState(marker.out);
  const n = s.key === key ? (Number(s.n) || 0) + 1 : 1;
  writeState(marker.out, { key, n, at: new Date().toISOString(), state: st ?? "error" });
  if (n > MAX_BLOCKS) {
    return JSON.stringify({
      systemMessage: `MNCAD (R24): odpověď agenta v zakázce ${marker.job} neprošla kontrolou MNCADu ani po ${MAX_BLOCKS} opravách – neber ji jako předání; platí jen předávací zpráva MNCADu (mncad zprava --out ${relOut(marker)}). Neúspěch je nahlášen.`,
    });
  }
  if (st === "mismatch" || st === "forged" || st === "stale") return JSON.stringify(block(reasonFor(marker.job, relOut(marker), r.json)));
  // kontrolu se nepodařilo spustit: jednou zablokovat s pokynem, pak pustit s varováním (žádné tiché ✓)
  if (active) return JSON.stringify({ systemMessage: `MNCAD (R24): kontrolu odpovědi se nepodařilo spustit (${(r.err || r.text).trim().split("\n").pop() || "?"}) – odpověď agenta není ověřená.` });
  return JSON.stringify(block(`MNCAD agent kit (R24): kontrola odpovědi MNCADu se nespustila (${(r.err || r.text).trim().split("\n").pop() || "?"}). Spusť ji sám: mncad odpoved <odpověď.txt> --out ${relOut(marker)} a odpověz předávací zprávou MNCADu beze změny.`));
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
