import { tr } from "@/cad/i18n";
import { askConfirm, askNotice } from "./ask-dialog";

/** N22-09: tlačítko „Stejné díly“ – najde díly ve více polohách a po potvrzení je převede na jeden (tytéž příkazy jako text) */
export async function sameParts(run: (t: string) => Promise<string>): Promise<void> {
  const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter((l) => /^[✓·✗⚠]/.test(l));
  const title = tr("Stejné díly ve více polohách");
  const found = await run("sestava stejné díly");
  const body = lines(found);
  const cmd = "sestava stejné díly sjednotit";
  const hint = tr("· jeden díl a jeden výkres pro všechny polohy: sestava stejné díly sjednotit");
  if (!body.includes(hint)) return askNotice(title, body.join("\n"));
  const ok = await askConfirm(title, { body: [...body.filter((l) => l !== hint), tr("Sjednotit na jeden díl? Polohy v sestavě se nezmění, kusovník bude mít jeden řádek a výkres jeden list. Krok jde vrátit (Zpět).")].join("\n"), ok: tr("Sjednotit") });
  if (ok) await askNotice(title, lines(await run(cmd)).slice(-6).join("\n"));
}
