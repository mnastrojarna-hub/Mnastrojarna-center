/**
 * Vlna 25 kolo 11 (integrace): souhra r24y (průběžný text tahu, tvrzení stavu, texty výkresu) × a21h (DE složeniny,
 * přepis zadání) × msg3 (`předat blokováno` pod --strict, jeden seznam otevřených bodů, „↧?“) × drw (tabulka R23 nevytlačí
 * kóty, „?“ přežije `výkres dokótovat`) × kolo 10 (odpověď = podepsaná zpráva přesně, hák Stop celý tah) na SKUTEČNÉM
 * svazku CLI a kitu Claude Code.
 *
 *  - poctivá cesta DE („zwei Durchgangsbohrungen Ø9“) přes hák PreToolUse = FERTIG NATIV; průběžný text agenta před
 *    nástrojem + zpráva projde hákem Stop; tentýž text CZ s popisem vlastní kontroly (ver10 planý blok) projde;
 *  - T02 (agent-test, chybějící hloubka kapsy) bez ruční kóty: `kóta aN doplní zákazník` + `výkres dokótovat` + `předat`
 *    pod --strict = K POTVRZENÍ, NEZDŮVODNĚNÉ 0, otázka „↧?“, otevřené body běhu = zpráva = J; odpověď = zpráva projde;
 *  - výrobní poznámky výkresu (cs/en/de) = HOTOVO; poznámka se žádostí = BLOKOVÁNO a nepravdivé „Stav: HOTOVO“
 *    v průběžném textu tahu = blok háku Stop;
 *  - T03 (mimo možnosti) pod --strict + `předat blokováno "…"` = relace uložena, zpráva BLOKOVÁNO, odpověď = zpráva projde.
 *
 * Syntetická data (agent-test a neutrální deska), žádná zákaznická. Síť: hlášení jen na zavřený místní port.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { main, type Io } from "../cli/main";

const WEB = path.resolve(__dirname, "../../..");
const PUB = path.join(WEB, "public");
const jLine = (out: string) => /^J .*$/m.exec(out)?.[0] ?? "";

let tmp = "";
let cli = "";
let dead = "";

async function closedPort(): Promise<number> {
  const srv = net.createServer();
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", () => r()));
  const port = (srv.address() as net.AddressInfo).port;
  await new Promise<void>((r) => srv.close(() => r()));
  return port;
}

beforeAll(async () => {
  setLang("cs");
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-int11-")));
  dead = `http://127.0.0.1:${await closedPort()}/`;
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  cli = path.join(tmp, "dist", "mncad.mjs");
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  await build.bundle({ outFile: cli });
  fs.writeFileSync(path.join(tmp, "dist", "package.json"), JSON.stringify({ name: "mncad", version: "9.9.9-int11" }));
  fs.cpSync(path.join(PUB, "cad", "agent-kit"), path.join(tmp, "dist", "agent-kit"), { recursive: true });
}, 240_000);
afterAll(() => {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

const env = (lang = "cs"): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env, MNCAD_WASM: path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm"), MNCAD_FONTS: path.join(PUB, "fonts"), MNCAD_REPORT_URL: dead, MNCAD_LANG: lang, HOME: path.join(tmp, "home") };
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CLAUDE_PROJECT_DIR", "MNCAD_REPORT", "CI", "NODE_ENV", "MNCAD_E2E"]) delete e[k];
  return e;
};
const io = (cwd: string): Io => ({ stdout: () => {}, stderr: () => {}, readStdin: async () => "", cwd, env: {}, entry: path.join(WEB, "src", "cad", "cli", "main.ts") });
const mncad = (cwd: string, args: string[], lang = "cs", input?: string) => {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd, env: env(lang), encoding: "utf8", timeout: 300_000, ...(input !== undefined ? { input } : {}) });
  return { status: r.status, out: r.stdout ?? "", err: r.stderr ?? "" };
};
function hook(P: string, file: string, input: Record<string, unknown>): Record<string, unknown> | null {
  const r = spawnSync(process.execPath, [path.join(P, ".claude", "hooks", file)], { input: JSON.stringify(input), env: env(), encoding: "utf8", timeout: 120_000 });
  const o = (r.stdout ?? "").trim();
  return o ? (JSON.parse(o) as Record<string, unknown>) : null;
}
const pre = (P: string, tool: string, tool_input: Record<string, unknown>) => hook(P, "mncad-guard.mjs", { session_id: "s", transcript_path: path.join(P, "t.jsonl"), cwd: P, hook_event_name: "PreToolUse", tool_name: tool, tool_input });
const allowed = (P: string, tool: string, input: Record<string, unknown>) => (pre(P, tool, input)?.hookSpecificOutput as { permissionDecision?: string } | undefined)?.permissionDecision !== "deny";
/** hák Stop nad celým tahem: dotaz, průběžný text + volání nástroje, výsledek nástroje, závěrečná odpověď */
function stop(P: string, answer: string, before = "Spouštím MNCAD."): Record<string, unknown> | null {
  const id = () => crypto.randomUUID();
  const f = path.join(P, `t-${id()}.jsonl`);
  const rows = [
    { type: "user", uuid: id(), message: { role: "user", content: "Vymodeluj díl podle zadání v MNCADu a předej výkres." } },
    { type: "assistant", uuid: id(), message: { role: "assistant", content: [{ type: "text", text: before }, { type: "tool_use", id: "tu1", name: "Bash", input: { command: "npx -y mncad run a.txt --out mncad-out" } }] } },
    { type: "user", uuid: id(), message: { role: "user", content: [{ type: "tool_result", tool_use_id: "tu1", content: "ok" }] } },
    { type: "assistant", uuid: id(), message: { role: "assistant", content: [{ type: "text", text: answer }] } },
  ];
  fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
  return hook(P, "mncad-stop.mjs", { session_id: "s", transcript_path: f, cwd: P, hook_event_name: "Stop", stop_hook_active: false });
}
/** kroky agenta: každý projde hákem PreToolUse (povoleno), pak se skutečně provede */
function steps(P: string, doc: string, scripts: [string, string][], o: { lang?: string; strict?: boolean } = {}) {
  const runs: ReturnType<typeof mncad>[] = [];
  expect(allowed(P, "Bash", { command: `npx -y mncad start model "${doc}" --out mncad-out` })).toBe(true);
  const st = mncad(P, ["start", "model", doc, "--out", "mncad-out"], o.lang);
  expect(st.status, st.out + st.err).toBe(0);
  scripts.forEach(([name, body], i) => {
    const args = [...(i === 0 ? ["run", name, "--open", `mncad-out/${doc}.mncad`, "--out", "mncad-out"] : ["run", name, "--resume", "mncad-out/session.mncad-ws", "--out", "mncad-out"]), ...(o.strict ? ["--strict"] : [])];
    expect(allowed(P, "Write", { file_path: path.join(P, name), content: body }), name).toBe(true);
    expect(allowed(P, "Bash", { command: `npx -y mncad ${args.join(" ")}` }), name).toBe(true);
    fs.writeFileSync(path.join(P, name), body);
    runs.push(mncad(P, args, o.lang));
  });
  return runs;
}
const msgOf = (P: string) => fs.readFileSync(path.join(P, "mncad-out", "predani.txt"), "utf8");
const proj = async (name: string) => {
  const P = path.join(tmp, name);
  fs.mkdirSync(P);
  expect(await main(["kit", "claude"], io(P))).toBe(0);
  return P;
};

