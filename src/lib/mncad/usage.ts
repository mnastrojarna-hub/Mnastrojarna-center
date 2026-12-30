import "server-only";
import type { Usage } from "./types";

/** Počítadlo používání MCADu na webu. Klíč přehledu je jen v prostředí serveru (MCAD_POCITADLO_KLIC); umí číst počty, nic jiného. */
const URL_ = "https://www.mnastrojarna.cz/cad/pocitadlo/?stav";

export async function mcadUsage(): Promise<Usage | { error: string }> {
  // z vloženého textu (i celého odkazu nebo s uvozovkami) jen samotný klíč
  const raw = process.env.MCAD_POCITADLO_KLIC ?? "";
  const key = /[0-9A-Za-z_-]{24,}/.exec(raw.includes("#") ? raw.slice(raw.indexOf("#") + 1) : raw)?.[0];
  if (!key) return { error: "Chybí klíč počítadla (MCAD_POCITADLO_KLIC) ve Vercelu. Po vložení dej Redeploy." };
  try {
    const r = await fetch(process.env.MCAD_POCITADLO_URL?.trim() || URL_, { headers: { "X-Klic": key }, cache: "no-store", signal: AbortSignal.timeout(8_000) });
    if (r.status === 403) return { error: "Klíč počítadla ve Vercelu neplatí. Vlož ho znovu celý a dej Redeploy." };
    if (r.status === 404) return { error: "Počítadlo ještě není na webu." };
    if (!r.ok) throw new Error(String(r.status));
    return (await r.json()) as Usage;
  } catch {
    return { error: "Počítadlo na webu teď neodpovídá. Zkus to za chvíli znovu." };
  }
}
