/** ZV28-03: průběh běhu skriptu z událostí vlákna (CLI, `mcad mcp`, dlouhá úloha) → společný stav (prubeh.ts). */
import { tr } from "../i18n";
import { progressLabel } from "./label";
import { WorkMeter, workLine, workText, type WorkState } from "./prubeh";

type Ev = { t: string; line?: number | null; op?: string; at?: number; index?: number; total?: number; name?: string; phase?: string };

/** dlouhý příkaz se zkrátí */
const cut = (s: string) => (s.length > 90 ? `${s.slice(0, 89)}…` : s);

export class RunMeter {
  private readonly m = new WorkMeter();
  private lines: string[] = [];
  private line: number | undefined;
  /** začátek celého běhu a kdy se naposled vypsal stav */
  private since = 0;
  private told = 0;

  script(text: string, now: number): void {
    this.lines = text.split("\n");
    this.line = undefined;
    this.since = now;
    this.told = now;
  }

  event(e: Ev, now: number): void {
    if (!this.since) this.since = this.told = now;
    if (e.t === "op-start") {
      if (e.line) this.line = e.line;
      const cmd = e.line ? (this.lines[e.line - 1] ?? "").trim() : "";
      this.m.start(e.op ?? "", e.at ?? now, cut(cmd || e.op || ""));
    } else if (e.t === "op-end") this.m.end();
    else if (e.t === "progress" && e.op) this.m.step({ op: e.op, index: e.index, total: e.total, name: e.name, phase: e.phase }, now, this.label(e));
  }

  /** popis kroku jádra; pojmenovaný krok a výpočet v procentech nechává příkaz ze skriptu */
  private label(e: Ev): string | undefined {
    if (e.name === "%" || (e.phase && e.phase !== "mesh")) return undefined;
    if (e.op === "drawing" || (e.op === "asm:motion" && e.name && e.name !== tr("poloha pohybu"))) return e.name;
    return cut(progressLabel({ op: e.op!, phase: e.phase === "mesh" ? "mesh" : "feature", index: e.index ?? 0, total: e.total ?? 0, name: e.name }));
  }

  state(now: number): WorkState | null {
    const s = this.m.state(now);
    return s && { ...s, ...(this.line && this.lines.length > 1 ? { line: this.line, lines: this.lines.length } : {}) };
  }

  /** hlášení pro stderr i bez `--progress`: po 10 s běhu a pak jednou za 30 s, ať volající ví, jestli čekat */
  due(now: number): string | null {
    if (!this.since || now - this.since < 10_000 || (this.told !== this.since && now - this.told < 30_000)) return null;
    const s = this.state(now);
    if (!s) return null;
    this.told = now;
    return `${workText(s)}\n${workLine(s)}`;
  }
}
