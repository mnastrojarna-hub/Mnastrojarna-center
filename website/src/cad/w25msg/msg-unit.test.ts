/** Vlna 25 kolo 9 (stopa msg): jednotky pravdivosti předávací zprávy, citace návodu a verdikt export v J. */
import { describe, expect, it } from "vitest";
import type { Entry } from "../engine/protocol-types";
import { askedValue, defaultsLines, extraOpenItems, linkLine, linkVerifiedIn, protocolMismatchItem, withoutQuestioned } from "./msg-truth";
import { quoteGuideText, startsWithMarker } from "./guide-quote";
import { handoverOpenCount } from "./open-sync";
import { jobLinkOf, persistedLinkUrl, sheetQrUrls, withJobLink } from "./job-link";
import { jobStartText, newJob } from "../job";
import { agentState } from "../engine/agent-state";

const U = "http://127.0.0.1:9/s#sABC";
const e = (level: Entry["level"], code: string, text: string, line = 3, count?: number): Entry => ({ level, code, text, line, ...(count ? { count } : {}) });

describe("řádek Odkaz", () => {
  it("žádný / ověřený / BLOKOVÁNO / starší stav / dříve sdílený / neověřený", () => {
    expect(linkLine(null)).toBe("Odkaz: žádný");
    expect(linkLine({ url: U, verified: true })).toBe(`Odkaz: ${U}`);
    expect(linkLine({ url: U, verified: true, held: "blocked" })).toBe(`Odkaz: ${U} – ověřen jako příjemce, ukazuje pracovní stav; k předání neuvolněn (stav BLOKOVÁNO)`);
    expect(linkLine({ url: U, verified: false, held: "blocked" })).toMatch(/neověřen jako příjemce.*BLOKOVÁNO/);
    expect(linkLine({ url: U, verified: true, held: "stale" })).toMatch(/starší stav dokumentu; k předání neuvolněn$/);
    expect(linkLine({ url: U, verified: false, held: "earlier" })).toMatch(/sdílený dříve v zakázce/);
    expect(linkLine({ url: U, verified: false })).toMatch(/NEOVĚŘEN jako příjemce/);
  });
  it("ověření jako příjemce platí jen po posledním ✗ / ⚠ odkazu", () => {
    const ok = { level: "measure", code: "link", text: `"D" url=${U} ok=1`, line: 4 } as Entry;
    expect(linkVerifiedIn([ok], U, (u) => u)).toBe(true);
    expect(linkVerifiedIn([ok, e("warn", "share.stale", "starý")], U, (u) => u)).toBe(false);
    expect(linkVerifiedIn([e("warn", "share.stale", "starý"), ok], U, (u) => u)).toBe(true);
    expect(linkVerifiedIn([ok], U + "X", (u) => u)).toBe(false);
  });
});

describe("otevřené body navíc (J open = seznam zprávy)", () => {
  it("souhrnné kódy předání a převzaté texty se nepočítají; vyřešený share.stale odpadne; ×n se zachová", () => {
    const entries = [e("warn", "handover.blocked", "předání BLOKOVÁNO"), e("warn", "handover.pending", "K POTVRZENÍ"), e("error", "out.reload-invalid", "✗ soubor STEP po znovunačtení neplatný", 7), e("warn", "share.stale", "odkaz ukazuje starší stav", 5, 2), e("warn", "drawing.overlap", "překryv textů a1 × a2", 6)];
    expect(extraOpenItems(entries, ["soubor STEP po znovunačtení neplatný – oprav model"], 0)).toEqual(["⚠ L5 share.stale ×2: odkaz ukazuje starší stav", "⚠ L6 drawing.overlap: překryv textů a1 × a2"]);
    expect(extraOpenItems(entries, [], 2)).toEqual(["✗ L7 out.reload-invalid: soubor STEP po znovunačtení neplatný", "⚠ L6 drawing.overlap: překryv textů a1 × a2"]);
  });
  it("NESHODA protokolu předlohy jen když ji body nezmiňují", () => {
    expect(protocolMismatchItem(0, [])).toBeNull();
    expect(protocolMismatchItem(2, ["NESHODA (R12): a3"])).toBeNull();
    expect(protocolMismatchItem(2, [])).toMatch(/NESHODA s předlohou: 2/);
  });
  it("handoverOpenCount zapíše body navíc do dat posledního předání a vrátí jejich součet; bez předání null", () => {
    const data = { mncadHandover: 1, open: ["BLOKOVÁNO: MKP"] } as unknown;
    const entries: Entry[] = [e("warn", "drawing.overlap", "překryv"), { level: "measure", code: "value", text: "x", line: 9, data } as Entry];
    expect(handoverOpenCount({ entries }, 0, 0)).toBe(2);
    expect((data as { extra?: string[] }).extra).toEqual(["⚠ L3 drawing.overlap: překryv"]);
    expect(handoverOpenCount({ entries: [e("warn", "drawing.overlap", "x")] }, 0, 0)).toBeNull();
  });
});

