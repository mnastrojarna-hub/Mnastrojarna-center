/**
 * `mcad run … --live <odkaz|kód> [--live-name "Agent"] [--live-tab "Díl"]` (vlna 24, kolo 5 – K13, L5): běh skriptu jako
 * pojmenovaný účastník živé relace. Dokument záložky relace se otevře v pracovním prostoru běhu; po každé operaci skriptu
 * se změna pošle ostatním (vidí agenta jménem v účastnících a jeho změny živě); na konci se agent odpojí, relace běží dál.
 * Pozvánka k nahlížení = jen čtení (výstupy, měření ze živého modelu).
 */
import type { ReportBuilder } from "../engine/protocol";
import type { MemoryWorkspace } from "../engine/memory-workspace";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import { LiveAgent } from "../live/agent-live";
import type { LiveTransport } from "../live/transport";
import { cliStore, cliTransport } from "../w26gui/live-net";

export type LiveRunRequest = { link: string; name: string; tab?: string };
export type LiveRun = {
  agent: LiveAgent;
  /** záložka relace / záložka pracovního prostoru běhu */
  tabId: string;
  key: string;
  /** po operaci: pošle změnu dokumentu (true = odesláno); `cur` = rozpracovaný dokument běhu a jeho záložka */
  sync(cur?: { doc: CadDoc; tab: string | null }): boolean;
  finish(): Promise<void>;
};

/** připojí běh k živé relaci; chyba = výjimka s textem pro uživatele */
export async function liveAttach(req: LiveRunRequest, ws: MemoryWorkspace, rb: ReportBuilder, o: { transport?: LiveTransport; syncMs?: number } = {}): Promise<LiveRun> {
  const transport = o.transport ?? cliTransport(process.env); // vlna 26: i nouzový režim přes store.php webu
  const store = o.transport ? undefined : cliStore(process.env);
  let agent: LiveAgent;
  try {
    agent = await LiveAgent.connect(req.link, { transport, ...(store ? { store } : {}), name: req.name || "Agent", ...(o.syncMs ? { syncMs: o.syncMs } : {}) });
  } catch (e) {
    transport.close();
    const r = (e as { reason?: string }).reason;
    throw new Error(
      r === "notfound"
        ? tr("živá relace nenalezena (kód, nebo zakladatel není připojen)")
        : r === "revoked"
          ? tr("pozvánka do živé relace byla zneplatněna")
          : r === "expired"
            ? tr("platnost pozvánky do živé relace vypršela")
            : r === "ended"
              ? tr("živá relace byla ukončena")
              : r === "full"
                ? tr("živá relace je plná (nejvýš 10 účastníků)")
                : r === "version"
                  ? tr("živá relace má jinou verzi protokolu")
                  : r === "restricted"
                  ? tr("Pozvánka má omezení – otevřete ji v prohlížeči; příkazový řádek a agent se s ní nepřipojí.")
                  : tr("připojení k živé relaci selhalo: {0}", (e as Error).message),
    );
  }
  const tab = agent.pickTab(req.tab);
  if (!tab?.doc) {
    await agent.finish();
    transport.close();
    throw new Error(req.tab ? tr("v živé relaci není záložka „{0}“", req.tab) : tr("v živé relaci není dokument k práci"));
  }
  const opened = await ws.openInTab(tab.doc, { reuseEmpty: true });
  const key = opened.id;
  rb.add({ line: null, level: "note", code: "live.joined", text: tr("živě: připojeno jako „{0}“ ({1}), záložka „{2}“ – {3}", req.name || "Agent", agent.canWrite ? tr("upravuje") : tr("jen nahlíží"), tab.title, agent.statusText()) });
  let last = JSON.stringify(ws.docOf(key));
  // R4O2-13: stav ostatních záložek běhu při připojení – práce mimo sdílenou záložku (nový díl, ukázka, řádek JSON dokumentu,
  // který otevřel novou záložku) do relace nejde; finish() to řekne ⚠ live.local-only, nikdy tiše
  const before = new Map(ws.tabs().map((t) => [t.id, JSON.stringify(ws.docOf(t.id))] as const));
  const localOnly = (): string[] =>
    ws
      .tabs()
      .filter((t) => t.id !== key && before.get(t.id) !== JSON.stringify(ws.docOf(t.id)))
      .map((t) => `„${t.title}“`);
  const run: LiveRun = {
    agent,
    tabId: tab.id,
    key,
    sync(cur) {
      if (!agent.canWrite) return false;
      // rozpracovaný dokument běhu (engine zapisuje do záložky až na konci bloku) – jinak zapsaný stav záložky
      const d = cur && cur.tab === key ? cur.doc : ws.docOf(key);
      if (!d) return false;
      const j = JSON.stringify(d);
      if (j === last) return false;
      const base = JSON.parse(last) as CadDoc;
      last = j;
      return agent.publish(tab.id, d, base);
    },
    async finish() {
      run.sync();
      await agent.finish();
      transport.close();
      const loc = agent.canWrite ? localOnly() : [];
      if (loc.length)
        rb.add({ line: null, level: "warn", code: "live.local-only", text: tr("živě: změna jen lokálně, do živé relace nejde: {0} – relace sdílí jen záložku „{1}“ (úpravy v ní: záložka \"{1}\" a příkazy dál)", loc.join(", "), tab.title) });
      rb.add({ line: null, level: "note", code: "live.left", text: agent.canWrite ? tr("živě: odesláno změn {0}, odpojeno (relace běží dál)", agent.published) : tr("živě: jen nahlížel(a), odpojeno") });
    },
  };
  return run;
}
