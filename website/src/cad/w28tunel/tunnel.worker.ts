/// <reference lib="webworker" />
/** Vlákno aerodynamického tunelu (vlna 28, SI28-04): výpočet neblokuje okno, zrušení = ukončení vlákna i s jeho pamětí. */
import { sendBugsToPage } from "../w28hlaseni/quiet";
import { tunnel, type TunnelOut, type TunnelReq } from "./job";

export type TunnelSay = { part: number } | { out: TunnelOut } | { error: string };
const ctx = self as unknown as DedicatedWorkerGlobalScope;
const say = (m: TunnelSay, move: Transferable[] = []) => ctx.postMessage(m, move);
sendBugsToPage();
ctx.onmessage = (e: MessageEvent<TunnelReq>) => {
  tunnel(e.data, { progress: (part) => say({ part }) }).then(
    (out) => say({ out }, out.map && out.field ? [out.map.x.buffer, out.map.t.buffer, out.map.vm.buffer, out.map.u.buffer, out.map.g.buffer, out.field.v.buffer] as Transferable[] : []),
    (err: unknown) => say({ error: err instanceof Error ? err.message : String(err) }),
  );
};
