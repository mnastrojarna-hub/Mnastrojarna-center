/** Počítadlo používání v prohlížeči (PO28-02): po první vlastní změně modelu, skici nebo výkresu, nejvýš jednou za den. */
import { browserReportTarget } from "@/cad/auto-report";
import { CAD_ISSUE_ENDPOINT } from "@/cad/issue-report";
import { quiet } from "@/cad/w28hlaseni/quiet";
import { sendUsage, usageDay, USAGE_ENDPOINT, type UsageVia, type UsageWho } from "@/cad/w28pocitadlo/usage";
import { isAutomation } from "@/lib/automation";
import { REPORT_URL_KEY } from "./auto-report-browser";

const DAY_KEY = "mcad.pocitadlo.den";
/** prohlížeč, který majitel z počítání vyřadil (zaškrtnutí v přehledu) */
const OFF_KEY = "mcad.pocitadlo.ne";
const done = new Set<string>();

export function countUse(who: UsageWho, via: UsageVia = "prohlizec"): void {
  try {
    const real: UsageWho = isAutomation() ? "agent" : who;
    const mark = `${usageDay()}:${real}:${via}`;
    if (done.has(mark)) return;
    done.add(mark);
    const override = localStorage.getItem(REPORT_URL_KEY);
    const url = browserReportTarget(window.location, override, CAD_ISSUE_ENDPOINT).url;
    if (!url || localStorage.getItem(OFF_KEY) === "1") return;
    const sent = (localStorage.getItem(DAY_KEY) ?? "").split(" ").filter((x) => x.startsWith(usageDay()));
    if (sent.includes(mark)) return;
    void sendUsage(real, via, override ? new URL("/cad/pocitadlo/", url).href : USAGE_ENDPOINT, 8_000)
      .then((ok) => ok && localStorage.setItem(DAY_KEY, [...sent, mark].join(" ")))
      .catch((e) => quiet(e, "w28pocitadlo.send", undefined)); // bez sítě se den nezapočítá; práci to nesmí rušit
  } catch (e) {
    quiet(e, "w28pocitadlo.count", undefined);
  }
}
