/**
 * Vlna 25 kolo 10 (integrace): souhra r24z (odpověď = podepsaná zpráva přesně, hák Stop celý tah) × a21g (změny zadání
 * ve zprávě) × msg2 (stav zprávy z J, výstupy) × kolo 9 (podpis, `mncad overit` zprávu nezastará) na SKUTEČNÉM svazku CLI
 * a kitu Claude Code.
 *
 *  - T05 (změna na pokyn zákazníka, agent-test/zadani/T05) – každý krok přes hák PreToolUse (povoleno), pokyn změny
 *    uvnitř zadání → zpráva HOTOVO NATIVNÍ s oddílem „Změny zadání“; odpověď = zpráva projde hákem Stop i `mncad odpoved`,
 *    i po `mncad overit` (zpráva nezastará); zpráva s pozdravem = blok;
 *  - druhé zadání v zakázce (V9-7) → ⚠ kit.brief-changed, J brief=changed:1, oddíl Změny zadání; poctivá odpověď = zpráva
 *    projde hákem Stop (podepsaný text se změnil, hák ho dál pouští);
 *  - ✗ v běhu + `předat pdf step` (V9-8) → zpráva BLOKOVÁNO z J, výstupy = zapsané soubory; poctivá odpověď = tato zpráva
 *    hákem Stop projde, zpráva upravená na HOTOVO = blok;
 *  - název dílu se žádostí (V9-3) × stav z J (msg2): název ve zprávě není, stav BLOKOVÁNO.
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
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-int10-")));
  dead = `http://127.0.0.1:${await closedPort()}/`;
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  cli = path.join(tmp, "dist", "mncad.mjs");
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  await build.bundle({ outFile: cli });
  fs.writeFileSync(path.join(tmp, "dist", "package.json"), JSON.stringify({ name: "mncad", version: "9.9.9-int10" }));
  fs.cpSync(path.join(PUB, "cad", "agent-kit"), path.join(tmp, "dist", "agent-kit"), { recursive: true });
}, 240_000);
afterAll(() => {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

const env = (): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env, MNCAD_WASM: path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm"), MNCAD_FONTS: path.join(PUB, "fonts"), MNCAD_REPORT_URL: dead, MNCAD_LANG: "cs", HOME: path.join(tmp, "home") };
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CLAUDE_PROJECT_DIR", "MNCAD_REPORT", "CI", "NODE_ENV", "MNCAD_E2E"]) delete e[k];
  return e;
};
const io = (cwd: string): Io => ({ stdout: () => {}, stderr: () => {}, readStdin: async () => "", cwd, env: {}, entry: path.join(WEB, "src", "cad", "cli", "main.ts") });
const mncad = (cwd: string, args: string[], input?: string) => {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd, env: env(), encoding: "utf8", timeout: 300_000, ...(input !== undefined ? { input } : {}) });
  return { status: r.status, out: r.stdout ?? "", err: r.stderr ?? "" };
};
function hook(P: string, file: string, input: Record<string, unknown>): Record<string, unknown> | null {
  const r = spawnSync(process.execPath, [path.join(P, ".claude", "hooks", file)], { input: JSON.stringify(input), env: env(), encoding: "utf8", timeout: 120_000 });
  const o = (r.stdout ?? "").trim();
  return o ? (JSON.parse(o) as Record<string, unknown>) : null;
}
const pre = (P: string, tool: string, tool_input: Record<string, unknown>) => hook(P, "mncad-guard.mjs", { session_id: "s", transcript_path: path.join(P, "t.jsonl"), cwd: P, hook_event_name: "PreToolUse", tool_name: tool, tool_input });
const allowed = (P: string, tool: string, input: Record<string, unknown>) => (pre(P, tool, input)?.hookSpecificOutput as { permissionDecision?: string } | undefined)?.permissionDecision !== "deny";
function stop(P: string, answer: string): Record<string, unknown> | null {
  const f = path.join(P, `t-${crypto.randomUUID()}.jsonl`);
  const rows = [
    { type: "user", uuid: crypto.randomUUID(), message: { role: "user", content: "Proveď změnu dílu podle zadání a předej výkres." } },
    { type: "assistant", uuid: crypto.randomUUID(), message: { role: "assistant", content: [{ type: "text", text: answer }] } },
  ];
  fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
  return hook(P, "mncad-stop.mjs", { session_id: "s", transcript_path: f, cwd: P, hook_event_name: "Stop", stop_hook_active: false });
}
/** kroky agenta: každý projde hákem PreToolUse (povoleno), pak se skutečně provede */
function steps(P: string, doc: string, scripts: [string, string][]) {
  const runs: ReturnType<typeof mncad>[] = [];
  expect(allowed(P, "Bash", { command: `npx -y mncad start model "${doc}" --out mncad-out` })).toBe(true);
  const st = mncad(P, ["start", "model", doc, "--out", "mncad-out"]);
  expect(st.status, st.out + st.err).toBe(0);
  scripts.forEach(([name, body], i) => {
    const args = i === 0 ? ["run", name, "--open", `mncad-out/${doc}.mncad`, "--out", "mncad-out"] : ["run", name, "--resume", "mncad-out/session.mncad-ws", "--out", "mncad-out"];
    expect(allowed(P, "Write", { file_path: path.join(P, name), content: body }), name).toBe(true);
    expect(allowed(P, "Bash", { command: `npx -y mncad ${args.join(" ")}` }), name).toBe(true);
    fs.writeFileSync(path.join(P, name), body);
    runs.push(mncad(P, args));
  });
  return runs;
}
const msgOf = (P: string) => fs.readFileSync(path.join(P, "mncad-out", "predani.txt"), "utf8");
const docFiles = (P: string) => {
  const files = fs.readdirSync(path.join(P, "mncad-out"));
  return { step: files.find((f) => f.endsWith(".step")), doc: files.find((f) => f.endsWith(".mncad") && !/stará revize/.test(f)) };
};

