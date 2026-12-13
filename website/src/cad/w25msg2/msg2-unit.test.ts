/**
 * Vlna 25 kolo 10 (stopa msg2): čistě datový generátor – 3000 náhodných kombinací dat předání × J × souborů; zpráva si
 * nesmí odporovat (w25msg2/msg-invariant.ts). Doplňuje generátor běhů na jádře (msg2-kernel.test.ts).
 */
import { describe, expect, it } from "vitest";
import { handoverMessage, type HandoverMsgData } from "../w25h/handover-message";
import type { Entry, OutFile } from "../engine/protocol-types";
import { messageInvariant } from "./msg-invariant";
import { messageState, parseJ } from "./msg-state";
import { coveredByOpen } from "./open-dedup";
import { priorErrorPoints } from "./prior-errors";
import { extraOpenItems } from "../w25msg/msg-truth";

let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const pick = <T>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];

function caseOf() {
  const state = pick(["hotovo", "k-potvrzeni", "blokovano"] as const);
  const open = Array.from({ length: Math.floor(rnd() * 3) }, (_, i) => `bod ${i + 1}`);
  const extra = rnd() < 0.3 ? ["✗ L4 parse.error: chyba zápisu"] : rnd() < 0.3 ? ["⚠ L7 drawing.overlap: překryv"] : [];
  const files: OutFile[] = [];
  if (rnd() < 0.6) files.push({ name: "Deska.step", format: "step", bytes: 1, sha256: "x", doc: "Deska", ...(rnd() < 0.8 ? { check: { ok: rnd() < 0.85, text: "kontrola" } } : {}), ...(rnd() < 0.3 ? { run: "fail" as const } : {}) });
  if (rnd() < 0.5) files.push({ name: "Deska_vykres.pdf", format: "pdf", bytes: 1, sha256: "y", doc: "Deska" });
  if (rnd() < 0.5) files.push({ name: "Deska.mncad", format: "mncad", bytes: 1, sha256: "z", doc: "Deska" });
  const cmd = pick(["ok", "ok", "ok", "fail", "stop"]);
  const solid = pick(["valid", "valid", "valid", "invalid", "unchecked", "none"]);
  const exp = files.some((f) => f.check && !f.check.ok) || files.some((f) => f.run === "fail") ? "fail" : files.some((f) => f.format !== "mncad") ? pick(["ok", "unchecked"]) : "none";
  const link = pick(["none", "none", "verified", "unverified", "broken"]);
  const missing = rnd() < 0.2 ? 1 : 0;
  const n = open.length + extra.length;
  const verified = cmd === "ok" && n === 0 && missing === 0 && (solid === "valid" || solid === "none") && (exp === "ok" || exp === "none") && (link === "verified" || link === "none");
  const j = `J job=Z1 verified=${verified ? 1 : 0} open=${n} missing=${missing} cmd=${cmd} solid=${solid} origin=native export=${exp} link=${link} rev=r·1`;
  const d: HandoverMsgData = { mncadHandover: 1, state, doc: "Deska", counts: { match: 3, mismatch: 0, missing, illegible: 0, estimate: 0, change: 0, unjustified: 0 }, origin: "native", open, questions: [], ...(extra.length ? { extra } : {}), ...(rnd() < 0.2 ? { missingOut: ["PDF: nevytvořeno – dokument nemá výkres (výkres z modelu)"] } : {}) };
  return { d, files, j };
}

