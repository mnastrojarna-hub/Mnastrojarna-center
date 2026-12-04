/**
 * `mncad run … --live <odkaz|kód> [--live-name "Agent"] [--live-tab "Díl"]` (vlna 24, kolo 5 – K13, L5): běh skriptu jako
 * pojmenovaný účastník živé relace. Dokument záložky relace se otevře v pracovním prostoru běhu; po každé operaci skriptu
 * se změna pošle ostatním (vidí agenta jménem v účastnících a jeho změny živě); na konci se agent odpojí, relace běží dál.
 * Pozvánka k nahlížení = jen čtení (výstupy, měření ze živého modelu).
 */
import type { ReportBuilder } from "../engine/protocol";
import type { MemoryWorkspace } from "../engine/memory-workspace";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import { LiveAgent } from "../live/agent-live";
import { liveConfig } from "../live/config";
import { SupabaseTransport, type LiveTransport } from "../live/transport";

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
  const transport = o.transport ?? new SupabaseTransport(liveConfig());
  let agent: LiveAgent;
  try {
    agent = await LiveAgent.connect(req.link, { transport, name: req.name || "Agent", ...(o.syncMs ? { syncMs: o.syncMs } : {}) });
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
      last = j;
      return agent.publish(tab.id, d);
    },
    async finish() {
      run.sync();
      await agent.finish();
      transport.close();
      rb.add({ line: null, level: "note", code: "live.left", text: agent.canWrite ? tr("živě: odesláno změn {0}, odpojeno (relace běží dál)", agent.published) : tr("živě: jen nahlížel(a), odpojeno") });
    },
  };
  return run;
}
