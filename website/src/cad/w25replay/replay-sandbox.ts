/**
 * Vlna 25 kolo 6 (stopa replay): přehrání deníku zakázky (engine/provenance-replay.ts `replayRuns`) běží bez stavu procesu,
 * který by v novém procesu (`mncad overit`, další běh CLI) chyběl – jinak by přehrání v témže procesu prošlo a v novém ne.
 * Dnes: poslední cíl QR (`výkres qr` bez adresy). Po přehrání se stav vrátí.
 */
import { forgetQrTarget, lastQrTarget, rememberQrTarget } from "../share-file-verify";

export function sandboxReplayGlobals(): () => void {
  const qr = lastQrTarget();
  forgetQrTarget();
  return () => {
    if (qr) rememberQrTarget(qr);
    else forgetQrTarget();
  };
}
