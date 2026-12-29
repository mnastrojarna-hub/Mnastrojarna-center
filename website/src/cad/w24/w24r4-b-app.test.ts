/**
 * Vlna 24, kolo 4 (stopa b) – mapa rozhraní, karta Data (DA-020 až DA-025, DA-028 až DA-031): ukázkové díly a tlačítka
 * Data › Program mají textové příkazy `ukázka …` a `program dokumentace | příručka | paleta | úvodní obrazovka`.
 * Engine = konzole aplikace (háček `ui.api` jako agent-api-host.ts) i CLI (bez něj: ukázka a adresy ano, okna ℹ ui.no-view).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { parseAppCommand } from "../agent-app";
import type { ApiCmd } from "../agent-api";
import { EXAMPLES, OLD_EXAMPLES } from "../defaults";
import { setHostAssets } from "../host-assets";
import { setLang } from "../i18n";
import type { BuildResult, CadDoc } from "../types";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole, formatFull } from "../engine/protocol";
import { runScript } from "../engine/run";

const fakeKernel = () =>
  ({
    generation: () => 1,
    build: async (d: CadDoc) => ({ status: d.features.map((f) => ({ id: f.id, ok: true })), mesh: null, metrics: null, ms: 1 }) as unknown as BuildResult,
    asmParts: async () => [],
    stepSplit: async () => null,
  }) as unknown as KernelApi;
const calls: ApiCmd[] = [];
/** konzole aplikace: `ui.api` jako agent-api-host.ts (okna programu otevřena); bez `app` = CLI */
const hostOf = (o: { app?: boolean } = {}): EngineHost => ({
  kernel: fakeKernel(),
  files: memoryFileSink(),
  inputs: memoryFileSource({}),
  now: () => Date.now(),
  ...(o.app
    ? {
        ui: {
          api: async (c: ApiCmd) => {
            calls.push(c);
            return { log: c.kind === "app" && c.what === "palette" ? ["✓ paleta příkazů otevřena – hledá „díra“"] : ["✓ otevřeno"] };
          },
        },
      }
    : {}),
});

beforeEach(() => {
  setLang("cs");
  calls.length = 0;
});
afterEach(() => {
  setLang("cs");
  setHostAssets({});
});

const p = (s: string) => parseAppCommand(s.split(/\s+/));

describe("rozbor: ukázka … a program … (CS / EN / DE), chybný zápis = chyba s nabídkou", () => {
  it("ukázka podle slova, čísla, id i celého popisku; bez názvu = výpis", () => {
    expect(p("ukázka")).toEqual({ kind: "example", id: null });
    const ids = ["nástroj", "převodovka", "svařenec", "kryt", "drážkovaná", "přechod", "čep", "trubkový rám"].map((w) => (p(`ukázka ${w}`) as { id: string }).id);
    expect(ids).toEqual(EXAMPLES.map((e) => e.id));
    // UK27-06: starší názvy dál otevřou svůj model, jen nejsou v nabídce
    expect(["příruba", "hřídel", "úhelník", "madlo"].map((w) => (p(`ukázka ${w}`) as { id: string }).id)).toEqual(OLD_EXAMPLES.map((e) => e.id));
    expect(p("example flange")).toEqual({ kind: "example", id: "flange" });
    expect(p("beispiel welle")).toEqual({ kind: "example", id: "shaft" });
    expect(p("ukazka 7")).toEqual({ kind: "example", id: "bolt" });
    expect(p("ukázka Příruba DN50")).toEqual({ kind: "example", id: "flange" });
    expect(() => p("ukázka kolo")).toThrow(/neznámá ukázka „kolo“ – ukázka nástroj \| převodovka \| svařenec \| kryt \| drážkovaná \| přechod \| čep \| trubka \(nebo číslo 1–8\)/);
    expect(() => p("ukázka 9")).toThrow(/neznámá ukázka/);
    expect(() => p("ukázka madlo navíc")).toThrow(/bez dalších voleb/);
  });
  it("program dokumentace | příručka | paleta [hledat] | úvodní obrazovka", () => {
    expect(p("program")).toEqual({ kind: "app", what: null });
    expect(p("program dokumentace")).toEqual({ kind: "app", what: "docs" });
    expect(p("program docs")).toEqual({ kind: "app", what: "docs" });
    expect(p("programm dokumentation")).toEqual({ kind: "app", what: "docs" });
    expect(p("program příručka")).toEqual({ kind: "app", what: "manual" });
    expect(p("program manual")).toEqual({ kind: "app", what: "manual" });
    expect(p("programm handbuch")).toEqual({ kind: "app", what: "manual" });
    for (const t of ["program asistenti", "program assistants", "programm assistenten"]) expect(p(t)).toEqual({ kind: "app", what: "assistants" });
    expect(p("program paleta")).toEqual({ kind: "app", what: "palette" });
    expect(p("program paleta díra skrz")).toEqual({ kind: "app", what: "palette", query: "díra skrz" });
    expect(p("program úvodní obrazovka")).toEqual({ kind: "app", what: "start" });
    expect(p("program start")).toEqual({ kind: "app", what: "start" });
    expect(p("programm startbildschirm")).toEqual({ kind: "app", what: "start" });
    expect(() => p("program tisk")).toThrow(/program tisk: neznámé slovo – program dokumentace \| příručka \| asistenti \| paleta/);
    expect(() => p("program příručka navíc")).toThrow(/bez dalších voleb/);
    // celá cesta textu (agent.ts → agent-api.ts): příkaz „api“, ne neznámé slovo
    expect(parseAgentText("ukázka čep").ops[0]).toMatchObject({ k: "api", cmd: { kind: "example", id: "bolt" } });
    expect(parseAgentText("program paleta").ops[0]).toMatchObject({ k: "api", cmd: { kind: "app", what: "palette" } });
    expect(JSON.stringify(parseAgentText("ukázka xyz").errors)).toMatch(/neznámá ukázka/);
  });
});

