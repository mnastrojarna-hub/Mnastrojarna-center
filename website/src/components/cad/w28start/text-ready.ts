/** Textové příkazy na stránce, která je při startu nestahuje (VE28-11): kdy už jsou v paměti a jejich seznam i dřív. */
import { useEffect, useState } from "react";
import { fetchSync } from "@/cad/w28rychlost/guide-lazy";
import { loadTextEngine } from "@/cad/w28rychlost/text-engine";
import { quiet } from "@/cad/w28hlaseni/quiet";

/** true, jakmile jsou příkazy stažené; stahovat je začne `wanted` (otevřená paleta), po výpadku znovu při dalším otevření */
export function useTextReady(wanted: boolean): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (wanted && !ready) void loadTextEngine().then(() => setReady(true), (bug0) => quiet(bug0, "text-ready.load", undefined));
  }, [wanted, ready]);
  return ready;
}

/** `window.mcad.commands()` vrací seznam hned: než se příkazy stáhnou, z veřejného souboru (čerstvost hlídá rezy.test.ts) */
export function commandsNow(list: readonly { cmd: string }[] | undefined, read: (url: string) => string = (u) => fetchSync(u, "[")): string[] {
  if (list) return list.map((c) => c.cmd);
  void loadTextEngine().catch((bug0) => quiet(bug0, "text-ready.commands", null));
  return JSON.parse(read("/cad/prikazy.json")) as string[];
}
