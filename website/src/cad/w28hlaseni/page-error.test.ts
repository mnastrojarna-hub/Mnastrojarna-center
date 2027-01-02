import { describe, expect, it } from "vitest";
import { parseCadIssue } from "../issue-report";
import { deadBeats, isMissingChunk, ownFrames, pageError, pageIssue, sanePageErrors } from "./page-error";

const V = "0.1.0-test";
const err = (name: string, message: string, stack: string) => Object.assign(new Error(message), { name, stack });
const OWN = "at a (https://www.mnastrojarna.cz/_next/static/chunks/123-abc.js?v=1:1:2345)\nat b (https://www.mnastrojarna.cz/_next/static/chunks/main.js:2:7)";

describe("HL28-03: neočekávaná chyba stránky", () => {
  it("chyba JavaScriptu: typ, text bez obsahu uvozovek a místa v našem kódu; projde příjmem", () => {
    const p = pageError("error", err("TypeError", "Cannot read properties of undefined (reading 'díl zákazníka')", OWN), V)!;
    expect(p).toMatchObject({ name: "TypeError", at: "123-abc.js:1:2345 < main.js:2:7" });
    expect(p.text).not.toContain("zákazníka");
    const i = pageIssue(p);
    expect(i.report).toMatchObject({ code: "page.error", kind: "bug", source: "browser" });
    expect(() => parseCadIssue({ p_request_id: "00000000-0000-4000-8000-000000000001", p_report: i.report })).not.toThrow();
  });
  it("text jiné výjimky se nepíše – může nést název dílu nebo souboru", () => {
    const i = pageIssue(pageError("promise", err("Error", "soubor Tajny-dil.step nejde", OWN), V)!);
    expect(JSON.stringify(i)).not.toContain("Tajny");
  });
  it("i výjimka bez zásobníku a odmítnutí bez důvodu se hlásí", () => {
    expect(pageError("promise", undefined, V)).toMatchObject({ name: "none" });
    // bez místa v kódu: otisk textu a odkud zásobník přišel, text sám nikdy
    const p = pageError("promise", "soubor Tajny-dil.step nejde", V)!;
    expect(p).toMatchObject({ name: "string", at: "no-stack" });
    expect(p.text).toMatch(/^msg#[0-9a-f]{8}\/27$/);
    expect(pageError("promise", "soubor Tajny-dil.step nejde", V)!.text).toBe(p.text);
    expect(pageError("error", err("Error", "x", "at https://www.mnastrojarna.cz/cad/:12:34"), V)!.at).toBe("inline:12:34");
    const i = pageIssue(p);
    expect(i.report.actual).toContain("no-stack");
    expect(() => parseCadIssue({ p_request_id: "00000000-0000-4000-8000-000000000001", p_report: i.report })).not.toThrow();
  });
  it("zrušení uživatelem, cizí rozšíření a neškodná hláška prohlížeče se nehlásí", () => {
    expect(pageError("promise", err("AbortError", "", OWN), V)).toBeNull();
    expect(pageError("error", err("TypeError", "x", "at chrome-extension://abc/x.js:1:1"), V)).toBeNull();
    expect(pageError("error", err("Error", "ResizeObserver loop completed", ""), V)).toBeNull();
  });
  it("každý druh má platné hlášení; uložený zápis se kontroluje", () => {
    for (const kind of ["error", "promise", "render", "webgl-lost", "webgl-none", "killed"] as const) {
      const i = pageIssue({ kind, version: V, name: "X", text: "", at: "" });
      expect(() => parseCadIssue({ p_request_id: "00000000-0000-4000-8000-000000000001", p_report: i.report })).not.toThrow();
    }
    expect(sanePageErrors([{ kind: "jiný" }, null, { kind: "render", at: 5 }])).toEqual([{ kind: "render", version: "?", name: "Error", text: "", at: "" }]);
    expect(sanePageErrors("x")).toEqual([]);
    expect(ownFrames("at blob:https://www.mnastrojarna.cz/1234")).toEqual([]);
  });
  it("karta zmizelá bez zavření: jen viditelná a po dvou minutách ticha; živá a schovaná ne", () => {
    const now = 1e12;
    const r = deadBeats({ mrtva: { t: now - 200_000, v: V, visible: true }, schovana: { t: now - 200_000, v: V, visible: false }, ziva: { t: now - 5_000, v: V, visible: true }, stara: { t: now - 30 * 86400e3, v: V, visible: true } }, now);
    expect(r.dead).toHaveLength(1);
    expect(Object.keys(r.keep)).toEqual(["ziva"]);
  });
});

it("odmítnutí obyčejným objektem řekne názvy polí a číselný kód, nikdy hodnoty", () => {
  const p = pageError("promise", { code: -32603, message: "Rozbitý díl Novák", data: { x: 1 } }, "1")!;
  expect(p.name).toBe("object code:-32603 message data");
  expect(JSON.stringify(p)).not.toContain("Novák");
});

it("odmítnutí událostí (skript nebo vlákno se nenačetlo) řekne, co to bylo; cizí adresa ani obrázek se neprozradí", () => {
  class HTMLScriptElement {
    constructor(public src: string) {}
  }
  const ev = (src: string) => ({ isTrusted: true, type: "error", target: new HTMLScriptElement(src) });
  expect(pageError("promise", ev("https://www.mnastrojarna.cz/_next/static/chunks/12-ab.js?v=1"), "1")!.name).toBe("event error HTMLScriptElement 12-ab.js");
  expect(pageError("promise", ev("https://example.com/tajny-dil.png"), "1")!.name).toBe("event error HTMLScriptElement");
});

it("nestažený kus programu se pozná od chyby programu", () => {
  expect(isMissingChunk(Object.assign(new Error("Loading chunk 123 failed."), { name: "ChunkLoadError" }))).toBe(true);
  expect(isMissingChunk(new TypeError("Failed to fetch dynamically imported module: x"))).toBe(true);
  expect(isMissingChunk(new TypeError("Cannot read properties of undefined"))).toBe(false);
  expect(isMissingChunk(undefined)).toBe(false);
});
