/// <reference lib="webworker" />
/** Vlákno proudění uvnitř dílu (vlna 28, SI28-05): výpočet neblokuje okno, zrušení = ukončení vlákna i s jeho pamětí. */
import { sendBugsToPage } from "../w28hlaseni/quiet";
import type { Say } from "../w28tunel/request";
import { channel, type ChannelOut, type ChannelReq } from "./job";

const ctx = self as unknown as DedicatedWorkerGlobalScope;
const say = (m: Say<ChannelOut>, move: Transferable[] = []) => ctx.postMessage(m, move);
sendBugsToPage();
ctx.onmessage = (e: MessageEvent<ChannelReq>) => {
  channel(e.data, { progress: (part) => say({ part }) }).then(
    (out) => say({ out }, out.map && out.field ? [out.map.x.buffer, out.map.t.buffer, out.map.vm.buffer, out.map.u.buffer, out.map.g.buffer, out.field.v.buffer] as Transferable[] : []),
    (err: unknown) => say({ error: err instanceof Error ? err.message : String(err) }),
  );
};
