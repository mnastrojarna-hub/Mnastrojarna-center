/**
 * Vlna 25 kolo 15 (drw6, bod 1): ověření odkazu mezi běhy – pravidlo w25drw6/link-last.ts. Každý „proces“ je čistý graf
 * modulů (w25replay/fresh-session), přenáší se jen relace. Místní úložiště `php -S` na 127.0.0.1; syntetická deska.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { localStore, PHP_OK, type LocalStore } from "../w25state/local-store";
import { engine } from "../w25replay/fresh-session";
import { handoverDataOf, handoverMessage } from "../w25h/handover-message";
import { carryBlocker, sameStore } from "./link-last";
import { withVerifiedLink } from "../w25mcpx/link-verified-mark";
import { jobOf } from "../job";
import { newJob } from "../job-start";
import { shareSnap } from "../share-stale";
import type { CadDoc } from "../types";

let s1: LocalStore | null = null;
let s2: LocalStore | null = null;
beforeAll(async () => {
  if (PHP_OK) [s1, s2] = await Promise.all([localStore(), localStore()]);
}, 120_000);
afterAll(() => {
  s1?.stop();
  s2?.stop();
});

async function run(lines: string[], ws: Uint8Array | undefined, store: string | undefined) {
  const E = await engine(true);
  const w = ws ? E.loadWorkspace(ws) : E.newWorkspace();
  const h = E.host(store ? { share: store } : {});
  const r = await E.runReport(w, lines.join("\n"), h);
  const out = E.formatRun(r, { protocol: "full" });
  const d = handoverDataOf(r);
  const j = r.agent?.header?.[0] ?? "";
  const msg = d ? handoverMessage(d, r.files, { j }) : "";
  return { out, msg, j, bytes: w.save() };
}
const DESKA = ['zakázka začít model "Deska"', 'zadání "Deska 60 × 40 × 6, ve středu otvor Ø8 skrz."', 'nový díl "Deska"', "kvádr 60 40 6", "díra 8 skrz v 30 20", "výkres z modelu A4"];
const link = (j: string) => /\blink=(\S+)/.exec(j)?.[1];

describe("pravidlo přenosu ověření (jednotkově)", () => {
  it("poslední neúspěch ruší dřívější ověření; jiné úložiště nepřenese; změna obsahu nepřenese", async () => {
    const base = { name: "Deska", kind: "part", features: [], drawings: [], job: newJob("model", "Deska", 0) } as unknown as CadDoc;
    const U = "http://127.0.0.1:9/s#A";
    const ok = withVerifiedLink(base, [U], shareSnap(base), "t1", { store: "S1" });
    expect(await carryBlocker(jobOf(ok) as never, ok, U, "S1")).toBeNull();
    expect(await carryBlocker(jobOf(ok) as never, ok, U, "S2")).toBe("store");
    expect(await carryBlocker(jobOf(ok) as never, ok, U, null)).toBe("store");
    const failed = withVerifiedLink(ok, [U], shareSnap(ok), "t2", { store: "S1", ok: false, reason: "network" });
    expect(await carryBlocker(jobOf(failed) as never, failed, U, "S1")).toBe("failed-later");
    // nové úspěšné ověření zase platí
    const again = withVerifiedLink(failed, [U], shareSnap(failed), "t3", { store: "S1" });
    expect(await carryBlocker(jobOf(again) as never, again, U, "S1")).toBeNull();
    // neúspěch JINÉ adresy ověření této adresy neruší
    const other = withVerifiedLink(again, ["http://127.0.0.1:9/s#B"], shareSnap(again), "t4", { store: "S1", ok: false, reason: "network" });
    expect(await carryBlocker(jobOf(other) as never, other, U, "S1")).toBeNull();
    const changed = { ...again, name: "Deska 2" } as CadDoc;
    expect(await carryBlocker(jobOf(changed) as never, changed, U, "S1")).toBe("changed");
    expect(sameStore({}, "S9")).toBe(true); // starý záznam bez úložiště
  });
});

describe.skipIf(!PHP_OK)("odkaz mezi běhy (jádro, místní úložiště)", () => {
  it("A ověří, úložiště padne, B `odkaz ověřit` → unverified, C `předat blokováno` → zpráva i J neověřen", async () => {
    const tmp = await localStore();
    const a = await run([...DESKA, "sdílet výkres úložiště", "výkres qr vpravo dole", "odkaz ověřit", "uložit"], undefined, tmp!.base);
    expect(link(a.j), a.out).toBe("verified");
    tmp!.stop(); // úložiště vypnuto
    const b = await run(["odkaz ověřit"], a.bytes, tmp!.base);
    expect(link(b.j), b.out).toBe("unverified");
    const c = await run(['předat blokováno "MKP mimo možnosti"'], b.bytes, tmp!.base);
    expect(c.msg, c.out).toMatch(/^Odkaz: \S+ – neověřen jako příjemce, ukazuje pracovní stav; k předání neuvolněn \(stav BLOKOVÁNO\)$/m);
    expect(link(c.j), c.out).toBe("unverified");
    expect(c.msg).not.toMatch(/– ověřen jako příjemce/);
  }, 600_000);

  it("totéž úložiště a nezměněný obsah → ověření z běhu A platí v C (zpráva i J); jiné úložiště → neplatí", async () => {
    const a = await run([...DESKA, "sdílet výkres úložiště", "výkres qr vpravo dole", "odkaz ověřit", "uložit"], undefined, s1!.base);
    const same = await run(['předat blokováno "MKP mimo možnosti"'], a.bytes, s1!.base);
    expect(same.msg, same.out).toMatch(/^Odkaz: \S+ – ověřen jako příjemce, ukazuje pracovní stav/m);
    expect(link(same.j)).toBe("verified");
    // vlna 25 kolo 17a (w25k17z/blocked-reverify.test.ts): `předat blokováno` QR přeověří jako příjemce stejně jako `předat` –
    // ověření z A se už nepřenáší naslepo; odkaz QR (úložiště s1 běží) se otevře → verdikt shodný s `předat` v téže situaci
    const other = await run(['předat blokováno "MKP mimo možnosti"'], a.bytes, s2!.base);
    const otherPlain = await run(["předat"], a.bytes, s2!.base);
    expect(link(other.j), other.out).toBe(link(otherPlain.j));
    expect(other.out).toMatch(/odkaz se otevře/);
  }, 600_000);

  it("HOTOVO: `předat pdf step odkaz`, pak v dalším běhu `předat` → zpráva „Odkaz: <url>“ = J link=verified", async () => {
    const a = await run([...DESKA, "výkres dokótovat", "uložit"], undefined, s1!.base);
    const b = await run(["předat pdf step odkaz"], a.bytes, s1!.base);
    expect(link(b.j), b.out).toBe("verified");
    const c = await run(["předat"], b.bytes, s1!.base);
    const line = /^Odkaz: .*$/m.exec(c.msg)?.[0] ?? "";
    if (/^Odkaz: \S+$/.test(line)) expect(link(c.j), c.out).toBe("verified");
    else if (line === "Odkaz: žádný") expect(link(c.j)).toBe("none");
    else expect(link(c.j), `${line}\n${c.j}`).not.toBe("verified");
    expect(line, c.msg).toMatch(/^Odkaz: \S+$/); // ověřeno v B, obsah ani úložiště se nezměnily
  }, 600_000);
});
