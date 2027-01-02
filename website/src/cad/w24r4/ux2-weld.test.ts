/**
 * Vlna 24, kolo 4, stopa ux2 – U12: značka svaru ISO 2553 v sestavě. Text `sestava svar "A" "B" [hrana E…] <volby>` (stejný příkaz
 * posílá dialog aplikace po kliknutí na hranu spoje a druhou komponentu), `sestava svary`, úprava a smazání; dotyk komponent ověří
 * jádro (vzdálenost těles), hrana musí ležet u druhé komponenty; značka se přenese do výkresu sestavy (SVG). Neutrální geometrie:
 * deska a žebro postavené na ní.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { parseAgentText } from "../agent";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { formatConsole } from "../engine/protocol";
import { realHost } from "../w22/real-host";
import { asmWeldMarks, asmWeldOptText, asmWeldsScript, mergeSym, WELD_DEFAULT } from "../asm-weld";
import { symbolData } from "../ext/weld-symbol";
import { docToScript } from "../doc-script";
import type { CadDoc } from "../types";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const cmd = (t: string) => {
  const p = parseAgentText(t);
  expect(p.errors, t).toEqual([]);
  return (p.ops[0] as unknown as { cmd: unknown }).cmd;
};
const err = (t: string) => parseAgentText(t).errors[0]?.message ?? "";

describe("U12 – rozbor sestava svar", () => {
  it("česky, anglicky, německy – stejná data", () => {
    const cs = cmd('sestava svar "Deska" "Žebro" hrana E7 koutový a5 délka 50 kolem montážní metoda 135 poznámka "obě strany" název "S1"');
    expect(cs).toEqual({ k: "weld", op: "new", a: "Deska", b: "Žebro", ent: { label: "E7", index: 6, ent: "edge" }, sym: { kind: "fillet", size: 5, prefix: "a", length: 50, allAround: true, field: true, process: "135", note: "obě strany" }, name: "S1" });
    expect(cmd('assembly weld "Deska" "Žebro" edge E7 fillet a5 length 50 all around field process 135 note "obě strany" name "S1"')).toEqual(cs);
    expect(cmd('baugruppe naht "Deska" "Žebro" kante E7 kehlnaht a5 länge 50 ringsum baustelle prozess 135 notiz "obě strany" bezeichnung "S1"')).toEqual(cs);
    expect(cmd("sestava svar #1 #2 E3@Žebro V s8 úhel 60 mezera 2 otupení 1 podložka druhá strana")).toEqual({ k: "weld", op: "new", a: "#1", b: "#2", ent: { label: "E3@Žebro", index: 2, ent: "edge", leaf: "Žebro" }, sym: { kind: "V", size: 8, prefix: "s", angle: 60, gap: 2, rootFace: 1, backing: true, otherSide: true } });
    expect(cmd("sestava svar #1 #2")).toEqual({ k: "weld", op: "new", a: "#1", b: "#2", sym: {} });
    expect(cmd("sestava svar 2 a6 oboustranně")).toEqual({ k: "weld", op: "edit", ref: 2, sym: { size: 6, prefix: "a", both: true } });
    expect(cmd("sestava svar 2 smazat")).toEqual({ k: "weld", op: "del", ref: 2 });
    expect(cmd("assembly weld delete 3")).toEqual({ k: "weld", op: "del", ref: 3 });
    expect(cmd("sestava svary")).toEqual({ k: "welds" });
    expect(cmd("baugruppe nähte")).toEqual({ k: "welds" });
  });

  it("chyby s nabídkou – nic se tiše nevynechá ani neopraví", () => {
    expect(err('sestava svar "Deska"')).toMatch(/chybí druhá komponenta spoje/);
    expect(err('sestava svar "Deska" a5')).toMatch(/chybí druhá komponenta spoje/);
    expect(err('sestava svar "Deska" "Žebro" hrana F3')).toMatch(/číslo nesouhlasí s druhem entity/);
    expect(err('sestava svar "Deska" "Žebro" koutový V')).toMatch(/dva typy svaru \(Koutový a V svar\)/);
    expect(err('sestava svar "Deska" "Žebro" počet 2,5')).toMatch(/počet musí být celé číslo ≥ 1/);
    expect(err('sestava svar "Deska" "Žebro" délka -5')).toMatch(/délka – čekám číslo|nesmí být záporné/);
    expect(err('sestava svar "Deska" "Žebro" lesklý')).toMatch(/neznámá volba „lesklý“ – sestava svar "A" "B"/);
    expect(err("sestava svar 1")).toMatch(/svar 1: co změnit\?/);
    expect(err('sestava svar "Deska" "Žebro" E0')).toMatch(/číslování entit začíná 1/);
  });

  it("písmeno velikosti musí patřit k typu – mergeSym", () => {
    expect(() => mergeSym(WELD_DEFAULT(), { size: 10, prefix: "s" })).toThrow(/velikost s10 nepatří k typu Koutový \(a… \/ z…\) – tupý svar zadejte typem/);
    expect(() => mergeSym({ ...WELD_DEFAULT(), kind: "V", prefix: "s" }, { size: 5, prefix: "a" })).toThrow(/a5 nepatří k typu V svar/);
    expect(mergeSym(WELD_DEFAULT(), { kind: "V", size: 10, prefix: "s" })).toMatchObject({ kind: "V", size: 10, prefix: "s" });
    // změna typu bez nové velikosti zahodí písmeno (a ≠ s)
    expect(mergeSym({ ...WELD_DEFAULT(), prefix: "z", size: 7 }, { kind: "X" }).prefix).toBeUndefined();
    expect(mergeSym(WELD_DEFAULT(), { size: 7, prefix: "z" })).toMatchObject({ kind: "fillet", size: 7, prefix: "z" });
  });

  it("text voleb ze značky se přečte zpět na stejná data (skript, dialog) – cs, en, de", () => {
    const sym = mergeSym(WELD_DEFAULT(), { kind: "fillet", size: 5.5, prefix: "a", length: 40, pitch: 80, count: 3, allAround: true, field: true, otherSide: true, both: true, process: "135", note: "N1" });
    for (const lang of ["cs", "en", "de"] as const) {
      const head = lang === "en" ? "assembly weld" : lang === "de" ? "baugruppe naht" : "sestava svar";
      const c = cmd(`${head} #1 #2 ${asmWeldOptText(sym, lang)}`) as { sym: Record<string, unknown> };
      expect(symbolData(mergeSym(WELD_DEFAULT(), c.sym)), lang).toEqual(symbolData(sym));
    }
    const groove = mergeSym(WELD_DEFAULT(), { kind: "halfV", size: 8, prefix: "s", angle: 45, gap: 1.5, rootFace: 1, backing: true });
    const c = cmd(`sestava svar #1 #2 ${asmWeldOptText(groove)}`) as { sym: Record<string, unknown> };
    expect(symbolData(mergeSym(WELD_DEFAULT(), c.sym))).toEqual(symbolData(groove));
  });
});

const SETUP = ['nový díl "Deska"', "kvádr 100 50 10", 'nový díl "Žebro"', "kvádr 10 50 40", 'nová sestava "Rám"', 'vložit "Deska" ukotvit', 'vložit "Žebro" v 45 0 10'];

describe("U12 – jádro: dotyk, hrana spoje, výkres sestavy", () => {
  it("svar bez hrany = místo dotyku; nedotýkající se komponenty = ✗ se vzdáleností; seznam, úprava, smazání", async () => {
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, [...SETUP, 'sestava svar "Žebro" "Deska" koutový a5 metoda 135', "sestava svary", "sestava svar 1 a4 oboustranně", 'sestava svar "Žebro" "Deska" a3'].join("\n"), host());
    const errs = r.entries.filter((e) => e.level === "error");
    expect(errs.map((e) => `${e.line}: ${e.text}`)).toEqual([expect.stringMatching(/^11: .*značka spoje „Žebro“ × „Deska“ už je \(č\. 1\) – úprava: sestava svar 1 <volby>/)]);
    const t8 = r.entries.filter((e) => e.line === 8).map((e) => e.text).join("\n");
    expect(t8).toMatch(/značka svaru 1 „Svar 1“ #2 Žebro × #1 Deska · Koutový a5 135 · spoj v místě dotyku/);
    expect(t8).toMatch(/místo spoje = místo dotyku/);
    expect(r.entries.filter((e) => e.line === 9).map((e) => e.text).join("\n")).toMatch(/značky svarů sestavy \(1\):[\s\S]*1 „Svar 1“ #2 Žebro × #1 Deska · Koutový a5 135/);
    expect(r.entries.filter((e) => e.line === 10).map((e) => e.text).join("\n")).toMatch(/Koutový a4 oboustranně 135/);
    const doc = ws.present();
    expect(doc.asmWelds?.length).toBe(1);
    // místo dotyku leží na styku (z = 10 ve světě) a uvnitř úseku žebra (x 45…55)
    const m = asmWeldMarks(doc)[0];
    expect(m.anchor!.p[2]).toBeCloseTo(10, 3);
    expect(m.anchor!.p[0]).toBeGreaterThanOrEqual(45 - 1e-6);
    expect(m.anchor!.p[0]).toBeLessThanOrEqual(55 + 1e-6);
    // posun žebra nahoru o 20 mm → nová značka mezi nimi = ✗ s naměřenou vzdáleností
    const r2 = await runScript(ws, ['sestava komponenta "Žebro" poloha 45 0 30', 'sestava svar "Deska" "Žebro" hrana E1', "sestava svar 1 smazat", "sestava svary", "sestava svar 1 smazat", "sestava svar 2 smazat"].join("\n"), host());
    const e2 = r2.entries.filter((e) => e.level === "error").map((e) => `${e.line}: ${e.text}`);
    expect(e2[0]).toMatch(/^2: .*komponenty „Deska“ a „Žebro“ se nedotýkají – vzdálenost 20 mm \(nejvýš 3 mm\)/);
    expect(r2.entries.find((e) => e.line === 3 && e.level === "ok")?.text).toMatch(/značka svaru 1 „Svar 1“ smazána/);
    expect(r2.entries.filter((e) => e.line === 4).map((e) => e.text).join("\n")).toMatch(/značky svarů sestavy: žádné/);
    // AU28-17: totéž smazání podruhé je poznámka, smazání nikdy neexistující značky dál chyba
    expect(r2.entries.find((e) => e.line === 5)).toMatchObject({ level: "note", text: expect.stringContaining("už proběhlo na řádku 3") });
    expect(e2[1]).toMatch(/^6: .*značka svaru 2 v sestavě není – sestava zatím žádnou nemá/);
  }, 180_000);

  it("hrana spoje žebra → šipka na hraně; hrana daleko od desky = ✗; výkres sestavy nakreslí značku (SVG) a skript ji přenese", async () => {
    const ws = new MemoryWorkspace();
    const r0 = await runScript(ws, SETUP.join("\n"), host());
    expect(r0.counts.errors).toBe(0);
    // hrany žebra: najdi spodní podélnou hranu x = 0, z = 0 (svět x 45, z 10) – jako klik na hranu spoje v aplikaci
    let found = 0;
    let far = 0;
    for (let e = 1; e <= 12 && (!found || !far); e++) {
      const w = new MemoryWorkspace();
      const r = await runScript(w, [...SETUP, `sestava svar "Žebro" "Deska" hrana E${e} koutový a5`].join("\n"), host());
      const at = w.present().asmWelds?.[0]?.at;
      if (at && Math.abs(at.p[0]) < 1e-6 && Math.abs(at.p[2]) < 1e-6 && Math.abs(at.p[1] - 25) < 1e-6) found = e;
      const bad = r.entries.find((x) => x.level === "error")?.text ?? "";
      if (/neleží u komponenty „Deska“/.test(bad)) far = e;
    }
    expect(found, "hrana spoje žebra").toBeGreaterThan(0);
    expect(far, "hrana nahoře žebra je mimo spoj").toBeGreaterThan(0);
    const host1 = host();
    // R22 (int3): list sestavy agenta se zapíše jen s výkresy vyráběných dílů
    const r = await runScript(ws, [`sestava svar "Žebro" "Deska" hrana E${found} koutový a6 délka 50 metoda 135 název "Kořen"`, "výkresy dílů", 'záložka "Rám"', "sestava obnovit vše", "výkres A3", "výkres export svg"].join("\n"), host1);
    expect(r.counts.errors, JSON.stringify(r.entries.filter((e) => e.level === "error"))).toBe(0);
    expect(r.entries.find((e) => e.line === 1 && e.level === "ok")?.text).toMatch(new RegExp(`značka svaru 1 „Kořen“ #2 Žebro × #1 Deska · Koutový a6 50 135 · spoj E${found}`));
    const doc = ws.present();
    const mark = asmWeldMarks(doc)[0];
    expect(mark.anchor!.p.map((x) => Math.round(x * 1000) / 1000)).toEqual([45, 25, 10]);
    expect(Math.abs(mark.anchor!.dir[1])).toBeCloseTo(1, 6);
    const files = [...(host1.files as unknown as { files: Map<string, { data: Uint8Array }> }).files];
    const svg = new TextDecoder().decode(files.find(([n]) => n.endsWith(".svg"))![1].data);
    expect(svg).toContain(">a6<");
    expect(svg).toContain("135");
    // skript dokumentu přenese značku (komponenty pořadím) a přečte se zpět stejně
    const script = docToScript(doc as CadDoc).text;
    const line = script.split("\n").find((l) => l.startsWith("sestava svar "))!;
    expect(line).toBe(`sestava svar #2 #1 hrana E${found} koutový a6 délka 50 metoda 135 název "Kořen"`);
    expect(asmWeldsScript(doc, () => null).skipped).toBe(1);
  }, 300_000);

  it("výkres sestavy s pozicemi: odkaz značky nekříží odkazové čáry pozic (bez ⚠ překryvu), značka je na listu", async () => {
    // čep na desce (kontakt): nad pohledem není místo a dolů vedou odkazové čáry pozic – značka jde vodorovně ven z pohledu
    const ws = new MemoryWorkspace();
    const h = host();
    // R22 (int3): list sestavy agenta se zapíše jen s výkresy vyráběných dílů (překryvy se posuzují na listu sestavy);
    // kolo 6 (R4O1-15, vědomě): + horní – list sestavy jen přední + iso = ✗ celkové rozměry 2/3
    const r = await runScript(ws, ['nový díl "Deska"', "kvádr 100 60 12", "díra 21 hloubka 8 dno ploché v 25 30", 'nový díl "Čep"', "válec 20 30", 'nová sestava "Sestava"', 'vložit "Deska" v 0 0 0 ukotvit jako "D1"', 'vložit "Čep" v 25 30 12 jako "K48"', 'sestava vazba souosost "K48" Ø20 "D1" Ø21', 'sestava vazba kontakt "K48" -Z "D1" horní', 'sestava svar "K48" "D1" a3', "výkresy dílů", 'záložka "Sestava"', "sestava obnovit vše", "výkres A3 pohledy přední,horní,iso", "výkres kusovník ano", "výkres stav", "výkres export svg"].join("\n"), h);
    const overlap = r.entries.filter((e) => e.code === "drawing.overlap" && e.doc === "Sestava");
    expect(overlap.map((e) => e.text)).toEqual([]);
    expect(formatConsole(r)).toMatch(/Překryvy na listu: 0 /);
    const files = [...(h.files as unknown as { files: Map<string, { data: Uint8Array }> }).files];
    expect(new TextDecoder().decode(files.find(([n]) => n.endsWith(".svg"))![1].data)).toContain(">a3<");
  }, 300_000);
});

describe("R14 – sestava svar v návodu pro AI, taháku a nápovědě CLI", () => {
  it("návod, nápověda CLI (cs/en/de), tahák", async () => {
    const { AGENT_GUIDE } = await import("../agent-guide");
    const { AGENT_COMMANDS } = await import("../agent");
    const { AGENT_CHEATSHEET } = await import("../agent-cheatsheet");
    const help = AGENT_COMMANDS.map((c) => `${c.cmd} ${c.en} ${c.de} ${c.desc}`).join("\n");
    for (const t of ["sestava svar", "sestava svary"]) {
      expect(AGENT_GUIDE, t).toContain(t);
      expect(help, t).toContain(t);
    }
    expect(help).toContain("assembly weld");
    expect(help).toContain("baugruppe naht");
    for (const lang of ["cs", "en", "de"] as const) expect(AGENT_CHEATSHEET[lang], lang).toMatch(lang === "en" ? /assembly weld/ : lang === "de" ? /baugruppe naht/ : /sestava svar/);
  });
});
