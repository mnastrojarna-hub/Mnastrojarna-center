/**
 * Vlna 25 kolo 16 (cli, CLI16-02): `2d export dxf|dwg` bez `název` zapisoval vždy „vykres.dxf“ – druhý 2D dokument v témže
 * běhu tiše přepsal první (výstupní složka nahradí týž název v jednom běhu). Výchozí název je teď název dokumentu
 * (`docName` háček příkazu – draft/agent.ts), a kdyby dva RŮZNÉ dokumenty v jednom běhu přesto chtěly týž soubor (výslovně
 * stejný `název`), druhý dostane „ (2)“ a protokol to řekne – nic se tiše nepřepíše.
 */
import { tr } from "../i18n";
import { uniqueFileName } from "../engine/host";

const byRun = new WeakMap<object, Map<string, string>>();

/** název souboru 2D výstupu pro dokument `doc` v běhu s výstupní složkou `sink`; `note` = ℹ text při kolizi */
export function draftOutName(sink: object, name: string, doc: string): { name: string; note: string | null } {
  let m = byRun.get(sink);
  if (!m) byRun.set(sink, (m = new Map()));
  const key = (n: string) => n.toLowerCase();
  const owner = m.get(key(name));
  if (owner === undefined || owner === doc) {
    m.set(key(name), doc);
    return { name, note: null };
  }
  const to = uniqueFileName(name, (n) => {
    const o = m!.get(key(n));
    return o !== undefined && o !== doc;
  });
  m.set(key(to), doc);
  return { name: to, note: tr("ℹ „{0}“ v tomto běhu už zapsal dokument „{1}“ – výstup dokumentu „{2}“ uložen jako „{3}“", name, owner, doc, to) };
}
