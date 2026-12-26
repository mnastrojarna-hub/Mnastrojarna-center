/**
 * Vlna 25 kolo 7 (stopa qr, N1): napojení brány QR (sheet-qr-gate.ts) do `předat` – jeden objekt pro handover.ts.
 * `run(verified)` se volá jednou: bez `odkaz` hned (před výstupy), s `odkaz` z deliverOutputs po ověření a převodu QR
 * na odkaz předání, ale před zápisem PDF / STEP. Kolo 17a: i předání BLOKOVANÉ z jiného důvodu QR přeověří (odkaz zprávy a J),
 * výstupy nevzniknou.
 */
import { runOf } from "../engine/run-doc";
import type { OpCtx } from "../engine/ops/util";
import { qrGate, qrGateLines, type QrGate, type QrSub } from "./sheet-qr-gate";

export async function handoverQrGate(ctx: OpCtx, state: string, sub: QrSub) {
  let g: QrGate | null = null;
  const self = {
    open: [] as string[],
    async run(verified: string | null): Promise<string[]> {
      // kolo 17a (zbytky, bod 3): i BLOKOVÁNO (`předat blokováno "…"`) QR přeověří jako příjemce stejně jako `předat` –
      // dřív zpráva i J převzaly ověření z dřívějšího běhu („ověřen jako příjemce“, link=verified) bez přeověření
      if (g) return self.open;
      g = await qrGate(ctx, runOf(ctx).doc, sub, verified);
      self.open = g.open;
      return self.open;
    },
    lines: (): string[] => (g ? qrGateLines(g) : []),
    /** záznam odkazu pro hlavičku J: QR ověřený jako příjemce (bez `předat … odkaz`) */
    get link(): { url: string; verified: boolean } | null {
      if (!g || !g.rows.length) return null;
      return g.verified ? { url: g.verified, verified: true } : { url: g.rows.find((x) => !x.ok)?.url ?? g.rows[0].url, verified: false };
    },
  };
  return self;
}
