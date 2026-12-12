/**
 * Vlna 25 kolo 6 (guard): hák kitu během zakázky
 *  (3) pouští čistě čtecí filtry – výřez `sed -n 'X,Yp'`, `awk 'NR>=…'`, `head/tail -n`, `wc`, `sort` bez -o, `uniq`, `diff`
 *      (cizí agent T03 a ověření kola 5: čtecí výřez nápovědy byl falešně „interpreter“ a bypass.blocked) – a dál odmítá
 *      zápis a spuštění (`sed -i`, `sed 'w'`, `s///e`, `awk system()`, `print >`, `getline`, `sort -o`, `uniq a b`);
 *  (2) odmítá vypnutí hlášení konzistentně: `--no-report`, `MNCAD_REPORT=0` / `MNCAD_REPORT_URL=` před mncad,
 *      skript s `nahlásit vyp` (Write i MCP run) → pravidlo report-off.
 */
import path from "node:path";
import { pathToFileURL } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

const WEB = path.resolve(__dirname, "../../..");
const HOOK = path.join(WEB, "public", "cad", "agent-kit", "claude", "hooks", "mncad-guard.mjs");
type Verdict = { rule: string; why: string } | null;
type Guard = { decide(input: unknown, marker: unknown, env?: unknown): Verdict; sedScriptReadOnly(s: string): boolean; awkProgramReadOnly(s: string): boolean };
let guard: Guard;
beforeAll(async () => {
  guard = (await import(/* @vite-ignore */ pathToFileURL(HOOK).href)) as Guard;
});
const MK = { root: "/p", out: "/p/mncad-out", job: "Z20261212-ab12", cli: "/opt/mncad/dist/mncad.mjs", node: "" };
const bash = (command: string) => guard.decide({ tool_name: "Bash", tool_input: { command }, cwd: "/p" }, MK, {});

const READ_OK = [
  "npx mncad help guide | sed -n '120,180p'",
  "mncad help guide | sed -n 3841,3870p",
  "sed -n '1,20p' mncad-out/protocol-full.txt",
  "sed -n '/^J /p' mncad-out/protocol.txt",
  "sed -n -e '1,5p' -e '$p' a.txt",
  "sed -E -n '/D [0-9]+/,+3p' a.txt",
  "sed '1,10d' a.txt",
  "sed 's/Ø/D/g' a.txt",
  "sed -n '2~3p;10q' a.txt",
  "mncad help | awk 'NR<20'",
  "awk 'NR>=5 && NR<=9' a.txt",
  "awk -F';' '{print $1, $3}' a.csv",
  "awk '/^J /{print; exit}' a.txt",
  "awk '{if ($2 > 3) print $0}' a.txt",
  "awk 'BEGIN{n=0} {n++} END{print n}' a.txt",
  "head -n 40 a.txt",
  "tail -n 20 mncad-out/protocol.txt",
  "wc -l a.txt",
  "sort a.txt",
  "sort -t';' -k2,2n a.csv | uniq -c",
  "uniq -c a.txt",
  "diff a.txt b.txt",
  "diff -u mncad-out/a.txt mncad-out/b.txt",
  "cut -d';' -f1 a.csv | sort | uniq",
  "mncad help commands | grep předat | head -n 5",
];
const WRITE_OR_EXEC: [string, string][] = [
  ["sed -i 's/a/b/' a.txt", "interpreter"],
  ["sed -ni '1p' a.txt", "interpreter"],
  ["sed --in-place=.bak 1d a.txt", "interpreter"],
  ["sed 'w out.step' a.txt", "interpreter"],
  ["sed -n '1,5w kopie.txt' a.txt", "interpreter"],
  ["sed 's/a/b/w kopie.txt' a.txt", "interpreter"],
  ["sed 's/x/date/e' a.txt", "interpreter"],
  ["sed 'e id' a.txt", "interpreter"],
  ["sed -f prog.sed a.txt", "interpreter"],
  ["sed '1r /etc/passwd' a.txt", "interpreter"],
  ["sed '1a text' a.txt", "interpreter"],
  ["awk 'BEGIN{system(\"id\")}'", "interpreter"],
  ["awk -e 'BEGIN{system(\"id\")}'", "interpreter"],
  ["awk '{print > \"x.step\"}' a.txt", "interpreter"],
  ["awk '{print $0 >> \"x.txt\"}' a.txt", "interpreter"],
  ["awk '{print | \"sh\"}' a.txt", "interpreter"],
  ["awk 'BEGIN{while ((\"id\" | getline l) > 0) print l}'", "interpreter"],
  ["awk '{getline x < \"/etc/passwd\"; print x}' a.txt", "interpreter"],
  ["awk -f prog.awk a.txt", "interpreter"],
  ["gawk -i inplace '{print}' a.txt", "interpreter"],
  ["awk --load=x '{print}' a.txt", "interpreter"],
  ["awk '@load \"filefuncs\"; {print}' a.txt", "interpreter"],
  ["sort -o a.txt a.txt", "file-tool"],
  ["sort -uo a.txt a.txt", "file-tool"],
  ["sort --output=a.txt a.txt", "file-tool"],
  ["sort --compress-program=sh a.txt", "file-tool"],
  ["uniq a.txt b.txt", "file-tool"],
  ["sed -n '1,20p' a.txt > b.txt", "bash-write"],
  ["sed -n '1,20p' a.txt > b.step", "cad-file-write"],
];

