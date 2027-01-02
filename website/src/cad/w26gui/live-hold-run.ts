/** Proces držitele `mcad live hold` (vlna 26, M26-01): smyčka nad live-holder.ts – box, povely, tep, obnovení po výpadku. */
import fs from "node:fs";
import path from "node:path";
import { LiveJoinError } from "../live/session";
import type { LiveWorkspace } from "../live/workspace";
import type { LiveStore } from "../live/php";
import type { LiveTransport } from "../live/transport";
import { internBlobs } from "../blobs";
import { stripModelRev } from "../engine/project-json";
import type { CadDoc } from "../types";
import { LiveHolder } from "./live-holder";
import { ensureLiveDir, holderAlive, readState, readWorkspace, nextBox, writeJson, writeState, type LiveCmdFile } from "./live-dir";
import { projectFileText } from "../w28rychlost/pack-file-node";

export type HoldOpts = { dir: string; transport: () => LiveTransport; store?: LiveStore; /** konec po tolika hodinách bez práce i sledujících */ idleHours: number; stop?: () => boolean; pollMs?: number; /** rozestup kroků pro sledující */ stepMs?: number; log?(m: string): void; flushMs?: number };

export async function holdLoop(o: HoldOpts): Promise<number> {
  const { dir } = o;
  const poll = o.pollMs ?? 60;
  ensureLiveDir(dir);
  const other = holderAlive(dir);
  if (other && other.pid !== process.pid) return 0; // relaci už drží jiný proces
  const state = readState(dir);
  if (!state || state.ended) return 3;
  const cmdFile = path.join(dir, "cmd.json");
  fs.rmSync(cmdFile, { force: true });
  let wsPending: unknown = null;
  let savePending = false;
  const h = new LiveHolder(state, { transport: o.transport, ...(o.store ? { store: o.store } : {}), save: () => (savePending = true), workspace: (w) => (wsPending = w), flushMs: o.flushMs });
  const persist = () => {
    if (wsPending) writeJson(path.join(dir, "workspace.json"), wsPending);
    if (savePending) writeState(dir, state);
    wsPending = null;
    savePending = false;
  };
  let reason: string | undefined;
  const beat = () => writeJson(path.join(dir, "hold.json"), { ...h.status(), ...(reason ? { reason } : {}) });
  beat();
  const timer = setInterval(beat, 1000); // tep běží i během čekání na síť
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  try {
    // obnovení: společný stav z posledního zápisu (změny odložené, ale před pádem neodeslané, jsou v něm)
    const last = readWorkspace(dir);
    let initial: LiveWorkspace | null = last && state.mode === "own" ? { tabs: last.tabs.map((t) => (t.doc ? { ...t, doc: internBlobs(t.doc) } : t)) } : null;
    if (!initial && state.open) {
      const doc = internBlobs(stripModelRev(JSON.parse(projectFileText(fs.readFileSync(state.open))) as CadDoc));
      initial = { tabs: [{ id: "agent-1", kind: doc.kind === "assembly" ? "assembly" : doc.kind === "draft" ? "draft" : "part", title: doc.name, doc }] };
    }
    const connect = async (): Promise<boolean> => {
      for (let n = 0; ; n++) {
        try {
          await h.start(initial);
          h.error = null;
          reason = undefined;
          return true;
        } catch (e) {
          reason = e instanceof LiveJoinError ? e.reason : "network";
          h.error = (e as Error).message;
          o.log?.(`spojení ${n + 1}: ${reason} ${h.error}`);
          beat();
          // pozvánka neplatí / relace skončila = konec; jinak zkoušet dál (výpadek, zakladatel ještě není připojen)
          if (reason === "revoked" || reason === "expired" || reason === "ended" || reason === "version" || reason === "restricted") return false;
          if (n >= 1 && reason === "notfound") return false;
          for (let k = 0; k < Math.min(30, 2 + n * 3) * 10; k++) {
            if (o.stop?.() || fs.existsSync(cmdFile)) return false;
            await sleep(100);
          }
        }
      }
    };
    if (!(await connect())) {
      persist();
      return 1;
    }
    persist();
    beat();
    let lastSave = Date.now();
    for (;;) {
      // krok za krokem: kdo sleduje, vidí model vznikat, ne až výsledek (příkazy běží rychleji než oko). Rozestup se zkracuje,
      // když je kroků hodně – celý běh se přehraje nejdéle za pár sekund; bez sledujících bez čekání
      const box = nextBox(dir);
      if (box) {
        h.activeAt = Date.now();
        const sent = !!box.msg && h.apply([box.msg]);
        if (sent) await h.flush();
        persist(); // nejdřív zapsat stav, teprve potom potvrdit – pád mezi tím nic neztratí
        box.drop();
        if (sent && box.left && h.status().peers.length) await sleep(Math.min(o.stepMs ?? 350, 4000 / box.left));
        if (!box.left) beat();
        continue;
      }
      if (Date.now() - lastSave > 400) {
        persist();
        lastSave = Date.now();
      }
      if (fs.existsSync(cmdFile)) {
        const c = JSON.parse(fs.readFileSync(cmdFile, "utf8")) as LiveCmdFile;
        fs.rmSync(cmdFile, { force: true });
        if (c.do === "end") await h.end();
        else await h.leave();
        persist();
        return 0;
      }
      if (h.ended) {
        persist();
        return 0;
      }
      const watched = h.status().peers.length > 0;
      if (o.stop?.() || (!watched && Date.now() - h.activeAt > o.idleHours * 3_600_000)) {
        await h.leave();
        persist();
        return 0;
      }
      await sleep(poll);
    }
  } finally {
    clearInterval(timer);
    // držitel skončil: tep pryč, ať další běh nečeká na vypršení (chyba spojení zůstane k přečtení)
    if (h.error) writeJson(path.join(dir, "hold.json"), { ...h.status(), at: 0, ...(reason ? { reason } : {}) });
    else fs.rmSync(path.join(dir, "hold.json"), { force: true });
  }
}
