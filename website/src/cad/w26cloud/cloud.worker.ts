/// <reference lib="webworker" />
/** Stažení, rozšifrování a rozbalení sady z cloudu mimo hlavní vlákno (vlna 26, C1). */
import { openSet } from "./cloud";
import { setCloudConfig, type CloudConfig } from "./config";
import type { Manifest } from "./format";
import type { BuildResult } from "../types";
import { CloudError, type CloudReason } from "./net";
import { sendBugsToPage } from "../w28hlaseni/quiet";

export type CloudAsk = { cfg: CloudConfig | null; id: string; key: string };
export type CloudMsg = { head?: { manifest: Manifest; exp: number; bytes: number }; parts?: { i: number; result: BuildResult }[]; bytes?: number; done?: true; fail?: CloudReason };

const ctx = self as unknown as DedicatedWorkerGlobalScope;
sendBugsToPage();
ctx.onmessage = async (e: MessageEvent<CloudAsk>) => {
  const send = (m: CloudMsg, t: Transferable[] = []) => ctx.postMessage(m, t);
  setCloudConfig(e.data.cfg);
  try {
    const s = await openSet(e.data.id, e.data.key, { onProgress: (bytes) => send({ bytes }) });
    send({ head: { manifest: s.manifest, exp: s.exp, bytes: s.bytes } });
    for await (const l of s.parts) {
      // pole jednoho dílu leží v jednom bufferu – přenese se bez kopírování
      const bufs = new Set<ArrayBuffer>();
      for (const x of l) if (x.result.mesh) bufs.add(x.result.mesh.vertices.buffer as ArrayBuffer);
      send({ parts: l }, [...bufs]);
    }
    send({ done: true });
  } catch (err) {
    send({ fail: err instanceof CloudError ? err.reason : "damaged" });
  }
};