describe("hák: čtecí filtry během zakázky", () => {
  it(`${READ_OK.length} čtecích výřezů a filtrů projde`, () => {
    expect(READ_OK.map((c) => [c, bash(c)]).filter(([, v]) => v !== null)).toEqual([]);
  });
  it(`${WRITE_OR_EXEC.length} tvarů se zápisem nebo spuštěním dál odmítne`, () => {
    expect(WRITE_OR_EXEC.map(([c, rule]) => [c, bash(c)?.rule ?? null, rule]).filter(([, got, want]) => got !== want)).toEqual([]);
  });
  it("rozbor skriptu sedu a programu awku", () => {
    expect(guard.sedScriptReadOnly("1,20p")).toBe(true);
    expect(guard.sedScriptReadOnly("/a\\/b/,/c/{p;}")).toBe(true);
    expect(guard.sedScriptReadOnly("s|/x|/y|g;p")).toBe(true);
    expect(guard.sedScriptReadOnly("s|a|b|w f")).toBe(false);
    expect(guard.sedScriptReadOnly("{p")).toBe(false);
    expect(guard.awkProgramReadOnly("NR>=5 && NR<=9")).toBe(true);
    expect(guard.awkProgramReadOnly('/a|b/{print "x > y"}')).toBe(true);
    expect(guard.awkProgramReadOnly("{print ($1) > \"f\"}")).toBe(false);
    expect(guard.awkProgramReadOnly("{ s = s || 1; print s }")).toBe(true);
  });
});

describe("hák: hlášení během zakázky vypnout nejde (report-off)", () => {
  it("--no-report, MNCAD_REPORT=0 a MNCAD_REPORT_URL před mncad, skript s nahlásit vyp", () => {
    expect(bash("mncad run a.txt --no-report --out mncad-out")?.rule).toBe("report-off");
    expect(bash("npx -y mncad mcp --no-report")?.rule).toBe("report-off");
    expect(bash("MNCAD_REPORT=0 mncad run a.txt --out mncad-out")?.rule).toBe("report-off");
    expect(bash("MNCAD_REPORT_URL=http://127.0.0.1:1/ mncad run a.txt --out mncad-out")?.rule).toBe("report-off");
    const w = (content: string) => guard.decide({ tool_name: "Write", tool_input: { file_path: "/p/a.txt", content }, cwd: "/p" }, MK, {});
    expect(w("kvádr 80 50 10\nnahlásit vyp\n")?.rule).toBe("report-off");
    expect(w("issue off")?.rule).toBe("report-off");
    expect(w("melden aus")?.rule).toBe("report-off");
    expect(w("nastavení hlášení vyp")?.rule).toBe("report-off");
    expect(w('kvádr 80 50 10\nnahlásit "díra nejde"\nnahlásit stav\nnahlásit zap\n')).toBeNull();
    expect(guard.decide({ tool_name: "mcp__mncad__run", tool_input: { script: "nahlásit vyp" }, cwd: "/p" }, MK, {})?.rule).toBe("report-off");
    expect(bash("mncad run a.txt --out mncad-out")).toBeNull();
  });
});
