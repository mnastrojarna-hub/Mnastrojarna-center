/// <reference lib="webworker" />
/** Kreslicí vlákno 3D okna bez grafické karty (vlna 27) – kreslí svůj pruh obrazu, viz raster.ts. */
import { CpuServer, type CpuAsk } from "./protocol";
import { sendBugsToPage } from "../w28hlaseni/quiet";

const ctx = self as unknown as DedicatedWorkerGlobalScope;
const s = new CpuServer();
sendBugsToPage();
ctx.onmessage = (e: MessageEvent<CpuAsk>) => {
  const d = s.handle(e.data);
  if (d) ctx.postMessage(d, d.buf ? [d.buf] : []);
};
