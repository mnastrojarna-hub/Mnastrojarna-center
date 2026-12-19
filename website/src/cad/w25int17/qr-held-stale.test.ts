/**
 * Integrace kola 17 (souhra verd AG17-01 × brána QR předání, e2e cad-w25-qr): `předat` bez zadání má bod K POTVRZENÍ (A21)
 * a od kola 17 si body předání ukládá do dokumentu (`dimSources.held`). Otisk sdílení je bral jako změnu obsahu → odkaz
 * sdílený před `předat` „ukazuje starší stav“, QR na listu NEOVĚŘEN a předání BLOKOVÁNO vlastní evidencí předání.
 * Body předání jsou evidence předání (jako záznam `handover`), ne obsah odkazu. Místní php -S, syntetická deska, bez sítě.
 */
import { afterAll, describe, expect, it } from "vitest";
import { localStore, PHP_OK, type LocalStore } from "../w25state/local-store";
import { engine } from "../w25replay/fresh-session";
import { shareSnap, shareStaleText } from "../share-stale";
import { withHeld } from "../w25verd17/held";
import type { CadDoc } from "../types";

const stores: LocalStore[] = [];
afterAll(() => stores.forEach((s) => s.stop()));

describe("integrace kola 17 – body předání nejsou změnou obsahu odkazu", () => {
  it("otisk sdílení: dimSources.held nezmění snímek, kóta ano", () => {
    const doc = { name: "Deska", kind: "part", features: [], drawings: [] } as unknown as CadDoc;
    const snap = shareSnap(doc);
    expect(shareStaleText(snap, withHeld(doc, ["K POTVRZENÍ (A21): zadání nezapsáno"]))).toBeNull();
    expect(shareStaleText(snap, { ...doc, name: "Deska 2" } as CadDoc)).not.toBeNull();
  });

  it.skipIf(!PHP_OK)("sdílet výkres + výkres qr + předat (bez zadání) → QR ověřen jako příjemce, ne BLOKOVÁNO", async () => {
    const st = (await localStore())!;
    stores.push(st);
    const E = await engine(true);
    const ws = E.newWorkspace();
    const h = E.host({ share: st.base });
    const s = ['nový díl "Deska QA"', 'zakázka začít model "Deska QA"', "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "sdílet výkres", "výkres qr", "předat"].join("\n");
    const out = E.formatRun(await E.runReport(ws, s, h), { protocol: "full" });
    expect(out, out).toMatch(/QR na listu „[^“]+“: dekódováno \S+ – ověřeno jako příjemce/);
    expect(out).not.toMatch(/handover\.qr-mismatch/);
    expect(out).not.toMatch(/stav BLOKOVÁNO/);
  }, 600_000);
});
