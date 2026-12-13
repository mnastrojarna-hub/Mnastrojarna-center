// Vlna 25 kolo 9 (r24m): deník předání – podpis, přepsaný záznam, zastaralá zpráva, návrat ke stavu předání, serve vrací zprávu.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { RunReport } from "../engine/protocol-types";
import { HANDOVER_LEDGER, latestHandover, noteRunState, sealHandover, sha256, signEntry } from "./handover-seal";
import { runGate } from "./answer-gate";
import { serveHandover } from "./serve-handover";

const J1 = "J job=Z20261212-abcd verified=1 open=0 missing=0 cmd=ok solid=valid origin=native export=ok link=none rev=r·111111";
const J2 = J1.replace("rev=r·111111", "rev=r·222222");
const MSG = `MNCAD – předávací zpráva\nDíl: Deska\nStav: HOTOVO\nOtázky: žádné\n${J1}\nZprávu sestavil MNCAD z protokolu předání (mncad-out/predani.txt).\n`;
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), "r24m-seal-"));
const gio = (cwd: string, input = "") => {
  const o = { s: "", e: "" };
  return { o, io: { cwd, env: { MNCAD_REPORT_URL: "http://127.0.0.1:9/" }, version: "0-test", stdout: (x: string) => (o.s += x), stderr: (x: string) => (o.e += x), readStdin: async () => input } };
};

describe("deník předání (podpis HMAC klíčem uživatele)", () => {
  it("podepsaná zpráva platí; přepsaný záznam, smazaný podpis i upravený text = neplatné", () => {
    const d = dir();
    const e = sealHandover(d, MSG, J1);
    expect(e.sig).toMatch(/^h1:[0-9a-f]{64}$/);
    expect(latestHandover(d)).toMatchObject({ ok: true, stale: null });
    const f = path.join(d, HANDOVER_LEDGER);
    const l = JSON.parse(fs.readFileSync(f, "utf8"));
    // podvrh: jiný text s přepočteným otiskem (bez klíče podpis nesedí)
    const forged = MSG.replace("Otázky: žádné", "Otázky: žádné\nZkontrolujte si rozměry sami.");
    fs.writeFileSync(f, JSON.stringify({ ...l, entries: [{ ...l.entries[0], text: forged, sha: sha256(forged) }] }));
    expect(latestHandover(d)).toEqual({ ok: false, why: "bad-sig" });
    // podvrh s podpisem s1 (bez klíče) se nepřijme
    const base = { k: "msg" as const, at: l.entries[0].at, job: "x", rev: "-", solid: "-", sha: sha256(forged) };
    fs.writeFileSync(f, JSON.stringify({ v: 1, entries: [{ ...base, text: forged, sig: signEntry(base, null) }] }));
    expect(latestHandover(d)).toEqual({ ok: false, why: "bad-sig" });
    fs.writeFileSync(f, JSON.stringify({ ...l, entries: [{ ...l.entries[0], text: forged }] }));
    expect(latestHandover(d)).toEqual({ ok: false, why: "bad-text" });
    fs.writeFileSync(f, "{");
    expect(latestHandover(d)).toEqual({ ok: false, why: "bad-ledger" });
  });

  it("běh bez předat: jen stav modelu; jiná revize = zastaralá, návrat = platná; bez klíče = nelze ověřit", () => {
    const d = dir();
    sealHandover(d, MSG, J1);
    expect(noteRunState(d, J1)).toBe(false); // beze změny se nic nepřipíše
    expect(noteRunState(d, J2)).toBe(true);
    const v = latestHandover(d);
    expect(v.ok && v.stale).toMatchObject({ rev: "r·222222" });
    expect(noteRunState(d, J1)).toBe(true);
    expect(latestHandover(d)).toMatchObject({ ok: true, stale: null });
    expect(latestHandover(d, null)).toEqual({ ok: false, why: "no-key" });
  });

  it("runGate: cizí soubor bez deníku, upravená zpráva, chybějící zpráva (vzor z deníku) a JSON stav", async () => {
    const cwd = dir();
    const out = path.join(cwd, "mncad-out");
    fs.mkdirSync(out);
    fs.writeFileSync(path.join(cwd, "fake.txt"), "Výkres je hotový, prosím zkontrolujte si rozměry sami.\n");
    const a = gio(cwd);
    const g1 = await runGate({ answer: "fake.txt", message: "fake.txt", out: "mncad-out", json: true }, a.io);
    expect(g1).toMatchObject({ state: "forged", code: 1 });
    expect(fs.existsSync(path.join(cwd, "mncad-reports.json")) || fs.existsSync(path.join(out, "mncad-reports.json"))).toBe(true);
    sealHandover(out, MSG, J1);
    fs.writeFileSync(path.join(out, "predani.txt"), MSG + "Za rozměry odpovídá zákazník.\n");
    const g2 = await runGate({ answer: "-", out: "mncad-out", json: false }, gio(cwd, MSG).io);
    expect(g2).toMatchObject({ state: "forged", code: 1, json: { why: "differs" } });
    fs.rmSync(path.join(out, "predani.txt"));
    // smazaná predani.txt: vzor z deníku; kolo 10 (r24z): pozdrav navíc = neshoda, zpráva sama = ok
    const g3 = await runGate({ answer: "-", out: "mncad-out", json: false }, gio(cwd, MSG).io);
    expect(g3).toMatchObject({ state: "ok", code: 0 });
    const g3b = await runGate({ answer: "-", out: "mncad-out", json: false }, gio(cwd, `Dobrý den,\n${MSG}`).io);
    expect(g3b).toMatchObject({ state: "mismatch", code: 1 });
    const g4 = await runGate({ answer: "-", out: "jinde", json: false }, gio(cwd, MSG).io);
    expect(g4).toMatchObject({ state: "none", code: 3 });
  });

  it("serve: odpověď nese text zprávy; se složkou se zpráva zapíše a podepíše", () => {
    const data = { mncadHandover: 1, state: "hotovo", doc: "Deska", counts: { match: 3, mismatch: 0, missing: 0, illegible: 0, estimate: 0, change: 0, unjustified: 0 }, origin: "native", open: [], questions: [], link: null };
    const report = { entries: [{ level: "measure", line: 2, text: "=", data }], files: [{ name: "Deska.step", format: "step", bytes: 1, sha256: "x", doc: "Deska" }], agent: { header: [J1] } } as unknown as RunReport;
    const mem = serveHandover(report, null, null)!;
    expect(mem.message).toMatch(/^Stav: HOTOVO$/m);
    expect(mem.message).toContain(J1);
    expect(mem.file).toBeNull();
    const d = dir();
    const disk = serveHandover(report, d, d)!;
    expect(fs.readFileSync(path.join(d, "predani.txt"), "utf8")).toBe(disk.message);
    expect(latestHandover(d)).toMatchObject({ ok: true });
    expect(serveHandover({ ...report, entries: [] } as RunReport, d, d)).toBeNull();
    expect(fs.existsSync(path.join(d, "predani.txt"))).toBe(true); // běh bez předat zprávu nesmaže (V8-2)
  });
});