describe("DA-020 až DA-025 – ukázkový díl textem (stejný dokument jako Data › Ukázky)", () => {
  it("CLI: ukázka bez názvu vypíše ukázky, každá stavěná v kódu otevře nový dokument s prvky ukázky", async () => {
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, "ukázka\nukázka příruba\nukázka hřídel\nukázka úhelník\nukázka madlo\nukázka čep\nukázka přechod\nukázka trubkový rám", hostOf());
    const out = formatConsole(r);
    expect(r.counts.errors, out).toBe(0);
    expect(out).toMatch(/Ukázky \(Data › Ukázky › Ukázkové díly\)/);
    for (const [i, e] of EXAMPLES.entries()) expect(out).toContain(`  ${i + 1} `);
    const docs = ws.listDocs().map((d) => d.doc);
    for (const e of [...EXAMPLES, ...OLD_EXAMPLES]) {
      if (!e.make) continue;
      const ref = e.make();
      const d = docs.find((x) => x.name === ref.name);
      expect(d, ref.name).toBeTruthy();
      // tytéž prvky (typy a názvy) jako ukázka z nabídky – id jsou nová
      expect(d!.features.map((f) => `${f.type}:${f.name}`)).toEqual(ref.features.map((f) => `${f.type}:${f.name}`));
      expect(out).toContain(`✓ ukázka „${ref.name}“ – nová záložka (${ref.features.length} prvků)`);
    }
  });
  it("opakovaný běh téhož skriptu použije záložku ukázky z dřívějšího běhu (ℹ doc.reused), nic nezdvojí", async () => {
    const ws = new MemoryWorkspace();
    await runScript(ws, "ukázka hřídel", hostOf());
    const n = ws.listDocs().length;
    const r = await runScript(ws, "ukázka hřídel", hostOf());
    expect(formatFull(r)).toMatch(/znovu použitá záložka z dřívějšího běhu/);
    expect(ws.listDocs().length).toBe(n);
  });
});

