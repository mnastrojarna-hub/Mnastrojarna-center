/**
 * Vlna 25 kolo 9 (stopa msg): pravdivost předávací zprávy a hlavičky J na jádře s místním úložištěm sdílení (php -S).
 * Každý „proces“ je čistý graf modulů (w25replay/fresh-session) – paměť posledního odkazu se mezi nimi nepřenáší.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { localStore, PHP_OK, type LocalStore } from "../w25state/local-store";
import { engine } from "../w25replay/fresh-session";
import { handoverDataOf, handoverMessage } from "../w25h/handover-message";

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
  const j = r.agent?.header?.[0] ?? "";
  const msg = d ? handoverMessage(d, r.files, { j }) : "";
  return { out, r, msg, j, bytes: w.save(), doc: w.present() };
}
const lines = (s: string, re: RegExp) => s.split("\n").filter((l) => re.test(l));
const openN = (msg: string) => (/^Otevřené body \((\d+)\):/m.exec(msg)?.[1] ?? (/^Otevřené body: žádné/m.test(msg) ? "0" : "?"));
const jOpen = (j: string) => /\bopen=(\d+)/.exec(j)?.[1];

const DESKA = ['zakázka začít model "Deska"', 'zadání "Deska 50 × 50 × 5, ve středu otvor Ø10 skrz."', 'nový díl "Deska"', "kvádr 50 50 5", "díra 10 skrz v 25 25", "výkres z modelu A4"];

describe.skipIf(!PHP_OK)("w25 msg – předávací zpráva × J (jádro, místní úložiště)", () => {
  it("T03: BLOKOVÁNO se sdíleným odkazem a QR – zpráva uvede skutečný odkaz, J open = seznam zprávy, export=none; nový proces: odkaz ověřit bez argumentu a předat odkaz se 14 dny", async () => {
    const a = await run([...DESKA, "sdílet výkres úložiště dní 14", "výkres qr vpravo dole", "odkaz ověřit", "uložit", 'předat blokováno "MKP neumí"']);
    const url = /^Odkaz: (\S+)/m.exec(a.msg)?.[1];
    expect(url, a.msg).toMatch(/^http:\/\/127\.0\.0\.1:\d+\//);
    expect(a.msg).toMatch(/^Odkaz: \S+ – ověřen jako příjemce, ukazuje pracovní stav; k předání neuvolněn \(stav BLOKOVÁNO\)$/m);
    expect(a.msg).not.toMatch(/^Odkaz: žádný/m);
    expect(jOpen(a.j), a.msg).toBe(openN(a.msg));
    expect(a.msg).toMatch(/MKP neumí/);
    expect(a.j).toMatch(/\bexport=none\b/);
    // nový proces: odkaz ověřit bez argumentu použije odkaz zakázky (dřív ✗ „chybí odkaz“)
    const b = await run(["odkaz ověřit"], a.bytes);
    expect(b.out).not.toMatch(/chybí odkaz/);
    expect(lines(b.out, /^= L1 link /).join("\n"), b.out).toMatch(/\bok=1\b/);
    expect(b.out).toContain(`url=${url}`.slice(0, 40));
    // nový proces: předání s odkazem zachová platnost zvolenou dřív (dní 14), ne výchozích 10
    const c = await run(["předat odblokovat", "předat pdf step odkaz"], a.bytes);
    const { jobLinkOf } = await import("./job-link");
    const E = await engine(true);
    const link = jobLinkOf(E.loadWorkspace(c.bytes).present());
    expect(link?.days, c.out).toBe(14);
    expect(c.msg).toMatch(/^Stav: (HOTOVO|K POTVRZENÍ)/m);
    expect(jOpen(c.j), c.msg).toBe(openN(c.msg));
  }, 600_000);

  it("T02: zástupná hloubka kapsy s `kóta aN doplní zákazník` je ve zprávě jednou (otázka), ne i jako A21 „doplněno agentem“", async () => {
    const a = await run(['zakázka začít model "Deska"', 'zadání "Deska 100 × 60 × 10. 4× Ø8 skrz, rozteč 80 × 40, souměrně ke středu desky. Uprostřed horní plochy kapsa 30 × 20, hloubka kapsy chybí."', 'nový díl "Deska"', "kvádr 100 60 10", "díra 8 skrz v 10 10", "pole 2 rozteč 80 směr X 2 rozteč 40 směr Y", "skica XY odsazení 10: obdélník 30 20 v 50 30", "vysunout 5 odebrat obráceně", "výkres z modelu A4", "výkres nepředepsané ISO 2768-mK", "výkres dokótovat", "kóta a8 doplní zákazník", "předat pdf step"]);
    expect(a.msg).toMatch(/^Stav: K POTVRZENÍ$/m);
    // kolo 11 (msg3, Z8): celá kóta od zákazníka je ve zprávě NEZNÁMÁ („↧?“), zástupná hloubka 5 se zákazníkovi neukazuje
    expect(a.msg).toMatch(/kóta a8 „↧\?“ – jaká je správná hodnota\?/);
    expect(a.msg).not.toMatch(/↧5/);
    expect(a.msg).not.toMatch(/doplněno agentem/);
    expect(lines(a.msg, /\b5\b/).filter((l) => !/^(Díl|Protokol|J |Zprávu)/.test(l)).length).toBeLessThanOrEqual(1);
    expect(jOpen(a.j)).toBe(openN(a.msg));
    expect(lines(a.out, /^= L\d+ value "Deska" state=/).join("")).toMatch(/\badded=0\b/);
  }, 600_000);

  it("Kotouč: výkres qr po sdílení nedá share.stale, předat odkaz vezme 14denní odkaz, HOTOVO uvede výchozí razítko výslovně", async () => {
    const a = await run(['zakázka začít model "Kotouc"', 'zadání "Kotouč Ø100 × 15, středová díra Ø20 H7 skrz, 4 díry Ø8 skrz na roztečné kružnici Ø70 (v 35;0, 0;35, -35;0, 0;-35), materiál S235JR"', 'nový díl "Kotouc"', "válec 100 15", "díra 20 skrz v 0 0", "díra 8 skrz v 35 0", "díra 8 skrz v 0 35", "díra 8 skrz v -35 0", "díra 8 skrz v 0 -35", "materiál S235JR", "výkres z modelu", "výkres dokótovat", "výkres tolerance Ø20 H7", "výkres nepředepsané ISO 2768-mK", "výkres revize A", "sdílet výkres dní 14", "výkres qr vpravo dole", "odkaz ověřit", "předat pdf step odkaz"]);
    expect(a.out).not.toMatch(/^⚠ L\d+[^\n]* share\.stale/m);
    expect(a.msg).toMatch(/^Stav: HOTOVO$/m);
    expect(a.msg).toMatch(/^Razítko: drsnost „[^“]+“ · hrany „[^“]+“ – výchozí hodnoty z Nastavení firmy \(zadání je neuvádí\)$/m);
    expect(lines(a.out, /^= L\d+ link /).length, a.out).toBeGreaterThan(0);
    const { jobLinkOf } = await import("./job-link");
    expect(jobLinkOf(a.doc)?.days).toBe(14);
    // jediný sdílený odkaz – předání nevytvořilo nový s výchozí platností
    const first = /\burl=(\S+)/.exec(a.out)?.[1];
    expect(lines(a.out, /sdílený odkaz vytvořen/), a.out).toHaveLength(1);
    expect(lines(a.out, /^O /).join(""), a.out).toContain(`${first} exp=`);
    expect(jOpen(a.j)).toBe(openN(a.msg));
  }, 600_000);

  it("neopravený share.stale (model změněn po sdílení) je ve zprávě i v J open stejně", async () => {
    const a = await run([...DESKA, "sdílet výkres úložiště", "díra 5 skrz v 10 10", "výkres z modelu A4", "odkaz ověřit", "předat pdf"]);
    expect(a.out).toMatch(/^⚠ L\d+[^\n]* share\.stale/m);
    expect(a.msg).toMatch(/share\.stale/);
    expect(jOpen(a.j), a.msg + "\n" + a.out).toBe(openN(a.msg));
  }, 600_000);
});