describe("zástupná hodnota s otázkou jednou (T02)", () => {
  const v = { brief: true, source: false, discretion: false, added: [{ where: "model" as const, label: "5", value: 5 }], mismatch: [], pending: 1, open: ["K POTVRZENÍ (A21): doplněno agentem (není v zadání): 5 (model) – zeptej se uživatele (R23), nebo ho zapiš do zadání, když ho uživatel zadal"] };
  it("kóta „?“ nemá hodnotu z geometrie – hodnota z textu", () => {
    expect(askedValue({ src: "customer", label: "↧5?" })).toBe(5);
    expect(askedValue({ src: "estimate", label: "Ø12,5?" })).toBe(12.5);
    expect(askedValue({ src: "customer", value: 7, label: "x" })).toBe(7);
    expect(askedValue({ src: "customer", label: "?" })).toBeNull();
  });
  it("hodnota kóty doplní zákazník / odhad zmizí z A21, jiné zůstanou", () => {
    const w = withoutQuestioned(v as never, [{ src: "customer", label: "↧5?" }]);
    expect(w.added).toEqual([]);
    expect(w.open).toEqual([]);
    expect(w.pending).toBe(0);
    const two = withoutQuestioned({ ...v, added: [...v.added, { where: "model", label: "7", value: 7 }] } as never, [{ src: "customer", label: "↧5?" }]);
    expect(two.open).toHaveLength(1);
    expect(two.open[0]).toMatch(/doplněno agentem \(není v zadání\): 7 \(model\)/);
    expect(withoutQuestioned(v as never, [{ src: "model", value: 5 }])).toBe(v);
    expect(withoutQuestioned({ ...v, discretion: true } as never, [{ src: "customer", label: "↧5?" }]).added).toHaveLength(1);
  });
});

describe("razítko – výchozí hodnoty výslovně", () => {
  it("jeden list bez názvu, víc listů s názvem", () => {
    expect(defaultsLines(undefined)).toEqual([]);
    expect(defaultsLines([{ items: [{ key: "roughness", value: "Ra 3,2" }, { key: "edges", value: "ISO 13715 -0,3" }] }])).toEqual(["Razítko: drsnost „Ra 3,2“ · hrany „ISO 13715 -0,3“ – výchozí hodnoty z Nastavení firmy (zadání je neuvádí)"]);
    expect(defaultsLines([{ sheet: "List 2", items: [{ key: "tolerance", value: "ISO 2768-mK" }] }])[0]).toMatch(/^List „List 2“: Razítko: nepředepsané „ISO 2768-mK“/);
  });
});

describe("odkaz zakázky (přežije proces)", () => {
  it("jen u aktivní zakázky; persistedLinkUrl bere odkaz zakázky téhož dílu, jinak QR listu", () => {
    const job = newJob("model", "D", Date.UTC(2026, 11, 13));
    const doc = { name: "D", job, drawings: [{ name: "List 1", meta: { qr: { url: U, kind: "share" } } }] } as never;
    expect(sheetQrUrls(doc)).toEqual([U]);
    expect(persistedLinkUrl(doc)).toBe(U);
    const d2 = withJobLink(doc, { url: U + "2", days: 14, view: "drawing", name: "D", at: "2026-12-13" });
    expect(jobLinkOf(d2)).toMatchObject({ url: U + "2", days: 14 });
    expect(persistedLinkUrl(d2)).toBe(U + "2");
    expect(jobLinkOf(withJobLink({ name: "D" } as never, { url: U, days: 14, view: "drawing", name: "D", at: "x" }))).toBeNull();
  });
});

describe("citace návodu v odpovědi start (P3 „✗ job.active“)", () => {
  it("řádek se značkou protokolu se odsadí", () => {
    expect(quoteGuideText("text\n✗ `job.active`; běží\nJ open=1\n= L1\nMNCAD/1 OK")).toBe("text\n  ✗ `job.active`; běží\n  J open=1\n  = L1\n  MNCAD/1 OK");
    expect(startsWithMarker("Jednotky")).toBe(false);
  });
  it("jobStartText žádného druhu nemá řádek začínající značkou protokolu", () => {
    for (const kind of ["model", "drawing", "assembly", "redraw"] as const) {
      const job = newJob(kind, "X", Date.UTC(2026, 11, 13));
      const ls = jobStartText(job, "cs").join("\n").split("\n");
      expect(ls.filter((l) => startsWithMarker(l) && !/^✓ zakázka /.test(l))).toEqual([]);
    }
  });
});

describe("J export", () => {
  const base = { stopped: false, ok: true, counts: { errors: 0, warnings: 0, notes: 0 }, docs: [], entries: [] as Entry[] };
  const f = (format: string, extra: object = {}) => ({ name: `a.${format}`, format, bytes: 1, sha256: "x", doc: "D", ...extra });
  it("jen uložený projekt .mncad = export=none, ne ok", () => {
    expect(agentState({ ...base, files: [f("mncad")] } as never, null).verdicts.export).toBe("none");
    expect(agentState({ ...base, files: [] } as never, null).verdicts.export).toBe("none");
    expect(agentState({ ...base, files: [f("mncad", { run: "fail" })] } as never, null).verdicts.export).toBe("fail");
    expect(agentState({ ...base, files: [f("mncad"), f("stl")] } as never, null).verdicts.export).not.toBe("none");
  });
});