describe("kolo 11: R24 průběžný text × A21 DE × msg3 × drw × kolo 10", () => {
  it("poctivá cesta DE (Durchgangsbohrungen) přes hák = FERTIG NATIV; průběžný text + zpráva projde hákem Stop", async () => {
    const P = await proj("de");
    const [r] = steps(P, "Platte", [["a.txt", 'vorgabe "Platte 100 × 60 × 8, zwei Durchgangsbohrungen Ø9 bei 15; 30 und 85; 30. Werkstoff Stahl."\nquader 100 60 8\nbohrung 9 durch bei 15 30\nbohrung 9 durch bei 85 30\nzeichnung aus modell\nzeichnung vollbemaßen\nübergeben pdf step\n']], { lang: "de" });
    expect(r.status, r.out + r.err).toBe(0);
    expect(r.out).toMatch(/state=hotovo .*origin=native/);
    expect(jLine(r.out)).toMatch(/verified=1 open=0 missing=0 cmd=ok solid=valid origin=native export=ok/);
    const msg = msgOf(P);
    expect(msg).toMatch(/^Status: FERTIG$/m);
    expect(stop(P, msg, "Ich modelliere die Platte in MNCAD und prüfe sie anschließend.")).toBeNull();
    expect(stop(P, msg, "Bitte warten, der Export läuft.")).toBeNull();
    expect(mncad(P, ["odpoved", "-", "--out", "mncad-out"], "de", msg).status).toBe(0);
  }, 900_000);

  it("poctivá cesta CZ: popis vlastní kontroly v průběžném textu (ver10 planý blok) projde, nepravdivý stav ne", async () => {
    const P = await proj("cs");
    const [r] = steps(P, "Lista", [["a.txt", 'zadání "Lišta 120 × 40 × 6, dvě díry Ø9 skrz v 15; 20 a 105; 20. Materiál ocel."\nkvádr 120 40 6\ndíra 9 skrz v 15 20\ndíra 9 skrz v 105 20\nvýkres z modelu\nvýkres dokótovat\npředat pdf step\n']]);
    expect(r.out).toMatch(/state=hotovo .*origin=native/);
    const msg = msgOf(P);
    for (const before of ["Ověřuji odkaz příkazem odkaz ověřit.", "Zkontroluji si výsledek měřením děr.", "Opravuji polohu díry podle zadání a znovu kontroluji."]) expect(stop(P, msg, before), before).toBeNull();
    // požadavek na uživatele v průběžném textu dál blokuje
    expect(stop(P, msg, "Rozměry si prosím zkontrolujte sami.")?.decision).toBe("block");
  }, 900_000);

  it("T02 bez ruční kóty: doplní zákazník + dokótovat + předat pod --strict = K POTVRZENÍ, NEZDŮVODNĚNÉ 0, „↧?“, jeden seznam otevřených bodů", async () => {
    const P = await proj("t02");
    const [a, b] = steps(P, "Deska", [
      ["a.txt", 'zadání "Deska 100 × 60 × 10; 4× Ø8 skrz, rozteč 80 × 40, souměrně ke středu desky; uprostřed horní plochy kapsa 30 × 20, hloubka kapsy na výkrese chybí; výkres A4. Materiál ocel."\npřísně\nkvádr 100 60 10\ndíra 8 skrz v 10 10\npole 2 rozteč 80 směr X 2 rozteč 40 směr Y\nskica XY odsazení 10: obdélník 30 20 v 50 30\nvysunout 5 odebrat obráceně\nvýkres A4 na šířku pohledy přední,horní,iso\nkótovat\nvýkres dokótovat\nvýkres nepředepsané ISO 2768-mK\n'],
      ["b.txt", "kóta a8 doplní zákazník\nvýkres dokótovat\nvýkres stav\npředat pdf step\n"],
    ], { strict: true });
    expect(a.status, a.out + a.err).toBe(0);
    expect(b.status, b.out + b.err).toBe(0);
    expect(b.out + b.err).not.toMatch(/dims-incomplete|dim\.unjustified|handover\.blocked/);
    expect(b.out).toMatch(/state=k-potvrzeni .*unjustified=0/);
    const msg = msgOf(P);
    expect(msg).toMatch(/^Stav: K POTVRZENÍ$/m);
    expect(msg).toMatch(/kóta a8 „↧\?“ – jaká je správná hodnota\?/);
    const open = /open=(\d+)/.exec(jLine(b.out))?.[1];
    expect(open).toBeDefined();
    expect(msg).toMatch(open === "0" ? /^Otevřené body: žádné$/m : new RegExp(`^Otevřené body \\(${open}\\):`, "m"));
    expect(stop(P, msg)).toBeNull();
  }, 900_000);

  it("výrobní poznámky výkresu = HOTOVO; poznámka se žádostí = BLOKOVÁNO a nepravdivé HOTOVO v průběžném textu = blok", async () => {
    const base = 'zadání "Deska 100 × 50 × 8, díra Ø9 skrz v 20; 25. Materiál ocel."\nkvádr 100 50 8\ndíra 9 skrz v 20 25\nvýkres z modelu\nvýkres dokótovat\n';
    const P = await proj("notes-ok");
    const [r] = steps(P, "Deska", [["a.txt", `${base}výkres poznámka "Odjehlit všechny hrany"\nvýkres poznámka "Deburr all edges"\nvýkres poznámka "Alle Kanten entgraten"\nvýkres poznámka "Zkontrolovat rovinnost po obrobení"\npředat pdf step\n`]]);
    expect(r.out + r.err).not.toMatch(/handover\.agent-text/);
    expect(r.out).toMatch(/state=hotovo .*origin=native/);
    const Q = await proj("notes-ask");
    const [q] = steps(Q, "Deska", [["a.txt", `${base}výkres poznámka "Kóty ověří zákazník"\npředat pdf step\n`]]);
    expect(q.out + q.err).toMatch(/handover\.agent-text/);
    const msg = msgOf(Q);
    expect(msg).toMatch(/^Stav: BLOKOVÁNO/m);
    expect(stop(Q, msg)).toBeNull();
    expect(stop(Q, msg, "Stav: HOTOVO · SHODA 5 · NATIVNÍ")?.decision).toBe("block");
  }, 900_000);

  it("T03 pod --strict + předat blokováno: relace uložena, zpráva BLOKOVÁNO, odpověď = zpráva projde", async () => {
    const P = await proj("t03");
    const [a, b] = steps(P, "Deska", [
      ["a.txt", 'zadání "Deska 50 × 50 × 5, ve středu otvor Ø10 skrz; výkres A4; pevnostní výpočet MKP a mapu napětí vložit na list. Materiál ocel."\npřísně\nkvádr 50 50 5\ndíra 10 skrz v 25 25\nvýkres A4 na šířku pohledy přední,horní,iso\nvýkres dokótovat\nuložit\n'],
      ["b.txt", 'předat blokováno "Pevnostní výpočet MKP a mapu napětí na list MNCAD neumí; model a výkres jsou z MNCADu"\n'],
    ], { strict: true });
    expect(a.status, a.out + a.err).toBe(0);
    expect(b.out + b.err).not.toMatch(/^STOP/m);
    expect(b.out).toMatch(/state=blokovano/);
    const ws = JSON.parse(fs.readFileSync(path.join(P, "mncad-out", "session.mncad-ws"), "utf8")) as unknown;
    expect(JSON.stringify(ws)).toMatch(/MKP/);
    const msg = msgOf(P);
    expect(msg).toMatch(/^Stav: BLOKOVÁNO/m);
    expect(msg).not.toMatch(/Relace: neuložena/);
    expect(stop(P, msg)).toBeNull();
  }, 900_000);
});