describe("DA-028 až DA-031 – Data › Program textem", () => {
  it("CLI: dokumentace a příručka = adresy (jazyk rozhraní), otevření v prohlížeči a okna aplikace ℹ ui.no-view", async () => {
    const r = await runScript(new MemoryWorkspace(), "program dokumentace\nprogram příručka\nprogram paleta díra\nprogram úvodní obrazovka\nprogram", hostOf());
    const full = formatFull(r);
    expect(r.counts.errors, full).toBe(0);
    expect(full).toContain("Dokumentace: https://www.mnastrojarna.cz/cad/dokumentace");
    expect(full).toContain("Text pro agenty (Markdown): https://www.mnastrojarna.cz/cad/dokumentace.md");
    expect(full).toContain("Příručka PDF: https://www.mnastrojarna.cz/cad/mnastrojarna-cad-prirucka.pdf");
    expect(full).toMatch(/ℹ L1 ui\.no-view .*otevřít dokumentaci v prohlížeči/);
    expect(full).toMatch(/ℹ L2 ui\.no-view .*otevřít příručku PDF v prohlížeči/);
    expect(full).toMatch(/ℹ L3 ui\.no-view .*paleta příkazů/);
    expect(full).toMatch(/nápověda hledat <slova>/);
    expect(full).toMatch(/ℹ L4 ui\.no-view .*úvodní obrazovka/);
    expect(full).toMatch(/Program \(Data › Program, Nápověda\):/);
    expect(formatConsole(r)).not.toMatch(/^✓/m); // nic se neotevřelo → žádný řádek ✓
  });
  it("CLI s jinou stránkou (MCAD_ORIGIN / --share-store) a v angličtině: adresa podle hostitele a jazyka", async () => {
    setHostAssets({ share: { page: "https://cad.example.test/cad", store: null } });
    setLang("en");
    const r = await runScript(new MemoryWorkspace(), "program docs", hostOf());
    expect(formatFull(r)).toContain("https://cad.example.test/en/cad/documentation");
  });
  it("aplikace: paleta (s hledaným textem), úvodní obrazovka, dokumentace a příručka jdou do okna aplikace", async () => {
    const r = await runScript(new MemoryWorkspace(), "program paleta díra\nprogram úvodní obrazovka\nprogram dokumentace\nprogram příručka", hostOf({ app: true }));
    const out = formatConsole(r);
    expect(r.counts.errors, out).toBe(0);
    expect(calls).toEqual([
      { kind: "app", what: "palette", query: "díra" },
      { kind: "app", what: "start" },
      { kind: "app", what: "docs" },
      { kind: "app", what: "manual" },
    ]);
    expect(out).toMatch(/✓ paleta příkazů otevřena – hledá „díra“/);
    expect(out).not.toMatch(/ui\.no-view|bez 3D okna/);
    expect(out).toContain("Dokumentace: https://www.mnastrojarna.cz/cad/dokumentace"); // adresa i v aplikaci (agent ji může stáhnout)
  });
});

describe("návod pro AI, nápověda CLI a hledání: každá nová textová cesta kola 4 (stopa b) je popsaná", () => {
  const PATHS = [
    "ukázka [nástroj",
    "program dokumentace",
    "sestava rozložit [N %]",
    "pohyb panel ukotvit",
    "pohyb přejít kolize [N]",
    "pohyb graf [poloha",
    "odkaz kopírovat | zpráva | whatsapp | e-mail | zneplatnit",
    "2d režimy",
    "2d panel vlastnosti",
    "2d historie [N]",
  ];
  it("AGENT_GUIDE (schema-pro-ai.md) i AGENT_COMMANDS (mcad help) obsahují příkazy; EN / DE zápisy se přečtou bez chyby", async () => {
    const { AGENT_GUIDE } = await import("../agent-guide");
    const { AGENT_COMMANDS } = await import("../agent");
    for (const p of PATHS) expect(AGENT_GUIDE, p).toContain(p);
    const rows = (w: string) => AGENT_COMMANDS.filter((r) => r.cmd.includes(w));
    for (const w of ["ukázka [", "sestava rozložit", "pohyb panel ukotvit", "pohyb přejít kolize", "odkaz kopírovat"]) expect(rows(w).length, w).toBe(1);
    for (const t of ["assembly explode 150", "assembly collapse", "motion panel dock", "motion close", "motion chart clearance", "motion export cancel", "motion goto minimum", "link copy", "link revoke", "example 3", "program palette"]) {
      expect(parseAgentText(t).errors, t).toEqual([]);
    }
    setLang("de");
    for (const t of ["baugruppe explodieren 150", "baugruppe zusammenfügen", "bewegung panel einklappen", "bewegung schließen", "bewegung diagramm kraft", "bewegung export abbrechen", "bewegung springe kollision 1", "link widerrufen", "beispiel welle", "programm handbuch"]) {
      expect(parseAgentText(t).errors, t).toEqual([]);
    }
  });
  it("nápověda hledat najde nové příkazy (konzole i CLI)", async () => {
    const r = await runScript(new MemoryWorkspace(), "nápověda hledat rozložený pohled\nnápověda hledat mezipoloha kolize\nnápověda hledat zneplatnit odkaz", hostOf());
    const out = formatConsole(r);
    expect(out).toMatch(/sestava rozložit/);
    expect(out).toMatch(/pohyb přejít kolize/);
    expect(out).toMatch(/odkaz kopírovat \| zpráva/);
  });
});