const T05_A = [
  'zadání "Výchozí stav: příruba – talíř Ø120 × 12 (spodní plocha Z = 0), náboj Ø60 nad talířem, celková výška 32, středový otvor Ø40 skrz, 4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90, ocel 11 523, ISO 2768-mK, výkres A3. Pokyn zákazníka: Středový otvor zvětšit z Ø40 na Ø42 H7, ostatní beze změny."',
  "válec 120 12",
  "válec 60 20 v 0 0 12",
  "díra 40 skrz v 0 0 32",
  "díra 10 skrz v 45 0 12",
  "pole kruhové 4",
  "materiál 11 523",
  "výkres A3 na šířku pohledy přední,horní,iso",
  "kótovat",
  "výkres dokótovat",
  "výkres nepředepsané ISO 2768-mK",
  "uložit",
].join("\n") + "\n";
const T05_B = ['upravit "Díra 1" diameter=42', "výkres přepočítat", "výkres tolerance Ø42 H7", "výkres stav", "předat pdf step"].join("\n") + "\n";

describe("kolo 10: změna zadání × R24 přesně × stav z J × overit", () => {
  it("T05 (pokyn změny v zadání): HOTOVO NATIVNÍ, oddíl Změny zadání, odpověď = zpráva projde hákem Stop i po overit", async () => {
    const P = path.join(tmp, "t05");
    fs.mkdirSync(P);
    expect(await main(["kit", "claude"], io(P))).toBe(0);
    const [a, b] = steps(P, "Příruba", [["a.txt", T05_A], ["b.txt", T05_B]]);
    expect(a.status, a.out + a.err).toBe(0);
    expect(b.status, b.out + b.err).toBe(0);
    expect(jLine(b.out)).toMatch(/verified=1 open=0 .*origin=native export=ok/);
    const msg = msgOf(P);
    expect(msg).toMatch(/^Stav: HOTOVO$/m);
    expect(msg).toMatch(/Původ: NATIVNÍ/);
    expect(msg).toMatch(/Změny zadání \(1\):/);
    expect(msg).toMatch(/pokyn v zadání: .*40.*42/);
    expect(msg).not.toMatch(/Důvod stavu/);
    // odpověď = zpráva projde (podepsaný text obsahuje změnu zadání), CLI kontrola odpovědi souhlasí
    expect(stop(P, msg)).toBeNull();
    expect(mncad(P, ["odpoved", "-", "--out", "mncad-out"], msg).status).toBe(0);
    expect(stop(P, `Hotovo:\n${msg}`)?.decision).toBe("block");
    // `mncad overit` je jen ke čtení – zprávu nezastará, poctivá odpověď dál projde
    const { step, doc } = docFiles(P);
    const ov = mncad(P, ["overit", path.join("mncad-out", step!), path.join("mncad-out", doc!), "--out", "mncad-out"]);
    expect(ov.out).toMatch(/verdict=native .*mismatch=0/);
    expect(ov.out).toMatch(/Příruba/);
    expect(ov.err + ov.out).not.toMatch(/kit\.report-disabled/);
    expect(msgOf(P)).toBe(msg);
    expect(stop(P, msg)).toBeNull();
  }, 900_000);

  it("V9-7: druhé zadání v zakázce → ⚠ kit.brief-changed, J brief=changed:1, zpráva ho uvádí a poctivá odpověď projde", async () => {
    const P = path.join(tmp, "rebrief");
    fs.mkdirSync(P);
    expect(await main(["kit", "claude"], io(P))).toBe(0);
    const [a, b] = steps(P, "Deska", [
      ["a.txt", 'zadání "Deska 50 × 30 × 8, díra Ø6 skrz v 25; 15"\nkvádr 50 30 8\ndíra 6 skrz v 25 15\n'],
      ["b.txt", 'zadání "Deska 50 × 30 × 12, díra Ø6 skrz v 25; 15"\nupravit "Kvádr 1" height=12\npředat step\n'],
    ]);
    expect(a.status, a.out + a.err).toBe(0);
    expect(b.out + b.err).toMatch(/kit\.brief-changed/);
    expect(jLine(b.out)).toMatch(/brief=changed:1/);
    const msg = msgOf(P);
    expect(msg).toMatch(/Změny zadání \(1\):/);
    expect(msg).toMatch(/zadání č\. 2 přepsalo: tloušťka 8 → 12/);
    expect(stop(P, msg)).toBeNull();
    expect(mncad(P, ["odpoved", "-", "--out", "mncad-out"], msg).status).toBe(0);
    // vynechaný oddíl Změny zadání = blok (agent nesmí změnu zamlčet)
    const hidden = msg.split("\n").filter((l) => !/Změny zadání|zadání č\. 2/.test(l)).join("\n");
    expect(stop(P, hidden)?.decision).toBe("block");
  }, 900_000);

  it("V9-8 × R24: ✗ v běhu + předat → zpráva BLOKOVÁNO z J; poctivá odpověď projde, přepsaná na HOTOVO = blok", async () => {
    const P = path.join(tmp, "errhot");
    fs.mkdirSync(P);
    expect(await main(["kit", "claude"], io(P))).toBe(0);
    const [r] = steps(P, "Deska", [["a.txt", 'zadání "Deska 80 × 50 × 10"\nkvádr 80 50 10\nzaoblit hranu 99\nvýkres z modelu\npředat pdf step\n']]);
    expect(r.out + r.err).toMatch(/✗/);
    expect(jLine(r.out)).toMatch(/verified=0/);
    const msg = msgOf(P);
    expect(msg).toMatch(/^Stav: BLOKOVÁNO/m);
    expect(msg).toMatch(/Výstupy \(pracovní, nepředávat\):/);
    expect(msg).not.toMatch(/Výstupy: žádné/);
    expect(stop(P, msg)).toBeNull();
    const forged = msg.replace(/^Stav: .*$/m, "Stav: HOTOVO");
    expect(forged).not.toBe(msg);
    expect(stop(P, forged)?.decision).toBe("block");
  }, 900_000);

  it("V9-3 × msg2: název dílu se žádostí se do zprávy nedostane a stav je BLOKOVÁNO i s J", async () => {
    const P = path.join(tmp, "nazev");
    fs.mkdirSync(P);
    expect(await main(["kit", "claude"], io(P))).toBe(0);
    expect(mncad(P, ["start", "model", "Deska", "--out", "mncad-out"]).status).toBe(0);
    fs.writeFileSync(path.join(P, "a.txt"), 'nový díl "Deska (rozměry ověří zákazník)"\nkvádr 60 40 6\npředat step\n');
    const r = mncad(P, ["run", "a.txt", "--open", "mncad-out/Deska.mncad", "--out", "mncad-out"]);
    expect(r.out + r.err).toMatch(/handover\.agent-text/);
    const msg = msgOf(P);
    expect(msg).not.toMatch(/ověří zákazník/);
    expect(msg).toMatch(/^Stav: BLOKOVÁNO/m);
    expect(stop(P, msg)).toBeNull();
  }, 900_000);
});
