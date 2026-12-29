/**
 * Vlna 25, kolo 12 (mcpx) – T03/T04 cizího agenta kola 11: odkaz ověřený v předchozím procesu (`odkaz ověřit`, ✓ ok=1)
 * uváděla zpráva BLOKOVÁNO po obnovení relace jako „neověřen jako příjemce“. Jádro s místním úložištěm (php -S na 127.0.0.1),
 * každý „proces“ je čistý graf modulů (w25replay/fresh-session); syntetická deska, nic zákaznického.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { localStore, PHP_OK, type LocalStore } from "../w25state/local-store";
import { engine } from "../w25replay/fresh-session";
import { handoverDataOf, handoverMessage } from "../w25h/handover-message";
import { verifiedEarlier, withVerifiedLink } from "./link-verified-mark";
import { newJob } from "../job-start";
import { shareSnap } from "../share-stale";
import type { CadDoc } from "../types";

let store: LocalStore | null = null;
beforeAll(async () => {
  if (PHP_OK) store = await localStore();
}, 120_000);
afterAll(() => store?.stop());

async function run(lines: string[], ws?: Uint8Array) {
  const E = await engine(true);
  const w = ws ? E.loadWorkspace(ws) : E.newWorkspace();
  const h = E.host({ share: store!.base });
  const r = await E.runReport(w, lines.join("\n"), h);
  const out = E.formatRun(r, { protocol: "full" });
  const d = handoverDataOf(r);
  const msg = d ? handoverMessage(d, r.files, { j: r.agent?.header?.[0] ?? "" }) : "";
  return { out, msg, bytes: w.save() };
}
const DESKA = ['zakázka začít model "Deska"', 'zadání "Deska 50 × 50 × 5, ve středu otvor Ø10 skrz."', 'nový díl "Deska"', "kvádr 50 50 5", "díra 10 skrz v 25 25", "výkres z modelu A4"];

describe("ověření odkazu přežije proces (zakázka)", () => {
  it("withVerifiedLink / verifiedEarlier: jen běžící zakázka, jen tatáž adresa, jen nezměněný obsah", async () => {
    const base = { name: "Deska", kind: "part", features: [], drawings: [] } as unknown as CadDoc;
    expect(withVerifiedLink(base, ["http://127.0.0.1:9/s#A"], shareSnap(base), "t")).toBe(base); // bez zakázky beze změny
    const doc = { ...base, job: newJob("model", "Deska", 0) } as unknown as CadDoc;
    const marked = withVerifiedLink(doc, ["http://127.0.0.1:9/s#A"], shareSnap(doc), "t");
    expect(await verifiedEarlier(marked, "http://127.0.0.1:9/s#A")).toBe(true);
    expect(await verifiedEarlier(marked, "http://127.0.0.1:9/s#B")).toBe(false);
    expect(await verifiedEarlier(doc, "http://127.0.0.1:9/s#A")).toBe(false);
    const changed = { ...marked, name: "Deska 2" } as CadDoc;
    expect(await verifiedEarlier(changed, "http://127.0.0.1:9/s#A")).toBe(false);
  });
});

describe.skipIf(!PHP_OK)("BLOKOVÁNO po obnovení – odkaz ověřený dřív (jádro, místní úložiště)", () => {
  it("ověřeno v procesu 1, předat blokováno v procesu 2 → „ověřen jako příjemce“; po změně obsahu → „neověřen“; bez ověření agentem přeověří předat blokováno", async () => {
    const a = await run([...DESKA, "sdílet výkres úložiště", "výkres qr vpravo dole", "odkaz ověřit", "uložit"]);
    expect(a.out).toMatch(/^= L\d+ link .*\bok=1\b/m);
    const b = await run(['předat blokováno "MKP neumí"'], a.bytes);
    expect(b.msg, b.out).toMatch(/^Odkaz: http:\/\/127\.0\.0\.1:\d+\/\S+ – ověřen jako příjemce, ukazuje pracovní stav; k předání neuvolněn \(stav BLOKOVÁNO\)$/m);
    // obsah se od ověření změnil → odkaz ukazuje starší stav, ověření neplatí
    const c = await run(["díra 5 skrz v 10 10", 'předat blokováno "MKP neumí"'], a.bytes);
    expect(c.msg, c.out).toMatch(/^Odkaz: \S+ – neověřen jako příjemce/m);
    // bez ověření agentem v žádném procesu: od kola 17a `předat blokováno` přeověří odkaz QR samo jako `předat`
    // (a3106d37, w25k17z) – „ověřen“ jen díky ověření v TOMTO běhu (výpis link ok=1 na řádku předání); kontrola
    // citlivosti na změnu obsahu je případ c) výše (integrace kola 17 sladila tento starší test s kolem 17a)
    const d0 = await run([...DESKA, "sdílet výkres úložiště", "výkres qr vpravo dole", "uložit"]);
    expect(d0.out).not.toMatch(/^= L\d+ link .*\bok=1\b/m);
    const d = await run(['předat blokováno "MKP neumí"'], d0.bytes);
    expect(d.out).toMatch(/^= L1 link .*\bok=1\b/m);
    expect(d.msg, d.out).toMatch(/^Odkaz: \S+ – ověřen jako příjemce, ukazuje pracovní stav; k předání neuvolněn \(stav BLOKOVÁNO\)$/m);
  }, 600_000);
});
