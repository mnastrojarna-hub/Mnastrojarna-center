/**
 * ZV28-04: běh delší, než klient MCP na odpověď čeká. Nástroj `run` / `export` počítá dál v tomtéž serveru, odpověď vrátí číslo
 * běhu a průběh, zbytek dodá nástroj `stav`. Nástroje podle výsledku mají vlastní proces (w28uloha) – tady zůstávají příkazy
 * nad rozdělanou zakázkou.
 */
import type { ToolResult } from "../cli/mcp";
import { tr } from "../i18n";
import { noteBug } from "../w28hlaseni/quiet";
import { workJson, workLine, workText, type WorkState } from "./prubeh";

type Json = Record<string, unknown>;
type Beh = { id: string; name: string; key: string; at: number; p: Promise<ToolResult>; done: ToolResult | null; told: boolean };
const KEEP = 5;

export class LongCalls {
  private list: Beh[] = [];
  private n = 0;
  constructor(
    /** na kolik sekund se volání nejvýš zdrží */
    private readonly waitSec: number,
    private readonly work: () => WorkState | null,
    private readonly stop: () => void,
    /** soubory a odkazy, které běh už vydal (AU28-11) */
    private readonly ready: () => readonly string[] = () => [],
  ) {}

  private get open(): Beh | undefined {
    return this.list.find((b) => !b.done);
  }

  /** provede nástroj; nedoběhne-li včas, vrátí průběh. Totéž volání znovu se připojí k běžícímu. */
  async call(name: string, args: Json, run: () => Promise<ToolResult>): Promise<ToolResult> {
    const key = JSON.stringify([name, args]);
    const now = this.open;
    if (now) return now.key === key ? this.wait(now, this.waitSec) : this.busy(name)!;
    const ready = this.list.find((b) => !b.told);
    const p = run().catch((e: unknown): ToolResult => {
      noteBug(e, "mcp-beh.run");
      return { text: tr("mcad mcp: neočekávaná chyba: {0}", (e as Error).message), isError: true };
    });
    const b: Beh = { id: `B-${++this.n}`, name, key, at: Date.now(), p, done: null, told: false };
    this.list = [...this.list, b].slice(-KEEP);
    void p.then((r) => void (b.done = r));
    const r = await this.wait(b, this.waitSec);
    return ready ? { ...r, text: `${tr("Běh {0} mezitím doběhl – výsledek vrátí nástroj stav s task=\"{0}\".", ready.id)}\n\n${r.text}` } : r;
  }

  /** nástroj, který by zakázku měnil, zatímco se na ní počítá */
  busy(name: string): ToolResult | null {
    return this.open ? this.running(this.open, tr("Nástroj {0} se neprovedl – zakázka je zabraná, dokud běh neskončí.", name)) : null;
  }

  /** nástroj `stav`: null = nic takového neběží ani neběželo */
  async ask(id: string | undefined, sec: number | undefined, stop: boolean): Promise<ToolResult | null> {
    const b = id ? this.list.find((x) => x.id === id.trim().toUpperCase()) : this.open;
    if (!b) return null;
    if (stop && !b.done) this.stop();
    return this.wait(b, stop ? 15 : Math.min(sec ?? this.waitSec, 600));
  }

  private async wait(b: Beh, sec: number): Promise<ToolResult> {
    const until = Date.now() + sec * 1000;
    // krátké čekání po kouscích: časovač delší než běh by držel proces po jeho konci
    while (!b.done && Date.now() < until) await Promise.race([b.p, new Promise((r) => setTimeout(r, Math.min(500, Math.max(1, until - Date.now()))))]);
    if (!b.done) return this.running(b);
    b.told = true;
    return b.done;
  }

  private running(b: Beh, why?: string): ToolResult {
    const w = this.work();
    const sec = Math.round((Date.now() - b.at) / 1000);
    const ready = this.ready();
    return {
      text: [
        ...(why ? [why] : []),
        tr("Běh {0} ({1}) ještě počítá ({2} s) – NENÍ HOTOVO, zatím nic nepředávej.", b.id, b.name, sec),
        ...(w ? [workText(w), workLine(w)] : []),
        ...ready.map((x) => tr("✓ hotovo (běh ještě kontroluje a počítá dál): {0}", x)),
        tr("Zeptej se nástrojem stav s task=\"{0}\" – vrátí průběh, nebo hotový výsledek (zrušit: stop=true). Příkaz znovu neposílej.", b.id),
      ].join("\n"),
      ...(why ? { isError: true } : {}),
      structured: { status: "running", finished: false, task: { id: b.id, tool: b.name, elapsed_s: sec }, ...(w ? { progress: workJson(w) } : {}), ...(ready.length ? { ready: [...ready] } : {}), next: { tool: "stav", arguments: { task: b.id } } },
    };
  }
}

/**
 * Oznámení MCP `notifications/progress` po dobu volání – jen když si o ně klient řekl (`_meta.progressToken`). Hodnota musí růst,
 * proto je to uplynulý čas; celek se posílá, jen když je zbývající čas naměřený. Procenta operace nese věta.
 */
export function progressNotes(token: string | number, work: () => WorkState | null, send: (m: Json) => void, everyMs = 2000): { stop(): void; /** hotový soubor nebo odkaz: hned, mimo takt */ ready(x: string): void } {
  const t0 = Date.now();
  let last = 0;
  let said = "";
  const tick = setInterval(() => {
    const w = work();
    const now = Math.round((Date.now() - t0) / 1000);
    const text = w ? workText(w) : tr("počítá se, průběh zatím neznámý");
    if (now <= last || (text === said && now - last < 10)) return;
    [last, said] = [now, text];
    send({ jsonrpc: "2.0", method: "notifications/progress", params: { progressToken: token, progress: now, ...(w?.left != null ? { total: now + w.left } : {}), message: text } });
  }, everyMs);
  tick.unref?.();
  return {
    stop: () => clearInterval(tick),
    ready: (x) => {
      // hodnota musí růst i u dvou souborů v téže vteřině
      last = Math.max(Math.round((Date.now() - t0) / 1000), last + 0.01);
      send({ jsonrpc: "2.0", method: "notifications/progress", params: { progressToken: token, progress: Math.round(last * 100) / 100, message: tr("✓ hotovo (běh ještě kontroluje a počítá dál): {0}", x) } });
    },
  };
}