describe("w25 msg2 – invariant zprávy (generátor dat)", () => {
  it("3000 náhodných kombinací: stav × J × výstupy × otevřené body bez rozporu", () => {
    const bad: string[] = [];
    for (let k = 0; k < 3000; k++) {
      const { d, files, j } = caseOf();
      const msg = handoverMessage(d, files, { j });
      const v = messageInvariant(msg, j, files);
      if (v.length) bad.push(`#${k} ${v.join("; ")}\n${msg}`);
    }
    expect(bad.slice(0, 3), bad.slice(0, 3).join("\n\n")).toEqual([]);
  });

  it("stav se jen zhoršuje: BLOKOVÁNO z předání zůstává, HOTOVO s J verified=1 zůstává", () => {
    const ok = "J job=Z1 verified=1 open=0 missing=0 cmd=ok solid=valid origin=native export=ok link=none rev=r·1";
    expect(messageState("blokovano", ok)).toEqual({ state: "blokovano", why: [] });
    expect(messageState("hotovo", ok)).toEqual({ state: "hotovo", why: [] });
    expect(messageState("hotovo", ok.replace("cmd=ok", "cmd=fail").replace("verified=1", "verified=0")).state).toBe("blokovano");
    expect(messageState("hotovo", ok.replace("open=0", "open=2").replace("verified=1", "verified=0")).state).toBe("k-potvrzeni");
    expect(messageState("k-potvrzeni", ok.replace("export=ok", "export=fail").replace("verified=1", "verified=0")).state).toBe("blokovano");
    expect(parseJ("P něco")).toBeNull();
    expect(messageState("hotovo", null)).toEqual({ state: "hotovo", why: [] });
  });

  it("výstupy: zapsaný soubor běhu s ✗ je ve zprávě (pracovní), neověřený / vadný soubor je označený", () => {
    const d: HandoverMsgData = { mncadHandover: 1, state: "hotovo", doc: "Deska", counts: { match: 1, mismatch: 0, missing: 0, illegible: 0, estimate: 0, change: 0, unjustified: 0 }, origin: "native", open: [], questions: [], extra: ["✗ L4 parse.error: x"] };
    const files: OutFile[] = [
      { name: "Deska.step", format: "step", bytes: 1, sha256: "a", doc: "Deska", run: "fail", check: { ok: true, text: "ok" } },
      { name: "Deska_vykres.pdf", format: "pdf", bytes: 1, sha256: "b", doc: "Deska", run: "fail" },
    ];
    const j = "J job=Z1 verified=0 open=1 missing=0 cmd=fail solid=valid origin=native export=fail link=none rev=r·1";
    const msg = handoverMessage(d, files, { j });
    expect(msg).toMatch(/^Stav: BLOKOVÁNO – nepředáno$/m);
    expect(msg).toMatch(/^Výstupy \(pracovní, nepředávat\):\n {2}STEP – Deska\.step\n {2}PDF výkres – Deska_vykres\.pdf – NEOVĚŘEN/m);
    const ver: Entry[] = [{ level: "info", code: "drawing.output-verified", text: "✓", line: 8 } as Entry];
    expect(handoverMessage(d, files, { j, entries: ver })).toMatch(/^ {2}PDF výkres – Deska_vykres\.pdf$/m);
  });

  it("T04-2: ⚠ překryv s jiným uvozením než bod brány se nepočítá podruhé", () => {
    const body = "1 překryvů – text × rám 1; např. „? = rozměr nedodán, nutno potvrdit · Kóty k potvrzení zákazníkem (2)“ – posuňte kótu";
    const open = [`překryvy na listu: ${body}`];
    expect(coveredByOpen(`překryv na listu List 1: ${body}`, open)).toBe(true);
    const e: Entry[] = [{ level: "warn", code: "drawing.overlap", text: `překryv na listu List 1: ${body}`, line: 7 } as Entry];
    expect(extraOpenItems(e, open)).toEqual([]);
    expect(coveredByOpen("jiný: krátký", open)).toBe(false);
    expect(extraOpenItems([{ level: "warn", code: "drawing.x", text: "jiná věc: úplně jiný obsah bodu, který předání nemá", line: 3 } as Entry], open)).toHaveLength(1);
  });

  it("✗ dřívějšího řádku = bod předání a zpráva ho podruhé nepočítá", () => {
    const e: Entry[] = [{ level: "error", code: "parse.error", text: "✗ chyba zápisu: neznámé slovo", line: 4 } as Entry];
    const pts = priorErrorPoints(e);
    expect(pts).toEqual(["✗ L4 parse.error: chyba zápisu: neznámé slovo"]);
    expect(extraOpenItems(e, pts)).toEqual([]);
  });
});
