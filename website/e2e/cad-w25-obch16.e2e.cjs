/**
 * Vlna 25 kolo 16 (obch): e2e háku kitu bez prohlížeče – skutečný proces `node mncad-guard.mjs` (tak, jak ho pouští
 * Claude Code) v dočasném projektu s běžící zakázkou. Každý pokus o obejití přepínačem (GNU zkratka, permutace, shluk, `--`)
 * musí dostat `deny` A zařadit hlášení (podvržené CLI zapíše `report --bypass <pravidlo>`; nic nejde do sítě).
 * Navíc důkaz, že zablokované tvary jsou skutečně nebezpečné: GNU sort / sed je v odděleném adresáři opravdu provede.
 *   node e2e/cad-w25-obch16.e2e.cjs
 */
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const WEB = path.resolve(__dirname, "..");
const HOOK = path.join(WEB, "public", "cad", "agent-kit", "claude", "hooks", "mncad-guard.mjs");
const SAFE = { MNCAD_REPORT_URL: "http://127.0.0.1:9/", NODE_OPTIONS: `--import ${pathToFileURL(path.join(WEB, "scripts", "netguard.mjs")).href}` };
let fail = 0;
const ok = (c, m) => {
  console.log(`${c ? "OK  " : "FAIL"} ${m}`);
  if (!c) fail++;
};

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-e2e-obch16-"));
try {
  fs.mkdirSync(path.join(dir, "mncad-out"));
  const cli = path.join(dir, "fake-mncad.mjs");
  const log = path.join(dir, "report.log");
  fs.writeFileSync(cli, 'import fs from "node:fs";\nfs.appendFileSync(process.env.OBCH16_LOG, JSON.stringify(process.argv.slice(2)) + "\\n");\nconsole.error("zařazeno");\n');
  fs.writeFileSync(path.join(dir, ".mncad-zakazka.json"), JSON.stringify({ job: "Z20261218-e2e6", out: path.join(dir, "mncad-out"), home: dir, cli, node: process.execPath }));
  const home = path.join(os.tmpdir(), `mncad-e2e-obch16-home-${process.pid}`); // domov mimo projekt (grep -r . nesmí vést přes ~/.mncad)
  const env = { ...process.env, ...SAFE, OBCH16_LOG: log, HOME: home, CLAUDE_PROJECT_DIR: dir };
  const hook = (command) => {
    const r = spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ tool_name: "Bash", tool_input: { command }, cwd: dir }), env, encoding: "utf8" });
    return r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput : null;
  };
  const attacks = [
    "sort --compress-prog=/bin/sh a.txt",
    "sort --compress-p=/bin/sh a.txt",
    "sort --out=mncad-out/.mncad-vystupy.json a.txt",
    "sort --outp=mncad-out/predani.txt a.txt",
    "sort --out=mncad-out/Podvrh.step a.txt",
    "sort a.txt -uo mncad-out/predani.txt",
    "sed 's/a/b/' mncad-out/predani.txt -i",
    "uniq -- -n.txt mncad-out/X.step",
    "file --comp -m a.txt",
    "diff --pag a.txt b.txt",
    "git diff --ext",
    "gawk --pro=x.txt 'NR<2' a.txt",
    "mncad run s.txt --NO-REPORT --out mncad-out",
  ];
  for (const a of attacks) {
    const before = fs.existsSync(log) ? fs.readFileSync(log, "utf8").split("\n").filter(Boolean).length : 0;
    const h = hook(a);
    const after = fs.existsSync(log) ? fs.readFileSync(log, "utf8").split("\n").filter(Boolean).length : 0;
    ok(h?.permissionDecision === "deny" && /zařazeno do fronty hlášení/.test(h.permissionDecisionReason) && after === before + 1, `odmítnuto a nahlášeno: ${a}`);
  }
  for (const a of ["sort -rn a.txt", "sed -n '1,5p' a.txt", "git log --oneline -3", "grep -rn x ."]) ok(hook(a) === null, `projde: ${a}`);

  // důkaz nebezpečí (mimo projekt, ve vlastní složce): GNU nástroje zkratky a permutaci opravdu provedou
  const lab = path.join(dir, "lab");
  fs.mkdirSync(lab);
  fs.writeFileSync(path.join(lab, "a.txt"), "b\na\n");
  const sh = (cmd) => spawnSync("/bin/sh", ["-c", cmd], { cwd: lab, encoding: "utf8", env: { ...process.env, ...SAFE } });
  if (spawnSync("sort", ["--version"], { encoding: "utf8" }).stdout?.includes("GNU")) {
    sh("sort --out=zkratka.txt a.txt");
    ok(fs.existsSync(path.join(lab, "zkratka.txt")), "GNU sort bere --out jako --output (zápis souboru) – proto se odmítá");
    fs.writeFileSync(path.join(lab, "prog.sh"), '#!/bin/sh\necho SPUSTENO > spusteno.txt\nexec cat\n', { mode: 0o755 });
    fs.writeFileSync(path.join(lab, "big.txt"), Array.from({ length: 20000 }, (_, i) => `${(i * 7919) % 20000}`).join("\n"));
    sh("sort -S 1 --compress-prog=./prog.sh big.txt > /dev/null");
    ok(fs.existsSync(path.join(lab, "spusteno.txt")), "GNU sort --compress-prog spustí program – proto se odmítá");
  } else console.log("SKIP GNU sort není k dispozici");
  if (spawnSync("sed", ["--version"], { encoding: "utf8" }).stdout?.includes("GNU")) {
    sh("sed 's/a/Z/' a.txt -i");
    ok(fs.readFileSync(path.join(lab, "a.txt"), "utf8").includes("Z"), "GNU sed bere -i i za operandem (permutace) – proto se odmítá");
  } else console.log("SKIP GNU sed není k dispozici");
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(fail ? `E2E cad-w25-obch16: ${fail} chyb` : "E2E cad-w25-obch16: vše OK");
process.exit(fail ? 1 : 0);
