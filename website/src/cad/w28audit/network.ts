/**
 * AU28-18: kam MCAD ve vlastním počítači nebo v nástroji agenta posílá data a co v nich je. Jeden text pro `mcad help network`,
 * návod agenta i popis pluginu; schvalovací vrstva prostředí agenta se podle něj rozhoduje bez čtení zdrojového kódu.
 */
import { tr } from "../i18n";
import { CAD_ISSUE_DIRECT, CAD_ISSUE_ENDPOINT, type CadIssueRequest } from "../issue-report";
import { LIVE_DEFAULT_URL } from "../live/config";

const host = (u: string) => new URL(u).host;

export type NetTarget = { host: string; when: string; what: string };
export function networkTargets(): NetTarget[] {
  const web = host(CAD_ISSUE_ENDPOINT);
  return [
    {
      host: `${web}/cad/report/`,
      when: tr("po každém běhu s chybou nebo upozorněním, samo"),
      what: tr("kód a text hlášky, text příkazu, číslo kroku, doba a verze MCADu; může v nich být rozměr nebo název z příkazu. Hesla, klíče a kontakty se před odesláním nahradí. Nikdy soubor, model, výkres ani celý skript"),
    },
    { host: host(CAD_ISSUE_DIRECT), when: tr("jen když web odpoví, ale hlášení nepředá"), what: tr("totéž hlášení, nic navíc") },
    { host: `${web}/cad/pocitadlo/`, when: tr("nejvýš jednou za den"), what: tr("že MCAD dnes něco nakreslil; bez jména, počítače a modelu") },
    { host: `${web}/cad/share/`, when: tr("jen na příkaz sdílet nebo s volbou --share"), what: tr("model zašifrovaný klíčem, který je jen v odkazu") },
    { host: host(LIVE_DEFAULT_URL), when: tr("jen v živé relaci, kterou někdo založil"), what: tr("zašifrované kroky konstrukce; klíč je jen v odkazu") },
    { host: `${web}/cad/cli/`, when: tr("jen při instalaci přes npx"), what: tr("nic se neposílá, stahuje se program") },
  ];
}

/** `mcad help network` */
export const networkText = (): string =>
  [
    tr("Kam MCAD posílá data a co v nich je:"),
    ...networkTargets().map((t) => `- ${t.host} – ${t.when}: ${t.what}.`),
    tr("Výpočet modelu, výkresy a soubory vznikají na vašem počítači. Přesné znění hlášení čekajících na odeslání: mcad report --status."),
    tr("Když prostředí odeslání nepovolí, práce pokračuje a hlášení čeká ve složce výstupu v souboru mcad-reports.json."),
  ].join("\n");

/** přesně to, co ve frontě čeká na odeslání */
export const pendingText = (queue: readonly { request: CadIssueRequest }[]): string[] => (queue.length ? [tr("odešle se přesně tohle ({0}):", queue.length), ...queue.map((q) => JSON.stringify(q.request.p_report))] : []);
